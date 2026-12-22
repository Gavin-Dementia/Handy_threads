import { describe, expect, test } from 'vitest';
import { gridSize, validateSize } from './gauge';
import type { Size } from './types';

const s = (w: number, h: number): Size => ({ id: 's', name: 'S', widthCm: w, heightCm: h });
const fine = { stitchesPer10cm: 20, rowsPer10cm: 28 };
const thick = { stitchesPer10cm: 14, rowsPer10cm: 20 };

describe('gridSize', () => {
  test('converts centimetres to stitches and rows', () => {
    expect(gridSize(s(40, 40), fine)).toMatchObject({ cols: 80, rows: 112 });
    expect(gridSize(s(40, 40), thick)).toMatchObject({ cols: 56, rows: 80 });
  });
  test('reports the real size after rounding', () => {
    expect(gridSize(s(40.2, 40), fine).actualWidthCm).toBeCloseTo(40);
  });
  test('never returns fewer than one stitch or row', () => {
    expect(gridSize(s(0.01, 0.01), fine)).toMatchObject({ cols: 1, rows: 1 });
  });
});

describe('validateSize', () => {
  test.each([0, -1, NaN, Infinity])('rejects a width of %s', (bad) => {
    expect(validateSize(s(bad, 40), fine)).toBe('invalid-number');
  });
  test('rejects a zero gauge', () => {
    expect(validateSize(s(40, 40), { ...fine, rowsPer10cm: 0 })).toBe('invalid-number');
  });
  test('allows 500 stitches but not 502', () => {
    expect(validateSize(s(250, 40), fine)).toBeNull();
    expect(validateSize(s(251, 40), fine)).toBe('too-large');
  });
  test('allows 800 rows but not more', () => {
    expect(validateSize(s(40, 285.7), fine)).toBeNull();
    expect(validateSize(s(40, 287), fine)).toBe('too-large');
  });
});
