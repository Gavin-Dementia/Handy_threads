import { expect, test } from 'vitest';
import { extractPalette, isCutOut } from './palette';
import type { RgbaImage } from './types';

function image(colors: [number, number, number, number][]): RgbaImage {
  return { width: colors.length, height: 1, data: new Uint8ClampedArray(colors.flat()) };
}
const R: [number, number, number, number] = [255, 0, 0, 255];
const U: [number, number, number, number] = [0, 0, 255, 255];
const sorted = (p: number[][]) => p.map((c) => c.join()).sort();

test('finds the two colours of a two-colour image', () => {
  const p = extractPalette(image([R, U, R, U]), 2);
  expect(sorted(p)).toEqual(['0,0,255', '255,0,0']);
});
test('orders colours by how much of the image they cover', () => {
  expect(extractPalette(image([U, R, R, R]), 2)[0]).toEqual([255, 0, 0]);
});
test('is deterministic', () => {
  const noisy = image(Array.from({ length: 500 }, (_, i) => [(i * 37) % 256, (i * 91) % 256, (i * 13) % 256, 255]));
  expect(extractPalette(noisy, 6)).toEqual(extractPalette(noisy, 6));
  expect(extractPalette(noisy, 6)).toHaveLength(6);
});
test('returns fewer colours when the image has fewer', () => {
  expect(extractPalette(image([R, R]), 4)).toEqual([[255, 0, 0]]);
});
test('limits the count to 1–12', () => {
  const many = image(Array.from({ length: 200 }, (_, i) => [(i * 53) % 256, (i * 97) % 256, (i * 29) % 256, 255]));
  expect(extractPalette(many, 40)).toHaveLength(12);
  expect(extractPalette(many, 0)).toHaveLength(1);
});
test('ignores transparent pixels and survives an empty image', () => {
  expect(extractPalette(image([R, [0, 255, 0, 0]]), 4)).toEqual([[255, 0, 0]]);
  expect(extractPalette(image([[0, 0, 0, 0]]), 4)).toEqual([[255, 255, 255]]);
});

test('tells a picture with its background removed from one with a soft edge', () => {
  const picture = (clear: number) => ({
    width: 100, height: 1, data: Uint8ClampedArray.from({ length: 400 }, (_, i) => (i % 4 === 3 && i / 4 < clear ? 0 : 255)),
  });
  expect(isCutOut(picture(0))).toBe(false);
  expect(isCutOut(picture(1))).toBe(false);
  expect(isCutOut(picture(30))).toBe(true);
});

test('shades nobody can tell apart are one colour, however many are asked for', () => {
  const shades = [[208, 32, 64], [209, 32, 64], [208, 33, 65], [207, 31, 63]];
  const image = { width: 4, height: 1, data: Uint8ClampedArray.from(shades.flatMap((s) => [...s, 255])) };
  expect(extractPalette(image, 4)).toHaveLength(1);
});

/** Shapes with a soft edge, like every picture saved by a drawing program. */
function soft(size: number, at: (x: number, y: number) => number[]): RgbaImage {
  const data = new Uint8ClampedArray(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const sum = [0, 0, 0];
      for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) at(x + (i + 0.5) / 4, y + (j + 0.5) / 4).forEach((v, k) => { sum[k] += v / 16; });
      data.set([...sum.map(Math.round), 255], (y * size + x) * 4);
    }
  }
  return { width: size, height: size, data };
}
const inside = (x: number, y: number, r: number) => (x - 100) ** 2 + (y - 100) ** 2 < r * r;

test.each([1, 4])('the mixed colours at an edge are not colours of the picture, at %i times the size', (k) => {
  const circles = soft(200 * k, (x, y) => (inside(x / k, y / k, 40) ? [200, 30, 40] : inside(x / k, y / k, 70) ? [0, 0, 0] : [255, 255, 255]));
  expect(sorted(extractPalette(circles, 8))).toEqual(['0,0,0', '200,30,40', '255,255,255']);
});
test('a colour of its own is kept, even when it lies between two others or only forms a thin line', () => {
  const bands = soft(200, (x) => (x < 80 ? [0, 0, 0] : x < 90 ? [128, 128, 128] : [255, 255, 255]));
  expect(sorted(extractPalette(bands, 3))).toEqual(['0,0,0', '128,128,128', '255,255,255']);
  const line = soft(200, (x) => (x >= 80 && x < 81 ? [0, 0, 0] : [255, 255, 255]));
  expect(sorted(extractPalette(line, 2))).toEqual(['0,0,0', '255,255,255']);
});
test('shading is not mistaken for an edge', () => {
  const shaded = soft(200, (x) => [x, x, x]);
  expect(extractPalette(shaded, 5)).toHaveLength(5);
});
