import { expect, test, type Page } from '@playwright/test';
import { goTo, openProject } from './helpers';

async function createBlank(page: Page, cols = 40, rows = 40) {
  await page.goto('/');
  await page.getByRole('button', { name: '新作品' }).click();
  await page.getByRole('button', { name: '空白織圖' }).click();
  await page.getByLabel('作品名稱').fill('麻花');
  await page.getByLabel('針數', { exact: true }).fill(String(cols));
  await page.getByLabel('行數', { exact: true }).fill(String(rows));
  await page.getByRole('button', { name: '開始畫' }).click();
  await expect(page.getByTestId('chart')).toBeVisible();
}
const setRows = async (page: Page, rows: number) => {
  await openProject(page);
  const field = page.getByRole('group', { name: '尺寸 1', exact: true }).getByLabel('行數');
  await field.fill(String(rows));
  await field.press('Enter');
};
const clickChart = async (page: Page, x: number, y: number) => {
  const box = (await page.getByTestId('chart').boundingBox())!;
  await page.mouse.click(box.x + x, box.y + y);
};

test('a cable survives adding rows and reloading', async ({ page }) => {
  await createBlank(page, 30, 20);
  await expect(page.getByText('織片 30 針 × 20 行')).toBeVisible();
  await goTo(page, '針法');
  await page.getByRole('button', { name: /^2\/2 右上交叉針（2\/2 LC）/ }).click();
  await clickChart(page, 60, 60);
  const used = page.getByText('用到的針法：2/2 右上交叉針');
  await expect(used).toBeVisible();
  await setRows(page, 30);
  await expect(page.getByText('織片 30 針 × 30 行')).toBeVisible();
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  await expect(used).toBeVisible();
  await expect(page.getByText('已儲存')).toBeVisible();
  await page.reload();
  await expect(page.getByText('織片 30 針 × 30 行')).toBeVisible();
  await expect(used).toBeVisible();
});

test('asks before cutting off a drawn row', async ({ page }) => {
  await createBlank(page);
  await page.getByRole('button', { name: '新增線' }).click();
  await page.getByRole('group', { name: '要畫的東西' }).getByRole('button', { name: '用 線 B 作畫' }).click();
  await clickChart(page, 40, 3);
  await expect(page.getByText(/^1 針，約/)).toBeVisible();
  await setRows(page, 30);
  const question = page.getByRole('alertdialog', { name: '會切掉畫過的部分' });
  await question.getByRole('button', { name: '取消' }).click();
  await expect(page.getByText('織片 40 針 × 40 行')).toBeVisible();
  await expect(page.getByRole('group', { name: '尺寸 1', exact: true }).getByLabel('行數')).toHaveValue('40');
  await setRows(page, 30);
  await question.getByRole('button', { name: '切掉' }).click();
  await expect(page.getByText('織片 40 針 × 30 行')).toBeVisible();
  await page.getByRole('button', { name: '還原上一版' }).click();
  await expect(page.getByText(/^1 針，約/)).toBeVisible();
});

test('switching between a picture and a blank chart keeps what was filled in', async ({ page }) => {
  await page.goto('/#new');
  await page.getByRole('button', { name: '空白織圖' }).click();
  await page.getByLabel('作品名稱').fill('麻花');
  await page.getByLabel('針數', { exact: true }).fill('61');
  await page.getByRole('button', { name: '從圖片開始' }).click();
  await expect(page.getByRole('button', { name: '開始畫' })).toHaveCount(0);
  await page.getByRole('button', { name: '空白織圖' }).click();
  await expect(page.getByLabel('作品名稱')).toHaveValue('麻花');
  await expect(page.getByLabel('針數', { exact: true })).toHaveValue('61');
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  test('a blank chart opens ready to draw, and on the knitting view once something is drawn', async ({ page }) => {
    const fits = async () => expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    await page.goto('/#new');
    await page.getByRole('button', { name: '空白織圖' }).tap();
    await fits();
    await page.getByRole('button', { name: '開始畫' }).tap();
    await openProject(page);
    await expect(page.getByLabel('行數', { exact: true })).toBeVisible();
    await fits();
    await goTo(page, '外形');
    await page.getByRole('button', { name: '去掉針' }).tap();
    const box = (await page.getByTestId('chart').boundingBox())!;
    await page.touchscreen.tap(box.x + 20, box.y + 20);
    await expect(page.getByText('已儲存')).toBeVisible();
    await page.reload();
    await expect(page.getByRole('heading', { name: '第 1 行／共 40 行' })).toBeVisible();
    await fits();
  });
});
