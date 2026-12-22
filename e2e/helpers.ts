import { expect, type Page } from '@playwright/test';

/** Draws a test picture in the browser. `script` receives (ctx, width, height). */
export async function drawImage(page: Page, width: number, height: number, script: string, type = 'image/png') {
  const base64 = await page.evaluate(
    ([w, h, code, mime]) => {
      const canvas = document.createElement('canvas');
      canvas.width = w as number;
      canvas.height = h as number;
      new Function('ctx', 'w', 'h', code as string)(canvas.getContext('2d'), w, h);
      return canvas.toDataURL(mime as string, 0.95).split(',')[1];
    },
    [width, height, script, type] as const,
  );
  return Buffer.from(base64, 'base64');
}

/** A black circle covering less than half of a white picture, so white is the background yarn. */
export const CIRCLE = `ctx.fillStyle='#fff';ctx.fillRect(0,0,w,h);ctx.fillStyle='#000';
  ctx.beginPath();ctx.arc(w/2,h/2,w*.38,0,7);ctx.fill();`;

/** Adds an EXIF orientation tag to a JPEG, as phone cameras do. */
export function withOrientation(jpeg: Buffer, orientation: number) {
  const exif = Buffer.from([
    0xff, 0xe1, 0, 34, 0x45, 0x78, 0x69, 0x66, 0, 0, 0x4d, 0x4d, 0, 42, 0, 0, 0, 8,
    0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, orientation, 0, 0, 0, 0, 0, 0,
  ]);
  return Buffer.concat([jpeg.subarray(0, 2), exif, jpeg.subarray(2)]);
}

export async function createProject(page: Page, image?: Buffer, name = '測試作品', sizes: RegExp = /^A /) {
  // Projects are made on a computer; on a phone they only open.
  const small = page.viewportSize()!;
  const phone = small.width < 760;
  if (phone) await page.setViewportSize({ width: 1280, height: 844 });
  await page.goto('/');
  const buffer = image ?? (await drawImage(page, 200, 200, CIRCLE));
  await page.getByRole('button', { name: '新作品' }).click();
  await page.getByLabel('選擇圖片').setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer });
  await page.getByLabel('作品名稱').fill(name);
  await page.getByLabel(sizes).check();
  await page.getByRole('button', { name: '使用這張圖' }).click();
  await expect(page.getByTestId('chart')).toBeVisible();
  if (!phone) return;
  await page.setViewportSize(small);
  await expect(page.getByRole('group', { name: '模式' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: '+1 行' })).toBeVisible();
}

/** Where the chart is, after scrolling its column back up: controls below it may have pushed it out of sight. */
export async function chartBox(page: Page) {
  await page.locator('.stage').evaluate((el) => el.scrollTo(0, 0));
  return (await page.getByTestId('chart').boundingBox())!;
}

/** Switches between 圖片, 上色, 針法, 外形 and 照著織. */
export const goTo = (page: Page, mode: string) =>
  page.getByRole('group', { name: '模式' }).getByRole('button', { name: mode, exact: true }).click();
export const useTool = (page: Page, name: string) =>
  page.getByRole('group', { name: '工具' }).getByRole('button', { name, exact: true }).click();
export const openDisplay = async (page: Page) => {
  const button = page.getByRole('button', { name: /^顯示：/ });
  if ((await button.getAttribute('aria-expanded')) !== 'true') await button.click();
  return page.getByRole('group', { name: '顯示設定' });
};
export const showAs = async (page: Page, name: string) => {
  await (await openDisplay(page)).getByRole('button', { name, exact: true }).click();
  await page.keyboard.press('Escape');
};
const openMenu = async (page: Page, name: RegExp) => {
  const button = page.locator('.top').getByRole('button', { name });
  if ((await button.getAttribute('aria-expanded')) !== 'true') await button.click();
};
/** Opens what belongs to the whole project: name, gauge, sizes, export. */
export const openProject = (page: Page) => openMenu(page, /^整件作品/);
/** Opens the width and height of the fabric. */
export const openFabric = (page: Page) => openMenu(page, /^織片/);
export const closeMenu = (page: Page) => page.keyboard.press('Escape');

/** A blank chart, which opens in the stitch mode. */
export async function createBlank(page: Page, cols = 20, rows = 20, mode = '上色') {
  await page.goto('/#new');
  await page.getByRole('button', { name: '空白織圖' }).click();
  await page.getByLabel('作品名稱').fill('麻花');
  await page.getByLabel('針數', { exact: true }).fill(String(cols));
  await page.getByLabel('行數', { exact: true }).fill(String(rows));
  await page.getByRole('button', { name: '開始畫' }).click();
  await expect(page.getByTestId('chart')).toBeVisible();
  await goTo(page, mode);
}
/** Middle of a stitch on the screen, for a chart of the given size. */
export async function at(page: Page, col: number, row: number, cols = 20, rows = 20) {
  const box = await chartBox(page);
  const [w, h] = [(box.width - 28) / cols, (box.height - 28) / rows];
  return [box.x + (col + 0.5) * w, box.y + (row + 0.5) * h] as const;
}
/** What the knitting view says about a row is what the project really contains. */
export const readRow = async (page: Page, row: number) => {
  await goTo(page, '照著織');
  await page.getByLabel('跳到第幾行').fill(String(row));
  await page.getByLabel('跳到第幾行').press('Enter');
  return (await page.getByTestId('runs').textContent())!.replace(/\s/g, '');
};
