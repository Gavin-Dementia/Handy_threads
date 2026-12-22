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
