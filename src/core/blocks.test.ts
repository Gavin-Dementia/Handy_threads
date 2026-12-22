import { describe, expect, test } from 'vitest';
import {
  encodeRuns, mirrorPlacement, placementAt, setVersionCells, shownSize, sourceCell, stackBlocks, topLeft, turnPlacement, versionGrid,
} from './blocks';
import { TRANSPARENT } from './grid';
import type { Block, Placement, Version } from './types';

const T = TRANSPARENT;
const gauge = { stitchesPer10cm: 20, rowsPer10cm: 28 };
const version = (id: string, cols: number, cells: number[]): Version =>
  ({ id, sizeId: null, cols, rows: cells.length / cols, runs: encodeRuns(Uint8Array.from(cells), cols), edited: false });
const block = (...versions: Version[]): Block => ({ id: `b-${versions[0].id}`, name: '貓', pictureId: null, versions });
const placed = (versionId: string, change: Partial<Placement> = {}): Placement =>
  ({ id: `p-${versionId}`, versionId, right: 0, bottom: 0, mirrored: false, turns: 0, turned: null, ...change });
/** The placed block alone, as rows of text on a fabric of the given size. */
const look = (v: Version, p: Placement, cols: number, rows: number) => {
  const cells = stackBlocks([block(v)], [p], cols, rows);
  return Array.from({ length: rows }, (_, r) => [...cells.subarray(r * cols, (r + 1) * cols)].map((c) => (c === T ? '.' : c)).join(''));
};
/** No symmetry at all, so that every mistake shows. */
const L = version('l', 3, [1, 2, 3, 4, T, T]);

describe('cells', () => {
  test('survive being stored, transparent ones included', () => {
    const cells = Uint8Array.from([0, 0, T, T, 5, 0, T, 1, 2, 2]);
    expect(encodeRuns(cells, 5)).toEqual([[2, 0, 2, -1, 1, 5], [1, 0, 1, -1, 1, 1, 2, 2]]);
    expect(versionGrid(version('v', 5, [...cells])).cells).toEqual(cells);
  });
  test('survive at the largest size with every stitch different from the next', () => {
    const cells = Uint8Array.from({ length: 400_000 }, (_, i) => i % 7);
    expect(versionGrid({ ...L, cols: 500, rows: 800, runs: encodeRuns(cells, 500) }).cells).toEqual(cells);
  });
  test('changing one copies only its row and ignores what is outside', () => {
    const after = setVersionCells(L, [{ col: 1, row: 1 }, { col: 9, row: 0 }, { col: 0, row: -1 }], 5);
    expect([...versionGrid(after).cells]).toEqual([1, 2, 3, 4, 5, T]);
    expect(after.runs[0]).toBe(L.runs[0]);
    expect(after.edited).toBe(true);
    expect([...versionGrid(L).cells]).toEqual([1, 2, 3, 4, T, T]);
  });
});

describe('mirroring and turning', () => {
  test('are exact for mirrors and half turns', () => {
    expect(look(L, placed('l'), 3, 2)).toEqual(['123', '4..']);
    expect(look(L, mirrorPlacement(placed('l'), 'horizontal'), 3, 2)).toEqual(['321', '..4']);
    expect(look(L, mirrorPlacement(placed('l'), 'vertical'), 3, 2)).toEqual(['4..', '123']);
    const half = turnPlacement(turnPlacement(placed('l'), L, gauge), L, gauge);
    expect(look(L, half, 3, 2)).toEqual(['..4', '321']);
  });
  test('turn clockwise', () => {
    const square = { stitchesPer10cm: 20, rowsPer10cm: 20 };
    const p = turnPlacement(placed('l'), L, square);
    expect(shownSize(p, L)).toEqual({ cols: 2, rows: 3 });
    expect(look(L, { ...p, right: 0, bottom: 0 }, 2, 3)).toEqual(['41', '.2', '.3']);
    // Mirrored as seen on the screen, however it was turned before
    expect(look(L, { ...mirrorPlacement(p, 'horizontal'), right: 0, bottom: 0 }, 2, 3)).toEqual(['14', '2.', '3.']);
    expect(look(L, { ...mirrorPlacement(p, 'vertical'), right: 0, bottom: 0 }, 2, 3)).toEqual(['.3', '.2', '41']);
  });
  test.each([[3, 2], [48, 67], [5, 5], [47, 66], [1, 90]])('come back to the start for %i x %i', (cols, rows) => {
    const v = { ...L, cols, rows };
    for (const mirrored of [false, true]) {
      const start = placed('l', { right: 7, bottom: -3, mirrored });
      let p = start;
      for (let i = 0; i < 4; i++) p = turnPlacement(p, v, gauge);
      expect(p).toEqual(start);
      for (const d of ['horizontal', 'vertical'] as const) {
        for (const from of [start, turnPlacement(start, v, gauge)]) expect(mirrorPlacement(mirrorPlacement(from, d), d)).toEqual(from);
      }
    }
  });
  test('stay around the same middle', () => {
    const v = { ...L, cols: 47, rows: 66 };
    const p = turnPlacement(placed('l', { right: 10, bottom: 10 }), v, gauge);
    const { cols, rows } = shownSize(p, v);
    expect(Math.abs(p.right + cols / 2 - (10 + 47 / 2))).toBeLessThanOrEqual(0.5);
    expect(Math.abs(p.bottom + rows / 2 - (10 + 66 / 2))).toBeLessThanOrEqual(0.5);
  });
  test('a circle stays a circle, and a later gauge does not change it', () => {
    const [cols, rows] = [36, 50];
    const cells = Array.from({ length: cols * rows }, (_, i) =>
      (((i % cols) + 0.5) / cols - 0.5) ** 2 + ((Math.floor(i / cols) + 0.5) / rows - 0.5) ** 2 <= 0.25 ? 1 : T);
    const v = version('c', cols, cells);
    const p = turnPlacement(placed('c', { right: 5, bottom: 5 }), v, gauge);
    const seen = look(v, p, 80, 80);
    const height = seen.filter((r) => r.includes('1')).length;
    const width = Math.max(...seen.map((r) => r.replaceAll('.', '').length));
    expect(width).toBeGreaterThan(30);
    expect(Math.abs((width * 10) / 20 - (height * 10) / 28)).toBeLessThan(10 / 20);
    expect(shownSize(p, v)).toEqual({ cols: 36, rows: 50 });
    // Turned back under another gauge, it is the original again
    let back = p;
    for (let i = 0; i < 3; i++) back = turnPlacement(back, v, { stitchesPer10cm: 14, rowsPer10cm: 22 });
    expect(shownSize(back, v)).toEqual({ cols, rows });
    expect(back.turns).toBe(0);
  });
});

describe('blocks on the fabric', () => {
  test('one version placed twice changes in both places, symmetrically', () => {
    const v = setVersionCells(version('v', 4, Array(12).fill(1)), [{ col: 0, row: 1 }], 2);
    const pair = [placed('v', { id: 'a', right: 6 }), placed('v', { id: 'b', mirrored: true })];
    const cells = stackBlocks([block(v)], pair, 10, 3);
    expect([...cells.subarray(10, 20)]).toEqual([2, 1, 1, 1, T, T, 1, 1, 1, 2]);
  });
  test('lower ones show through transparent cells and can be reached there', () => {
    const under = version('u', 3, Array(6).fill(7));
    const blocks = [block(under), block(L)];
    const both = [placed('u'), placed('l')];
    expect([...stackBlocks(blocks, both, 3, 2)]).toEqual([1, 2, 3, 4, 7, 7]);
    expect(placementAt(blocks, both, 3, 2, { col: 0, row: 1 })!.id).toBe('p-l');
    expect(placementAt(blocks, both, 3, 2, { col: 1, row: 1 })!.id).toBe('p-u');
    expect(placementAt([block(L)], [placed('l')], 3, 2, { col: 1, row: 1 })).toBeNull();
  });
  test('parts beyond the fabric are left out', () => {
    expect(look(L, placed('l', { right: -1, bottom: -1 }), 3, 2)).toEqual(['...', '.12']);
    expect(look(L, placed('l', { right: 99, bottom: 99 }), 3, 2)).toEqual(['...', '...']);
  });
  test('positions count from the bottom right', () => {
    expect(topLeft(placed('l', { right: 2, bottom: 1 }), L, { cols: 10, rows: 10 })).toEqual({ col: 5, row: 7 });
    expect(sourceCell(placed('l', { mirrored: true }), L, 0, 0)).toBe(2);
  });
});
