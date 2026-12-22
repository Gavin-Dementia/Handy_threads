import { describe, expect, test } from 'vitest';
import { rasterize, removeIsolated } from './rasterize';
import type { Rgb, RgbaImage } from './types';

type Px = [number, number, number, number];
const B: Px = [0, 0, 0, 255];
const W: Px = [255, 255, 255, 255];
const img = (width: number, height: number, px: Px[]): RgbaImage => ({
  width, height, data: new Uint8ClampedArray(px.flat()),
});
const pal: Rgb[] = [[0, 0, 0], [255, 255, 255], [188, 188, 188], [156, 156, 156]];
const cells = (g: { cells: Uint8Array }) => [...g.cells];

describe('rasterize', () => {
  test('averages in linear light', () => {
    expect(cells(rasterize(img(2, 1, [B, W]), 1, 1, pal, 0))).toEqual([2]);
  });
  test('weights boundary pixels by covered area', () => {
    // left cell = black + half white = 1/3 linear (sRGB 156)
    expect(cells(rasterize(img(3, 1, [B, W, W]), 2, 1, pal, 0))).toEqual([3, 1]);
  });
  test('mostly transparent cells become background', () => {
    const clear: Px = [255, 255, 255, 0];
    expect(cells(rasterize(img(3, 1, [clear, clear, W]), 1, 1, pal, 0))).toEqual([0]);
  });
  test('weights colour by alpha', () => {
    // hidden black under full transparency must not darken the white
    expect(cells(rasterize(img(2, 1, [W, [0, 0, 0, 0]]), 1, 1, pal, 0))).toEqual([1]);
  });
  test('enlarges a tiny image', () => {
    expect(cells(rasterize(img(1, 1, [W]), 3, 3, pal, 0))).toEqual(Array(9).fill(1));
  });
  test('keeps rows in order from the top', () => {
    expect(cells(rasterize(img(1, 2, [B, W]), 1, 2, pal, 0))).toEqual([0, 1]);
  });
  test('handles the largest chart within two seconds', () => {
    const big = { width: 2000, height: 2000, data: new Uint8ClampedArray(16_000_000).fill(200) };
    const start = performance.now();
    rasterize(big, 500, 800, pal, 0);
    expect(performance.now() - start).toBeLessThan(2000);
  });
});

describe('removeIsolated', () => {
  const grid = (cols: number, rows: number, c: number[]) => ({ cols, rows, cells: Uint8Array.from(c) });
  test('replaces a lone stitch with its most common neighbour', () => {
    const g = grid(3, 3, [0, 0, 0, 0, 1, 0, 0, 0, 0]);
    expect(cells(removeIsolated(g))).toEqual(Array(9).fill(0));
    expect(g.cells[4]).toBe(1);
  });
  test('breaks neighbour ties toward the lower index', () => {
    expect(removeIsolated(grid(3, 3, [2, 2, 1, 2, 0, 1, 2, 1, 1])).cells[4]).toBe(1);
  });
  test('keeps stitches that touch their own colour', () => {
    expect(cells(removeIsolated(grid(2, 2, [1, 1, 0, 0])))).toEqual([1, 1, 0, 0]);
  });
  test('judges every cell on the original chart', () => {
    expect(cells(removeIsolated(grid(3, 1, [0, 1, 0])))).toEqual([1, 0, 1]);
  });
  test('leaves a one-stitch chart alone', () => {
    expect(cells(removeIsolated(grid(1, 1, [1])))).toEqual([1]);
  });
});
