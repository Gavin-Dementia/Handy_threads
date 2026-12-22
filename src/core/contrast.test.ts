import { expect, test } from 'vitest';
import { areSimilar, contrast, lineColor, strongestInk } from './contrast';
import type { Rgb } from './types';

const YARNS: Rgb[] = [[183, 38, 58], [150, 28, 45], [42, 18, 21], [110, 110, 115], [255, 244, 230], [0, 0, 0], [255, 255, 255], [255, 220, 0], [0, 0, 255]];

test('contrast runs from 1 to 21', () => {
  expect(contrast([5, 5, 5], [5, 5, 5])).toBe(1);
  expect(contrast([0, 0, 0], [255, 255, 255])).toBeCloseTo(21);
});
test('lines reach the wanted contrast on every yarn, without overshooting far', () => {
  for (const yarn of YARNS) {
    for (const wanted of [1.7, 3.5]) {
      const got = contrast(lineColor(yarn, wanted), yarn);
      expect(got, `${yarn}`).toBeGreaterThanOrEqual(wanted);
      expect(got, `${yarn}`).toBeLessThan(wanted * 1.35);
    }
  }
});
test('ink is black or white, whichever stands out from all given colours', () => {
  expect(strongestInk([255, 244, 230])).toEqual([0, 0, 0]);
  expect(strongestInk([183, 38, 58], [150, 28, 45])).toEqual([255, 255, 255]);
});
test('reds are similar, red and green of equal brightness are not', () => {
  expect(areSimilar([183, 38, 58], [150, 28, 45])).toBe(true);
  expect(areSimilar([183, 38, 58], [205, 62, 70])).toBe(true);
  expect(areSimilar([200, 40, 40], [30, 120, 40])).toBe(false);
  expect(areSimilar([255, 244, 230], [183, 38, 58])).toBe(false);
});
