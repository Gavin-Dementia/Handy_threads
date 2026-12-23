import { expect, test, type Page } from '@playwright/test';
import { at, chartBox, createBlank, createProject, goTo, openDisplay, openProject, useTool as tool } from './helpers';

const total = async (page: Page) => {
  const texts = await page.getByText(/^[\d,]+ 針，約/).allTextContents();
  return texts.reduce((sum, t) => sum + Number(t.split(' ')[0].replaceAll(',', '')), 0);
};
const drag = async (page: Page, x1: number, y1: number, x2: number, y2: number) => {
  const box = await chartBox(page);
  await page.mouse.move(box.x + x1, box.y + y1);
  await page.mouse.down();
  await page.mouse.move(box.x + x2, box.y + y2, { steps: 4 });
  await page.mouse.up();
};
const ink = (page: Page, name: string | RegExp) => page.getByRole('group', { name: '要畫的東西' }).getByRole('button', { name }).click();

test('cuts a symmetric neckline, copies it to other sizes and restores it', async ({ page }) => {
  await createProject(page);
  await goTo(page, '上色');
  expect(await total(page)).toBe(80 * 112);
  await goTo(page, '外形');
  await ink(page, '去掉針');
  await tool(page, '方形');
  await page.getByLabel('左右對稱').check();
  await drag(page, 3, 3, 40, 30);
  await goTo(page, '上色');
  await expect.poll(() => total(page)).toBeLessThan(80 * 112);
  const removed = 80 * 112 - (await total(page));
  expect(removed % 2).toBe(0);
  await goTo(page, '外形');
  await page.getByRole('button', { name: '外形套用到其他尺寸' }).click();
  await goTo(page, '上色');
  await page.getByRole('button', { name: '尺寸 L', exact: true }).click();
  await expect.poll(() => total(page)).toBeLessThan(120 * 168);
  await page.getByRole('button', { name: '尺寸 S', exact: true }).click();
  await goTo(page, '外形');
  await page.getByRole('button', { name: '清除編輯' }).click();
  await goTo(page, '上色');
  await expect.poll(() => total(page)).toBe(80 * 112);
  await page.getByRole('button', { name: '上一步' }).click();
  await expect.poll(() => total(page)).toBe(80 * 112 - removed);
});

test('draws lines and circles, and a drag is one undo step', async ({ page }) => {
  await createProject(page);
  await goTo(page, '上色');
  const black = () => page.getByText(/^[\d,]+ 針，約/).nth(1).textContent();
  const start = await black();
  await ink(page, '用 線 B 作畫');
  await tool(page, '圓形');
  await page.getByLabel('等比例').check();
  await drag(page, 10, 10, 90, 30);
  await expect.poll(black).not.toBe(start);
  const solid = await black();
  await page.getByRole('button', { name: '上一步' }).click();
  await expect.poll(black).toBe(start);
  await page.getByLabel('空心').check();
  await drag(page, 10, 10, 90, 30);
  await expect.poll(black).not.toBe(start);
  const count = (t: string | null) => Number(t!.split(' ')[0].replaceAll(',', ''));
  expect(count(await black())).toBeLessThan(count(solid));
});

test('moves, copies and flips a selected area', async ({ page }) => {
  await createProject(page);
  await goTo(page, '上色');
  const black = async () => Number((await page.getByText(/^[\d,]+ 針，約/).nth(1).textContent())!.split(' ')[0].replaceAll(',', ''));
  await ink(page, '用 線 B 作畫');
  await tool(page, '方形');
  await drag(page, 10, 10, 40, 30);
  await expect.poll(black).toBeGreaterThan(0);
  const before = await black();
  await tool(page, '選取');
  await drag(page, 5, 5, 60, 40);
  await page.getByRole('button', { name: '左右翻轉' }).click();
  await expect.poll(black).toBe(before);
  await page.getByRole('button', { name: '移動選取' }).click();
  const box = await chartBox(page);
  await page.mouse.click(box.x + 60, box.y + 480);
  await expect.poll(black).toBe(before);
  await drag(page, 25, 455, 95, 505);
  await page.getByRole('button', { name: '複製' }).click();
  await page.mouse.click(box.x + 250, box.y + 480);
  await expect.poll(black).toBeGreaterThan(before);
});

test('places a cable from the symbol list, and it survives a reload', async ({ page }) => {
  await createProject(page);
  await goTo(page, '針法');
  await expect(page.getByRole('region', { name: '針法符號表' }).getByText(/Craft Yarn Council/)).toBeVisible();
  await page.getByRole('button', { name: /2\/2 右上交叉針（2\/2 LC）/ }).click();
  const box = await chartBox(page);
  await page.mouse.click(box.x + 20, box.y + 500);
  await expect(page.getByText('用到的針法：2/2 右上交叉針')).toBeVisible();
  await expect(page.getByText('已儲存')).toBeVisible();
  await page.reload();
  await expect(page.getByText('用到的針法：2/2 右上交叉針')).toBeVisible();
});

test('deleting a yarn keeps the chosen brush colour', async ({ page }) => {
  await createProject(page);
  await goTo(page, '上色');
  await page.getByRole('button', { name: '新增線' }).click();
  await ink(page, '用 線 C 作畫');
  await page.getByRole('button', { name: '刪除 線 B' }).click();
  await expect(page.getByRole('button', { name: '用 線 C 作畫' })).toHaveAttribute('aria-pressed', 'true');
});

test('a change made while a new picture is processed is kept', async ({ page }) => {
  await createProject(page);
  await page.getByRole('button', { name: '匯入圖片' }).click();
  const png = Buffer.from(await page.getByTestId('chart').evaluate((el) => (el as HTMLCanvasElement).toDataURL().split(',')[1]), 'base64');
  await page.getByLabel('選擇圖片').setInputFiles({ name: 'b.png', mimeType: 'image/png', buffer: png });
  await expect(page.getByLabel('裁切寬度')).toBeVisible();
  await page.evaluate(() => {
    const real = window.createImageBitmap.bind(window);
    window.createImageBitmap = (async (...args: Parameters<typeof real>) => {
      await new Promise((r) => setTimeout(r, 600));
      return real(...args);
    }) as typeof window.createImageBitmap;
  });
  await page.getByRole('button', { name: '使用這張圖' }).click();
  await openProject(page);
  await page.getByRole('button', { name: '圈織' }).click();
  await expect(page.getByRole('button', { name: '使用這張圖' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: '圈織' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('listitem', { name: '圖塊 b' })).toBeVisible();
});

test('the knitting view does not flicker at any window height', async ({ page }) => {
  await createProject(page);
  await page.getByRole('button', { name: '照著織' }).click();
  for (const height of [1175, 1180, 1185, 1190, 1195]) {
    await page.setViewportSize({ width: 900, height });
    const widths = await page.getByTestId('chart').evaluate(async (el) => {
      const seen = new Set<number>();
      for (let i = 0; i < 20; i++) {
        await new Promise(requestAnimationFrame);
        if (i > 4) seen.add(el.clientWidth);
      }
      return seen.size;
    });
    expect(widths, String(height)).toBe(1);
  }
});

test('a selection does not outlive the chart it was made on', async ({ page }) => {
  await createProject(page);
  await goTo(page, '上色');
  await tool(page, '選取');
  await drag(page, 200, 200, 300, 300);
  await expect(page.getByRole('button', { name: '左右翻轉' })).toBeVisible();
  await openProject(page);
  await page.getByLabel('10 cm 針數').fill('10');
  await page.getByLabel('10 cm 針數').press('Enter');
  await expect(page.getByText(/織片 40 針/)).toBeVisible();
  await expect(page.getByRole('button', { name: '左右翻轉' })).toHaveCount(0);
});

test('switches to Russian symbols and keeps the choice', async ({ page }) => {
  await createProject(page);
  await goTo(page, '針法');
  await page.getByRole('region', { name: '針法符號表' }).getByRole('button', { name: '俄式', exact: true }).click();
  await expect(page.getByRole('button', { name: '左上二併針（2 п. вместе лиц.）' })).toBeVisible();
  await expect(page.getByRole('button', { name: '一針放五針（1-to-5，沿用美式）' })).toBeVisible();
  await page.getByRole('button', { name: '左上二併針（2 п. вместе лиц.）' }).click();
  const box = await chartBox(page);
  await page.mouse.click(box.x + 20, box.y + 500);
  await expect(page.getByText('用到的針法：左上二併針。')).toBeVisible();
  await expect(page.getByText('已儲存')).toBeVisible();
  await page.reload();
  await goTo(page, '針法');
  await expect(page.getByRole('region', { name: '針法符號表' }).getByRole('button', { name: '俄式', exact: true })).toHaveAttribute('aria-pressed', 'true');
});

test('highlights a tapped shape or a selected area, and keeps it', async ({ page }) => {
  await createProject(page);
  await goTo(page, '上色');
  const outline = page.getByRole('group', { name: '描邊' });
  const picture = () => page.getByTestId('chart').evaluate((el) => (el as HTMLCanvasElement).toDataURL());
  await ink(page, '用 線 B 作畫');
  await tool(page, '方形');
  await drag(page, 10, 10, 60, 60);
  await tool(page, '高亮');
  const before = await picture();
  const box = await chartBox(page);
  await page.mouse.click(box.x + 30, box.y + 30);
  await openDisplay(page);
  await expect(outline.getByRole('button', { name: '選的部分' })).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(picture).not.toBe(before);
  await outline.getByRole('button', { name: '關' }).click();
  await expect.poll(picture).toBe(before);
  await outline.getByRole('button', { name: '選的部分' }).click();
  await expect.poll(picture).not.toBe(before);
  await page.getByRole('button', { name: '清除高亮' }).click();
  await expect.poll(picture).toBe(before);
  await tool(page, '選取');
  await drag(page, 30, 30, 90, 90);
  await page.getByRole('button', { name: '高亮這塊' }).click();
  await expect(page.getByRole('button', { name: '清除高亮' })).toBeVisible();
  await expect(page.getByText('已儲存')).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: '清除高亮' })).toBeVisible();
});

test('the symbol column compares both systems and picks a stitch', async ({ page }) => {
  await createProject(page);
  await goTo(page, '針法');
  const column = page.getByRole('region', { name: '符號對照' });
  await column.getByText('完整對照表').click();
  await expect(column.getByRole('columnheader', { name: '俄式' })).toBeVisible();
  await expect(column.getByRole('link', { name: /Craft Yarn Council/ })).toHaveAttribute('href', /craftyarncouncil\.com/);
  await column.getByRole('button', { name: '選用 上針', exact: true }).click();
  await expect(page.getByRole('button', { name: /^顯示：符號/ })).toBeVisible();
  const box = await chartBox(page);
  await page.mouse.click(box.x + 20, box.y + 300);
  await expect(page.getByText('用到的針法：上針')).toBeVisible();
  await goTo(page, '上色');
  await expect(page.getByRole('button', { name: /^顯示：格子/ })).toBeVisible();
});

test('Japanese style: white paper, own colours, empty means purl', async ({ page }) => {
  await createProject(page);
  await goTo(page, '針法');
  const column = page.getByRole('region', { name: '符號對照' });
  await page.getByRole('group', { name: '符號系統' }).getByRole('button', { name: '日式' }).click();
  await column.getByRole('group', { name: '空白格代表' }).getByRole('button', { name: '上針' }).click();
  await column.getByText('完整對照表').click();
  await column.getByRole('button', { name: '選用 下針', exact: true }).click();
  await (await openDisplay(page)).getByRole('button', { name: '隱藏' }).click();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: '白底' })).toHaveAttribute('aria-pressed', 'true');
  const box = await chartBox(page);
  await page.mouse.click(box.x + 20, box.y + 300);
  await expect(page.getByText('用到的針法：下針。空白格＝上針')).toBeVisible();
  const color = async (name: string, hex: string) => {
    await page.getByLabel(name).evaluate((el, v) => {
      (el as HTMLInputElement).value = v;
      el.dispatchEvent(new Event('change', { bubbles: true }));
    }, hex);
  };
  await color('符號顏色', '#fafafa');
  await expect(page.getByText(/符號顏色和底色太接近/)).toBeVisible();
  await color('符號顏色', '#0000c8');
  await expect(page.getByText(/符號顏色和底色太接近/)).toHaveCount(0);
  await color('高亮顏色', '#00ff00');
  await tool(page, '選取');
  await drag(page, 100, 100, 200, 200);
  await page.getByRole('button', { name: '高亮這塊' }).click();
  const green = () => page.getByTestId('chart').evaluate((el) => {
    const { data } = (el as HTMLCanvasElement).getContext('2d')!.getImageData(140, 140, 20, 20);
    let n = 0;
    for (let i = 0; i < data.length; i += 4) if (data[i] === 0 && data[i + 1] === 255 && data[i + 2] === 0) n++;
    return n;
  });
  await expect.poll(green).toBeGreaterThan(50);
  await expect(page.getByText('已儲存')).toBeVisible();
  await page.reload();
  await goTo(page, '針法');
  await expect(page.getByLabel('符號顏色')).toHaveValue('#0000c8');
  await expect.poll(green).toBeGreaterThan(50);
});

test('stitches are copied to the other sizes after asking', async ({ page }) => {
  await createProject(page);
  await goTo(page, '針法');
  const copy = page.getByRole('button', { name: '針法套用到其他尺寸' });
  await expect(copy).toBeDisabled();
  await page.getByRole('button', { name: /^上針（p）/ }).click();
  await page.mouse.click(...await at(page, 40, 100, 80, 112));
  await copy.click();
  await expect(page.getByText('已把針法套用到其他尺寸')).toBeVisible();
  await copy.click();
  await page.getByRole('alertdialog', { name: '其他尺寸的針法會被取代' }).getByRole('button', { name: '套用' }).click();
  await page.getByRole('button', { name: '尺寸 L', exact: true }).click();
  await expect(page.getByText(/用到的針法：上針/)).toBeVisible();
});

test('says when decreases and the shape do not agree', async ({ page }) => {
  await createBlank(page, 20, 20, '針法');
  await page.getByRole('button', { name: /^左上二併針（k2tog）/ }).click();
  await page.mouse.click(...await at(page, 1, 0));
  const note = page.getByText('加減針符號和外形對不上');
  await expect(note).toContainText('第 20 行（符號減 1 針，外形不變）');
  await goTo(page, '外形');
  await expect(note).toBeVisible();
  await tool(page, '畫筆');
  await page.mouse.click(...await at(page, 0, 0));
  await expect(note).toHaveCount(0);
});
