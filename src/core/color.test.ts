import { expect, test } from 'vitest';
import { linearToOklab, nearestColorIndex, srgbToLinear } from './color';

test('sRGB to linear covers the full range', () => {
  expect(srgbToLinear(0)).toBe(0);
  expect(srgbToLinear(255)).toBeCloseTo(1);
  expect(srgbToLinear(188)).toBeCloseTo(0.5, 1);
});
test('white is [1, 0, 0] in OKLab', () => {
  const [l, a, b] = linearToOklab([1, 1, 1]);
  expect(l).toBeCloseTo(1, 3);
  expect(a).toBeCloseTo(0, 3);
  expect(b).toBeCloseTo(0, 3);
});
test('ties go to the first matching yarn', () => {
  expect(nearestColorIndex([1, 0, 0], [[0, 0, 255], [255, 0, 0], [255, 0, 0]])).toBe(1);
});
