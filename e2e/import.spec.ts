import { expect, test, type Page } from '@playwright/test';
import { CIRCLE, createBlank, createProject, drawImage, withOrientation } from './helpers';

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

async function openPicture(page: Page, width = 300, height = 200) {
  await page.goto('/');
  const buffer = await drawImage(page, width, height, CIRCLE);
  await page.getByRole('button', { name: '新作品' }).click();
  await page.getByLabel('選擇圖片').setInputFiles({ name: 'cat.png', mimeType: 'image/png', buffer });
  await expect(page.getByTestId('picture-preview')).toBeVisible();
}
const setField = async (page: Page, label: string, value: number) => {
  await page.getByLabel(label, { exact: true }).fill(String(value));
  await page.getByLabel(label, { exact: true }).press('Enter');
};

test('each side is cropped by itself, and the frame does not move as a whole', async ({ page }) => {
  await openPicture(page);
  await expect(page.getByText('拖曳方框')).toHaveCount(0);
  const box = (await page.getByTestId('crop-area').boundingBox())!;
  const crop = async () => Promise.all(['左邊', '上邊', '寬度', '高度'].map(async (n) => Number(await page.getByLabel(`裁切${n}`).inputValue())));
  const drag = async (x1: number, y1: number, x2: number, y2: number) => {
    await page.mouse.move(box.x + box.width * x1, box.y + box.height * y1);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * x2, box.y + box.height * y2, { steps: 4 });
    await page.mouse.up();
  };
  const near = async (expected: number[]) => (await crop()).forEach((v, i) => expect(Math.abs(v - expected[i]), `${i}`).toBeLessThanOrEqual(3));
  // Sideways movement does nothing to the upper and lower side, and the other way round
  await drag(0, 0.5, 0.1, 0.7);
  await near([30, 0, 270, 200]);
  await drag(1, 0.5, 0.8, 0.3);
  await near([30, 0, 210, 200]);
  await drag(0.4, 0, 0.6, 0.2);
  await near([30, 40, 210, 160]);
  await drag(0.4, 1, 0.3, 0.9);
  await near([30, 40, 210, 140]);
  const before = await crop();
  await drag(0.45, 0.5, 0.6, 0.6);
  expect(await crop()).toEqual(before);
});

test('the preview is as large as the picture beside it, in the proportions of the knitting', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  for (const [w, h] of [[300, 200], [200, 300]]) {
    await openPicture(page, w, h);
    const picture = (await page.getByTestId('crop-area').boundingBox())!;
    const preview = (await page.getByTestId('picture-preview').boundingBox())!;
    expect(preview.x).toBeGreaterThan(picture.x + picture.width);
    expect(Math.abs(preview.y - picture.y)).toBeLessThan(3);
    expect(Math.abs(preview.width - picture.width)).toBeLessThan(8);
    expect(preview.width / preview.height).toBeCloseTo(w / h, 1);
    expect(Math.max(preview.width, preview.height)).toBeGreaterThan(350);
  }
});

test('the width and height of the fabric are set for a new project', async ({ page }) => {
  await openPicture(page, 200, 200);
  await expect(page.getByText('織片 80 針 × 112 行')).toBeVisible();
  await setField(page, '織片寬（尺寸 S）', 20);
  await setField(page, '織片高（尺寸 S）', 50);
  await expect(page.getByText('織片 40 針 × 140 行')).toBeVisible();
  await expect(page.getByLabel('圖案寬度（尺寸 S）')).toHaveValue('12');
  await page.getByLabel('織片寬（尺寸 S）').fill('999');
  await expect(page.getByRole('alert')).toContainText('500 × 800');
  await page.getByLabel('織片寬（尺寸 S）').fill('20');
  await page.getByRole('button', { name: '使用這張圖' }).click();
  await expect(page.getByText('40 針 × 140 行').first()).toBeVisible();
  // The larger sizes keep their relation to the first
  await page.getByRole('button', { name: '尺寸 L', exact: true }).click();
  await expect(page.getByText('60 針 × 210 行').first()).toBeVisible();
});

test('the width and height of the fabric are changed at the right', async ({ page }) => {
  await createProject(page);
  // Also in sight while a block is selected
  await page.getByRole('button', { name: '選取織圖上的 a' }).click();
  await expect(page.getByLabel('織片寬', { exact: true })).toBeInViewport();
  await setField(page, '織片寬', 30);
  await setField(page, '織片高', 60);
  await expect(page.getByText('60 針 × 168 行').first()).toBeVisible();
  await page.getByRole('button', { name: '上一步' }).click();
  await expect(page.getByLabel('織片高', { exact: true })).toHaveValue('40');
  await createBlank(page);
  await setField(page, '織片寬', 30);
  await setField(page, '織片高', 25);
  await expect(page.getByText('30 針 × 25 行').first()).toBeVisible();
});

/** A red ring with nothing around it. */
const CUT_OUT = `ctx.fillStyle='#d02040';ctx.beginPath();ctx.arc(w/2,h/2,w*.4,0,7);ctx.arc(w/2,h/2,w*.2,0,7,true);ctx.fill();`;
const shades = (page: Page, id: string) => page.getByTestId(id).evaluate((el) => {
  const c = el as HTMLCanvasElement;
  const { data } = c.getContext('2d')!.getImageData(0, 0, c.width, c.height);
  const seen = new Set<string>();
  for (let i = 0; i < data.length; i += 4) seen.add(`${data[i]},${data[i + 1]},${data[i + 2]}`);
  return [...seen];
});

test('a picture without its background lies on light fabric instead of vanishing in its own colour', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: '新作品' }).click();
  await expect(page.getByText(/建議用已經去背的圖案/)).toBeVisible();
  await page.getByLabel('選擇圖片').setInputFiles({ name: 'ring.png', mimeType: 'image/png', buffer: await drawImage(page, 200, 200, CUT_OUT) });
  await expect.poll(() => shades(page, 'picture-preview')).toEqual(expect.arrayContaining(['208,32,64', '245,240,230']));
  await page.getByRole('button', { name: '使用這張圖' }).click();
  await expect(page.getByRole('listitem', { name: '圖塊 ring' })).toBeVisible();
  const both = expect.arrayContaining(['208,32,64', '245,240,230']);
  await expect.poll(() => shades(page, 'chart')).toEqual(both);
  // Also when all colours are chosen again
  await page.getByLabel('色數（1–12）').fill('1');
  await page.getByRole('button', { name: '重新自動選色' }).click();
  await expect(page.getByRole('button', { name: '重新自動選色' })).toBeEnabled();
  await expect.poll(() => shades(page, 'chart')).toEqual(both);
});

test('the width of the motif is under the picture, left of the colours and above the name', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await openPicture(page);
  const box = async (label: string) => (await page.getByLabel(label).boundingBox())!;
  const [motif, colours, name] = [await box('圖案寬度（尺寸 S）'), await box('從圖片挑幾種線色'), await box('作品名稱')];
  expect(motif.x + motif.width).toBeLessThanOrEqual(colours.x);
  expect((await box('A 跟著尺寸變大變小')).y).toBeLessThan(motif.y);
  expect(motif.y + motif.height).toBeLessThan(name.y);
});

test('what decides the colours is right under the preview', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await openPicture(page);
  const preview = (await page.getByTestId('picture-preview').boundingBox())!;
  for (const label of ['清除孤立針', '從圖片挑幾種線色']) {
    const box = (await page.getByLabel(label).boundingBox())!;
    expect(box.x, label).toBeGreaterThanOrEqual(preview.x);
    expect(box.y - preview.y - preview.height, label).toBeLessThan(140);
    await expect(page.getByLabel(label)).toBeInViewport();
  }
});
