import { describe, expect, test } from 'vitest';
import { canFlip, copyArea, eraseClip, flipArea, pasteClip, type Direction, type Layer } from './area';
import { buildChart, type CellPosition } from './chart';
import { NO_STITCH, TRANSPARENT } from './grid';
import { applyInk } from './layers';
import { makeBlankDesign, makeDesign } from './testing';
import type { Design } from './types';

const c = (col: number, row: number) => ({ col, row });
const chart = (d: Design) => buildChart(d, 's');
const cell = (d: Design, col: number, row: number) => chart(d).grid.cells[row * 40 + col];
const put = (d: Design, id: string, ...cells: CellPosition[]) => applyInk(d, 's', cells, { kind: 'stitch', id });
const paint = (d: Design, ...cells: CellPosition[]) => applyInk(d, 's', cells, { kind: 'yarn', index: 1 });
const cut = (d: Design, ...cells: CellPosition[]) => applyInk(d, 's', cells, { kind: 'none' });
const copy = (layer: Layer, d: Design, a: CellPosition, b: CellPosition) => copyArea(layer, chart(d), a, b);
const move = (layer: Layer, d: Design, a: CellPosition, b: CellPosition, to: CellPosition) => {
  const clip = copy(layer, d, a, b);
  return pasteClip(eraseClip(d, 's', clip, a), 's', clip, to);
};
const flip = (layer: Layer, d: Design, a: CellPosition, b: CellPosition, direction: Direction) =>
  flipArea(layer, d, 's', chart(d), a, b, direction)!;
const blank = makeBlankDesign();
/** One of everything around row 5. */
const mixed = () => cut(put(paint(blank, c(5, 5)), 'c22l', c(6, 5)), c(12, 5));

test('copies the same area whichever corner the drag started from', () => {
  const d = paint(blank, c(3, 3));
  expect(copy('color', d, c(4, 4), c(2, 2))).toEqual(copy('color', d, c(2, 2), c(4, 4)));
  expect(copy('color', d, c(2, 2), c(4, 4))).toMatchObject({ cols: 3, rows: 3 });
});

describe('colours', () => {
  test('flip both ways', () => {
    const d = paint(blank, c(0, 0));
    const right = flip('color', d, c(0, 0), c(2, 1), 'horizontal');
    expect([cell(right, 0, 0), cell(right, 2, 0)]).toEqual([0, 1]);
    const down = flip('color', d, c(0, 0), c(2, 1), 'vertical');
    expect([cell(down, 0, 0), cell(down, 0, 1)]).toEqual([0, 1]);
  });
  test('are pasted without holes and without what falls off the chart', () => {
    const clip = copy('color', cut(paint(blank, c(10, 10), c(11, 10)), c(11, 10)), c(10, 10), c(11, 10));
    const d = pasteClip(paint(blank, c(1, 0)), 's', clip, c(0, 0));
    expect([cell(d, 0, 0), cell(d, 1, 0)]).toEqual([1, 1]);
    expect(chart(pasteClip(blank, 's', clip, c(-1, 0))).grid.cells.some((x) => x !== 0)).toBe(false);
  });
  test('move without the stitches and holes on them', () => {
    const d = move('color', mixed(), c(4, 5), c(13, 5), c(4, 8));
    expect([cell(d, 5, 5), cell(d, 5, 8), cell(d, 12, 5), cell(d, 12, 8)]).toEqual([0, 1, NO_STITCH, 0]);
    expect(chart(d).stitches).toEqual([{ col: 6, row: 5, id: 'c22l' }]);
  });
});

describe('stitches', () => {
  test('are copied without the colours', () => {
    const d = pasteClip(mixed(), 's', copy('stitch', mixed(), c(4, 5), c(13, 5)), c(4, 8));
    expect(chart(d).stitches).toEqual([{ col: 6, row: 5, id: 'c22l' }, { col: 6, row: 8, id: 'c22l' }]);
    expect(cell(d, 5, 8)).toBe(0);
  });
  test('a cable that is only partly selected stays where it is', () => {
    const d = put(mixed(), 'purl', c(2, 5));
    expect(chart(move('stitch', d, c(2, 5), c(7, 5), c(2, 8))).stitches)
      .toEqual([{ col: 6, row: 5, id: 'c22l' }, { col: 2, row: 8, id: 'purl' }]);
  });
  test('change to their mirror image when flipped sideways', () => {
    const d = flip('stitch', put(put(blank, 'c22l', c(1, 5)), 'purl', c(6, 5)), c(0, 5), c(9, 5), 'horizontal');
    expect(chart(d).stitches).toEqual([{ col: 3, row: 5, id: 'purl' }, { col: 5, row: 5, id: 'c22r' }]);
  });
  test('are not flipped onto a cable that is only partly selected', () => {
    const d = put(put(blank, 'c22l', c(6, 5)), 'purl', c(2, 5));
    expect(flip('stitch', d, c(2, 5), c(7, 5), 'horizontal')).toBeNull();
    // Nothing lands on it here, so it simply stays
    expect(chart(flip('stitch', put(d, 'purl', c(5, 5)), c(4, 5), c(6, 5), 'horizontal')).stitches).toContainEqual({ col: 6, row: 5, id: 'c22l' });
  });
  test('cannot be turned upside down', () => {
    expect(canFlip('stitch', 'vertical')).toBe(false);
    expect(canFlip('stitch', 'horizontal')).toBe(true);
    expect(canFlip('color', 'vertical')).toBe(true);
    expect(canFlip('shape', 'vertical')).toBe(true);
  });
});

describe('shapes', () => {
  test('move without the colours', () => {
    const d = move('shape', mixed(), c(4, 5), c(13, 5), c(4, 8));
    expect([cell(d, 12, 5), cell(d, 12, 8), cell(d, 5, 5)]).toEqual([0, NO_STITCH, 1]);
  });
  test('flip', () => {
    const d = flip('shape', cut(blank, c(0, 0)), c(0, 0), c(2, 1), 'horizontal');
    expect([cell(d, 0, 0), cell(d, 2, 0)]).toEqual([0, NO_STITCH]);
  });
});

describe('inside a block', () => {
  const row = (d: Design) => [...buildChart(d, 'v-s').grid.cells.subarray(0, 5)];
  const holed = () => applyInk(makeDesign(), 'v-s', [c(1, 0)], { kind: 'erase' });
  test('moving leaves a hole, and holes are not carried along', () => {
    const clip = copyArea('color', buildChart(holed(), 'v-s'), c(0, 0), c(1, 0));
    expect(clip.items).toHaveLength(1);
    expect(row(eraseClip(holed(), 'v-s', clip, c(0, 0)))).toEqual([TRANSPARENT, TRANSPARENT, 1, 1, 1]);
  });
  test('flipping moves the hole', () => {
    const d = flipArea('color', holed(), 'v-s', buildChart(holed(), 'v-s'), c(0, 0), c(3, 0), 'horizontal')!;
    expect(row(d)).toEqual([1, 1, TRANSPARENT, 1, 1]);
  });
});
