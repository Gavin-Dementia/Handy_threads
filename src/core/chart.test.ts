import { describe, expect, test } from 'vitest';
import { buildChart, dropEdits, floodCells, removeYarn, setCells, staleEditKeys } from './chart';
import { makeDesign, makeYarn } from './testing';
import type { Design, RgbaImage } from './types';

const white: RgbaImage = { width: 1, height: 1, data: new Uint8ClampedArray([255, 255, 255, 255]) };
const cell = (d: Design, id: string, col: number, row: number) => {
  const { grid } = buildChart(d, white, id);
  return grid.cells[row * grid.cols + col];
};

describe('buildChart', () => {
  test('surrounds the motif with background', () => {
    const d = makeDesign();
    expect(cell(d, 's', 15, 30)).toBe(0);
    expect(cell(d, 's', 16, 30)).toBe(1);
    expect(cell(d, 's', 63, 30)).toBe(1);
    expect(cell(d, 's', 64, 30)).toBe(0);
    expect(cell(d, 's', 20, 21)).toBe(0);
    expect(cell(d, 's', 20, 22)).toBe(1);
  });
  test('clips a motif that is larger than the fabric', () => {
    const d = makeDesign({ motif: { baseSizeId: 's', widthCm: 60, topCm: -2, offsetXCm: 0 } });
    const { grid } = buildChart(d, white, 's');
    expect(grid.cells).toHaveLength(80 * 112);
    expect(grid.cells.every((c) => c === 1)).toBe(true);
  });
  test('changing a yarn colour does not disturb any stitch', () => {
    const d = makeDesign();
    const blue = { ...d, yarns: [d.yarns[0], { ...d.yarns[1], color: [10, 10, 200] as [number, number, number] }] };
    expect(buildChart(blue, white, 's').grid.cells).toEqual(buildChart(d, white, 's').grid.cells);
  });
});

describe('manual edits', () => {
  test('fixed mode shares an edit between sizes', () => {
    const d = setCells(makeDesign({ mode: 'fixed' }), 's', [{ col: 20, row: 30 }], 0);
    expect(cell(d, 's', 20, 30)).toBe(0);
    expect(cell(d, 'l', 40, 30)).toBe(0); // origin moves from 16 to 36
    expect(cell(d, 'l', 41, 30)).toBe(1);
  });
  test('scale mode keeps edits to one size', () => {
    const d = setCells(makeDesign(), 's', [{ col: 20, row: 30 }], 0);
    expect(cell(d, 's', 20, 30)).toBe(0);
    expect(buildChart(d, white, 'm').grid).toEqual(buildChart(makeDesign(), white, 'm').grid);
  });
  test('can edit the background, and skips edits outside a narrower size', () => {
    const d = setCells(makeDesign({ mode: 'fixed' }), 'l', [{ col: 0, row: 0 }, { col: 30, row: 0 }], 1);
    expect(cell(d, 'l', 0, 0)).toBe(1);
    expect(cell(d, 's', 10, 0)).toBe(1);
    expect(buildChart(d, white, 's').grid.cells.filter((c) => c === 1)).toHaveLength(48 * 67 + 1);
  });
  test('does not mutate the design', () => {
    const d = makeDesign();
    setCells(d, 's', [{ col: 0, row: 0 }], 1);
    expect(d.edits).toEqual({});
  });
});

test('floodCells fills orthogonally connected stitches', () => {
  const grid = { cols: 3, rows: 2, cells: Uint8Array.from([0, 1, 0, 0, 1, 0]) };
  expect(floodCells(grid, 0, 0)).toEqual(expect.arrayContaining([{ col: 0, row: 0 }, { col: 0, row: 1 }]));
  expect(floodCells(grid, 0, 0)).toHaveLength(2);
});

describe('staleEditKeys', () => {
  const edited = () => setCells(makeDesign(), 's', [{ col: 20, row: 30 }], 0);
  const thick = { stitchesPer10cm: 14, rowsPer10cm: 20 };
  test('lists edited sizes whose stitch counts change', () => {
    const d = edited();
    expect(staleEditKeys(d, { ...d, gauge: thick })).toEqual(['s']);
  });
  test('ignores designs without edits', () => {
    const d = makeDesign();
    expect(staleEditKeys(d, { ...d, gauge: thick })).toEqual([]);
  });
  test('lists every edit when the picture changes', () => {
    const d = edited();
    expect(staleEditKeys(d, { ...d, imageDataUrl: 'data:image/png;base64,BBBB' })).toEqual(['s']);
  });
  test('switching modes loses nothing', () => {
    const d = edited();
    const fixed = { ...d, mode: 'fixed' as const };
    expect(staleEditKeys(d, fixed)).toEqual([]);
    expect(cell({ ...fixed, mode: 'scale' }, 's', 20, 30)).toBe(0);
  });
  test('a hidden shared layer is also protected', () => {
    const d = { ...setCells(makeDesign({ mode: 'fixed' }), 's', [{ col: 20, row: 30 }], 0), mode: 'scale' as const };
    expect(staleEditKeys(d, { ...d, gauge: thick })).toEqual(['shared']);
  });
  test('dropEdits removes only the named layers', () => {
    const d = setCells(edited(), 'm', [{ col: 1, row: 1 }], 1);
    expect(Object.keys(dropEdits(d, ['s']).edits)).toEqual(['m']);
  });
});

describe('removeYarn', () => {
  const three = () => makeDesign({
    yarns: [makeYarn('a', [0, 0, 0]), makeYarn('b', [255, 0, 0]), makeYarn('c', [255, 255, 255])],
    backgroundIndex: 2,
  });
  test('sends its edits to the background and shifts later yarns', () => {
    let d = setCells(three(), 's', [{ col: 20, row: 30 }], 1);
    d = setCells(d, 's', [{ col: 21, row: 30 }], 2);
    d = setCells(d, 's', [{ col: 22, row: 30 }], 0);
    const after = removeYarn(d, 1);
    expect(after.yarns.map((y) => y.id)).toEqual(['a', 'c']);
    expect(after.backgroundIndex).toBe(1);
    expect(cell(after, 's', 20, 30)).toBe(1);
    expect(cell(after, 's', 21, 30)).toBe(1);
    expect(cell(after, 's', 22, 30)).toBe(0);
  });
  test('refuses to remove the background or the last yarn', () => {
    expect(() => removeYarn(three(), 2)).toThrow();
    expect(() => removeYarn(makeDesign({ yarns: [makeYarn('a', [0, 0, 0])] }), 0)).toThrow();
  });
});

test('replacing the whole palette makes edits stale, editing it does not', () => {
  const d = setCells(makeDesign(), 's', [{ col: 20, row: 30 }], 0);
  expect(staleEditKeys(d, { ...d, yarns: [makeYarn('new', [0, 0, 0])], backgroundIndex: 0 })).toEqual(['s']);
  expect(staleEditKeys(d, { ...d, yarns: [...d.yarns, makeYarn('extra', [0, 0, 0])] })).toEqual([]);
});
