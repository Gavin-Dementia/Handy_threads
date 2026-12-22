import { describe, expect, test } from 'vitest';
import { constrain, ellipseCells, lineCells, rectCells } from './cells';

const at = (col: number, row: number) => ({ col, row });
const has = (cells: { col: number; row: number }[], col: number, row: number) => cells.some((c) => c.col === col && c.row === row);

test('a line has no gaps', () => {
  const cells = lineCells(at(0, 0), at(5, 2));
  expect(cells).toHaveLength(6);
  expect(has(cells, 0, 0) && has(cells, 5, 2)).toBe(true);
});
test('rectangles work in every drag direction, filled or outlined', () => {
  expect(rectCells(at(4, 3), at(1, 1), true)).toHaveLength(12);
  expect(rectCells(at(1, 1), at(4, 3), false)).toHaveLength(10);
  expect(rectCells(at(2, 2), at(2, 2), false)).toEqual([at(2, 2)]);
});
describe('ellipse', () => {
  test('touches its box but not the corners, and is symmetric', () => {
    const cells = ellipseCells(at(0, 0), at(8, 8), true);
    expect(has(cells, 0, 4) && has(cells, 8, 4) && has(cells, 4, 0) && has(cells, 4, 8)).toBe(true);
    expect(has(cells, 0, 0)).toBe(false);
    for (const c of cells) expect(has(cells, 8 - c.col, 8 - c.row)).toBe(true);
  });
  test('the outline has no middle', () => {
    const cells = ellipseCells(at(0, 0), at(8, 8), false);
    expect(has(cells, 4, 4)).toBe(false);
    expect(has(cells, 4, 0)).toBe(true);
  });
  test('a single cell stays a single cell', () => {
    expect(ellipseCells(at(3, 3), at(3, 3), true)).toEqual([at(3, 3)]);
  });
});
test('constrain makes the box as tall as it is wide in centimetres', () => {
  const gauge = { stitchesPer10cm: 20, rowsPer10cm: 28 };
  // 20 stitches = 10 cm = 28 rows, in the dragged direction
  expect(constrain(at(0, 0), at(19, 5), gauge)).toEqual(at(19, 27));
  expect(constrain(at(30, 40), at(11, 38), gauge)).toEqual(at(11, 13));
});
