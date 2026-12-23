import { expect, test, type Page } from '@playwright/test';
import { at, CIRCLE, closeMenu, createBlank, createProject, drawImage, goTo, openFabric, openProject, readRow, useTool } from './helpers';

const RED = `ctx.fillStyle='#c00';ctx.fillRect(0,0,w,h);`;
const list = (page: Page) => page.getByRole('region', { name: '圖塊清單' });
const actions = (page: Page) => page.getByRole('group', { name: '圖塊操作' });
const act = (page: Page, name: string) => actions(page).getByRole('button', { name, exact: true }).click();
const chosen = (page: Page) => page.getByRole('region', { name: '選到的圖塊' });
const question = (page: Page, name: string) => page.getByRole('alertdialog', { name });
const click = async (page: Page, col: number, row: number, cols = 20, rows = 20) => page.mouse.click(...await at(page, col, row, cols, rows));
async function drag(page: Page, from: [number, number], to: [number, number]) {
  await page.mouse.move(...await at(page, ...from));
  await page.mouse.down();
  await page.mouse.move(...await at(page, ...to), { steps: 4 });
  await page.mouse.up();
}
async function setField(page: Page, label: string, value: number) {
  const field = page.getByLabel(label, { exact: true });
  await field.fill(String(value));
  await field.press('Enter');
}
async function addPicture(page: Page, name: string, script: string) {
  const buffer = await drawImage(page, 60, 60, script);
  await page.getByRole('button', { name: '匯入圖片' }).click();
  await page.getByLabel('選擇圖片').setInputFiles({ name: `${name}.png`, mimeType: 'image/png', buffer });
  await page.getByRole('button', { name: '使用這張圖' }).click();
}
/** On a 20 x 20 chart: a block of 3 x 2, made of two stitches above each other at its left edge, in 線 B. */
async function withBlock(page: Page) {
  await createBlank(page);
  await page.getByRole('button', { name: '新增線' }).click();
  await page.getByRole('button', { name: '用 線 B 作畫' }).click();
  await click(page, 2, 3);
  await click(page, 2, 4);
  await goTo(page, '圖片');
  await useTool(page, '框選');
  await drag(page, [4, 4], [2, 3]);
  await page.getByRole('button', { name: '另存成圖塊' }).click();
  await expect(page.getByText('已存成「圖塊 1」')).toBeVisible();
}

test('a framed part is placed, copied, mirrored, and edited in both places at once', async ({ page }) => {
  await withBlock(page);
  await list(page).getByRole('button', { name: '放上 圖塊 1' }).click();
  await setField(page, '距右', 0);
  await setField(page, '距下', 0);
  await act(page, '複製');
  await setField(page, '距右', 10);
  await setField(page, '距下', 0);
  await act(page, '左右鏡像');
  // Row 2 is read from the left: the copy ends at column 9, the first starts at 17
  expect(await readRow(page, 2)).toBe('線A9、線B1、線A7、線B1、線A2');
  await goTo(page, '圖片');
  await list(page).getByRole('button', { name: '選取織圖上的 圖塊 1' }).click();
  await act(page, '編輯圖塊');
  await expect(page.getByText('圖塊 1 自訂（3 × 2），會影響 2 個')).toBeVisible();
  await page.getByRole('button', { name: '用 線 B 作畫' }).click();
  await click(page, 1, 0, 3, 2);
  await page.getByRole('button', { name: '完成' }).click();
  expect(await readRow(page, 2)).toBe('線A8、線B2、線A7、線B2、線A1');
  // The part it was framed from is still there, too
  expect(await readRow(page, 17)).toBe('線A17、線B1、線A2');
});

test('dragging moves a block; four turns and undo bring it back', async ({ page }) => {
  await withBlock(page);
  await list(page).getByRole('button', { name: '放上 圖塊 1' }).click();
  await expect(page.getByRole('button', { name: '選圖塊' })).toHaveAttribute('aria-pressed', 'true');
  // It lies in the middle: columns 8 to 10, rows 9 and 10
  await expect(page.getByLabel('距右')).toHaveValue('9');
  await drag(page, [8, 9], [5, 13]);
  await expect(page.getByLabel('距右')).toHaveValue('12');
  await expect(page.getByLabel('距下')).toHaveValue('5');
  for (let i = 0; i < 4; i++) await act(page, '轉 90°');
  await expect(page.getByLabel('距右')).toHaveValue('12');
  await expect(page.getByLabel('距下')).toHaveValue('5');
  await expect(chosen(page)).toContainText('織片上 3 針 × 2 行');
  for (let i = 0; i < 5; i++) await page.getByRole('button', { name: '上一步' }).click();
  await expect(page.getByLabel('距右')).toHaveValue('9');
  await act(page, '移除');
  await expect(actions(page)).toHaveCount(0);
  await expect(page.getByRole('listitem', { name: '圖塊 圖塊 1' })).toBeVisible();
});

test('a click on a see-through cell reaches what lies below', async ({ page }) => {
  await withBlock(page);
  await list(page).getByRole('button', { name: '放上 圖塊 1' }).click();
  await act(page, '複製');
  // Exactly over each other, except one stitch to the right
  await setField(page, '距右', 8);
  await setField(page, '距下', 9);
  await click(page, 8, 9);
  await expect(page.getByLabel('距右')).toHaveValue('9');
  await click(page, 9, 9);
  await expect(page.getByLabel('距右')).toHaveValue('8');
  await click(page, 10, 9);
  await expect(actions(page)).toHaveCount(0);
});

test('a block left outside a smaller fabric can be found again', async ({ page }) => {
  await withBlock(page);
  await list(page).getByRole('button', { name: '放上 圖塊 1' }).click();
  await setField(page, '距右', 15);
  await openProject(page);
  await setField(page, '針數', 10);
  await page.getByRole('button', { name: '切掉' }).click();
  await expect(page.getByText(/有圖塊超出織片/)).toBeVisible();
  await closeMenu(page);
  await page.getByRole('button', { name: '移動畫面' }).click();
  await useTool(page, '選圖塊');
  await click(page, 1, 1, 10, 20);
  await expect(actions(page)).toHaveCount(0);
  await list(page).getByRole('button', { name: '選取織圖上的 圖塊 1' }).click();
  await chosen(page).getByRole('button', { name: '水平置中' }).click();
  await expect(page.getByText(/有圖塊超出織片/)).toHaveCount(0);
  await expect(page.getByLabel('距右')).toHaveValue('4');
});

test('the fabric can be resized while a block is edited, which goes on', async ({ page }) => {
  await withBlock(page);
  await list(page).getByRole('button', { name: '放上 圖塊 1' }).click();
  await act(page, '編輯圖塊');
  await openFabric(page);
  await setField(page, '織片寬', 26);
  await closeMenu(page);
  await expect(page.getByText('織片 26 針 × 20 行')).toBeVisible();
  await expect(page.getByText('圖塊 3 針 × 2 行')).toBeVisible();
  await expect(page.getByText(/^正在編輯/)).toBeVisible();
  await page.getByRole('button', { name: '完成' }).click();
  await expect(page.getByText('織片 26 針 × 20 行')).toBeVisible();
});

test('editing ends when the block is undone or the mode changes', async ({ page }) => {
  await withBlock(page);
  await list(page).getByRole('button', { name: '放上 圖塊 1' }).click();
  await act(page, '編輯圖塊');
  await expect(page.getByText('圖塊 3 針 × 2 行')).toBeVisible();
  await page.keyboard.press('Control+z');
  await page.keyboard.press('Control+z');
  await expect(page.getByText('織片 20 針 × 20 行')).toBeVisible();
  await expect(page.getByText(/^正在編輯/)).toHaveCount(0);
  await page.getByRole('button', { name: '下一步' }).click();
  await page.getByRole('button', { name: '下一步' }).click();
  await click(page, 8, 9);
  await act(page, '編輯圖塊');
  await goTo(page, '上色');
  await expect(page.getByText('織片 20 針 × 20 行')).toBeVisible();
  await goTo(page, '圖片');
  await expect(page.getByText(/^正在編輯/)).toHaveCount(0);
});

test('making a hole in one block, and an independent copy that stays whole', async ({ page }) => {
  await withBlock(page);
  await list(page).getByRole('button', { name: '放上 圖塊 1' }).click();
  await setField(page, '距下', 0);
  await expect(actions(page).getByRole('button', { name: '變成獨立圖塊' })).toBeDisabled();
  await act(page, '複製');
  await setField(page, '距下', 0);
  await setField(page, '距右', 0);
  await act(page, '變成獨立圖塊');
  await expect(chosen(page).getByRole('heading', { name: '選到的：圖塊 2' })).toBeVisible();
  await act(page, '編輯圖塊');
  await page.getByRole('button', { name: '透明', exact: true }).click();
  await click(page, 0, 0, 3, 2);
  await page.getByRole('button', { name: '完成' }).click();
  expect(await readRow(page, 2)).toBe('線A8、線B1、線A11');
});

test('plain background is not worth a block', async ({ page }) => {
  await createBlank(page);
  await goTo(page, '圖片');
  await useTool(page, '框選');
  await drag(page, [1, 1], [5, 5]);
  await page.getByRole('button', { name: '另存成圖塊' }).click();
  await expect(page.getByText('勾選的部分在這個範圍裡沒有東西可以存。底色不算。')).toBeVisible();
});

test('touch-ups stay when the block moves away, and can be wiped off', async ({ page }) => {
  await withBlock(page);
  await goTo(page, '上色');
  await page.getByRole('button', { name: '擦掉', exact: true }).click();
  await click(page, 2, 3);
  await goTo(page, '圖片');
  await list(page).getByRole('button', { name: '放上 圖塊 1' }).click();
  await setField(page, '距右', 15);
  await setField(page, '距下', 15);
  await goTo(page, '上色');
  // The block lies exactly where its first stitch was wiped off
  await expect(page.getByText(/^2 針，約/)).toBeVisible();
  await page.getByRole('button', { name: '用 線 A 作畫' }).click();
  await click(page, 2, 3);
  await expect(page.getByText(/^1 針，約/)).toBeVisible();
  await goTo(page, '圖片');
  await list(page).getByRole('button', { name: '選取織圖上的 圖塊 1' }).click();
  await setField(page, '距右', 0);
  // Two of the block and one that was painted by hand
  await goTo(page, '上色');
  await expect(page.getByText(/^3 針，約/)).toBeVisible();
});

test('the same picture again needs no further yarns', async ({ page }) => {
  await createProject(page);
  await goTo(page, '上色');
  const yarns = await page.getByRole('group', { name: /^線 / }).count();
  await goTo(page, '圖片');
  await expect(page.getByRole('button', { name: '重新自動選色' })).toBeVisible();
  const buffer = await drawImage(page, 200, 200, CIRCLE);
  await page.getByRole('button', { name: '匯入圖片' }).click();
  await page.getByLabel('選擇圖片').setInputFiles({ name: '花.png', mimeType: 'image/png', buffer });
  await page.getByRole('button', { name: '使用這張圖' }).click();
  await expect(page.getByRole('listitem', { name: '圖塊 花' })).toBeVisible();
  await expect(chosen(page).getByRole('heading', { name: '選到的：花' })).toBeVisible();
  await expect(page.getByRole('button', { name: '重新自動選色' })).toHaveCount(0);
  await goTo(page, '上色');
  await expect(page.getByRole('group', { name: /^線 / })).toHaveCount(yarns);
  // Only on the size that was open
  await page.getByRole('button', { name: '尺寸 M', exact: true }).click();
  await goTo(page, '圖片');
  await expect(list(page).getByRole('button', { name: '選取織圖上的 花' })).toBeDisabled();
});

test('converting an edited block again asks first; other sizes stay', async ({ page }) => {
  await createProject(page);
  await useTool(page, '選圖塊');
  await list(page).getByRole('button', { name: '選取織圖上的 a' }).click();
  await expect(chosen(page)).toContainText('S，織片上 48 針 × 67 行');
  await setField(page, '寬度', 40);
  await page.getByRole('button', { name: '重新轉換這個大小' }).click();
  await expect(chosen(page)).toContainText('織片上 40 針 × 56 行');
  await act(page, '編輯圖塊');
  await page.getByRole('button', { name: '用 線 B 作畫' }).click();
  await click(page, 1, 1, 40, 56);
  await page.getByRole('button', { name: '完成' }).click();
  await list(page).getByRole('button', { name: '選取織圖上的 a' }).click();
  await page.getByRole('button', { name: '重新轉換這個大小' }).click();
  await question(page, '手動修改會被蓋掉').getByRole('button', { name: '重新轉換' }).click();
  await expect(question(page, '手動修改會被蓋掉')).toHaveCount(0);
  await expect(page.getByRole('combobox', { name: 'a 的大小' }).getByRole('option')).toHaveText(['S（40 × 56）', 'M（60 × 84）', 'L（72 × 101）']);
  await setField(page, '寬度', 20);
  await page.getByRole('button', { name: '另外轉成自訂大小' }).click();
  await expect(page.getByRole('combobox', { name: 'a 的大小' }).getByRole('option')).toHaveCount(4);
});

test('the layout of one size is copied to the others after asking', async ({ page }) => {
  await createProject(page);
  await list(page).getByRole('button', { name: '選取織圖上的 a' }).click();
  await setField(page, '距右', 0);
  await act(page, '左右鏡像');
  await page.getByRole('button', { name: '套用排法到其他尺寸' }).click();
  await question(page, '其他尺寸的圖塊會被取代').getByRole('button', { name: '套用' }).click();
  await page.getByRole('button', { name: '尺寸 L', exact: true }).click();
  await list(page).getByRole('button', { name: '選取織圖上的 a' }).click();
  await expect(chosen(page)).toContainText('L，織片上 72 針 × 101 行');
  await expect(page.getByLabel('距右')).toHaveValue('0');
});

test('deleting a placed block asks first', async ({ page }) => {
  await createProject(page);
  await list(page).getByRole('button', { name: '刪除圖塊 a' }).click();
  await question(page, '圖塊還放在織片上').getByRole('button', { name: '取消' }).click();
  await expect(page.getByRole('listitem', { name: '圖塊 a' })).toBeVisible();
  await list(page).getByRole('button', { name: '刪除圖塊 a' }).click();
  await question(page, '圖塊還放在織片上').getByRole('button', { name: '刪除圖塊' }).click();
  await expect(page.getByText(/還沒有圖塊/)).toBeVisible();
});

test('a blank chart takes a picture along with some yarns', async ({ page }) => {
  await createBlank(page, 40, 40, '圖片');
  await addPicture(page, '花', RED);
  await expect(chosen(page).getByRole('heading', { name: '選到的：花' })).toBeVisible();
  await goTo(page, '上色');
  await expect(page.getByRole('button', { name: '用 線 A 作畫' })).toBeVisible();
  await expect(page.getByRole('button', { name: '用 線 B 作畫' })).toBeVisible();
});

/** Red and blue on white: nothing in it looks like the black circle of the first picture. */
const FLOWER = `ctx.fillStyle='#fff';ctx.fillRect(0,0,w,h);ctx.fillStyle='#d02040';ctx.fillRect(10,5,20,50);ctx.fillStyle='#2050d0';ctx.fillRect(30,10,20,40);`;
/** Colours on the chart, as r,g,b. */
const shades = (page: Page) => page.getByTestId('chart').evaluate((el) => {
  const c = el as HTMLCanvasElement;
  const { data } = c.getContext('2d')!.getImageData(0, 0, c.width, c.height);
  const seen = new Set<string>();
  for (let i = 0; i < data.length; i += 4) seen.add(`${data[i]},${data[i + 1]},${data[i + 2]}`);
  return [...seen];
});
async function openImport(page: Page, name: string, script: string) {
  const buffer = await drawImage(page, 60, 60, script);
  await page.getByRole('button', { name: '匯入圖片' }).click();
  await page.getByLabel('選擇圖片').setInputFiles({ name: `${name}.png`, mimeType: 'image/png', buffer });
  await expect(page.getByTestId('picture-preview')).toBeVisible();
}
const use = (page: Page, n: number) => page.getByLabel(`第 ${n} 種顏色用的線`);

test('a second picture keeps its own colours and shares the yarns that are the same', async ({ page }) => {
  await createProject(page);
  await openImport(page, '花', FLOWER);
  await setField(page, '從圖片挑幾種線色', 3);
  await expect(use(page, 1).locator('option:checked')).toHaveText('線 A（底色，透明）');
  await expect(use(page, 2).locator('option:checked')).toHaveText('新增一條線');
  await expect(use(page, 3).locator('option:checked')).toHaveText('新增一條線');
  await page.getByRole('button', { name: '使用這張圖' }).click();
  await expect(chosen(page).getByRole('heading', { name: '選到的：花' })).toBeVisible();
  await expect.poll(() => shades(page)).toEqual(expect.arrayContaining(['208,32,64', '32,80,208', '0,0,0']));
  await goTo(page, '上色');
  await expect(page.getByRole('group', { name: /^線 / })).toHaveCount(4);
  await page.getByRole('button', { name: '上一步' }).click();
  await expect(page.getByRole('group', { name: /^線 / })).toHaveCount(2);
});

test('a colour can be left out or given another yarn, on import and later', async ({ page }) => {
  await createProject(page);
  await openImport(page, '花', FLOWER);
  await setField(page, '從圖片挑幾種線色', 3);
  await use(page, 2).selectOption({ label: '不要（透明）' });
  await use(page, 3).selectOption({ label: '線 B' });
  await page.getByRole('button', { name: '使用這張圖' }).click();
  await expect(chosen(page).getByRole('heading', { name: '選到的：花' })).toBeVisible();
  expect(await shades(page)).not.toContain('208,32,64');
  // Remembered, and changed afterwards
  await expect(use(page, 2).locator('option:checked')).toHaveText('不要（透明）');
  await expect(use(page, 3).locator('option:checked')).toHaveText('線 B');
  await use(page, 2).selectOption({ label: '新增一條線' });
  await page.getByRole('button', { name: '重新轉換這個大小' }).click();
  await expect.poll(() => shades(page)).toContain('208,32,64');
  await expect(use(page, 2).locator('option:checked')).toHaveText('線 C');
  // Once more adds no second yarn of the same colour
  await page.getByRole('button', { name: '重新轉換這個大小' }).click();
  await expect(page.getByRole('button', { name: '重新轉換這個大小' })).toBeEnabled();
  await goTo(page, '上色');
  await expect(page.getByRole('group', { name: /^線 / })).toHaveCount(3);
});

test('says why a picture without any colour of its own cannot be seen', async ({ page }) => {
  await createBlank(page, 40, 40, '圖片');
  await openImport(page, '花', RED);
  await use(page, 1).selectOption({ label: '不要（透明）' });
  await page.getByRole('button', { name: '使用這張圖' }).click();
  await expect(page.getByText(/這個圖塊的顏色全是底色或透明，所以看不到/)).toBeVisible();
});

/** Every picture takes this long to read from now on. */
const slowPictures = (page: Page) => page.evaluate(() => {
  const real = window.createImageBitmap.bind(window);
  window.createImageBitmap = (async (...args: Parameters<typeof real>) => {
    await new Promise((r) => setTimeout(r, 1000));
    return real(...args);
  }) as typeof window.createImageBitmap;
});

test('dragging over bare fabric keeps what can be redone', async ({ page }) => {
  await withBlock(page);
  await list(page).getByRole('button', { name: '放上 圖塊 1' }).click();
  await setField(page, '距右', 0);
  await page.getByRole('button', { name: '上一步' }).click();
  await drag(page, [15, 15], [17, 17]);
  await page.getByRole('button', { name: '下一步' }).click();
  await list(page).getByRole('button', { name: '選取織圖上的 圖塊 1' }).click();
  await expect(page.getByLabel('距右')).toHaveValue('0');
});

test('a covered block picked from the list is the one that moves', async ({ page }) => {
  await withBlock(page);
  await list(page).getByRole('button', { name: '放上 圖塊 1' }).click();
  await act(page, '複製');
  await setField(page, '距右', 9);
  await setField(page, '距下', 9);
  await expect(actions(page).getByRole('button', { name: '上移一層' })).toBeDisabled();
  await list(page).getByRole('button', { name: '選取織圖上的 圖塊 1' }).click();
  await expect(actions(page).getByRole('button', { name: '下移一層' })).toBeDisabled();
  await drag(page, [8, 9], [5, 9]);
  await expect(page.getByLabel('距右')).toHaveValue('12');
  await expect(actions(page).getByRole('button', { name: '下移一層' })).toBeDisabled();
});

test('a click still picks the upper one of two blocks', async ({ page }) => {
  await withBlock(page);
  await list(page).getByRole('button', { name: '放上 圖塊 1' }).click();
  await act(page, '複製');
  await setField(page, '距右', 9);
  await setField(page, '距下', 9);
  await list(page).getByRole('button', { name: '選取織圖上的 圖塊 1' }).click();
  await click(page, 8, 9);
  await expect(actions(page).getByRole('button', { name: '上移一層' })).toBeDisabled();
});

test('choosing yarns again is dropped when something was painted meanwhile', async ({ page }) => {
  await createProject(page);
  await slowPictures(page);
  await page.getByLabel('色數（1–12）').fill('1');
  await page.getByRole('button', { name: '重新自動選色' }).click();
  await goTo(page, '上色');
  await page.getByRole('button', { name: '用 線 B 作畫' }).click();
  await click(page, 1, 1, 80, 112);
  await page.waitForTimeout(1500);
  await expect(page.getByRole('button', { name: '用 線 B 作畫' })).toBeVisible();
  await expect(page.getByTestId('chart')).toBeVisible();
});

test('a picture that finishes after leaving for the knitting view changes nothing', async ({ page }) => {
  await createProject(page);
  await slowPictures(page);
  await list(page).getByRole('button', { name: '選取織圖上的 a' }).click();
  await setField(page, '寬度', 20);
  await page.getByRole('button', { name: '重新轉換這個大小' }).click();
  await expect(page.getByRole('button', { name: '重新轉換這個大小' })).toBeDisabled();
  await goTo(page, '照著織');
  await page.waitForTimeout(1500);
  await goTo(page, '圖片');
  await expect(page.getByRole('combobox', { name: 'a 的大小' }).getByRole('option').first()).toHaveText('S（48 × 67）');
});

test('an import can be cancelled while the picture is being read', async ({ page }) => {
  await createProject(page);
  const buffer = await drawImage(page, 60, 60, CIRCLE);
  await page.getByRole('button', { name: '匯入圖片' }).click();
  await page.getByLabel('選擇圖片').setInputFiles({ name: '花.png', mimeType: 'image/png', buffer });
  await expect(page.getByLabel('裁切寬度')).toBeVisible();
  await slowPictures(page);
  await page.getByRole('button', { name: '使用這張圖' }).click();
  await page.getByRole('button', { name: '取消' }).click();
  await page.waitForTimeout(1500);
  await expect(page.getByRole('listitem', { name: '圖塊 花' })).toHaveCount(0);
});

/** A project file as the last release wrote it. */
async function oldFile(page: Page) {
  const picture = await drawImage(page, 100, 100, CIRCLE);
  const yarn = (id: string, color: number[]) => ({ id, name: id, color, matchColor: color, symbol: '', ballLengthM: null, ballsOwned: null });
  return {
    formatVersion: 1, id: 'old', name: '舊作品', updatedAt: '2026-12-01T00:00:00.000Z', previousDesign: null, previousProgress: {}, progress: {},
    design: {
      source: 'image', imageDataUrl: `data:image/png;base64,${picture.toString('base64')}`, imageAspect: 1,
      gauge: { stitchesPer10cm: 20, rowsPer10cm: 28 }, sizes: [{ id: 's', name: 'S', widthCm: 40, heightCm: 40 }],
      mode: 'scale', motif: { baseSizeId: 's', widthCm: 24, topCm: 8, offsetXCm: 0 },
      yarns: [yarn('白', [255, 255, 255]), yarn('黑', [0, 0, 0])], backgroundIndex: 0, removeIsolated: false,
      technique: 'stranded', maxFloatCm: 2.5, stitchLengthCm: null, construction: 'flat',
      edits: { s: { motifCols: 48, motifRows: 67, rows: { '-5': { 0: 1 }, 30: { 24: 0 } } } },
      shapes: {}, stitches: {}, symbolSet: 'us', outline: 'off', highlights: {}, blank: 'knit',
      symbolStyle: { paper: null, ink: null, glow: [255, 221, 87] },
    },
  };
}
const storedFormat = (page: Page) => page.evaluate(() => new Promise((resolve) => {
  const open = indexedDB.open('handy-threads');
  open.onsuccess = () => {
    const get = open.result.transaction('projects').objectStore('projects').get('old');
    get.onsuccess = () => resolve(get.result.formatVersion);
  };
}));

test('an old project opens as a block, and is stored anew only once something changes', async ({ page }) => {
  await page.goto('/');
  const buffer = Buffer.from(JSON.stringify(await oldFile(page)));
  await page.getByLabel('匯入作品檔').setInputFiles({ name: 'old.json', mimeType: 'application/json', buffer });
  await page.getByRole('button', { name: '開啟 舊作品' }).click();
  await expect(page.getByRole('listitem', { name: '圖塊 圖案' })).toBeVisible();
  await page.waitForTimeout(800);
  expect(await storedFormat(page)).toBe(1);
  await goTo(page, '上色');
  await page.getByRole('button', { name: '嵌花' }).click();
  await expect(page.getByText('已儲存')).toBeVisible();
  await expect.poll(() => storedFormat(page)).toBe(2);
  await page.reload();
  await expect(page.getByTestId('chart')).toBeVisible();
});

test('an old project opens without its earlier version when only that picture is broken', async ({ page }) => {
  await page.goto('/');
  const file = await oldFile(page);
  const broken = { ...file, previousDesign: { ...file.design, imageDataUrl: 'data:image/png;base64,AAAA' }, previousProgress: { s: 2 } };
  await page.getByLabel('匯入作品檔').setInputFiles({ name: 'old.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(broken)) });
  await page.getByRole('button', { name: '開啟 舊作品' }).click();
  await expect(page.getByRole('alert')).toContainText('上一版的圖片無法讀取');
  await page.getByRole('button', { name: '不要上一版，直接打開' }).click();
  await expect(page.getByRole('listitem', { name: '圖塊 圖案' })).toBeVisible();
  await page.waitForTimeout(800);
  expect(await storedFormat(page)).toBe(1);
  await openProject(page);
  await expect(page.getByRole('button', { name: '從頭開始' })).toBeVisible();
  await expect(page.getByRole('button', { name: '還原上一版' })).toHaveCount(0);
});

test('a size made by hand is offered at once, and can be deleted by itself', async ({ page }) => {
  await createProject(page);
  await list(page).getByRole('button', { name: '選取織圖上的 a' }).click();
  await setField(page, '寬度', 20);
  await page.getByRole('button', { name: '另外轉成自訂大小' }).click();
  await expect(page.getByText('已加上「a」的自訂大小（20 × 28）')).toBeVisible();
  const sizes = page.getByRole('combobox', { name: 'a 的大小' });
  await expect(sizes.locator('option:checked')).toHaveText('自訂（20 × 28）');
  const remove = list(page).getByRole('button', { name: '只刪除 a 的 自訂（20 × 28）' });
  // Not on the fabric yet, so there is nothing to ask
  await remove.click();
  await expect(sizes.getByRole('option')).toHaveCount(3);
  await page.getByRole('button', { name: '上一步' }).click();
  await list(page).getByRole('button', { name: '放上 a' }).click();
  await expect(chosen(page)).toContainText('自訂，織片上 20 針');
  await remove.click();
  await question(page, '這個大小還放在織片上').getByRole('button', { name: '刪除這個大小' }).click();
  await expect(sizes.getByRole('option')).toHaveCount(3);
  await expect(chosen(page)).toHaveCount(0);
  await expect(list(page).getByRole('button', { name: '選取織圖上的 a' })).toBeEnabled();
});

test('the choice to remove single stitches is there again', async ({ page }) => {
  await createBlank(page, 40, 40, '圖片');
  await openImport(page, '花', FLOWER);
  await page.getByLabel('清除孤立針').check();
  await page.getByRole('button', { name: '使用這張圖' }).click();
  await expect(chosen(page).getByLabel('清除孤立針')).toBeChecked();
});

test('one yarn is merged into another, also the background', async ({ page }) => {
  await withBlock(page);
  await goTo(page, '上色');
  await page.getByRole('button', { name: '新增線' }).click();
  await page.getByRole('button', { name: '用 線 C 作畫' }).click();
  await click(page, 9, 9);
  await page.getByLabel('把 線 C 合併到').selectOption('線 B');
  await expect(page.getByText('已把「線 C」的格子全部改成「線 B」')).toBeVisible();
  await expect(page.getByRole('group', { name: /^線 / })).toHaveCount(2);
  await expect(page.getByRole('group', { name: '線 線 B' })).toContainText('3 針，約');
  // The brush goes on with the yarn that took over
  await expect(page.getByRole('button', { name: '用 線 B 作畫' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByLabel('把 線 A 合併到').selectOption('線 B');
  await expect(page.getByText('400 針，約')).toBeVisible();
  await expect(page.getByLabel('把 線 B 合併到')).toHaveCount(0);
  await page.getByRole('button', { name: '上一步' }).click();
  await page.getByRole('button', { name: '上一步' }).click();
  await expect(page.getByRole('group', { name: /^線 / })).toHaveCount(3);
});
