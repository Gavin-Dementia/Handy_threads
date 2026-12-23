import { expect, test, type Page } from '@playwright/test';
import { at, createBlank, createProject, goTo, openDisplay, openProject, useTool } from './helpers';

/** Every colour on the chart that is not a shade of grey. */
const colourful = (page: Page) => page.getByTestId('chart').evaluate((el) => {
  const c = el as HTMLCanvasElement;
  const { data } = c.getContext('2d')!.getImageData(0, 0, c.width, c.height);
  let n = 0;
  for (let i = 0; i < data.length; i += 4) if (Math.max(data[i], data[i + 1], data[i + 2]) - Math.min(data[i], data[i + 1], data[i + 2]) > 40) n++;
  return n;
});
const yarns = async (page: Page) => (await openDisplay(page)).getByRole('group', { name: '線色' });
const click = async (page: Page, col: number, row: number) => page.mouse.click(...await at(page, col, row));

test('stitch symbols can be drawn without the colours, which are still there for knitting', async ({ page }) => {
  await createBlank(page);
  await page.getByRole('button', { name: '新增線' }).click();
  await page.getByRole('button', { name: '用 線 B 作畫' }).click();
  await click(page, 5, 5);
  expect(await colourful(page)).toBeGreaterThan(50);
  await goTo(page, '針法');
  await expect((await yarns(page)).getByRole('button', { name: '隱藏' })).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => colourful(page)).toBe(0);
  await (await yarns(page)).getByRole('button', { name: '淡化' }).click();
  await expect.poll(() => colourful(page)).toBeGreaterThan(50);
  await (await yarns(page)).getByRole('button', { name: '只留邊界' }).click();
  await expect.poll(() => colourful(page)).toBe(0);
  await page.keyboard.press('Escape');
  await goTo(page, '照著織');
  await expect.poll(() => colourful(page)).toBeGreaterThan(50);
  await page.getByLabel('淡化線色').click();
  await expect.poll(() => colourful(page)).toBeGreaterThan(50);
});

test('yarn letters cannot be switched on while the yarn colours are hidden, and the choice is kept', async ({ page }) => {
  await createBlank(page);
  await goTo(page, '針法');
  const menu = await openDisplay(page);
  const letters = menu.getByLabel('線色符號');
  await menu.getByRole('button', { name: '淡化' }).click();
  await letters.check();
  await menu.getByRole('button', { name: '隱藏' }).click();
  await expect(letters).toBeDisabled();
  // Hidden colours only matter to the symbol view.
  await menu.getByRole('button', { name: '格子' }).click();
  await expect(letters).toBeEnabled();
  await menu.getByRole('button', { name: '符號', exact: true }).click();
  await menu.getByRole('button', { name: '只留邊界' }).click();
  await expect(letters).toBeEnabled();
  await expect(letters).toBeChecked();
});

test('a project from a picture starts with the edges of the colours', async ({ page }) => {
  await createProject(page);
  await goTo(page, '針法');
  await expect((await yarns(page)).getByRole('button', { name: '只留邊界' })).toHaveAttribute('aria-pressed', 'true');
});

test('reminds of purls above another colour, only when asked', async ({ page }) => {
  await createBlank(page);
  await page.getByRole('button', { name: '新增線' }).click();
  await page.getByRole('button', { name: '用 線 B 作畫' }).click();
  await click(page, 5, 5);
  await goTo(page, '針法');
  await page.getByRole('button', { name: /上針/ }).first().click();
  await useTool(page, '畫筆');
  await click(page, 5, 4);
  await expect(page.getByText('用到的針法：上針')).toBeVisible();
  await expect(page.getByText(/橘色標出/)).toHaveCount(0);
  await (await openDisplay(page)).getByLabel('提醒針法和換色互相影響').check();
  await expect(page.getByText(/橘色標出 1 處/)).toBeVisible();
  await expect.poll(() => colourful(page)).toBeGreaterThan(20);
  await page.keyboard.press('Escape');
  await openProject(page);
  await expect(page.getByText(/橘色標出 1 處/)).toBeVisible();
});
