import { expect, test, type Page } from '@playwright/test';
import { createProject, drawImage } from './helpers';

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
const noSidewaysScroll = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);

test('phones open on the knitting view, with the button in reach', async ({ page }) => {
  await createProject(page);
  await expect(page.getByRole('heading', { name: /第 1 行/ })).toBeVisible();
  const box = (await page.getByRole('button', { name: '+1 行' }).boundingBox())!;
  expect(box.height).toBeGreaterThanOrEqual(44);
  expect(box.y + box.height).toBeLessThanOrEqual(844);
  await noSidewaysScroll(page);
});

test('the row counter survives a reload', async ({ page }) => {
  await createProject(page);
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: '+1 行' }).tap();
  await expect(page.getByText('已儲存')).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: /第 4 行/ })).toBeVisible();
});

test('the current row is scrolled into view when zoomed in', async ({ page }) => {
  await createProject(page);
  for (let i = 0; i < 4; i++) await page.getByRole('button', { name: '放大' }).tap();
  await page.getByLabel('跳到第幾行').fill('100');
  await page.getByLabel('跳到第幾行').press('Enter');
  const place = () => page.getByTestId('chart-scroll').evaluate((el) => {
    const rowHeight = (el.scrollHeight - 28) / 112;
    const y = (112 - 100 + 0.5) * rowHeight - el.scrollTop;
    return y > 0 && y < el.clientHeight;
  });
  await expect.poll(place).toBe(true);
});

test('designing works on a phone, including painting with a finger', async ({ page }) => {
  await createProject(page);
  await page.getByRole('button', { name: '設計', exact: true }).tap();
  await noSidewaysScroll(page);
  const count = page.getByText(/^[\d,]+ 針，約/).nth(1);
  const before = await count.textContent();
  await page.getByRole('button', { name: '畫筆' }).tap();
  await page.getByRole('button', { name: '用 線 B 作畫' }).tap();
  const box = (await page.getByTestId('chart').boundingBox())!;
  await page.touchscreen.tap(box.x + 20, box.y + 20);
  await expect(count).not.toHaveText(before!);
});

test('list and import pages fit a phone', async ({ page }) => {
  await createProject(page, undefined, '一個名字非常非常長的作品名稱用來測試版面會不會被撐開超出手機螢幕');
  await noSidewaysScroll(page);
  await page.goto('/');
  await expect(page.getByRole('button', { name: /^開啟/ })).toBeVisible();
  await noSidewaysScroll(page);
});

test('a row with many colour changes wraps instead of being cut off', async ({ page }) => {
  await createProject(page, await drawImage(page, 480, 200,
    `ctx.fillStyle='#fff';ctx.fillRect(0,0,w,h);ctx.fillStyle='#000';for(let x=0;x<w;x+=40)ctx.fillRect(x,0,20,h);`));
  await page.getByLabel('跳到第幾行').fill('80');
  await page.getByLabel('跳到第幾行').press('Enter');
  const runs = page.getByTestId('runs');
  await expect(runs).toContainText(/線 [AB] 2、線 [AB] 2、/);
  const { scroll, client } = await runs.evaluate((el) => ({ scroll: el.scrollWidth, client: el.clientWidth }));
  expect(scroll).toBeLessThanOrEqual(client);
});

test('the shaping tools fit a phone', async ({ page }) => {
  await createProject(page);
  await page.getByRole('button', { name: '設計', exact: true }).tap();
  await page.getByRole('button', { name: /針法符號/ }).tap();
  await noSidewaysScroll(page);
  const name = page.getByRole('button', { name: /2\/2 右上交叉針（下層上針）/ }).locator('span');
  expect((await name.boundingBox())!.width).toBeGreaterThan(100);
  await page.getByRole('button', { name: /左上二併針（k2tog）/ }).tap();
  await noSidewaysScroll(page);
});

test('says to zoom in when symbols are too small to draw', async ({ page }) => {
  await createProject(page);
  const hint = page.getByText('織圖太小，符號沒有畫出來。按「＋」放大就看得到。');
  await expect(page.getByTestId('chart')).toBeVisible();
  await expect(hint).toHaveCount(0);
  await page.getByLabel('線色符號').check();
  await expect(hint).toBeVisible();
  await noSidewaysScroll(page);
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: '放大' }).tap();
  await expect(hint).toHaveCount(0);
});
