import { describe, expect, test } from 'vitest';
import { makeDesign, makeYarn } from './testing';
import type { Grid } from './types';
import { estimateYarn, findLongFloats } from './yarn';

const row = (...c: number[]): Grid => ({ cols: c.length, rows: 1, cells: Uint8Array.from(c) });
const solid = row(...Array(100).fill(0));

describe('estimateYarn', () => {
  test('marks the default stitch length as rough', () => {
    expect(estimateYarn(solid, makeDesign())).toEqual([
      { yarnIndex: 0, stitches: 100, lengthM: expect.closeTo(1.65), shortageM: 0, rough: true },
    ]);
  });
  test('uses a measured stitch length', () => {
    const [e] = estimateYarn(solid, makeDesign({ stitchLengthCm: 1.6 }));
    expect(e.lengthM).toBeCloseTo(1.76);
    expect(e.rough).toBe(false);
  });
  test('reports missing yarn only when the stock is known', () => {
    const y = makeYarn('a', [0, 0, 0]);
    const short = (ballLengthM: number | null, ballsOwned: number | null) =>
      estimateYarn(solid, makeDesign({ yarns: [{ ...y, ballLengthM, ballsOwned }] }))[0].shortageM;
    expect(short(1, 1)).toBeCloseTo(0.65);
    expect(short(100, 1)).toBe(0);
    expect(short(1, null)).toBe(0);
    expect(short(null, 1)).toBe(0);
  });
  test('adds floats to the carried colour only when stranding', () => {
    const g = row(0, 1, 1, 1, 1, 1, 0);
    const length = (technique: 'stranded' | 'intarsia') =>
      estimateYarn(g, makeDesign({ technique })).map((e) => e.lengthM);
    expect(length('stranded')[0]).toBeCloseTo((2 * 1.5 + 2.5) * 1.1 / 100);
    expect(length('stranded')[1]).toBeCloseTo((5 * 1.5) * 1.1 / 100);
    expect(length('intarsia')[0]).toBeCloseTo((2 * 1.5) * 1.1 / 100);
  });
});

describe('findLongFloats', () => {
  test('allows exactly the limit', () => {
    expect(findLongFloats(row(0, 1, 1, 1, 1, 1, 0), makeDesign())).toEqual([]);
  });
  test('marks a longer float', () => {
    expect(findLongFloats(row(0, 1, 1, 1, 1, 1, 1, 0), makeDesign())).toEqual([
      { row: 0, startCol: 1, endCol: 6, yarnIndex: 0 },
    ]);
  });
  test('does not apply to intarsia', () => {
    expect(findLongFloats(row(0, 1, 1, 1, 1, 1, 1, 0), makeDesign({ technique: 'intarsia' }))).toEqual([]);
  });
  test('does not join separate rows', () => {
    const g = { cols: 1, rows: 9, cells: Uint8Array.from([0, 1, 1, 1, 1, 1, 1, 1, 0]) };
    expect(findLongFloats(g, makeDesign())).toEqual([]);
  });
});

test('missing stitches use no yarn and carry no floats', () => {
  const g = row(0, 255, 255, 255, 255, 255, 255, 0);
  expect(estimateYarn(g, makeDesign())[0].stitches).toBe(2);
  expect(estimateYarn(g, makeDesign())[0].lengthM).toBeCloseTo((2 * 1.5 * 1.1) / 100);
  expect(findLongFloats(g, makeDesign())).toEqual([]);
});
