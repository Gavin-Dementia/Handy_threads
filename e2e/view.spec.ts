import { expect, test, type Page } from '@playwright/test';
import { chartBox, createProject, goTo } from './helpers';

const zoomIn = (page: Page) => page.getByRole('button', { name: '放大' }).click();
const scrolled = (page: Page) => page.getByTestId('chart-scroll').evaluate((el) => [el.scrollLeft, el.scrollTop]);
const drag = async (page: Page, dx: number, dy: number) => {
  const box = (await page.getByTestId('chart').boundingBox())!;
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx, y + dy, { steps: 4 });
  await page.mouse.up();
};

for (const deviceScaleFactor of [1, 1.1, 1.25, 1.5, 2]) {
  test.describe(`display scaled to ${deviceScaleFactor * 100}%`, () => {
    test.use({ deviceScaleFactor, viewport: { width: 1536, height: 730 } });
    test('grid lines stay sharp while zooming', async ({ page }) => {
      await createProject(page);
      await page.getByRole('button', { name: '符合畫面' }).click();
      for (let n = 0; n < 4; n++) {
        const { off, shades } = await page.getByTestId('chart').evaluate((el) => {
          const c = el as HTMLCanvasElement;
          const b = c.getBoundingClientRect();
          const k = devicePixelRatio;
          // Every canvas pixel has to land on exactly one pixel of the screen.
          const off = Math.max(...[b.left * k, b.top * k].map((v) => Math.abs(v - Math.round(v))), Math.abs(b.width * k - c.width), Math.abs(b.height * k - c.height));
          // A strip of white knitting: paper, thin lines and thick lines, nothing in between.
          const px = c.getContext('2d')!.getImageData(0, Math.round(20 * k), Math.round(60 * k), Math.round(30 * k)).data;
          const shades = new Set<number>();
          for (let i = 0; i < px.length; i += 4) shades.add(px[i]);
          return { off, shades: shades.size };
        });
        expect(off).toBeLessThan(0.02);
        expect(shades).toBeLessThanOrEqual(3);
        await zoomIn(page);
      }
    });
  });
}

for (const deviceScaleFactor of [1, 1.25, 1.5]) {
  test.describe(`display scaled to ${deviceScaleFactor * 100}%`, () => {
    test.use({ deviceScaleFactor, viewport: { width: 1536, height: 900 } });
    test('grid lines are evenly spaced while zooming', async ({ page }) => {
      await createProject(page);
      let checked = 0;
      for (let n = 0; n < 6; n++) {
        const gaps = await page.getByTestId('chart').evaluate((el) => {
          const c = el as HTMLCanvasElement;
          const ctx = c.getContext('2d')!;
          /** Distances between the beginnings of lines, along white knitting near the edge. The window may cut the first one. */
          const along = (vertical: boolean) => {
            const length = Math.round((vertical ? c.height : c.width) - 40 * devicePixelRatio);
            // Try a few places; the one with the fewest dark pixels lies between two lines.
            let best: number[] = [];
            let least = Infinity;
            for (let at = 2; at < 40; at++) {
              const px = vertical ? ctx.getImageData(at, 0, 1, length).data : ctx.getImageData(0, at, length, 1).data;
              const line = Array.from({ length }, (_, i) => px[i * 4] < 250);
              const dark = line.filter(Boolean).length;
              if (dark < least) [least, best] = [dark, line.flatMap((on, i) => (on && i > 0 && !line[i - 1] ? [i] : []))];
            }
            return [...new Set(best.slice(1).map((v, i) => v - best[i]))];
          };
          return { rows: along(true), cols: along(false) };
        });
        // Far out there are only the lines of every tenth stitch
        if (Math.max(...gaps.rows) < 40 * deviceScaleFactor) {
          // The black circle hides lines, which leaves gaps of several whole stitches
          for (const [name, list] of Object.entries(gaps)) {
            const stitch = Math.min(...list);
            expect(list.filter((gap) => gap % stitch !== 0), `${name} ${list}, ${n} times +`).toEqual([]);
          }
          checked++;
        }
        await zoomIn(page);
      }
      expect(checked).toBeGreaterThan(2);
    });
  });
}

test('Ctrl and the wheel zoom the chart around the pointer, not the page', async ({ page }) => {
  await createProject(page);
  const box = (await page.getByTestId('chart').boundingBox())!;
  const [x, y] = [box.x + box.width * 0.3, box.y + box.height * 0.6];
  /** The stitch under the pointer, in fractions of the whole chart. */
  const under = () => page.locator('.chart-space').evaluate((el, [px, py]) => {
    const b = el.getBoundingClientRect();
    return { u: (px - b.left) / (b.width - 28), v: (py - b.top) / (b.height - 28), width: b.width };
  }, [x, y]);
  const prevented = page.evaluate(() => new Promise((r) => addEventListener('wheel', (e) => r(e.defaultPrevented), { once: true })));
  await page.mouse.move(x, y);
  const small = (await under()).width;
  await page.keyboard.down('Control');
  // A chart narrower than its frame stays centred, so first fill the frame
  for (let i = 0; i < 8; i++) await page.mouse.wheel(0, -100);
  expect(await prevented).toBe(true);
  const frame = await page.getByTestId('chart-scroll').evaluate((el) => el.clientWidth);
  await expect.poll(async () => (await under()).width).toBeGreaterThan(frame);
  const settled = async () => {
    let last = -1;
    await expect.poll(async () => { const { width } = await under(); const same = width === last; last = width; return same; }).toBe(true);
    return under();
  };
  const before = await settled();
  for (let i = 0; i < 3; i++) await page.mouse.wheel(0, -100);
  await expect.poll(async () => (await under()).width).toBeGreaterThan(before.width * 1.3);
  const after = await settled();
  expect(Math.abs(after.u - before.u) * after.width).toBeLessThan(3);
  expect(Math.abs(after.v - before.v) * after.width).toBeLessThan(3);
  for (let i = 0; i < 25; i++) await page.mouse.wheel(0, 100);
  await page.keyboard.up('Control');
  await expect.poll(async () => (await under()).width).toBeLessThanOrEqual(small + 1);
  // Without Ctrl the wheel scrolls as usual
  await zoomIn(page);
  await zoomIn(page);
  await zoomIn(page);
  await page.mouse.move(x, y);
  const [, top] = await scrolled(page);
  const { width } = await under();
  await page.mouse.wheel(0, 60);
  await expect.poll(async () => (await scrolled(page))[1]).toBeGreaterThan(top);
  expect((await under()).width).toBe(width);
});

test('zooming never shows a frame drawn for the old position', async ({ page }) => {
  await createProject(page);
  for (let n = 0; n < 3; n++) {
    const same = await page.evaluate(async () => {
      const canvas = document.querySelector<HTMLCanvasElement>('[data-testid=chart]')!;
      document.querySelector<HTMLElement>('[aria-label=放大]')!.click();
      await new Promise<void>((r) => queueMicrotask(r));
      const first = canvas.toDataURL();
      for (let i = 0; i < 5; i++) await new Promise(requestAnimationFrame);
      return first === canvas.toDataURL();
    });
    expect(same).toBe(true);
  }
});

test('the chart can be dragged with the mouse, on both pages', async ({ page }) => {
  await createProject(page);
  await zoomIn(page);
  await zoomIn(page);
  await zoomIn(page);
  const [x, y] = await scrolled(page);
  await drag(page, -60, -40);
  await expect.poll(() => scrolled(page)).toEqual([x + 60, y + 40]);
  await drag(page, 60, 40);
  await expect.poll(() => scrolled(page)).toEqual([x, y]);
  // Drawing tools keep drawing
  await goTo(page, '上色');
  await page.getByRole('button', { name: '選取' }).click();
  await drag(page, -60, -40);
  expect(await scrolled(page)).toEqual([x, y]);

  await page.getByRole('button', { name: '照著織' }).click();
  await zoomIn(page);
  const knit = await scrolled(page);
  await drag(page, -50, 30);
  await expect.poll(() => scrolled(page)).toEqual([knit[0] + 50, knit[1] - 30]);
});

test('zooming out works at once after pressing + too often', async ({ page }) => {
  await createProject(page);
  for (let i = 0; i < 12; i++) await zoomIn(page);
  const width = () => page.getByTestId('chart-scroll').evaluate((el) => el.scrollWidth);
  const widest = await width();
  await page.getByRole('button', { name: '縮小' }).click();
  await expect.poll(width).toBeLessThan(widest);
});

test('on a computer the page stays put and each column scrolls by itself', async ({ page }) => {
  await createProject(page);
  await goTo(page, '上色');
  expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBe(0);
  const settings = page.locator('.mode-settings');
  await settings.evaluate((el) => el.scrollTo(0, el.scrollHeight));
  const gap = await settings.evaluate((el) => el.getBoundingClientRect().bottom - el.lastElementChild!.getBoundingClientRect().bottom);
  expect(gap).toBeGreaterThanOrEqual(0);
  expect(gap).toBeLessThan(40);
  // The last line under the chart can be reached too
  await page.getByText(/處渡線超過/).scrollIntoViewIfNeeded();
  await expect(page.getByText(/處渡線超過/)).toBeInViewport();
});

test('each remaining tool does what its name says', async ({ page }) => {
  await createProject(page);
  await goTo(page, '上色');
  const box = () => chartBox(page);
  const tool = (name: string) => page.getByRole('group', { name: '工具' }).getByRole('button', { name }).click();
  const count = async () => Number((await page.getByText(/^[\d,]+ 針，約/).nth(1).textContent())!.split(' ')[0].replaceAll(',', ''));
  const stroke = async (x1: number, y1: number, x2: number, y2: number) => {
    const b = await box();
    await page.mouse.move(b.x + x1, b.y + y1);
    await page.mouse.down();
    await page.mouse.move(b.x + x2, b.y + y2, { steps: 4 });
    await page.mouse.up();
  };
  await page.getByRole('button', { name: '用 線 B 作畫' }).click();
  const start = await count();
  // A level line is as many stitches as columns it crosses
  await tool('直線');
  const cell = ((await box()).width - 28) / 80;
  await stroke(cell * 2.5, 20, cell * 11.5, 20);
  await expect.poll(count).toBe(start + 10);
  // Mirrored: both halves
  await page.getByLabel('左右對稱').check();
  await stroke(cell * 2.5, 40, cell * 11.5, 40);
  await expect.poll(count).toBe(start + 30);
  await page.getByLabel('左右對稱').uncheck();
  // Upside down keeps the stitches
  await tool('選取');
  await stroke(cell, 10, cell * 14, 60);
  await page.getByRole('button', { name: '上下翻轉' }).click();
  await expect.poll(count).toBe(start + 30);
  await page.getByRole('button', { name: '取消選取' }).click();
  await expect(page.getByRole('group', { name: '選取的範圍' })).toHaveCount(0);
  // Eyedropper changes the colour in hand, not the chart
  await tool('取色');
  await page.mouse.click((await box()).x + cell * 40, (await box()).y + 250);
  await expect(page.getByRole('button', { name: '用 線 B 作畫' })).toHaveAttribute('aria-pressed', 'true');
  expect(await count()).toBe(start + 30);
  // Fits the frame again after zooming
  await zoomIn(page);
  await zoomIn(page);
  await page.getByRole('button', { name: '符合畫面' }).click();
  await expect.poll(() => page.getByTestId('chart-scroll').evaluate((el) => {
    const [w, c] = [el.getBoundingClientRect(), el.querySelector('.chart-space')!.getBoundingClientRect()];
    return c.left >= w.left && c.top >= w.top && c.right <= w.left + el.clientWidth && c.bottom <= w.top + el.clientHeight;
  })).toBe(true);
});
