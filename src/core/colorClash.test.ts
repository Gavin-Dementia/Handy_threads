import { expect, test } from 'vitest';
import type { Chart, PlacedStitch } from './chart';
import { findClashes } from './colorClash';
import { NO_STITCH } from './grid';
import { makeDesign } from './testing';

const _ = NO_STITCH;
/** Rows from top to bottom. */
const chart = (rows: number[][], stitches: PlacedStitch[] = []): Chart =>
  ({ grid: { cols: rows[0].length, rows: rows.length, cells: Uint8Array.from(rows.flat()) }, stitches, highlight: null });
const find = (c: Chart, blank: 'knit' | 'purl' = 'knit') => findClashes(c, makeDesign({ blank }));

test.each(['purl', 'p1tbl', 'p2tog', 'ssp', 'p3tog', 'sssp', 'm1p'])('%s shows another colour from the row below', (id) => {
  expect(find(chart([[0, 0], [1, 0]], [{ id, row: 0, col: 0 }]))).toEqual([{ row: 0, col: 0, width: 1 }]);
});
test('nothing shows through over the same colour, the lower edge, or a gap', () => {
  const purls = [0, 1, 2].map((col) => ({ id: 'purl', row: 0, col }));
  expect(find(chart([[0, 0, 0], [0, _, 0]], purls))).toEqual([]);
  expect(find(chart([[0, 1, 0]], purls))).toEqual([]);
});
test('knit stitches hide what is below', () => {
  expect(find(chart([[0, 0], [1, 1]], [{ id: 'knit', row: 0, col: 0 }]))).toEqual([]);
});
test('empty cells count when they stand for purl, but not under a symbol or without a stitch', () => {
  expect(find(chart([[0, 0, 0, 0, _], [1, 1, 1, 1, 1]], [{ id: 'knit', row: 0, col: 2 }]), 'purl')).toEqual([
    { row: 0, col: 0, width: 2 }, { row: 0, col: 3, width: 1 },
  ]);
});
test('a cable across two colours is found once, within one colour not at all', () => {
  const rows = [[0, 0, 1, 1, 0, 0, 0, 0]];
  expect(find(chart(rows, [{ id: 'c22l', row: 0, col: 0 }, { id: 'c22l', row: 0, col: 4 }]))).toEqual([{ row: 0, col: 0, width: 4 }]);
  expect(find(chart([rows[0], rows[0]], [{ id: 'c22l', row: 0, col: 0 }]), 'purl')).toEqual([{ row: 0, col: 0, width: 4 }]);
});
