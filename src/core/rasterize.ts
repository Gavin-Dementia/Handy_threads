import { linearToOklab, nearestLab, srgbToLinear, srgbToOklab } from './color';
import type { Grid, Rgb, RgbaImage } from './types';

/** Source pixels covered by each target cell along one axis, with their covered fraction. */
function spans(source: number, target: number) {
  return Array.from({ length: target }, (_, i) => {
    const from = (i * source) / target;
    const to = ((i + 1) * source) / target;
    const first = Math.floor(from);
    const last = Math.min(source, Math.ceil(to));
    const weights: number[] = [];
    for (let p = first; p < last; p++) weights.push(Math.min(p + 1, to) - Math.max(p, from));
    return { first, weights };
  });
}

/** Area-averages the image in linear light, then picks the closest yarn for each stitch. */
export function rasterize(
  image: RgbaImage, cols: number, rows: number, palette: Rgb[], backgroundIndex: number,
): Grid {
  const { data, width } = image;
  const labs = palette.map(srgbToOklab);
  const xSpans = spans(width, cols);
  const ySpans = spans(image.height, rows);
  const cells = new Uint8Array(cols * rows);

  for (let row = 0; row < rows; row++) {
    const ys = ySpans[row];
    for (let col = 0; col < cols; col++) {
      const xs = xSpans[col];
      let r = 0, g = 0, b = 0, alpha = 0, area = 0;
      for (let j = 0; j < ys.weights.length; j++) {
        let p = ((ys.first + j) * width + xs.first) * 4;
        for (let i = 0; i < xs.weights.length; i++, p += 4) {
          const w = ys.weights[j] * xs.weights[i];
          const wa = (w * data[p + 3]) / 255;
          area += w;
          alpha += wa;
          r += wa * srgbToLinear(data[p]);
          g += wa * srgbToLinear(data[p + 1]);
          b += wa * srgbToLinear(data[p + 2]);
        }
      }
      cells[row * cols + col] =
        alpha < area * 0.5
          ? backgroundIndex
          : nearestLab(linearToOklab([r / alpha, g / alpha, b / alpha]), labs);
    }
  }
  return { cols, rows, cells };
}

/** Recolours stitches with no same-coloured orthogonal neighbour. Not repeated on its own output. */
export function removeIsolated(grid: Grid): Grid {
  const { cols, rows, cells } = grid;
  const out = cells.slice();
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const i = row * cols + col;
      const around: number[] = [];
      if (row > 0) around.push(cells[i - cols]);
      if (row < rows - 1) around.push(cells[i + cols]);
      if (col > 0) around.push(cells[i - 1]);
      if (col < cols - 1) around.push(cells[i + 1]);
      if (around.length === 0 || around.includes(cells[i])) continue;
      const count = (c: number) => around.filter((n) => n === c).length;
      out[i] = around.reduce((a, b) => (count(b) - count(a) || a - b) > 0 ? b : a);
    }
  }
  return { cols, rows, cells: out };
}
