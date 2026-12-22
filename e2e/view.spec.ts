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
  await expect.poll(() => page.getByTestId('chart-scroll').evaluate((el) => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight)).toBe(true);
});
