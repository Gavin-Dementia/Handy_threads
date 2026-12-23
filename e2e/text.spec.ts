import { expect, test, type Page } from '@playwright/test';
import { at, createBlank, createProject, goTo, readRow, useTool } from './helpers';

const click = async (page: Page, col: number, row: number, cols = 20, rows = 20) => page.mouse.click(...await at(page, col, row, cols, rows));
async function drag(page: Page, from: [number, number], to: [number, number]) {
  await page.mouse.move(...await at(page, ...from));
  await page.mouse.down();
  await page.mouse.move(...await at(page, ...to), { steps: 4 });
  await page.mouse.up();
}
const blockActions = (page: Page) => page.getByRole('group', { name: '圖塊操作' });
const own = (page: Page) => page.getByLabel('織法文字', { exact: true });
const pasted = (page: Page) => page.getByLabel('貼上織法文字');

test('a framed cable takes its stitches along and is mirrored as knitting', async ({ page }) => {
  await createBlank(page, 20, 20, '針法');
  await page.getByRole('button', { name: /^2\/2 右上交叉針（2\/2 LC）/ }).click();
  await click(page, 2, 19);
  await goTo(page, '外形');
  await useTool(page, '畫筆');
  await click(page, 1, 18);
  await goTo(page, '圖片');
  await useTool(page, '框選');
  await drag(page, [1, 18], [6, 19]);
  await page.getByRole('group', { name: '框選的範圍' }).getByLabel('外形').uncheck();
  await page.getByRole('button', { name: '另存成圖塊' }).click();
  await page.getByRole('button', { name: '放上 圖塊 1' }).click();
  await expect(blockActions(page).getByRole('button', { name: '轉 90°' })).toBeDisabled();
  await expect(blockActions(page).getByRole('button', { name: '上下鏡像' })).toBeDisabled();
  await page.getByLabel('距下').fill('4');
  await page.getByLabel('距下').press('Enter');
  await blockActions(page).getByRole('button', { name: '左右鏡像' }).click();
  expect(await readRow(page, 5)).toContain('2/2左上交叉針1');
  expect(await readRow(page, 1)).toContain('2/2右上交叉針1');
  // Every stitch is there: the shape was not wanted
  expect(await readRow(page, 6)).toBe('線A20');
});

test('stitches and shape of a block can be edited, and show on the fabric', async ({ page }) => {
  await createProject(page);
  await useTool(page, '選圖塊');
  await page.getByRole('button', { name: /^選取織圖上的/ }).click();
  await blockActions(page).getByRole('button', { name: '編輯圖塊' }).click();
  const parts = page.getByRole('group', { name: '要改的部分' });
  await parts.getByRole('button', { name: '針法' }).click();
  await expect(page.getByRole('group', { name: '工具' }).getByRole('button', { name: '取色' })).toHaveCount(0);
  await page.getByRole('button', { name: /^泡泡針/ }).click();
  await useTool(page, '填滿');
  const box = (await page.getByTestId('chart').boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await parts.getByRole('button', { name: '外形' }).click();
  await expect(page.getByRole('button', { name: '去掉針' })).toBeVisible();
  await page.getByRole('button', { name: '完成' }).click();
  await expect(page.getByText(/^用到的針法：泡泡針。/)).toBeVisible();
  await blockActions(page).getByRole('button', { name: '編輯圖塊' }).click();
  await expect(parts.getByRole('button', { name: '顏色' })).toHaveAttribute('aria-pressed', 'true');
});

test('the chart is written out, changes with it and can be copied', async ({ page }) => {
  await createBlank(page, 8, 2, '針法');
  await page.getByRole('button', { name: /^左上二併針/ }).click();
  await click(page, 0, 1, 8, 2);
  await goTo(page, '文字織法');
  await expect(own(page)).toHaveValue('起針 9 針。\n第 1 行（正面）：下針×7、左上二併針\n第 2 行（反面）：上針×8');
  await page.getByRole('group', { name: '寫法', exact: true }).getByRole('button', { name: '美式' }).click();
  await expect(own(page)).toHaveValue('Cast on 9 sts.\nRow 1 (RS): k7, k2tog\nRow 2 (WS): p8');
  await page.getByRole('region', { name: '這張織圖的文字' }).getByRole('button', { name: '複製全部' }).click();
  await expect(page.getByText('已複製', { exact: true })).toBeVisible();
  await pasted(page).focus();
  await page.keyboard.press('Control+v');
  await expect(pasted(page)).toHaveValue(/^Cast on 9 sts\.\s+Row 1 \(RS\): k7, k2tog\s+Row 2 \(WS\): p8$/);
});

test('pasted text becomes a block, is converted, and says what it cannot read', async ({ page }) => {
  await createBlank(page, 8, 6, '文字織法');
  await pasted(page).fill('Cast on 8\nRow 1: *k2, p2; rep from * to end\nRow 2: frob');
  const problems = page.getByRole('list', { name: '讀文字時的問題' });
  await page.getByRole('group', { name: '貼上的寫法' }).getByRole('button', { name: '美式' }).click();
  await expect(problems).toContainText('文字第 3 行：看不懂「frob」。');
  const make = page.getByRole('button', { name: '做成圖塊，放到織片上' });
  await expect(make).toBeDisabled();
  await page.getByRole('group', { name: '貼上的寫法' }).getByRole('button', { name: '中文' }).click();
  await pasted(page).fill('Cast on 8\nRow 1: *k2, p2; rep from * to end\nRow 2: C4F†, k4');
  await page.getByRole('button', { name: '改用英式' }).click();
  await expect(page.getByText('讀到 2 行，最寬 8 針。')).toBeVisible();
  await page.getByRole('group', { name: '換成的寫法' }).getByRole('button', { name: '日式' }).click();
  await expect(page.getByLabel('換寫後的文字')).toHaveValue(/1 段め（表）：（表目×2、裏目×2）×2\n2 段め（裏）：右上2目交差†、表目×4/);
  await make.click();
  await expect(page.getByText(/^已做成圖塊「文字織法 1」/)).toBeVisible();
  await page.getByRole('button', { name: '看織片' }).click();
  await expect(page.getByRole('listitem', { name: '圖塊 文字織法 1' })).toBeVisible();
  // What was typed is still there afterwards
  await goTo(page, '文字織法');
  await expect(pasted(page)).toHaveValue(/^Cast on 8/);
  expect(await readRow(page, 1)).toBe('線A2、線A上針2、線A2、線A上針2');
});

test('a crochet chart has its own stitches, texts and yarn estimate', async ({ page }) => {
  await page.goto('/#new');
  await page.getByRole('button', { name: '鉤針' }).click();
  await page.getByRole('button', { name: '空白織圖' }).click();
  await expect(page.getByLabel('10 cm 針數')).toHaveValue('16');
  await page.getByLabel('針數', { exact: true }).fill('6');
  await page.getByLabel('行數', { exact: true }).fill('4');
  await page.getByRole('button', { name: '開始畫' }).click();
  await expect(page.getByText('空白格代表短針', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: /^麻花/ })).toHaveCount(0);
  await page.getByRole('button', { name: /^短針加針（sc inc）/ }).click();
  await click(page, 0, 2, 6, 4);
  await expect(page.getByText('用到的針法：短針加針。空白格＝短針')).toBeVisible();
  await goTo(page, '上色');
  await expect(page.getByRole('group', { name: '配色方式' })).toHaveCount(0);
  await expect(page.getByText(/沒填時以針寬的 4 倍粗估/)).toBeVisible();
  await goTo(page, '文字織法');
  await page.getByRole('group', { name: '寫法', exact: true }).getByRole('button', { name: '英式' }).click();
  await expect(own(page)).toHaveValue(/Row 1 \(RS\): dc 6\nRow 2 \(WS\): dc inc, dc 5\n/);
  expect(await readRow(page, 2)).toBe('線A短針加針1、線A5');
  await expect(page.getByText(/這是反面行/)).toHaveCount(0);
});
