import { describe, expect, test } from 'vitest';
import { clampProgress, rowInstruction, setProgress } from './rows';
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
