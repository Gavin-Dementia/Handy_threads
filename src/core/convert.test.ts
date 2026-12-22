import { describe, expect, test } from 'vitest';
import { convert, countsFor, rowsForCols } from './convert';
import type { Rgb, RgbaImage } from './types';

const gauge = { stitchesPer10cm: 20, rowsPer10cm: 28 };
const [GREY, WHITE, RED]: Rgb[] = [[128, 128, 128], [255, 255, 255], [200, 0, 0]];
/** One pixel per letter: g grey, w white, r red, . nothing. */
const image = (...lines: string[]): RgbaImage => ({
  width: lines[0].length,
  height: lines.length,
  data: Uint8ClampedArray.from(lines.join('').split('').flatMap((c) => (c === '.' ? [0, 0, 0, 0] : [...{ g: GREY, w: WHITE, r: RED }[c]!, 255]))),
});

describe('countsFor', () => {
  test('follows the gauge', () => {
    expect(countsFor(24, 1, gauge)).toEqual({ cols: 48, rows: 67 });
    expect(countsFor(24, 0.5, gauge)).toEqual({ cols: 48, rows: 34 });
    expect(countsFor(0.01, 1, gauge)).toEqual({ cols: 1, rows: 1 });
  });
  test('shrinks what is over the limit without distorting it', () => {
    const tall = countsFor(24, 30, gauge);
    expect(tall.rows).toBeLessThanOrEqual(800);
    expect(tall.rows).toBeGreaterThan(700);
    expect(tall.rows / tall.cols / 1.4).toBeCloseTo(30, -1);
    const wide = countsFor(9999, 0.01, gauge);
    expect(wide.cols).toBeLessThanOrEqual(500);
  });
});
test('rowsForCols keeps the proportions of the picture', () => {
  expect(rowsForCols(48, 1, gauge)).toBe(67);
  expect(rowsForCols(1, 0.01, gauge)).toBe(1);
});

describe('convert', () => {
  test('picks the closest yarn; background and see-through parts become transparent', () => {
    expect(convert(image('gwr', '.rr'), { cols: 3, rows: 2 }, [GREY, WHITE, RED], 0, false)).toEqual([[1, -1, 1, 1, 1, 2], [1, -1, 2, 2]]);
    expect(convert(image('gwr'), { cols: 3, rows: 1 }, [GREY, WHITE, RED], 2, false)).toEqual([[1, 0, 1, 1, 1, -1]]);
  });
  test('can remove single stitches', () => {
    const dotted = image('www', 'wrw', 'www');
    const counts = { cols: 3, rows: 3 };
    expect(convert(dotted, counts, [GREY, WHITE, RED], 0, false)[1]).toEqual([1, 1, 1, 2, 1, 1]);
    expect(convert(dotted, counts, [GREY, WHITE, RED], 0, true)[1]).toEqual([3, 1]);
  });
});
