import { expect, test, type Page } from '@playwright/test';
import { createBlank, createProject, goTo, useTool } from './helpers';

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

const width = (page: Page) => page.locator('.chart-space').evaluate((el) => el.getBoundingClientRect().width);
const pageScale = (page: Page) => page.evaluate(() => visualViewport!.scale);
/** Real fingers, as the browser sees them; both start `from` px from the middle and end `to` px from it. */
async function pinch(page: Page, from: number, to: number, shift = 0) {
  const box = (await page.getByTestId('chart-scroll').boundingBox())!;
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  const cdp = await page.context().newCDPSession(page);
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', points: [number, number][]) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([px, py], id) => ({ x: px, y: py, id })) });
  // One finger lands first, as they do in reality.
  await send('touchStart', [[x, y - from]]);
  await send('touchStart', [[x, y - from], [x, y + from]]);
  for (let i = 1; i <= 8; i++) {
    const d = from + ((to - from) * i) / 8;
    await send('touchMove', [[x + (shift * i) / 8, y - d], [x + (shift * i) / 8, y + d]]);
  }
  await send('touchEnd', []);
  return { x: x + shift, y };
}
/** Which part of the chart lies under a point of the screen, as fractions. */
const under = (page: Page, x: number, y: number) => page.locator('.chart-space').evaluate((el, [px, py]) => {
  const r = el.getBoundingClientRect();
  return [(px - r.left) / r.width, (py - r.top) / r.height];
}, [x, y]);

test('two fingers zoom the chart while knitting, not the page', async ({ page }) => {
  await createProject(page);
  await goTo(page, '照著織');
  const before = await width(page);
  await pinch(page, 30, 90);
  await expect.poll(() => width(page)).toBeGreaterThan(before * 2.5);
  expect(await pageScale(page)).toBe(1);
  await pinch(page, 90, 30);
  await expect.poll(() => width(page)).toBeLessThan(before * 1.2);
  expect(await pageScale(page)).toBe(1);
});

test('the stitches between the fingers stay there, also while knitting', async ({ page }) => {
  await createProject(page);
  await goTo(page, '照著織');
  await pinch(page, 30, 60);
  const box = (await page.getByTestId('chart-scroll').boundingBox())!;
  const middle = [box.x + box.width / 2, box.y + box.height / 2] as const;
  const [col, row] = await under(page, ...middle);
  const end = await pinch(page, 40, 80, 30);
  const after = await under(page, end.x, end.y);
  expect(after[0]).toBeCloseTo(col, 1);
  expect(after[1]).toBeCloseTo(row, 1);
});

test('two fingers zoom with a drawing tool and draw nothing', async ({ page }) => {
  await createBlank(page, 40, 40, '針法');
  for (const tool of ['畫筆', '移動畫面']) {
    await useTool(page, tool);
    const before = await width(page);
    await pinch(page, 30, 60);
    await expect.poll(() => width(page)).toBeGreaterThan(before * 1.6);
    expect(await pageScale(page)).toBe(1);
  }
  await expect(page.getByText(/用到的針法/)).toHaveCount(0);
});

/** Height of the current row on the screen, from the top of the chart window. */
const rowAt = (page: Page, row: number, rows = 112) => page.getByTestId('chart-scroll').evaluate((el, [r, all]) => {
  const height = (el.scrollHeight - 28) / all;
  return Math.round((all - r + 0.5) * height - el.scrollTop);
}, [row, rows]);
const scrollBy = (page: Page, dy: number, dx = 0) => page.getByTestId('chart-scroll').evaluate((el, [x, y]) => new Promise<void>((done) => {
  el.scrollBy(x, y);
  requestAnimationFrame(() => requestAnimationFrame(() => done()));
}), [dx, dy]);
async function knitAt(page: Page, row: number) {
  await createProject(page);
  await goTo(page, '照著織');
  for (let i = 0; i < 4; i++) await page.getByRole('button', { name: '放大' }).tap();
  await page.getByLabel('跳到第幾行').fill(String(row));
  await page.getByLabel('跳到第幾行').press('Enter');
  await expect(page.getByRole('heading', { name: `第 ${row} 行／共 112 行` })).toBeVisible();
}
const next = (page: Page) => page.getByRole('button', { name: '+1 行' }).tap();
const back = (page: Page) => page.getByRole('button', { name: /^回到第/ });
const near = async (page: Page, row: number, place: number) =>
  expect.poll(async () => Math.abs((await rowAt(page, row)) - place)).toBeLessThanOrEqual(3);

test('the current row stays at the height it was moved to, and nothing moves sideways', async ({ page }) => {
  await knitAt(page, 50);
  await scrollBy(page, 60, 150);
  const [place, left] = [await rowAt(page, 50), await page.getByTestId('chart-scroll').evaluate((el) => el.scrollLeft)];
  for (let i = 51; i < 56; i++) {
    await next(page);
    await expect(page.getByRole('heading', { name: `第 ${i} 行／共 112 行` })).toBeVisible();
    await near(page, i, place);
  }
  expect(await page.getByTestId('chart-scroll').evaluate((el) => el.scrollLeft)).toBe(left);
  await page.getByRole('button', { name: '放大' }).tap();
  await near(page, 55, place);
});

test('looking elsewhere is left alone, with a way back', async ({ page }) => {
  await knitAt(page, 50);
  await scrollBy(page, 40);
  const place = await rowAt(page, 50);
  await expect(back(page)).toHaveCount(0);
  await scrollBy(page, -900);
  await expect(back(page)).toBeVisible();
  const far = await rowAt(page, 50);
  // The window changes its height without anything being pressed
  await page.setViewportSize({ width: 390, height: 780 });
  await page.waitForTimeout(200);
  expect(await rowAt(page, 50)).toBe(far);
  await page.setViewportSize({ width: 390, height: 844 });
  await back(page).tap();
  await expect(back(page)).toHaveCount(0);
  await near(page, 50, place);
  await scrollBy(page, -900);
  await next(page);
  await near(page, 51, place);
});

test('centring can be switched on', async ({ page }) => {
  await knitAt(page, 50);
  await page.getByLabel('自動置中').check();
  const middle = () => page.getByTestId('chart-scroll').evaluate((el) => el.clientHeight / 2);
  await near(page, 50, await middle());
  await scrollBy(page, -100);
  await next(page);
  await near(page, 51, await middle());
});
