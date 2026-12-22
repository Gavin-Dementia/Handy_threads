import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { CIRCLE, createProject, drawImage, goTo, openProject } from './helpers';

test('a project made on a computer opens on a phone unchanged', async ({ page, browser }) => {
  await createProject(page, undefined, '圍巾');
  await goTo(page, '上色');
  await page.getByRole('button', { name: '畫筆' }).click();
  await page.getByRole('button', { name: '用 線 B 作畫' }).click();
  const box = (await page.getByTestId('chart').boundingBox())!;
  await page.mouse.click(box.x + 20, box.y + 20);
  const sizes = ['S', 'M', 'L'];
  const counts = async (p: typeof page) => {
    const all: string[][] = [];
    for (const s of sizes) {
      await p.getByRole('button', { name: `尺寸 ${s}`, exact: true }).click();
      await expect(p.getByRole('heading', { name: `線色與用量（尺寸 ${s}）` })).toBeVisible();
      all.push(await p.getByText(/^[\d,]+ 針，約/).allTextContents());
    }
    return all;
  };
  const original = await counts(page);
  await page.getByRole('button', { name: '照著織' }).click();
  await page.getByRole('button', { name: '尺寸 S', exact: true }).click();
  for (let i = 0; i < 5; i++) await page.getByRole('button', { name: '+1 行' }).click();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: '匯出作品檔' }).click(),
  ]);
  expect(download.suggestedFilename()).toBe('圍巾.json');
  const buffer = readFileSync(await download.path());

  const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const other = await phone.newPage();
  await other.goto('/');
  await other.getByLabel('匯入作品檔').setInputFiles({ name: '圍巾.json', mimeType: 'application/json', buffer });
  await other.getByRole('button', { name: '開啟 圍巾' }).click();
  await expect(other.getByRole('heading', { name: /第 6 行/ })).toBeVisible();
  // The same browser with a large window shows the colours
  await other.setViewportSize({ width: 1280, height: 844 });
  await goTo(other, '上色');
  expect(await counts(other)).toEqual(original);
  await phone.close();
});

test('exports the chart as a PNG', async ({ page }) => {
  await createProject(page, undefined, '圍巾');
  await openProject(page);
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: '匯出 PNG' }).click(),
  ]);
  expect(download.suggestedFilename()).toBe('圍巾-S.png');
  const base64 = readFileSync(await download.path()).toString('base64');
  const size = await page.evaluate(async (b) => {
    const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${b}`)).blob());
    return [bitmap.width, bitmap.height];
  }, base64);
  expect(size).toEqual([80 * 24 + 28, 1920 + 28]);
});

test('prints the chart with its yarn key and without buttons', async ({ page }) => {
  await createProject(page, undefined, '圍巾');
  await openProject(page);
  await page.evaluate(() => { window.print = () => { document.title = 'printed'; }; });
  await page.getByRole('button', { name: '列印' }).click();
  await expect(page).toHaveTitle('printed');
  await page.emulateMedia({ media: 'print' });
  const view = page.getByTestId('print-view');
  await expect(view).toBeVisible();
  await expect(view).toContainText('80 針 × 112 行');
  await expect(view.getByText('線 A', { exact: true })).toBeVisible();
  await expect(view.getByRole('img')).toBeVisible();
  await expect(page.getByRole('button', { name: '上一步' })).toBeHidden();
});

test('the backup of a very tall picture can be imported again', async ({ page }) => {
  await page.goto('/');
  await createProject(page, await drawImage(page, 100, 1500, CIRCLE), '長圖');
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: '匯出作品檔' }).click(),
  ]);
  const buffer = readFileSync(await download.path());
  await page.goto('/');
  await page.getByLabel('匯入作品檔').setInputFiles({ name: 'a.json', mimeType: 'application/json', buffer });
  await expect(page.getByRole('button', { name: '另存' })).toBeVisible();
});
