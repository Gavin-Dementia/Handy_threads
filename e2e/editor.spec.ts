import { expect, test, type Page } from '@playwright/test';
import { createProject, goTo, openDisplay, openProject, showAs } from './helpers';

/** Size in pixels of the dark circle on the chart canvas. */
const circle = (page: Page) =>
  page.getByTestId('chart').evaluate((el) => {
    const canvas = el as HTMLCanvasElement;
    const { width, height } = canvas;
    const px = canvas.getContext('2d')!.getImageData(0, 0, width, height).data;
    let x1 = width, x2 = 0, y1 = height, y2 = 0;
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      const p = (y * width + x) * 4;
      if (px[p + 3] > 200 && px[p] < 60 && px[p + 1] < 60 && px[p + 2] < 60) {
        x1 = Math.min(x1, x); x2 = Math.max(x2, x); y1 = Math.min(y1, y); y2 = Math.max(y2, y);
      }
    }
    return { width: x2 - x1 + 1, height: y2 - y1 + 1 };
  });
/** Stitch count of the yarn that is not the background. */
const motifStitches = async (page: Page) => (await page.getByText(/^[\d,]+ 針，約/).allTextContents())[1];
const canvasPixel = (page: Page, x: number, y: number) =>
  page.getByTestId('chart').evaluate((el, [px, py]) => {
    const c = el as HTMLCanvasElement;
    const k = c.width / c.clientWidth;
    return [...c.getContext('2d')!.getImageData(px * k, py * k, 1, 1).data].slice(0, 3);
  }, [x, y]);

test('a circle stays round at the real proportions', async ({ page }) => {
  await createProject(page);
  await showAs(page, '成品預覽');
  await expect.poll(async () => (await circle(page)).width).toBeGreaterThan(50);
  const { width, height } = await circle(page);
  // The circle is 0.76 × 48 = 36 stitches wide; allow one stitch of difference
  expect(Math.abs(width - height)).toBeLessThanOrEqual(width / 36 + 1);
  // It really is the circle, not the whole 80-stitch fabric
  const fabric = (await page.getByTestId('chart').boundingBox())!.width;
  expect(width / fabric).toBeCloseTo(36 / 80, 1);
});

test('a picture follows the size, or is the same on all of them', async ({ page }) => {
  const stitches: string[][] = [];
  for (const way of [/^A /, /^B /]) {
    await createProject(page, undefined, '測試作品', way);
    await expect(page.getByText('織片 80 針 × 112 行')).toBeVisible();
    await goTo(page, '上色');
    const small = await motifStitches(page);
    await page.getByRole('button', { name: '尺寸 L', exact: true }).click();
    await expect(page.getByText('織片 120 針 × 168 行')).toBeVisible();
    stitches.push([small, await motifStitches(page)]);
  }
  const [[smallA, largeA], [smallB, largeB]] = stitches;
  expect(largeA).not.toBe(smallA);
  expect(smallB).toBe(smallA);
  expect(largeB).toBe(smallB);
});

test('paints, fills, picks and undoes', async ({ page }) => {
  await createProject(page);
  await goTo(page, '上色');
  const box = (await page.getByTestId('chart').boundingBox())!;
  // The middle of the stitch at 41, 40, away from the grid lines
  const middle = (at: number, stitches: number, length: number) => (Math.floor(at / ((length - 28) / stitches)) + 0.5) * ((length - 28) / stitches);
  const [x, y] = [middle(41, 80, box.width), middle(40, 112, box.height)];
  const before = await canvasPixel(page, x, y);

  await page.getByRole('button', { name: '畫筆' }).click();
  await page.getByRole('button', { name: '用 線 B 作畫' }).click();
  await page.mouse.move(box.x + 20, box.y + 40);
  await page.mouse.down();
  await page.mouse.move(box.x + 60, box.y + 40, { steps: 3 });
  await page.mouse.up();
  await expect.poll(() => canvasPixel(page, x, y)).not.toEqual(before);
  const painted = await motifStitches(page);

  // One drag is one undo step
  await page.getByRole('button', { name: '上一步' }).click();
  await expect.poll(() => canvasPixel(page, x, y)).toEqual(before);
  await page.getByRole('button', { name: '下一步' }).click();
  await expect.poll(() => motifStitches(page)).toBe(painted);

  await page.getByRole('button', { name: '取色' }).click();
  await page.mouse.click(box.x + 40, box.y + 120);
  await expect(page.getByRole('button', { name: '用 線 A 作畫' })).toHaveAttribute('aria-pressed', 'true');

  await page.getByRole('button', { name: '填滿' }).click();
  await page.getByRole('button', { name: '用 線 B 作畫' }).click();
  await page.mouse.click(box.x + 10, box.y + 200);
  await expect.poll(() => canvasPixel(page, 10, 205)).not.toEqual(before);
});

test('a new gauge keeps the drawing, and asks when it would cut something off', async ({ page }) => {
  await createProject(page);
  await goTo(page, '上色');
  const box = (await page.getByTestId('chart').boundingBox())!;
  await page.getByRole('button', { name: '畫筆' }).click();
  await page.getByRole('button', { name: '用 線 B 作畫' }).click();
  await page.mouse.click(box.x + 40, box.y + 40);
  // The metres change with the gauge, the stitches must not.
  const count = async () => (await motifStitches(page)).split(' ')[0];
  const edited = await count();

  await openProject(page);
  const gauge = page.getByLabel('10 cm 針數');
  await gauge.fill('24');
  await gauge.press('Enter');
  await expect(page.getByText('織片 96 針 × 112 行')).toBeVisible();
  expect(await count()).toBe(edited);

  await gauge.fill('14');
  await gauge.press('Enter');
  const question = page.getByRole('alertdialog', { name: '會切掉畫過的部分' });
  await question.getByRole('button', { name: '取消' }).click();
  await openProject(page);
  await expect(gauge).toHaveValue('24');
  expect(await count()).toBe(edited);

  await gauge.fill('14');
  await gauge.press('Enter');
  await question.getByRole('button', { name: '切掉' }).click();
  await expect(page.getByText('織片 56 針 × 112 行')).toBeVisible();
  await openProject(page);
  await page.getByRole('button', { name: '還原上一版' }).click();
  await expect(page.getByText('織片 96 針 × 112 行')).toBeVisible();
  expect(await count()).toBe(edited);
});

test('long floats are listed, and drawn only on request', async ({ page }) => {
  await createProject(page);
  await goTo(page, '上色');
  await expect(page.getByText(/處渡線超過 2.5 cm/)).toBeVisible();
  const before = await canvasPixel(page, 330, 240);
  await openDisplay(page);
  await page.getByLabel('標出渡線').check();
  const red = () => page.getByTestId('chart').evaluate((el) => {
    const c = el as HTMLCanvasElement;
    const px = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
    let n = 0;
    for (let i = 0; i < px.length; i += 4) if (px[i] > 230 && px[i + 1] < 60 && px[i + 2] < 100) n++;
    return n;
  });
  await expect.poll(red).toBeGreaterThan(100);
  await page.getByLabel('標出渡線').uncheck();
  await expect.poll(red).toBe(0);
  expect(await canvasPixel(page, 330, 240)).toEqual(before);
  await page.getByRole('button', { name: '嵌花' }).click();
  await expect(page.getByText(/處渡線超過/)).toHaveCount(0);
});

test('changes are kept after reloading', async ({ page }) => {
  await createProject(page);
  await goTo(page, '上色');
  await page.getByRole('button', { name: '嵌花' }).click();
  await expect(page.getByText('已儲存')).toBeVisible();
  await page.reload();
  await goTo(page, '上色');
  await expect(page.getByRole('button', { name: '嵌花' })).toHaveAttribute('aria-pressed', 'true');
});

test('zooming in keeps painting on the stitch under the pointer', async ({ page }) => {
  await createProject(page);
  await goTo(page, '上色');
  for (let i = 0; i < 4; i++) await page.getByRole('button', { name: '放大' }).click();
  await showAs(page, '成品預覽');
  await page.getByTestId('chart-scroll').evaluate((el) => {
    // The middle of the circle near the upper left corner of the window
    const [w, c] = [el.getBoundingClientRect(), el.querySelector('.chart-space')!.getBoundingClientRect()];
    el.scrollBy((c.left + c.right) / 2 - w.left - 60, (c.top + c.bottom) / 2 - w.top - 60);
  });
  const isDark = async (x: number, y: number) => (await canvasPixel(page, x, y))[0] < 60;
  await expect.poll(() => isDark(60, 60)).toBe(true); // inside the circle
  await page.getByRole('button', { name: '畫筆' }).click();
  await page.getByRole('button', { name: '用 線 A 作畫' }).click();
  const box = (await page.getByTestId('chart').boundingBox())!;
  await page.mouse.click(box.x + 60, box.y + 60);
  await expect.poll(() => isDark(60, 60)).toBe(false);
  expect(await isDark(60 + 40, 60)).toBe(true); // only that stitch
});

test('a very fast stroke is painted to its end', async ({ page }) => {
  await createProject(page);
  await goTo(page, '上色');
  const box = (await page.getByTestId('chart').boundingBox())!;
  const old = await canvasPixel(page, 90, 41);
  await page.getByRole('button', { name: '畫筆' }).click();
  await page.getByRole('button', { name: '用 線 B 作畫' }).click();
  await page.getByTestId('chart').evaluate((el, [x, y]) => {
    const fire = (type: string, dx: number) => el.dispatchEvent(new PointerEvent(type, {
      bubbles: true, pointerId: 1, button: 0, clientX: x + dx, clientY: y,
    }));
    HTMLElement.prototype.setPointerCapture = () => {}; // these fingers do not exist
    fire('pointerdown', 10);
    fire('pointermove', 100);
    fire('pointerup', 100);
  }, [box.x, box.y + 41]);
  await expect.poll(() => canvasPixel(page, 90, 41)).not.toEqual(old);
});

test('pinching with the fill tool does not fill', async ({ page }) => {
  await createProject(page);
  await goTo(page, '上色');
  await page.getByRole('button', { name: '填滿' }).click();
  await page.getByRole('button', { name: '用 線 B 作畫' }).click();
  const before = await motifStitches(page);
  await page.getByTestId('chart').evaluate((el) => {
    const box = el.getBoundingClientRect();
    const fire = (type: string, id: number, x: number) => el.dispatchEvent(new PointerEvent(type, {
      bubbles: true, pointerId: id, pointerType: 'touch', button: 0, clientX: box.left + x, clientY: box.top + 20,
    }));
    HTMLElement.prototype.setPointerCapture = () => {}; // these fingers do not exist
    fire('pointerdown', 1, 20);
    fire('pointerdown', 2, 80);
    fire('pointermove', 2, 120);
    fire('pointerup', 1, 20);
    fire('pointerup', 2, 120);
  });
  await page.waitForTimeout(200);
  expect(await motifStitches(page)).toBe(before);
  await expect(page.getByRole('button', { name: '上一步' })).toBeDisabled();
});

test('a second tab cannot overwrite newer work', async ({ page, context }) => {
  await createProject(page);
  const second = await context.newPage();
  await second.goto(page.url());
  await expect(second.getByTestId('chart')).toBeVisible();
  await goTo(page, '上色');
  await page.getByRole('button', { name: '嵌花' }).click();
  // The label still says 已儲存 for a moment after the click, so look at what is really stored.
  await expect.poll(() => second.evaluate(() => new Promise((resolve) => {
    const open = indexedDB.open('handy-threads');
    open.onsuccess = () => {
      const all = open.result.transaction('projects').objectStore('projects').getAll();
      all.onsuccess = () => resolve(all.result[0].design.technique);
    };
  }))).toBe('intarsia');
  await second.getByRole('button', { name: '照著織' }).click();
  await second.getByRole('button', { name: '+1 行' }).click();
  await expect(second.getByText(/在別的分頁/)).toBeVisible();
  await page.reload();
  await goTo(page, '上色');
  await expect(page.getByRole('button', { name: '嵌花' })).toHaveAttribute('aria-pressed', 'true');
});
