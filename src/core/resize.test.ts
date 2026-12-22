import { describe, expect, test } from 'vitest';
import { copyArea, pasteClip } from './area';
import { changeGauge, cutsDrawing, fitLayers, resizeBlank } from './resize';
import { buildChart } from './chart';
import { gridSize } from './gauge';
import { NO_STITCH } from './grid';
import { applyInk, toggleHighlight, type Ink } from './layers';
import { makeBlankDesign, makeDesign } from './testing';
import type { Design } from './types';

const CABLE = 'c22l';
const at = (col: number, row: number) => ({ col, row });
const counts = (d: Design) => {
  const { cols, rows } = gridSize(d.sizes[0], d.gauge);
  return [cols, rows];
};
const chart = (d: Design) => buildChart(d, 's');
/** 40 x 40, with one mark of each kind in row 20. */
const drawn = () => {
  let d = applyInk(makeBlankDesign(), 's', [at(10, 20)], { kind: 'yarn', index: 1 });
  d = applyInk(d, 's', [at(11, 20)], { kind: 'none' });
  d = applyInk(d, 's', [at(12, 20)], { kind: 'stitch', id: 'purl' });
  return toggleHighlight(d, 's', [at(13, 20)]);
};

describe('resizeBlank', () => {
  test('new rows go on top and new stitches on the left', () => {
    const { grid, stitches, highlight } = chart(resizeBlank(drawn(), 's', 45, 50));
    expect([grid.cols, grid.rows]).toEqual([45, 50]);
    expect(grid.cells[30 * 45 + 15]).toBe(1);
    expect(grid.cells[30 * 45 + 16]).toBe(NO_STITCH);
    expect(stitches).toEqual([{ col: 17, row: 30, id: 'purl' }]);
    expect(highlight![30 * 45 + 18]).toBe(1);
  });
  test('making it smaller cuts the top and the left', () => {
    const { grid, stitches } = chart(resizeBlank(drawn(), 's', 30, 20));
    expect(grid.cells[0]).toBe(1);
    expect(stitches).toEqual([{ col: 2, row: 0, id: 'purl' }]);
  });
  test('a cable that is cut in part is removed', () => {
    const d = applyInk(makeBlankDesign(), 's', [at(0, 5)], { kind: 'stitch', id: CABLE });
    const after = resizeBlank(d, 's', 39, 40);
    expect(chart(after).stitches).toEqual([]);
    expect(cutsDrawing(d, after)).toBe(true);
  });
  test('leaves other sizes alone', () => {
    const d = drawn();
    d.sizes.push({ ...d.sizes[0], id: 'm', name: 'M' });
    const painted = applyInk(d, 'm', [at(1, 1)], { kind: 'yarn', index: 1 });
    const after = resizeBlank(painted, 's', 50, 50);
    expect(after.sizes[1]).toEqual(painted.sizes[1]);
    expect(after.paint.m).toEqual(painted.paint.m);
  });
});

test.each([[17, 23], [20, 28], [33.3, 41.7]])('a gauge of %f x %f keeps every count', (stitchesPer10cm, rowsPer10cm) => {
  const d = resizeBlank(drawn(), 's', 137, 211);
  const after = changeGauge(d, { stitchesPer10cm, rowsPer10cm });
  expect(after.gauge).toEqual({ stitchesPer10cm, rowsPer10cm });
  expect(counts(after)).toEqual([137, 211]);
  expect(chart(after).grid).toEqual(chart(d).grid);
});

describe('cutsDrawing', () => {
  const resized = (d: Design, cols: number, rows: number) => cutsDrawing(d, resizeBlank(d, 's', cols, rows));
  const corner = (ink: Ink) => applyInk(makeBlankDesign(), 's', [at(0, 0)], ink);
  test('is false while everything drawn still fits', () => {
    expect(resized(drawn(), 45, 50)).toBe(false);
    expect(resized(drawn(), 30, 20)).toBe(false);
  });
  test.each<[string, Ink, boolean]>([
    ['another yarn', { kind: 'yarn', index: 1 }, true],
    ['the background yarn', { kind: 'yarn', index: 0 }, false],
    ['a missing stitch', { kind: 'none' }, true],
    ['a stitch symbol', { kind: 'stitch', id: 'purl' }, true],
  ])('cutting off %s', (_, ink, expected) => {
    expect(resized(corner(ink), 40, 39)).toBe(expected);
    expect(resized(corner(ink), 39, 40)).toBe(expected);
  });
  test('ignores highlights', () => {
    expect(resized(toggleHighlight(makeBlankDesign(), 's', [at(0, 0)]), 39, 39)).toBe(false);
  });
  test('ignores a size that was deleted', () => {
    const d = corner({ kind: 'none' });
    d.sizes.push({ ...d.sizes[0], id: 'm', name: 'M' });
    expect(cutsDrawing(d, { ...d, sizes: [d.sizes[1]] })).toBe(false);
  });
});

describe('a paste hanging over the top left corner', () => {
  const block = () => {
    const d = applyInk(makeBlankDesign(), 's', [at(20, 20), at(21, 20), at(20, 21), at(21, 21)], { kind: 'yarn', index: 1 });
    return copyArea('color', chart(d), at(20, 20), at(21, 21));
  };
  const pasted = () => pasteClip(makeBlankDesign(), 's', block(), at(-1, -1));
  const painted = (d: Design) => chart(d).grid.cells.reduce((n, yarn) => n + yarn, 0);

  test('keeps only what is on the chart', () => {
    expect(painted(pasted())).toBe(1);
    expect(painted(resizeBlank(pasted(), 's', 45, 45))).toBe(1);
  });
  test('is no reason to ask about later changes', () => {
    const d = pasted();
    expect(cutsDrawing(d, applyInk(d, 's', [at(9, 9)], { kind: 'yarn', index: 1 }))).toBe(false);
    expect(cutsDrawing(d, resizeBlank(d, 's', 41, 41))).toBe(false);
    expect(cutsDrawing(d, resizeBlank(d, 's', 39, 40))).toBe(true);
  });
});

describe('a project measured in centimetres', () => {
  const thick = { stitchesPer10cm: 15, rowsPer10cm: 21 };
  const all = () => {
    let d = applyInk(makeDesign(), 's', [at(70, 100)], { kind: 'yarn', index: 1 });
    d = applyInk(d, 's', [at(60, 80)], { kind: 'stitch', id: 'purl' });
    return applyInk(d, 's', [at(79, 111)], { kind: 'none' });
  };
  test('keeps blocks, touch-ups, symbols and shape under another gauge, counted from the bottom right', () => {
    const before = all();
    const after = fitLayers(changeGauge(before, thick));
    expect(cutsDrawing(before, after)).toBe(false);
    const { grid, stitches } = chart(after);
    expect([grid.cols, grid.rows]).toEqual([60, 84]);
    expect(stitches).toEqual([{ col: 40, row: 52, id: 'purl' }]);
    expect(grid.cells[72 * 60 + 50]).toBe(1);
    expect(grid.cells.at(-1)).toBe(NO_STITCH);
    expect(after.blocks).toBe(before.blocks);
    expect(after.placements).toBe(before.placements);
  });
  test('says when a new size cuts off what was drawn, but not for blocks', () => {
    const smaller = (d: Design) => cutsDrawing(d, { ...d, sizes: d.sizes.map((s) => ({ ...s, widthCm: 20 })) });
    expect(smaller(all())).toBe(false);
    expect(smaller(applyInk(makeDesign(), 'm', [at(3, 3)], { kind: 'yarn', index: 1 }))).toBe(true);
  });
  test('stays the same object when nothing has to move', () => {
    const d = all();
    expect(fitLayers(d)).toBe(d);
  });
});
