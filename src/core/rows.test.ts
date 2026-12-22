import { describe, expect, test } from 'vitest';
import { clampProgress, rowInstruction, rowShaping, setProgress } from './rows';
import { makeProject } from './testing';

const grid = { cols: 3, rows: 2, cells: Uint8Array.from([1, 0, 0, 0, 0, 1]) };

describe('rowInstruction', () => {
  test('row 1 is the bottom row, read right to left', () => {
    expect(rowInstruction(grid, 1, 'flat')).toEqual({
      direction: 'rtl', runs: [{ yarnIndex: 1, count: 1 }, { yarnIndex: 0, count: 2 }],
    });
  });
  test('row 2 reads left to right when knitting flat', () => {
    expect(rowInstruction(grid, 2, 'flat')).toEqual({
      direction: 'ltr', runs: [{ yarnIndex: 1, count: 1 }, { yarnIndex: 0, count: 2 }],
    });
  });
  test('row 2 reads right to left in the round', () => {
    expect(rowInstruction(grid, 2, 'round')).toEqual({
      direction: 'rtl', runs: [{ yarnIndex: 0, count: 2 }, { yarnIndex: 1, count: 1 }],
    });
  });
});

describe('progress', () => {
  test('stays between zero and the last row', () => {
    expect(clampProgress(100, 80)).toBe(80);
    expect(clampProgress(-1, 80)).toBe(0);
    expect(clampProgress(12, 80)).toBe(12);
  });
  test('is recorded per size', () => {
    const p = setProgress(makeProject({ progress: { m: 5 } }), 's', 200, 112);
    expect(p.progress).toEqual({ m: 5, s: 112 });
  });
});

describe('shaped fabric', () => {
  const X = 255;
  const g = (...rows: number[][]) => ({ cols: rows[0].length, rows: rows.length, cells: Uint8Array.from(rows.flat()) });
  test('rows skip missing edges and name gaps in the middle', () => {
    expect(rowInstruction(g([X, 0, X, X, 1, X]), 1, 'flat').runs).toEqual([
      { yarnIndex: 1, count: 1 }, { yarnIndex: null, count: 2 }, { yarnIndex: 0, count: 1 },
    ]);
  });
  test('describes decreases and increases against the row below', () => {
    expect(rowShaping(g([X, 0, 0, X], [0, 0, 0, 0]), 2)).toEqual({ stitches: 2, left: -1, right: -1, middle: 0, pieces: 1 });
    expect(rowShaping(g([0, 0, 0, 0], [X, 0, 0, 0]), 2)).toEqual({ stitches: 4, left: 1, right: 0, middle: 0, pieces: 1 });
    expect(rowShaping(g([0, X, X, 0], [0, 0, 0, 0]), 2)).toEqual({ stitches: 2, left: 0, right: 0, middle: -2, pieces: 2 });
  });
  test('the first row and empty rows have nothing to compare', () => {
    expect(rowShaping(g([X, 0]), 1)).toEqual({ stitches: 1, left: 0, right: 0, middle: 0, pieces: 1 });
    expect(rowShaping(g([X, X], [0, 0]), 2)).toEqual({ stitches: 0, left: 0, right: 0, middle: 0, pieces: 0 });
  });
  test('stitches are listed in working order, cables as one', () => {
    const line = g([0, 0, 0, 0, 0, 0]);
    const stitches = [{ col: 0, row: 0, id: 'c22l' }, { col: 4, row: 0, id: 'purl' }];
    expect(rowInstruction(line, 1, 'flat', stitches).runs).toEqual([
      { yarnIndex: 0, count: 1 }, { yarnIndex: 0, count: 1, stitchId: 'purl' }, { yarnIndex: 0, count: 1, stitchId: 'c22l' },
    ]);
  });
});
