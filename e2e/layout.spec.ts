import { expect, test, type Page } from '@playwright/test';
import { at, createBlank, createProject, goTo, readRow, showAs, useTool } from './helpers';

const frame = (page: Page) => page.getByTestId('chart-scroll');
/** Edges of the chart and the middle of the window it is seen through. */
const places = (page: Page) => frame(page).evaluate((el) => {
  const [w, c] = [el.getBoundingClientRect(), el.querySelector('.chart-space')!.getBoundingClientRect()];
  return { left: c.left, right: c.right, top: c.top, bottom: c.bottom, x: w.left + el.clientWidth / 2, y: w.top + el.clientHeight / 2 };
});
const pressed = (page: Page, tool: string) => expect(page.getByRole('group', { name: '工具' }).getByRole('button', { name: tool, exact: true })).toHaveAttribute('aria-pressed', 'true');
const blocks = (page: Page) => page.getByRole('group', { name: '圖塊操作' });
const zoomIn = async (page: Page, times: number) => { for (let i = 0; i < times; i++) await page.getByRole('button', { name: '放大' }).click(); };

test.describe('the canvas', () => {
  for (const times of [0, 4]) {
    test(`any corner of the chart can be brought to the middle, zoomed in ${times} times`, async ({ page }) => {
      await createProject(page);
      await zoomIn(page, times);
      await frame(page).evaluate((el) => el.scrollTo(0, 0));
      await expect.poll(async () => { const p = await places(page); return Math.max(Math.abs(p.left - p.x), Math.abs(p.top - p.y)); }).toBeLessThan(2);
      await frame(page).evaluate((el) => el.scrollTo(99999, 99999));
      await expect.poll(async () => { const p = await places(page); return Math.max(Math.abs(p.right - p.x), Math.abs(p.bottom - p.y)); }).toBeLessThan(2);
      // Zooming keeps what is in the middle there
      await zoomIn(page, 1);
      const p = await places(page);
      expect(Math.max(Math.abs(p.right - p.x), Math.abs(p.bottom - p.y))).toBeLessThan(20);
      await page.getByRole('button', { name: '符合畫面' }).click();
      const home = await places(page);
      expect(Math.abs((home.left + home.right) / 2 - home.x)).toBeLessThan(2);
      expect(Math.abs((home.top + home.bottom) / 2 - home.y)).toBeLessThan(2);
    });
  }

  test('drawing hits the right stitch with the corner in the middle', async ({ page }) => {
    await createBlank(page);
    await page.getByRole('button', { name: '新增線' }).click();
    await page.getByRole('button', { name: '用 線 B 作畫' }).click();
    await frame(page).evaluate((el) => el.scrollTo(99999, 99999));
    const p = await places(page);
    const stitch = (p.right - p.left - 28) / 20;
    await page.mouse.click(p.right - 28 - stitch / 2, p.bottom - 28 - stitch / 4);
    // Outside the chart nothing is drawn
    await page.mouse.click(p.right + 30, p.bottom - 40);
    expect(await readRow(page, 1)).toBe('線B1、線A19');
  });

  test('the middle button and Alt move the chart with a drawing tool in hand', async ({ page }) => {
    await createBlank(page);
    await useTool(page, '畫筆');
    const scroll = () => frame(page).evaluate((el) => [el.scrollLeft, el.scrollTop]);
    const [x, y] = await scroll();
    const drag = async (button: 'left' | 'middle') => {
      const { x: mx, y: my } = await places(page);
      await page.mouse.move(mx, my);
      await page.mouse.down({ button });
      await page.mouse.move(mx - 50, my - 30, { steps: 3 });
      await page.mouse.up({ button });
    };
    await drag('middle');
    await expect.poll(scroll).toEqual([x + 50, y + 30]);
    await page.keyboard.down('Alt');
    await drag('left');
    await page.keyboard.up('Alt');
    await expect.poll(scroll).toEqual([x + 100, y + 60]);
    await expect(page.getByRole('button', { name: '上一步' })).toBeDisabled();
  });

  test('what is selected can be brought to the middle', async ({ page }) => {
    await createProject(page);
    const centre = page.getByRole('button', { name: '置中所選' });
    await expect(centre).toBeDisabled();
    await page.getByRole('button', { name: '選取織圖上的 a' }).click();
    await page.getByLabel('距右').fill('0');
    await page.getByLabel('距右').press('Enter');
    await zoomIn(page, 3);
    await centre.click();
    const p = await places(page);
    // The block is 48 of 80 stitches wide and touches the right edge
    const stitch = (p.right - p.left - 28) / 80;
    expect(Math.abs(p.right - 28 - 24 * stitch - p.x)).toBeLessThan(3);
  });
});

test.describe('the side bars', () => {
  const left = (page: Page) => page.getByRole('button', { name: '左側工具欄' });
  const right = (page: Page) => page.getByRole('button', { name: '右側設定欄' });
  test('can be hidden, which gives the room to the chart, and stay hidden', async ({ page }) => {
    await createProject(page);
    const width = () => frame(page).evaluate((el) => el.clientWidth);
    const full = await width();
    await right(page).click();
    await expect(page.locator('.settings')).toBeHidden();
    await expect.poll(width).toBeGreaterThan(full + 250);
    await left(page).click();
    await expect(page.getByRole('group', { name: '工具' })).toBeHidden();
    await expect.poll(width).toBeGreaterThan(full + 320);
    // The chart is still in the middle
    const p = await places(page);
    expect(Math.abs((p.left + p.right) / 2 - p.x)).toBeLessThan(2);
    await expect(page.getByText('已儲存')).toBeVisible();
    await page.reload();
    await expect(page.getByTestId('chart')).toBeVisible();
    await expect(page.locator('.settings')).toBeHidden();
    await expect(left(page)).toHaveAttribute('aria-pressed', 'false');
    await page.keyboard.press('Control+b');
    await expect(page.getByRole('group', { name: '工具' })).toBeVisible();
    await page.keyboard.press('Control+Alt+b');
    await expect(page.locator('.settings')).toBeVisible();
  });
});

test('everything is dark, whatever the system prefers', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  const dark = async (selector: string) => {
    const [r, g, b] = (await page.locator(selector).first().evaluate((el) => getComputedStyle(el).backgroundColor)).match(/\d+/g)!.map(Number);
    expect(Math.max(r, g, b), selector).toBeLessThan(80);
  };
  await page.goto('/');
  await dark('body');
  await createProject(page);
  for (const selector of ['body', '.top', '.panel', '.chart-scroll', '.settings input']) await dark(selector);
  // The strip with the numbers
  const strip = () => page.getByTestId('chart').evaluate((el) => {
    const c = el as HTMLCanvasElement;
    return Math.max(...c.getContext('2d')!.getImageData(c.width - 3, 3, 1, 1).data.slice(0, 3));
  });
  expect(await strip()).toBeLessThan(80);
  await goTo(page, '照著織');
  await dark('.chart-scroll');
  expect(await strip()).toBeLessThan(80);
});

test.describe('the keyboard', () => {
  test('Escape returns to moving the chart from any tool and lets go of everything', async ({ page }) => {
    await createProject(page);
    await page.getByRole('button', { name: '選取織圖上的 a' }).click();
    await expect(blocks(page)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(blocks(page)).toHaveCount(0);
    await pressed(page, '移動畫面');
    await goTo(page, '上色');
    await useTool(page, '畫筆');
    // Also straight after a switch was clicked
    await page.getByLabel('左右對稱').check();
    await page.keyboard.press('Escape');
    await pressed(page, '移動畫面');
  });

  test('Escape drops an unfinished stroke and a copied area', async ({ page }) => {
    await createBlank(page);
    await page.getByRole('button', { name: '新增線' }).click();
    await page.getByRole('button', { name: '用 線 B 作畫' }).click();
    await expect(page.getByText('已儲存')).toBeVisible();
    const undo = page.getByRole('button', { name: '上一步' });
    await undo.click();
    await page.getByRole('button', { name: '下一步' }).click();
    const [x, y] = await at(page, 5, 5);
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 60, y, { steps: 3 });
    await page.keyboard.press('Escape');
    await page.mouse.up();
    expect(await readRow(page, 15)).toBe('線A20');
    await goTo(page, '上色');
    await page.getByRole('button', { name: '用 線 B 作畫' }).click();
    await page.mouse.click(...(await at(page, 5, 5)));
    await useTool(page, '選取');
    await page.mouse.move(...(await at(page, 4, 4)));
    await page.mouse.down();
    await page.mouse.move(...(await at(page, 7, 7)), { steps: 3 });
    await page.mouse.up();
    await page.getByRole('button', { name: '複製', exact: true }).click();
    await expect(page.getByText(/點一下織圖就會貼上/)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByText(/點一下織圖就會貼上/)).toHaveCount(0);
    await pressed(page, '移動畫面');
  });

  test('Delete removes the chosen block, and typing in a field does not', async ({ page }) => {
    await createProject(page);
    await page.getByRole('button', { name: '選取織圖上的 a' }).click();
    await page.getByLabel('圖塊名稱').click();
    await page.keyboard.press('Delete');
    await page.keyboard.press('Backspace');
    await expect(blocks(page)).toBeVisible();
    await page.getByLabel('圖塊名稱').blur();
    await page.keyboard.press('Delete');
    await expect(blocks(page)).toHaveCount(0);
    await expect(page.getByRole('button', { name: '選取織圖上的 a' })).toBeDisabled();
    await page.getByRole('button', { name: '上一步' }).click();
    await expect(page.getByRole('button', { name: '選取織圖上的 a' })).toBeEnabled();
  });

  test('Delete empties the selected area of what the mode draws', async ({ page }) => {
    await createBlank(page, 20, 20, '針法');
    await useTool(page, '方形');
    const drag = async (from: number, to: number) => {
      await page.mouse.move(...(await at(page, from, from)));
      await page.mouse.down();
      await page.mouse.move(...(await at(page, to, to)), { steps: 3 });
      await page.mouse.up();
    };
    await drag(2, 6);
    await expect(page.getByText(/用到的針法/)).toBeVisible();
    await useTool(page, '選取');
    await drag(1, 8);
    await page.keyboard.press('Delete');
    await expect(page.getByText(/用到的針法/)).toHaveCount(0);
    // Nothing left: says so instead of adding an empty step
    await page.keyboard.press('Delete');
    await expect(page.getByText('這個範圍沒有可以刪除的針法符號。')).toBeVisible();
    await page.getByRole('button', { name: '上一步' }).click();
    await expect(page.getByText(/用到的針法/)).toBeVisible();
  });
});

test('the chart has no scroll bars but still scrolls', async ({ page }) => {
  await createProject(page);
  for (const mode of ['圖片', '照著織']) {
    await goTo(page, mode);
    await zoomIn(page, 4);
    expect(await frame(page).evaluate((el) => getComputedStyle(el).scrollbarWidth)).toBe('none');
    const top = () => frame(page).evaluate((el) => el.scrollTop);
    const before = await top();
    await frame(page).hover();
    await page.mouse.wheel(0, -80);
    await expect.poll(top).toBeLessThan(before);
  }
});

test('Latin letters are in Times New Roman, Chinese in Kai, also in buttons and fields', async ({ page }) => {
  await createProject(page);
  for (const selector of ['body', '.toolbar button', '.settings input', 'h2']) {
    const { family, size } = await page.locator(selector).first().evaluate((el) => ({ family: getComputedStyle(el).fontFamily, size: parseFloat(getComputedStyle(el).fontSize) }));
    expect(family, selector).toMatch(/^"Times New Roman", DFKai-SB/);
    expect(size, selector).toBeGreaterThanOrEqual(18);
  }
});

test('with as many yarns as possible the column beside the tools still shows everything', async ({ page }) => {
  await createBlank(page);
  for (let i = 1; i < 24; i++) await page.getByRole('button', { name: '新增線' }).click();
  const line = page.getByRole('group', { name: '要畫的東西' });
  await expect(line.getByRole('button', { name: /作畫$/ })).toHaveCount(24);
  await expect(line.getByRole('button', { name: '擦掉' })).toBeInViewport({ ratio: 1 });
  await expect(line.getByLabel('左右對稱')).toBeInViewport({ ratio: 1 });
});

test('the chart touches the bars around it, with nothing between it and the modes and the sizes at the far right', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await createProject(page);
  const box = async (name: string) => (await page.getByRole('group', { name, exact: true }).boundingBox())!;
  const chart = (await frame(page).boundingBox())!;
  const tools = await box('工具');
  // What the thing in hand can do stands between the tools and the chart
  const options = (await page.locator('.options').boundingBox())!;
  expect(Math.abs(options.x - tools.x - tools.width)).toBeLessThan(2);
  expect(Math.abs(chart.x - options.x - options.width)).toBeLessThan(2);
  expect(Math.abs(chart.x + chart.width - (await page.locator('.settings').boundingBox())!.x)).toBeLessThan(2);
  expect(Math.abs(chart.y + chart.height - 800)).toBeLessThan(2);
  const modes = await box('模式');
  expect(chart.y - modes.y - modes.height).toBeLessThan(4);
  const sizes = await box('尺寸');
  expect(sizes.x + sizes.width).toBeGreaterThan(1260);
  // Everything about the view is on the line of the modes, however the display button is worded
  for (const view of ['格子', '成品預覽']) {
    await showAs(page, view);
    for (const name of ['上一步', '清除編輯', '置中所選', '放大']) {
      const button = (await page.getByRole('button', { name, exact: true }).boundingBox())!;
      expect(Math.abs(button.y + button.height / 2 - modes.y - modes.height / 2), name).toBeLessThan(6);
    }
  }
});

test('there is nothing under the chart, and choosing things does not move it', async ({ page }) => {
  await createProject(page);
  const box = () => frame(page).boundingBox();
  const before = (await box())!;
  expect(before.y + before.height).toBeGreaterThan(page.viewportSize()!.height - 20);
  const same = async (what: string) => expect(await box(), what).toEqual(before);
  await page.getByRole('button', { name: '選取織圖上的 a' }).click();
  await same('a block');
  const actions = (await blocks(page).boundingBox())!;
  expect(actions.x + actions.width).toBeLessThanOrEqual(before.x);
  await page.getByRole('button', { name: '編輯圖塊' }).click();
  await expect(page.getByText(/^正在編輯/)).toBeVisible();
  await same('editing a block');
  await page.getByRole('button', { name: '完成' }).click();
  await page.getByRole('button', { name: '清除編輯' }).click();
  await expect(page.getByText(/^已清除尺寸 S/)).toBeVisible();
  await same('a message');
  for (const mode of ['上色', '針法', '外形']) {
    await goTo(page, mode);
    await same(mode);
    await useTool(page, '選取');
    await page.mouse.move(before.x + before.width / 2 - 40, before.y + 200);
    await page.mouse.down();
    await page.mouse.move(before.x + before.width / 2 + 40, before.y + 260, { steps: 3 });
    await page.mouse.up();
    await expect(page.getByRole('group', { name: '選取的範圍' })).toBeVisible();
    await page.keyboard.press('Delete');
    await same(`${mode}, an area`);
  }
});

test('the strong colour is kept for the main action and what is in hand', async ({ page }) => {
  await createProject(page);
  await goTo(page, '針法');
  const strong = (name: string | RegExp, style: 'backgroundColor' | 'borderColor' = 'backgroundColor') =>
    page.getByRole('button', { name, exact: typeof name === 'string' }).first().evaluate((el, key) => {
      const [r, g, b] = getComputedStyle(el)[key].match(/[\d.]+/g)!.map(Number);
      return b > r + 60 && b > g + 60;
    }, style);
  // A chosen size is a state, not a call to action
  expect(await strong('尺寸 S')).toBe(false);
  await page.getByRole('button', { name: /左上二併針（k2tog）/ }).click();
  expect(await strong(/左上二併針（k2tog）/, 'borderColor')).toBe(true);
  await goTo(page, '圖片');
  expect(await strong('匯入圖片')).toBe(true);
  // Greys without a tint, which would change how the yarns beside them look
  for (const selector of ['body', '.top', '.settings', '.panel', '.chart-scroll']) {
    const parts = (await page.locator(selector).first().evaluate((el) => getComputedStyle(el).backgroundColor)).match(/\d+/g)!.slice(0, 3);
    expect(new Set(parts).size, selector).toBe(1);
  }
});

test('the modes stay in place when switching to the knitting view and back', async ({ page }) => {
  await createProject(page);
  const box = () => page.getByRole('group', { name: '模式' }).boundingBox();
  const before = await box();
  await goTo(page, '照著織');
  expect(await box()).toEqual(before);
});

test('every heading at the right folds its section away, which is remembered', async ({ page }) => {
  await createProject(page);
  const heading = (name: string | RegExp) => page.locator('.settings').getByRole('heading', { name }).getByRole('button');
  // All headings, in every mode, including the smaller ones
  await page.getByRole('button', { name: '選取織圖上的 a' }).click();
  for (const mode of ['圖片', '上色', '針法', '外形']) {
    if (mode !== '圖片') await goTo(page, mode);
    const all = page.locator('.settings').getByRole('heading');
    await expect(all.getByRole('button')).toHaveCount(await all.count());
  }
  await goTo(page, '針法');
  const stitch = page.getByRole('button', { name: /左上二併針（k2tog）/ });
  await heading('減針').click();
  await expect(heading('減針')).toHaveAttribute('aria-expanded', 'false');
  await expect(stitch).toBeHidden();
  await expect(page.getByRole('button', { name: /^2\/2 右上交叉針（2\/2 LC）/ })).toBeVisible();
  await expect(page.getByText('已儲存')).toBeVisible();
  await page.reload();
  await goTo(page, '針法');
  await expect(heading('減針')).toBeVisible();
  await expect(stitch).toBeHidden();
  await heading('減針').click();
  await expect(stitch).toBeVisible();
});

test('the project and the size of the fabric are opened beside the name, not in the right bar', async ({ page }) => {
  await createProject(page);
  await goTo(page, '上色');
  const top = page.locator('.top');
  const project = top.getByRole('button', { name: '整件作品' });
  const fabric = top.getByRole('button', { name: '織片 80 針 × 112 行' });
  for (const text of ['整件作品', '織片 80 針']) await expect(page.locator('.settings').getByText(text)).toHaveCount(0);
  // Warnings stay in sight in the right bar
  await expect(page.locator('.settings').getByText(/處渡線超過/)).toBeInViewport();
  await project.click();
  await expect(page.getByRole('button', { name: '匯出 PNG' })).toBeInViewport();
  await expect(page.getByLabel('10 cm 針數')).toBeVisible();
  // One at a time
  await fabric.click();
  await expect(page.getByRole('button', { name: '匯出 PNG' })).toHaveCount(0);
  // Leaving by a click elsewhere keeps what was typed
  await page.getByLabel('織片寬', { exact: true }).fill('30');
  await page.mouse.click(...(await (async () => { const b = (await frame(page).boundingBox())!; return [b.x + b.width - 10, b.y + b.height - 10] as const; })()));
  await expect(page.getByLabel('織片寬', { exact: true })).toHaveCount(0);
  await expect(top.getByRole('button', { name: '織片 60 針 × 112 行' })).toBeVisible();
  // A question about the change is not covered
  await project.click();
  await page.getByRole('button', { name: '從頭開始' }).click();
  await expect(page.getByRole('alertdialog')).toBeVisible();
  await expect(page.getByRole('button', { name: '匯出 PNG' })).toHaveCount(0);
});

test('titles have no second language beside them, and the list has no drawing', async ({ page }) => {
  await createProject(page);
  const heading = page.locator('.settings').getByRole('heading').first();
  expect(await heading.textContent()).toBe('圖塊');
  await expect(page.getByText('已儲存')).toBeVisible();
  await page.goto('/');
  await expect(page.getByRole('button', { name: /^開啟/ })).toBeVisible();
  expect(await page.getByRole('heading', { level: 1 }).textContent()).toBe('織圖工具');
  await expect(page.locator('main svg')).toHaveCount(0);
});

test('labels and symbols fit the columns they stand in', async ({ page }) => {
  await createProject(page);
  await page.getByRole('button', { name: '選取織圖上的 a' }).click();
  const heights = await blocks(page).getByRole('button').evaluateAll((all) => all.map((b) => b.getBoundingClientRect().height));
  expect(new Set(heights).size).toBe(1);
  await goTo(page, '針法');
  await page.getByRole('button', { name: /^3\/3 右上交叉針（3\/3 LC）/ }).click();
  const outside = await page.locator('.stitch-list button, .options .labelled').evaluateAll((all) =>
    all.filter((b) => b.querySelector('svg')!.getBoundingClientRect().right > b.getBoundingClientRect().right).length);
  expect(outside).toBe(0);
});
