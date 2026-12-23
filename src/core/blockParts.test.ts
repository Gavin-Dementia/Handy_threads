import { describe, expect, test } from 'vitest';
import { mirrorPlacement } from './blocks';
import { buildChart, type CellPosition } from './chart';
import { reconvert } from './convert';
import { NO_STITCH } from './grid';
import { applyInk, copyShapeToAll, eraseArea, startOver, type Ink } from './layers';
import { deleteBlock, deleteVersion, detachPlacement, placeVersion, saveArea, updatePlacement } from './placing';
import { makeBlankDesign, makePlacement, makeVersion } from './testing';
import { isMarked } from './blockParts';
import type { Design, RgbaImage } from './types';

const c = (col: number, row: number): CellPosition => ({ col, row });
const stitch = (id: string): Ink => ({ kind: 'stitch', id });
const none: Ink = { kind: 'none' };
const stitches = (d: Design, id = 's') => buildChart(d, id).stitches.map((s) => [s.col, s.row, s.id]);
const holes = (d: Design, id = 's') => { const { cols, cells } = buildChart(d, id).grid; return [...cells].flatMap((x, i) => (x === NO_STITCH ? [[i % cols, Math.floor(i / cols)]] : [])); };
/** On 20 x 20: a block of 6 x 2 with its corner at 4, 10. A cable at its left end, one stitch missing at the lower right. */
const base = () => {
  const d = makeBlankDesign(20, 20, {
    blocks: [{ id: 'b', name: 'b', pictureId: null, versions: [makeVersion('v', 6, 2, 1)] }], placements: { s: [makePlacement('p', 'v', 10, 8)] },
  });
  return applyInk(applyInk(d, 'v', [c(0, 0)], stitch('c21l')), 'v', [c(5, 1)], none);
};

describe('a block with stitches and a shape', () => {
  test('shows them by itself and wherever it lies', () => {
    expect(stitches(base(), 'v')).toEqual([[0, 0, 'c21l']]);
    expect(holes(base(), 'v')).toEqual([[5, 1]]);
    expect(stitches(base())).toEqual([[4, 10, 'c21l']]);
    expect(holes(base())).toEqual([[9, 11]]);
  });
  test('is mirrored with stitches that lean the other way', () => {
    const d = updatePlacement(base(), 's', 'p', (p) => mirrorPlacement(p, 'horizontal'));
    expect(stitches(d)).toEqual([[7, 10, 'c21r']]);
    expect(holes(d)).toEqual([[4, 11]]);
  });
  test('shows no stitches upside down, but keeps its shape', () => {
    const d = updatePlacement(base(), 's', 'p', (p) => mirrorPlacement(p, 'vertical'));
    expect(stitches(d)).toEqual([]);
    expect(holes(d)).toEqual([[9, 10]]);
  });
  test('loses what sticks out of the fabric', () => {
    const d = updatePlacement(base(), 's', 'p', (p) => ({ ...p, right: 15 }));
    expect(stitches(d)).toEqual([]);
    expect(holes(d)).toEqual([[4, 11]]);
  });
  test('gives way to blocks above it and to what is drawn on the fabric', () => {
    const above = applyInk({
      ...base(), blocks: [...base().blocks, { id: 'x', name: 'x', pictureId: null, versions: [makeVersion('w', 1, 1, 0)] }],
      placements: { s: [makePlacement('p', 'v', 10, 8), makePlacement('q', 'w', 13, 9)] },
    }, 'w', [c(0, 0)], stitch('purl'));
    expect(stitches(above)).toEqual([[6, 10, 'purl']]);
    expect(stitches(applyInk(base(), 's', [c(5, 10)], stitch('yo')))).toEqual([[5, 10, 'yo']]);
  });
  test('can be covered on the fabric without changing the block', () => {
    const cleared = applyInk(base(), 's', [c(5, 10), c(0, 0)], { kind: 'clearStitch' });
    // The blank stitch itself, and nothing where there was nothing
    expect(stitches(cleared)).toEqual([[5, 10, 'knit']]);
    expect(stitches(eraseArea(base(), 's', 'stitch', [c(4, 10)]))).toEqual([[4, 10, 'knit']]);
    const restored = applyInk(base(), 's', [c(9, 11), c(0, 0)], { kind: 'restore' });
    expect(holes(restored)).toEqual([]);
    expect(buildChart(restored, 's').grid.cells[11 * 20 + 9]).toBe(1);
    expect(holes(restored, 'v')).toEqual([[5, 1]]);
    expect(holes(applyInk(restored, 's', [c(9, 11)], none))).toEqual([[9, 11]]);
  });
  test('can be picked where it has no colour', () => {
    expect([0, 2, 3, 11].map((i) => isMarked(base(), 'v', i))).toEqual([true, true, false, true]);
  });
});

describe('saving a part of the fabric', () => {
  const ids = { block: 'n', version: 'nv' };
  const drawn = () => applyInk(applyInk(applyInk(makeBlankDesign(20, 20), 's', [c(2, 2)], { kind: 'yarn', index: 1 }), 's', [c(3, 3), c(8, 3)], stitch('c21l')), 's', [c(1, 1)], none);
  test('takes whole stitches and the shape along', () => {
    const d = saveArea(drawn(), 's', c(1, 1), c(8, 4), ids)!;
    expect(stitches(d, 'nv')).toEqual([[2, 2, 'c21l']]);
    expect(holes(d, 'nv')).toEqual([[0, 0]]);
  });
  test('leaves out what is not wanted', () => {
    const d = saveArea(drawn(), 's', c(1, 1), c(8, 4), ids, { color: false, stitch: true, shape: false })!;
    expect([stitches(d, 'nv').length, holes(d, 'nv').length]).toEqual([1, 0]);
    expect(new Set(buildChart(d, 'nv').grid.cells).size).toBe(1);
    expect(saveArea(drawn(), 's', c(1, 1), c(1, 1), ids, { color: true, stitch: true, shape: false })).toBeNull();
  });
});

describe('the parts of a block', () => {
  const parts = (d: Design) => [d.stitches, d.shapes];
  test('go with it when it is copied, deleted, or made in another size', () => {
    const own = detachPlacement(base(), 's', 'p', { block: 'o', version: 'ov' });
    expect(stitches(own, 'ov')).toEqual([[0, 0, 'c21l']]);
    expect(parts(deleteBlock(base(), 'b'))).toEqual([{}, {}]);
    const two = { ...base(), blocks: [{ ...base().blocks[0], versions: [...base().blocks[0].versions, makeVersion('v2', 1, 1)] }] };
    expect(parts(deleteVersion(two, 'v'))).toEqual([{}, {}]);
    const image: RgbaImage = { width: 1, height: 1, data: new Uint8ClampedArray([0, 0, 0, 255]) };
    const pictured = { ...base(), pictures: { x: { dataUrl: '', aspect: 0.25 } }, blocks: [{ ...base().blocks[0], pictureId: 'x' }] };
    expect(reconvert(pictured, 'v', image, 6, false).stitches.v).toBeDefined();
    expect(parts(reconvert(pictured, 'v', image, 12, false))).toEqual([{}, {}]);
  });
  test('stay when the fabric is emptied or gets the shape of another size', () => {
    expect(startOver(base())).toMatchObject({ stitches: { v: {} }, shapes: { v: {} } });
    expect(startOver(startOver(applyInk(base(), 's', [c(0, 0)], none)))).toMatchObject({ shapes: { v: {} } });
    expect(copyShapeToAll(applyInk(base(), 's', [c(0, 0)], none), 's').shapes.v).toBeDefined();
  });
  test('do not depend on being placed', () => {
    expect(stitches(placeVersion({ ...base(), placements: {} }, 's', 'v', 'again'))).toHaveLength(1);
  });
});
