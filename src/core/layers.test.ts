import { describe, expect, test } from 'vitest';
import { buildChart } from './chart';
import { NO_STITCH, TRANSPARENT } from './grid';
import { applyInk, clearLayer, copyShapeToAll, copyStitchesToAll, eraseArea, startOver, toggleHighlight, type Ink } from './layers';
import { makeDesign } from './testing';
import type { Design } from './types';

const chart = (d: Design, id = 's') => buildChart(d, id);
const cell = (d: Design, col: number, row: number, id = 's') => {
  const { grid } = chart(d, id);
  return grid.cells[row * grid.cols + col];
};
const c = (col: number, row: number) => ({ col, row });
const none: Ink = { kind: 'none' };
const stitch = (id: string): Ink => ({ kind: 'stitch', id });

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
    const d = applyInk(makeDesign(), 's', [c(0, 0)], none);
    expect(cell(d, 0, 0, 'm')).toBe(0);
  });
  test('mirrors left and right', () => {
    const d = applyInk(makeDesign(), 's', [c(2, 5)], none, { mirror: true });
    expect(cell(d, 2, 5)).toBe(NO_STITCH);
    expect(cell(d, 77, 5)).toBe(NO_STITCH);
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
});

test('yarn ink paints colours, also mirrored', () => {
  const d = applyInk(makeDesign(), 's', [c(0, 0)], { kind: 'yarn', index: 1 }, { mirror: true });
  expect([cell(d, 0, 0), cell(d, 79, 0), cell(d, 1, 0)]).toEqual([1, 1, 0]);
  const back = applyInk(d, 's', [c(79, 0)], { kind: 'erase' }, { mirror: true });
  expect([cell(back, 0, 0), cell(back, 79, 0)]).toEqual([0, 0]);
});

test('inks work inside a block as well, mirrored within it', () => {
  const d = applyInk(makeDesign(), 'v-s', [c(0, 0)], { kind: 'erase' }, { mirror: true });
  const { cells } = buildChart(d, 'v-s').grid;
  expect([cells[0], cells[1], cells[47]]).toEqual([TRANSPARENT, 1, TRANSPARENT]);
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
  test('belongs to one size', () => {
    expect(lit(toggleHighlight(makeDesign(), 's', [c(1, 1)]), 'l')).toBe(0);
  });
});

test('a six-stitch cable is replaced when its last stitch is touched', () => {
  const d = applyInk(applyInk(makeDesign(), 's', [c(10, 4)], stitch('c33l')), 's', [c(15, 4)], stitch('purl'));
  expect(chart(d).stitches).toEqual([{ col: 15, row: 4, id: 'purl' }]);
});

describe('clearing', () => {
  const drawn = () => {
    let d = makeDesign();
    for (const id of ['s', 'm']) {
      d = applyInk(d, id, [c(1, 1)], { kind: 'yarn', index: 1 });
      d = applyInk(d, id, [c(2, 2)], stitch('purl'));
      d = applyInk(d, id, [c(3, 3)], { kind: 'none' });
      d = toggleHighlight(d, id, [c(4, 4)]);
    }
    return d;
  };
  const keys = { picture: 'placements', color: 'paint', stitch: 'stitches', shape: 'shapes' } as const;
  test.each(['picture', 'color', 'stitch', 'shape'] as const)('%s: only that, only on this size', (what) => {
    const d = drawn();
    const after = clearLayer(d, 's', what);
    const key = keys[what];
    expect(after[key].s).toBeUndefined();
    expect(after).toEqual({ ...d, [key]: after[key] });
    expect(after[key].m).toBe(d[key].m);
    expect(clearLayer(after, 's', what)).toBe(after);
  });
  test('starting over empties every size but keeps blocks, yarns, sizes and gauge', () => {
    const d = drawn();
    const after = startOver(d);
    expect(after).toEqual({ ...d, placements: {}, paint: {}, stitches: {}, shapes: {}, highlights: {} });
    expect(startOver(after)).toBe(after);
  });
});

describe('eraseArea', () => {
  const area = [c(1, 1), c(2, 1), c(3, 1)];
  test('takes away what one layer holds there and leaves the others', () => {
    let d = applyInk(makeDesign(), 's', [c(2, 1), c(9, 9)], stitch('purl'));
    d = applyInk(d, 's', [c(3, 1)], none);
    d = applyInk(d, 's', [c(1, 1)], { kind: 'yarn', index: 1 });
    const stitches = eraseArea(d, 's', 'stitch', area);
    expect(chart(stitches).stitches).toHaveLength(1);
    expect(stitches.shapes).toBe(d.shapes);
    expect(cell(eraseArea(d, 's', 'shape', area), 3, 1)).not.toBe(NO_STITCH);
    expect(eraseArea(d, 's', 'color', area).paint.s.marks).toEqual({});
  });
  test('returns the same design when nothing is there', () => {
    const d = makeDesign();
    const drawn = applyInk(d, 's', [c(9, 9)], stitch('purl'));
    for (const layer of ['color', 'stitch', 'shape'] as const) {
      expect(eraseArea(d, 's', layer, area)).toBe(d);
      expect(eraseArea(drawn, 's', layer, area)).toBe(drawn);
    }
  });
  test('makes a part of a block see-through', () => {
    const d = makeDesign();
    const id = d.blocks[0].versions[0].id;
    const erased = eraseArea(d, id, 'color', area);
    expect(cell(erased, 2, 1, id)).toBe(TRANSPARENT);
    expect(eraseArea(erased, id, 'color', area)).toBe(erased);
  });
});

describe('stitches for the other sizes', () => {
  // S has 80 x 112 stitches, M 100 x 140
  test('keep their size, count rows from the bottom and stay around the middle', () => {
    const d = applyInk(applyInk(makeDesign(), 's', [c(38, 111)], stitch('c22l')), 's', [c(0, 0)], stitch('purl'));
    const { design, left } = copyStitchesToAll(d, 's');
    expect(chart(design, 'm').stitches).toEqual([{ col: 10, row: 28, id: 'purl' }, { col: 48, row: 139, id: 'c22l' }]);
    expect(design.stitches.s).toBe(d.stitches.s);
    expect(left).toBe(0);
  });
  test('are left out where they do not fit, whole cables only', () => {
    // The left edge of S is column 10 of M
    const d = applyInk(makeDesign(), 'm', [c(10, 139), c(12, 139), c(50, 0)], stitch('purl'));
    const { design, left } = copyStitchesToAll(applyInk(d, 'm', [c(7, 100)], stitch('c22l')), 'm');
    expect(chart(design, 's').stitches).toEqual([{ col: 0, row: 111, id: 'purl' }, { col: 2, row: 111, id: 'purl' }]);
    expect(left).toBe(2);
  });
  test('replace what is there', () => {
    const d = applyInk(applyInk(makeDesign(), 's', [c(40, 111)], stitch('purl')), 'm', [c(1, 1)], stitch('purl'));
    expect(chart(copyStitchesToAll(d, 's').design, 'm').stitches).toEqual([{ col: 50, row: 139, id: 'purl' }]);
  });
});
