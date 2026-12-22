import { describe, expect, test } from 'vitest';
import { versionGrid } from './blocks';
import { buildChart, floodCells, removeYarn, setCells } from './chart';
import { TRANSPARENT } from './grid';
import { makeBlankDesign, makeDesign, makePlacement, makeVersion, makeYarn } from './testing';
import type { Design } from './types';

const cell = (d: Design, id: string, col: number, row: number) => {
  const { grid } = buildChart(d, id);
  return grid.cells[row * grid.cols + col];
};
const at = (col: number, row: number) => ({ col, row });

describe('buildChart', () => {
  test('surrounds a block with background', () => {
    const d = makeDesign();
    expect(cell(d, 's', 15, 30)).toBe(0);
    expect(cell(d, 's', 16, 30)).toBe(1);
    expect(cell(d, 's', 63, 30)).toBe(1);
    expect(cell(d, 's', 64, 30)).toBe(0);
    expect(cell(d, 's', 20, 21)).toBe(0);
    expect(cell(d, 's', 20, 22)).toBe(1);
  });
  test('shows a version by itself', () => {
    const { grid } = buildChart(makeDesign(), 'v-s');
    expect([grid.cols, grid.rows, new Set(grid.cells)]).toEqual([48, 67, new Set([1])]);
  });
  test('a transparent cell takes on whatever background is chosen', () => {
    const d = setCells(makeDesign(), 'v-s', [at(4, 8)], TRANSPARENT);
    expect(cell(d, 's', 20, 30)).toBe(0);
    const three = { ...d, yarns: [...d.yarns, makeYarn('紅', [200, 0, 0])], backgroundIndex: 2 };
    expect(cell(three, 's', 20, 30)).toBe(2);
    expect(cell(three, 's', 21, 30)).toBe(1);
  });
});

describe('painting', () => {
  test('on the fabric belongs to one size and stays when the block moves', () => {
    const d = setCells(makeDesign(), 's', [at(20, 30)], 0);
    expect(cell(d, 's', 20, 30)).toBe(0);
    expect(buildChart(d, 'm')).toEqual(buildChart(makeDesign(), 'm'));
    const moved = { ...d, placements: { ...d.placements, s: [{ ...d.placements.s[0], right: 17 }] } };
    expect([cell(moved, 's', 19, 30), cell(moved, 's', 20, 30), cell(moved, 's', 21, 30)]).toEqual([1, 0, 1]);
  });
  test('in a version shows wherever it is placed, and nowhere else', () => {
    const d = setCells(makeDesign(), 'v-s', [at(0, 0)], 0);
    expect(cell(d, 's', 16, 22)).toBe(0);
    expect(cell(d, 's', 17, 22)).toBe(1);
    expect(d.paint).toEqual({});
    expect(buildChart(d, 'm')).toEqual(buildChart(makeDesign(), 'm'));
  });
  test('can be taken away again, which shows the block', () => {
    const d = setCells(setCells(makeDesign(), 's', [at(20, 30), at(0, 0)], 0), 's', [at(20, 30)], TRANSPARENT);
    expect(cell(d, 's', 20, 30)).toBe(1);
    expect(d.paint.s.marks).toEqual({});
  });
  test('with the background covers a block, but leaves no mark on bare fabric', () => {
    const d = setCells(makeDesign(), 's', [at(20, 30), at(0, 0)], 0);
    expect(d.paint.s.marks).toEqual({ 30: { 20: 0 } });
  });
  test('beyond the edge is ignored', () => {
    expect(setCells(makeDesign(), 's', [at(-1, 0), at(80, 0), at(0, 112)], 1).paint.s.marks).toEqual({});
  });
  test('does not mutate the design', () => {
    const d = makeDesign();
    setCells(d, 's', [at(0, 0)], 1);
    setCells(d, 'v-s', [at(0, 0)], 0);
    expect(d).toEqual(makeDesign());
  });
});

test('floodCells fills orthogonally connected stitches', () => {
  const grid = { cols: 3, rows: 2, cells: Uint8Array.from([0, 1, 0, 0, 1, 0]) };
  expect(floodCells(grid, 0, 0)).toEqual(expect.arrayContaining([{ col: 0, row: 0 }, { col: 0, row: 1 }]));
  expect(floodCells(grid, 0, 0)).toHaveLength(2);
});

describe('removeYarn', () => {
  const three = () => makeDesign({
    yarns: [makeYarn('a', [250, 0, 0]), makeYarn('b', [255, 0, 0]), makeYarn('c', [255, 255, 255])],
    backgroundIndex: 2,
  });
  test('turns painted cells into background and shifts later yarns', () => {
    let d = setCells(three(), 's', [at(20, 30), at(0, 0)], 1);
    d = setCells(d, 's', [at(21, 30)], 2);
    d = setCells(d, 's', [at(22, 30)], 0);
    const after = removeYarn(d, 1);
    expect(after.yarns.map((y) => y.id)).toEqual(['a', 'c']);
    expect(after.backgroundIndex).toBe(1);
    expect([20, 21, 22].map((c) => cell(after, 's', c, 30))).toEqual([1, 1, 0]);
    expect(after.paint.s.marks[0]).toEqual({});
  });
  test('gives the cells of a block to the closest yarn left', () => {
    const cells = [0, 1, TRANSPARENT];
    const design = (yarns: Design['yarns']) => ({
      ...three(), yarns, blocks: [{ id: 'x', name: 'x', pictureId: null, versions: [makeVersion('x1', 3, 1, cells)] }],
      placements: { s: [makePlacement('p', 'x1', 0, 0)] },
    });
    const left = (d: Design) => [...versionGrid(removeYarn(d, 1).blocks[0].versions[0]).cells];
    expect(left(design(three().yarns))).toEqual([0, 0, TRANSPARENT]);
    // Closest to the background: it becomes see-through like the rest of the background
    expect(left(design([makeYarn('a', [250, 0, 0]), makeYarn('b', [250, 250, 250]), makeYarn('c', [255, 255, 255])]))).toEqual([0, TRANSPARENT, TRANSPARENT]);
  });
  test('refuses to remove the background or the last yarn', () => {
    expect(() => removeYarn(three(), 2)).toThrow();
    expect(() => removeYarn(makeDesign({ yarns: [makeYarn('a', [0, 0, 0])] }), 0)).toThrow();
  });
});

test('one more stitch on a fully painted chart shares everything but its own row', () => {
  const all = Array.from({ length: 80 * 112 }, (_, i) => ({ col: i % 80, row: Math.floor(i / 80) }));
  const before = setCells(makeDesign(), 's', all, 1);
  const after = setCells(before, 's', [{ col: 30, row: 40 }], 0);
  const a = Object.values(before.paint.s.marks);
  const b = new Set(Object.values(after.paint.s.marks));
  expect(a).toHaveLength(112);
  expect(a.filter((r) => b.has(r))).toHaveLength(111);
});

describe('a blank chart', () => {
  test('is all background', () => {
    const { grid } = buildChart(makeBlankDesign(41, 30), 's');
    expect([grid.cols, grid.rows]).toEqual([41, 30]);
    expect(new Set(grid.cells)).toEqual(new Set([0]));
  });
  test('painting with the background yarn erases, so a new background leaves no patches', () => {
    let d = setCells(makeBlankDesign(), 's', [{ col: 3, row: 4 }, { col: 4, row: 4 }], 1);
    d = setCells(d, 's', [{ col: 3, row: 4 }, { col: 9, row: 9 }], 0);
    const { cells } = buildChart({ ...d, backgroundIndex: 1 }, 's').grid;
    expect(new Set(cells)).toEqual(new Set([1]));
  });
  test('deleting a yarn turns its stitches into plain background', () => {
    const yarns = [...makeDesign().yarns, makeYarn('紅', [200, 0, 0])];
    const d = removeYarn(setCells(makeBlankDesign(40, 40, { yarns }), 's', [{ col: 3, row: 4 }], 2), 2);
    expect(new Set(buildChart({ ...d, backgroundIndex: 1 }, 's').grid.cells)).toEqual(new Set([1]));
  });
  test('can be painted', () => {
    const d = setCells(makeBlankDesign(), 's', [{ col: 3, row: 4 }], 1);
    expect(buildChart(d, 's').grid.cells[4 * 40 + 3]).toBe(1);
  });
});

test('taking away paint that is not there changes nothing', () => {
  const painted = setCells(makeDesign(), 's', [{ col: 1, row: 1 }], 1);
  expect(setCells(painted, 's', [{ col: 5, row: 5 }], TRANSPARENT)).toBe(painted);
  expect(setCells(painted, 's', [{ col: 1, row: 1 }], TRANSPARENT)).not.toBe(painted);
});
