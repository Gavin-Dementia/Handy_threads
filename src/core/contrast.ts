import { srgbToLinear, srgbToOklab } from './color';
import type { Rgb } from './types';

const BLACK: Rgb = [0, 0, 0];
const WHITE: Rgb = [255, 255, 255];
/** OKLab distance below which two yarns are hard to tell apart on a chart. */
const SIMILAR = 0.16;

const luminance = ([r, g, b]: Rgb) => 0.2126 * srgbToLinear(r) + 0.7152 * srgbToLinear(g) + 0.0722 * srgbToLinear(b);

/** WCAG contrast: 1 is invisible, 21 is black on white. */
export function contrast(a: Rgb, b: Rgb): number {
  const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
}

export const mix = (from: Rgb, to: Rgb, amount: number): Rgb =>
  from.map((v, i) => Math.round(v * (1 - amount) + to[i] * amount)) as Rgb;

/** Black or white, whichever stands out most from the least favourable colour. */
export function strongestInk(...colors: Rgb[]): Rgb {
  const worst = (ink: Rgb) => Math.min(...colors.map((c) => contrast(ink, c)));
  return worst(BLACK) >= worst(WHITE) ? BLACK : WHITE;
}

/** A lighter or darker shade of `base`, just far enough away to be seen on it. */
export function lineColor(base: Rgb, wanted: number): Rgb {
  const target = strongestInk(base);
  for (let amount = 0.01; amount < 1; amount += 0.01) {
    const shade = mix(base, target, amount);
    if (contrast(shade, base) >= wanted) return shade;
  }
  return target;
}

export function areSimilar(a: Rgb, b: Rgb): boolean {
  const [x, y] = [srgbToOklab(a), srgbToOklab(b)];
  return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]) < SIMILAR;
}
