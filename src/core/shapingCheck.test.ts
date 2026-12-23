import { describe, expect, test } from 'vitest';
import { buildChart } from './chart';
import { applyInk } from './layers';
import { findShapingGaps, STITCH_CHANGE } from './shapingCheck';
import { STITCHES } from './stitches';
import { makeBlankDesign } from './testing';
import type { Design } from './types';

// 10 x 6; row 1 is at the bottom
const at = (col: number, rowNumber: number) => ({ col, row: 6 - rowNumber });
const cut = (d: Design, ...cells: [number, number][]) => applyInk(d, 's', cells.map(([c, r]) => at(c, r)), { kind: 'none' });
const put = (d: Design, id: string, ...cells: [number, number][]) => applyInk(d, 's', cells.map(([c, r]) => at(c, r)), { kind: 'stitch', id });
const gaps = (d: Design) => findShapingGaps(buildChart(d, 's'));
const plain = makeBlankDesign(10, 6);

test('every decrease and increase says by how many stitches', () => {
  for (const { id, group, hint } of STITCHES) {
    const said = /(加|減) (\d) 針/.exec(hint);
    if (group === 'decrease' || group === 'increase') expect([id, STITCH_CHANGE[id]]).toEqual([id, Number(said![2]) * (said![1] === '減' ? -1 : 1)]);
    else expect(STITCH_CHANGE[id]).toBeUndefined();
  }
});

describe('symbols and shape', () => {
  // From row 3 on, one stitch fewer on each side
  const narrow = cut(plain, ...[3, 4, 5, 6].flatMap((r): [number, number][] => [[0, r], [9, r]]));
  test('agree when the row loses as many stitches as its symbols say', () => {
    expect(gaps(put(put(narrow, 'k2tog', [1, 3]), 'ssk', [8, 3]))).toEqual([]);
  });
  test('disagree when a symbol is missing, or the shape is', () => {
    expect(gaps(put(narrow, 'k2tog', [1, 3]))).toEqual([{ row: 3, symbols: -1, shape: -2 }]);
    expect(gaps(put(plain, 'k3tog', [4, 2], [6, 5]))).toEqual([{ row: 2, symbols: -2, shape: 0 }, { row: 5, symbols: -2, shape: 0 }]);
  });
  test('agree in lace, where a hole makes up for a decrease', () => {
    expect(gaps(put(put(plain, 'yo', [3, 2]), 'k2tog', [4, 2]))).toEqual([]);
  });
  test('are only compared where there are such symbols', () => {
    expect(gaps(put(narrow, 'purl', [4, 3]))).toEqual([]);
  });
  test('cannot be compared in the first row, or where stitches are cast on or bound off by symbol', () => {
    expect(gaps(put(plain, 'yo', [3, 1]))).toEqual([]);
    expect(gaps(put(put(plain, 'yo', [3, 2]), 'bindoff', [0, 2]))).toEqual([]);
  });
});
