import { expect, test } from '@playwright/test';
import { CIRCLE, createProject, drawImage, withOrientation } from './helpers';

test('imports a cropped picture and opens the new project', async ({ page }) => {
  await page.goto('/');
  const buffer = await drawImage(page, 300, 200, CIRCLE);
  await page.getByRole('button', { name: '新作品' }).click();
  await page.getByLabel('選擇圖片').setInputFiles({ name: 'cat.png', mimeType: 'image/png', buffer });
  await expect(page.getByLabel('裁切寬度')).toHaveValue('300');
  await page.getByLabel('裁切寬度').fill('100');
  await page.getByLabel('裁切寬度').blur();
  await expect(page.getByLabel('作品名稱')).toHaveValue('cat');
  await page.getByRole('button', { name: '使用這張圖' }).click();
  await expect(page.getByTestId('chart')).toBeVisible();
  // 100 × 200 picture: fits 28 cm of height, so 14 cm wide = 28 stitches × 78 rows
  await expect(page.getByRole('combobox', { name: 'cat 的大小' })).toContainText('S（28 × 78）');
});

test('crops by dragging a corner', async ({ page }) => {
  await page.goto('/');
  const buffer = await drawImage(page, 300, 200, CIRCLE);
  await page.getByRole('button', { name: '新作品' }).click();
  await page.getByLabel('選擇圖片').setInputFiles({ name: 'cat.png', mimeType: 'image/png', buffer });
  const box = (await page.getByTestId('crop-area').boundingBox())!;
  await page.mouse.move(box.x + box.width, box.y + box.height);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 4 });
  await page.mouse.up();
  expect(Number(await page.getByLabel('裁切寬度').inputValue())).toBeCloseTo(150, -1);
  expect(Number(await page.getByLabel('裁切高度').inputValue())).toBeCloseTo(100, -1);
});

test('turns phone photos upright', async ({ page }) => {
  await page.goto('/');
  const jpeg = await drawImage(page, 300, 200, CIRCLE, 'image/jpeg');
  await page.getByRole('button', { name: '新作品' }).click();
  await page.getByLabel('選擇圖片').setInputFiles({
    name: 'p.jpg', mimeType: 'image/jpeg', buffer: withOrientation(jpeg, 6),
  });
  await expect(page.getByLabel('裁切寬度')).toHaveValue('200');
  await expect(page.getByLabel('裁切高度')).toHaveValue('300');
});

test('explains which pictures are supported', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: '新作品' }).click();
  await page.getByLabel('選擇圖片').setInputFiles({ name: 'a.txt', mimeType: 'text/plain', buffer: Buffer.from('hi') });
  await expect(page.getByRole('alert')).toHaveText('無法讀取圖片，請使用 JPG、PNG 或 WebP');
});

test('a project is still there after reloading', async ({ page }) => {
  await createProject(page, undefined, '圍巾');
  await page.goto('/');
  await expect(page.getByRole('button', { name: '開啟 圍巾' })).toBeVisible();
});
