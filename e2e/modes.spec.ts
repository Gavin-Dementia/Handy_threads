import { expect, test, type Page } from '@playwright/test';
import { at, createBlank, createProject, goTo, openDisplay, openProject, readRow, showAs, useTool } from './helpers';

const tools = (page: Page) => page.getByRole('group', { name: '工具' }).getByRole('button').allTextContents();
const actions = (page: Page) => page.getByRole('group', { name: '選取的範圍' });
const click = async (page: Page, col: number, row: number) => page.mouse.click(...await at(page, col, row));
async function drag(page: Page, from: [number, number], to: [number, number]) {
  await page.mouse.move(...await at(page, ...from));
  await page.mouse.down();
  await page.mouse.move(...await at(page, ...to), { steps: 4 });
  await page.mouse.up();
}
const cable = (page: Page) => page.getByRole('button', { name: /^2\/2 右上交叉針（2\/2 LC）/ }).click();
test('every mode offers only its own tools', async ({ page }) => {
  await createProject(page);
  expect(await tools(page)).toEqual(['移動畫面', '選圖塊', '框選']);
  await goTo(page, '上色');
  expect(await tools(page)).toEqual(['移動畫面', '畫筆', '直線', '方形', '圓形', '填滿', '選取', '取色', '高亮']);
  await expect(page.getByRole('button', { name: '用 線 A 作畫' })).toBeVisible();
  await goTo(page, '針法');
  expect(await tools(page)).toEqual(['移動畫面', '畫筆', '直線', '方形', '圓形', '填滿', '選取', '高亮']);
  await expect(page.getByRole('region', { name: '針法符號表' })).toBeVisible();
  await expect(page.getByRole('button', { name: '用 線 A 作畫' })).toHaveCount(0);
  await goTo(page, '外形');
  expect(await tools(page)).toEqual(['移動畫面', '畫筆', '直線', '方形', '圓形', '填滿', '選取']);
  await expect(page.getByRole('button', { name: '去掉針' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('region', { name: '針法符號表' })).toHaveCount(0);
});

test('a blank chart has the same modes and opens where stitches are drawn', async ({ page }) => {
  await page.goto('/#new');
  await page.getByRole('button', { name: '空白織圖' }).click();
  await page.getByRole('button', { name: '開始畫' }).click();
  await expect(page.getByRole('group', { name: '模式' }).getByRole('button')).toHaveText(['圖片', '上色', '針法', '外形', '照著織']);
  await expect(page.getByRole('button', { name: '針法', exact: true })).toHaveAttribute('aria-pressed', 'true');
});

test('cables are copied and mirrored in the stitch mode, colours stay', async ({ page }) => {
  await createBlank(page);
  await goTo(page, '針法');
  await cable(page);
  await click(page, 2, 19);
  await useTool(page, '選取');
  await drag(page, [1, 19], [7, 19]);
  await expect(actions(page).getByRole('button', { name: '上下翻轉' })).toHaveCount(0);
  await actions(page).getByRole('button', { name: '複製' }).click();
  await click(page, 13, 18);
  await page.getByRole('button', { name: '結束貼上' }).click();
  await drag(page, [1, 19], [7, 19]);
  await actions(page).getByRole('button', { name: '左右翻轉' }).click();
  await expect(page.getByText('用到的針法：2/2 右上交叉針、2/2 左上交叉針')).toBeVisible();
  expect(await readRow(page, 1)).toContain('2/2左上交叉針');
  expect(await readRow(page, 2)).toContain('2/2右上交叉針');
});

test('moving colours leaves the cable on them where it is', async ({ page }) => {
  await createBlank(page);
  await goTo(page, '針法');
  await cable(page);
  await click(page, 2, 19);
  await goTo(page, '上色');
  await useTool(page, '選取');
  await drag(page, [1, 19], [8, 19]);
  await actions(page).getByRole('button', { name: '移動選取' }).click();
  await click(page, 10, 10);
  expect(await readRow(page, 1)).toContain('2/2右上交叉針');
  expect(await readRow(page, 10)).not.toContain('交叉針');
});

test('changing the mode drops a selection and a pending paste', async ({ page }) => {
  await createBlank(page);
  await useTool(page, '選取');
  await drag(page, [1, 1], [5, 5]);
  await expect(actions(page)).toBeVisible();
  await goTo(page, '針法');
  await expect(actions(page)).toHaveCount(0);
  // The tool exists in both, so it is still in hand
  await expect(page.getByRole('button', { name: '選取', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await goTo(page, '上色');
  await drag(page, [1, 1], [5, 5]);
  await actions(page).getByRole('button', { name: '複製' }).click();
  await goTo(page, '外形');
  await expect(page.getByRole('button', { name: '結束貼上' })).toHaveCount(0);
  await goTo(page, '上色');
  await useTool(page, '取色');
  await goTo(page, '針法');
  await expect(page.getByRole('button', { name: '移動畫面' })).toHaveAttribute('aria-pressed', 'true');
});

test('every mode remembers how it was shown', async ({ page }) => {
  await createBlank(page);
  const shown = page.getByRole('button', { name: /^顯示：/ });
  await showAs(page, '成品預覽');
  await goTo(page, '針法');
  await expect(shown).toHaveText(/符號/);
  await goTo(page, '照著織');
  await goTo(page, '上色');
  await expect(shown).toHaveText(/成品預覽/);
});

test('the display menu closes with Escape or a click elsewhere', async ({ page }) => {
  await createBlank(page);
  const menu = page.getByRole('group', { name: '顯示設定' });
  await openDisplay(page);
  await expect(menu).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
  await openDisplay(page);
  await click(page, 3, 15);
  await expect(menu).toHaveCount(0);
});

test('flipping never deletes a partly selected cable, and says why nothing happens', async ({ page }) => {
  await createBlank(page);
  await goTo(page, '針法');
  await cable(page);
  await click(page, 6, 19);
  await page.getByRole('button', { name: /^上針（p）/ }).click();
  await click(page, 2, 19);
  await useTool(page, '選取');
  await drag(page, [2, 19], [7, 19]);
  await actions(page).getByRole('button', { name: '左右翻轉' }).click();
  await expect(page.getByText(/請把整個麻花框進來/)).toBeVisible();
  await expect(page.getByText(/用到的針法：.*2\/2 右上交叉針/)).toBeVisible();
  await drag(page, [7, 19], [8, 19]);
  await expect(page.getByText(/請把整個麻花框進來/)).toHaveCount(0);
  await actions(page).getByRole('button', { name: '移動選取' }).click();
  await expect(page.getByText('這個範圍沒有完整的針法符號。')).toBeVisible();
});

test('undoing drops what was being moved', async ({ page }) => {
  await createBlank(page);
  await goTo(page, '針法');
  await cable(page);
  await click(page, 2, 19);
  await useTool(page, '選取');
  await drag(page, [1, 19], [7, 19]);
  await actions(page).getByRole('button', { name: '移動選取' }).click();
  await page.keyboard.press('Control+z');
  await expect(page.getByRole('button', { name: '取消移動' })).toHaveCount(0);
  await click(page, 10, 10);
  await expect(page.getByText(/用到的針法：/)).toHaveCount(0);
});

test('a copy can be pasted again after undo, but not once its yarn is gone', async ({ page }) => {
  await createBlank(page);
  await page.getByRole('button', { name: '新增線' }).click();
  await page.getByRole('button', { name: '用 線 B 作畫' }).click();
  await click(page, 5, 5);
  await useTool(page, '選取');
  await drag(page, [4, 4], [6, 6]);
  await actions(page).getByRole('button', { name: '複製' }).click();
  await click(page, 12, 12);
  await page.keyboard.press('Control+z');
  await expect(page.getByRole('button', { name: '結束貼上' })).toBeVisible();
  await page.keyboard.press('Control+z');
  await page.keyboard.press('Control+z');
  await expect(page.getByRole('button', { name: '結束貼上' })).toHaveCount(0);
  await click(page, 12, 12);
  await expect(page.getByTestId('chart')).toBeVisible();
});

test('changing the mode in the middle of a stroke stops drawing', async ({ page }) => {
  await createBlank(page);
  await useTool(page, '畫筆');
  await page.mouse.move(...await at(page, 3, 10));
  await page.mouse.down();
  await page.mouse.move(...await at(page, 5, 10));
  await page.getByRole('button', { name: '針法', exact: true }).evaluate((el) => (el as HTMLElement).click());
  await page.mouse.move(...await at(page, 9, 10), { steps: 3 });
  await page.mouse.up();
  await expect(page.getByText(/用到的針法：/)).toHaveCount(0);
});

test('warns in every mode when a block no longer fits', async ({ page }) => {
  await createProject(page);
  await goTo(page, '上色');
  await openProject(page);
  const height = page.getByRole('group', { name: '尺寸 S' }).getByLabel('高');
  await height.fill('10');
  await height.press('Enter');
  await expect(page.getByText(/圖塊超出織片/)).toBeVisible();
});

for (const width of [360, 390, 600, 800]) {
  test(`the display menu stays inside a ${width} px window with any number of sizes`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await createBlank(page);
    for (let sizes = 1; sizes <= 4; sizes++) {
      const menu = (await (await openDisplay(page)).boundingBox())!;
      const stage = (await page.locator('.stage').boundingBox())!;
      expect(menu.x, `${sizes} sizes`).toBeGreaterThanOrEqual(stage.x);
      expect(menu.x + menu.width, `${sizes} sizes`).toBeLessThanOrEqual(stage.x + stage.width);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      await page.keyboard.press('Escape');
      await openProject(page);
      await page.getByRole('button', { name: '新增尺寸' }).click();
    }
  });
}

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  test('all modes and the display menu fit', async ({ page }) => {
    const fits = async (what: string) => expect(await page.evaluate(() => document.documentElement.scrollWidth), what).toBeLessThanOrEqual(390);
    await createProject(page);
    for (const mode of ['圖片', '上色', '針法', '外形']) {
      await goTo(page, mode);
      await fits(mode);
      const menu = await openDisplay(page);
      await fits(`${mode} menu`);
      const box = (await menu.boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(390);
      await page.keyboard.press('Escape');
    }
  });
});

test('clearing takes away what this mode drew on this size; starting over empties everything after asking', async ({ page }) => {
  await createBlank(page);
  const clear = page.getByRole('button', { name: '清除編輯' });
  await expect(clear).toBeDisabled();
  await page.getByRole('button', { name: '新增線' }).click();
  await page.getByRole('button', { name: '用 線 B 作畫' }).click();
  await page.mouse.click(...await at(page, 5, 5));
  await goTo(page, '針法');
  await page.getByRole('button', { name: /上針/ }).first().click();
  await page.mouse.click(...await at(page, 8, 8));
  await expect(page.getByText('用到的針法：上針')).toBeVisible();
  await clear.click();
  await expect(page.getByText(/已清除尺寸 1 的針法/)).toBeVisible();
  await expect(page.getByText(/用到的針法/)).toHaveCount(0);
  await expect(clear).toBeDisabled();
  await goTo(page, '上色');
  await expect(clear).toBeEnabled();
  await page.getByRole('button', { name: '上一步' }).click();
  await expect(page.getByText('用到的針法：上針')).toBeVisible();

  await openProject(page);
  await page.getByRole('button', { name: '從頭開始' }).click();
  const question = page.getByRole('alertdialog', { name: '從頭開始' });
  await question.getByRole('button', { name: '取消' }).click();
  await expect(page.getByText('用到的針法：上針')).toBeVisible();
  await page.getByRole('button', { name: '從頭開始' }).click();
  await question.getByRole('button', { name: '全部清空' }).click();
  await expect(page.getByText(/用到的針法/)).toHaveCount(0);
  await expect(clear).toBeDisabled();
  await expect(page.getByRole('button', { name: '從頭開始' })).toBeDisabled();
  await expect(page.getByRole('button', { name: '用 線 B 作畫' })).toBeVisible();
  await page.getByRole('button', { name: '還原上一版' }).click();
  await expect(page.getByText('用到的針法：上針')).toBeVisible();
});
