import { describe, expect, test } from 'vitest';
import { buildChart, dropEdits, staleEditKeys } from './chart';
import { NO_STITCH } from './grid';
import { applyInk, copyShapeToAll, fitShapes, toggleHighlight, type Ink } from './layers';
import { makeDesign } from './testing';
import type { Design, RgbaImage } from './types';

const white: RgbaImage = { width: 1, height: 1, data: new Uint8ClampedArray([255, 255, 255, 255]) };
const chart = (d: Design, id = 's') => buildChart(d, white, id);
const cell = (d: Design, col: number, row: number, id = 's') => {
  const { grid } = chart(d, id);
  return grid.cells[row * grid.cols + col];
};
const c = (col: number, row: number) => ({ col, row });
const none: Ink = { kind: 'none' };
const stitch = (id: string): Ink => ({ kind: 'stitch', id });
const thick = { stitchesPer10cm: 14, rowsPer10cm: 20 };

describe('fabric shape', () => {
  test('removes stitches and brings them back with their colour', () => {
    const d = applyInk(makeDesign(), 's', [c(0, 0), c(20, 30)], none);
    expect(cell(d, 0, 0)).toBe(NO_STITCH);
    expect(cell(d, 20, 30)).toBe(NO_STITCH);
    const back = applyInk(d, 's', [c(20, 30)], { kind: 'restore' });
    expect(cell(back, 20, 30)).toBe(1);
    expect(cell(back, 0, 0)).toBe(NO_STITCH);
  });
  test('belongs to one size', () => {
    const d = applyInk(makeDesign({ mode: 'fixed' }), 's', [c(0, 0)], none);
    expect(cell(d, 0, 0, 'm')).toBe(0);
  });
  test('mirrors left and right', () => {
    const d = applyInk(makeDesign(), 's', [c(2, 5)], none, { mirror: true });
    expect(cell(d, 2, 5)).toBe(NO_STITCH);
    expect(cell(d, 77, 5)).toBe(NO_STITCH);
  });
  test('scales to the new stitch count instead of being lost', () => {
    const top = Array.from({ length: 80 * 28 }, (_, i) => c(i % 80, Math.floor(i / 80))); // top quarter
    const d = applyInk(makeDesign(), 's', top, none);
    const after = { ...d, gauge: thick };
    expect(staleEditKeys(d, after)).toEqual([]);
    const { grid } = chart(fitShapes(after));
    expect(grid.rows).toBe(80);
    expect(grid.cells.filter((x) => x === NO_STITCH)).toHaveLength(56 * 20);
  });
  test('can be copied to every size, in proportion', () => {
    const half = Array.from({ length: 40 * 112 }, (_, i) => c(i % 40, Math.floor(i / 40)));
    const d = copyShapeToAll(applyInk(makeDesign(), 's', half, none), 's');
    const { grid } = chart(d, 'l');
    expect(grid.cells.filter((x) => x === NO_STITCH)).toHaveLength(60 * 168);
  });
});

describe('stitch symbols', () => {
  test('are placed and cleared', () => {
    const d = applyInk(makeDesign(), 's', [c(3, 4)], stitch('purl'));
    expect(chart(d).stitches).toEqual([{ col: 3, row: 4, id: 'purl' }]);
    expect(chart(applyInk(d, 's', [c(3, 4)], { kind: 'clearStitch' })).stitches).toEqual([]);
  });
  test('a cable covers its width from the touched cell, and stays on the fabric', () => {
    const d = applyInk(makeDesign(), 's', [c(10, 4), c(11, 4)], stitch('c22l'));
    expect(chart(d).stitches).toEqual([{ col: 10, row: 4, id: 'c22l' }]);
    expect(chart(applyInk(makeDesign(), 's', [c(78, 4)], stitch('c22l'))).stitches).toEqual([]);
  });
  test('a filled area is tiled with whole cables only', () => {
    const area = Array.from({ length: 10 }, (_, i) => c(i, 0));
    const d = applyInk(makeDesign(), 's', area, stitch('c22l'), { whole: true });
    expect(chart(d).stitches.map((s) => s.col)).toEqual([0, 4]);
  });
  test('anything placed on part of a cable replaces the cable', () => {
    let d = applyInk(makeDesign(), 's', [c(10, 4)], stitch('c22l'));
    d = applyInk(d, 's', [c(12, 4)], stitch('purl'));
    expect(chart(d).stitches).toEqual([{ col: 12, row: 4, id: 'purl' }]);
    d = applyInk(d, 's', [c(9, 4)], stitch('c22l'));
    expect(chart(d).stitches).toEqual([{ col: 9, row: 4, id: 'c22l' }]);
  });
  test('mirroring swaps the leaning direction', () => {
    const d = applyInk(makeDesign(), 's', [c(2, 0)], stitch('k2tog'), { mirror: true });
    expect(chart(d).stitches).toEqual([{ col: 2, row: 0, id: 'k2tog' }, { col: 77, row: 0, id: 'ssk' }]);
    const cable = applyInk(makeDesign(), 's', [c(2, 0)], stitch('c22l'), { mirror: true });
    expect(chart(cable).stitches).toEqual([{ col: 2, row: 0, id: 'c22l' }, { col: 74, row: 0, id: 'c22r' }]);
  });
  test('disappear where there is no fabric', () => {
    let d = applyInk(makeDesign(), 's', [c(10, 4)], stitch('c22l'));
    d = applyInk(d, 's', [c(12, 4)], none);
    expect(chart(d).stitches).toEqual([]);
  });
  test('are protected when the stitch count changes', () => {
    const d = applyInk(makeDesign(), 's', [c(3, 4)], stitch('purl'));
    expect(staleEditKeys(d, { ...d, gauge: thick })).toEqual(['stitch:s']);
    expect(staleEditKeys(d, { ...d, imageDataUrl: 'data:image/png;base64,BB' })).toEqual([]);
    expect(chart(dropEdits(d, ['stitch:s'])).stitches).toEqual([]);
  });
});

test('yarn ink paints colours, also mirrored', () => {
  const d = applyInk(makeDesign(), 's', [c(0, 0)], { kind: 'yarn', index: 1 }, { mirror: true });
  expect([cell(d, 0, 0), cell(d, 79, 0), cell(d, 1, 0)]).toEqual([1, 1, 0]);
});

describe('highlight', () => {
  const lit = (d: Design, id = 's') => chart(d, id).highlight?.reduce((n, x) => n + x, 0) ?? 0;
  test('is switched per part, and a second time switches it off', () => {
    const part = [c(1, 1), c(2, 1)];
    const on = toggleHighlight(makeDesign(), 's', part);
    expect(on.outline).toBe('picked');
    expect(lit(on)).toBe(2);
    expect(chart(on).highlight![80 + 1]).toBe(1);
    expect(lit(toggleHighlight(on, 's', part))).toBe(0);
  });
  test('a partly lit area becomes fully lit', () => {
    const d = toggleHighlight(toggleHighlight(makeDesign(), 's', [c(1, 1)]), 's', [c(1, 1), c(2, 1)]);
    expect(lit(d)).toBe(2);
  });
  test('belongs to one size and follows a new stitch count', () => {
    const half = Array.from({ length: 40 * 112 }, (_, i) => c(i % 40, Math.floor(i / 40)));
    const d = toggleHighlight(makeDesign(), 's', half);
    expect(lit(d, 'l')).toBe(0);
    expect(lit(fitShapes({ ...d, gauge: thick }))).toBe(28 * 80);
  });
});

test('a six-stitch cable is replaced when its last stitch is touched', () => {
  const d = applyInk(applyInk(makeDesign(), 's', [c(10, 4)], stitch('c33l')), 's', [c(15, 4)], stitch('purl'));
  expect(chart(d).stitches).toEqual([{ col: 15, row: 4, id: 'purl' }]);
});
