import { expect, test } from 'vitest';
import { buildChart } from './chart';
import { copyArea, eraseArea, flipClip, pasteClip } from './clip';
import { applyInk } from './layers';
import { makeDesign } from './testing';

const white = { width: 1, height: 1, data: new Uint8ClampedArray([255, 255, 255, 255]) };
const grid = { cols: 3, rows: 2, cells: Uint8Array.from([0, 1, 2, 3, 4, 5]) };
const c = (col: number, row: number) => ({ col, row });

test('copies any drag direction', () => {
  expect(copyArea(grid, c(2, 1), c(1, 0))).toEqual({ cols: 2, rows: 2, cells: Uint8Array.from([1, 2, 4, 5]) });
});
test('flips both ways', () => {
  expect([...flipClip(grid, 'horizontal').cells]).toEqual([2, 1, 0, 5, 4, 3]);
  expect([...flipClip(grid, 'vertical').cells]).toEqual([3, 4, 5, 0, 1, 2]);
});
test('pastes colours, skipping holes and whatever falls off the fabric', () => {
  const clip = { cols: 2, rows: 1, cells: Uint8Array.from([1, 255]) };
  const d = pasteClip(pasteClip(makeDesign(), 's', clip, c(0, 0)), 's', clip, c(-1, 1));
  const { cells } = buildChart(d, white, 's').grid;
  expect([cells[0], cells[1], cells[80]]).toEqual([1, 0, 0]);
});
test('erasing fills with the background yarn', () => {
  const d = eraseArea(applyInk(makeDesign(), 's', [c(0, 0)], { kind: 'yarn', index: 1 }), 's', c(0, 0), c(1, 1));
  expect(buildChart(d, white, 's').grid.cells[0]).toBe(0);
});
