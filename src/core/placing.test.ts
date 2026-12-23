import { describe, expect, test } from 'vitest';
import { findVersion, shownSize, versionGrid } from './blocks';
import { buildChart, setCells } from './chart';
import { TRANSPARENT } from './grid';
import { applyInk } from './layers';
import {
  centrePlacement, copyLayout, copyPlacement, deleteBlock, deleteVersion, detachPlacement, movePlacement, placeVersion, removePlacement,
  saveArea, sizesWithBlocks, stackPlacement, sticksOut, timesPlaced, turnShown,
} from './placing';
import { makeDesign, makePlacement, makeVersion, makeYarn } from './testing';
import type { Design } from './types';

const c = (col: number, row: number) => ({ col, row });
const on = (d: Design, id = 's') => d.placements[id].map((p) => p.id);
const p = (d: Design, id: string, size = 's') => d.placements[size].find((x) => x.id === id)!;
const cell = (d: Design, col: number, row: number, id = 's') => {
  const { grid } = buildChart(d, id);
  return grid.cells[row * grid.cols + col];
};
const counter = () => { let n = 0; return () => `n${++n}`; };

test('a version is placed in the middle, on top', () => {
  const d = placeVersion(makeDesign(), 's', 'v-m', 'new');
  expect(on(d)).toEqual(['p-s', 'new']);
  expect(p(d, 'new')).toMatchObject({ right: 10, bottom: 14, mirrored: false, turns: 0 });
  expect(on(d, 'm')).toEqual(['p-m']);
});
test('the odd stitch of a centred block is on the right', () => {
  const odd = { ...makeDesign(), blocks: [{ id: 'x', name: 'x', pictureId: null, versions: [makeVersion('x1', 47, 9)] }], placements: { s: [makePlacement('p', 'x1', 3, 5)] } };
  // 80 - 47 = 33: 16 on the left, 17 on the right
  expect(p(centrePlacement(odd, 's', 'p'), 'p')).toMatchObject({ right: 17, bottom: 5 });
});
test('moving stops while one stitch is still on the fabric', () => {
  const to = (right: number, bottom: number) => {
    const { right: r, bottom: b } = p(movePlacement(makeDesign(), 's', 'p-s', { right, bottom }), 'p-s');
    return [r, b];
  };
  expect(to(5, -3)).toEqual([5, -3]);
  expect(to(999, 999)).toEqual([79, 111]);
  expect(to(-999, -999)).toEqual([-47, -66]);
});
test('turning uses the current gauge', () => {
  const d = turnShown(makeDesign(), 's', 'p-s');
  expect(p(d, 'p-s').turned).toEqual({ cols: 48, rows: 67 });
  expect(findVersion(d.blocks, 'v-s')!.version).toBe(findVersion(makeDesign().blocks, 'v-s')!.version);
});

describe('copies', () => {
  test('are the same block: a change shows in both', () => {
    const d = setCells(copyPlacement(makeDesign(), 's', 'p-s', 'twin'), 'v-s', [c(0, 0)], 0);
    expect(p(d, 'twin')).toMatchObject({ right: 18, bottom: 25, versionId: 'v-s' });
    expect([cell(d, 14, 20), cell(removePlacement(d, 's', 'twin'), 16, 22)]).toEqual([0, 0]);
    expect(timesPlaced(d, 'v-s')).toBe(2);
  });
  test('stay reachable at the edge', () => {
    const d = copyPlacement(movePlacement(makeDesign(), 's', 'p-s', { right: 79, bottom: 111 }), 's', 'p-s', 'twin');
    expect(p(d, 'twin')).toMatchObject({ right: 79, bottom: 111 });
  });
  test('can become independent', () => {
    let d = detachPlacement(copyPlacement(makeDesign(), 's', 'p-s', 'twin'), 's', 'twin', { block: 'b2', version: 'v2' });
    expect(d.blocks[1]).toMatchObject({ id: 'b2', name: '貓 2', pictureId: 'photo', versions: [{ id: 'v2', sizeId: 's' }] });
    d = setCells(d, 'v2', [c(0, 0)], 0);
    expect(versionGrid(d.blocks[1].versions[0]).cells[0]).toBe(0);
    expect(versionGrid(d.blocks[0].versions[0]).cells[0]).toBe(1);
    expect([timesPlaced(d, 'v-s'), timesPlaced(d, 'v2')]).toEqual([1, 1]);
  });
});

test('the order changes step by step and stops at the ends', () => {
  let d = placeVersion(placeVersion(makeDesign(), 's', 'v-m', 'a'), 's', 'v-l', 'b');
  d = stackPlacement(d, 's', 'p-s', 1);
  expect(on(d)).toEqual(['a', 'p-s', 'b']);
  expect(on(stackPlacement(d, 's', 'b', 1))).toEqual(['a', 'p-s', 'b']);
  expect(on(stackPlacement(d, 's', 'b', -1))).toEqual(['a', 'b', 'p-s']);
  expect(on(stackPlacement(d, 's', 'a', -1))).toEqual(['a', 'p-s', 'b']);
});
test('removing takes away one placement and keeps the block', () => {
  const d = removePlacement(makeDesign(), 's', 'p-s');
  expect(on(d)).toEqual([]);
  expect(d.blocks).toHaveLength(1);
  expect(on(d, 'm')).toEqual(['p-m']);
});
test('deleting a block takes its placements along, and its picture once nobody uses it', () => {
  const two = detachPlacement(copyPlacement(makeDesign(), 's', 'p-s', 'twin'), 's', 'twin', { block: 'b2', version: 'v2' });
  const one = deleteBlock(two, 'cat');
  expect(on(one)).toEqual(['twin']);
  expect(on(one, 'm')).toEqual([]);
  expect(one.pictures).toHaveProperty('photo');
  const none = deleteBlock(one, 'b2');
  expect([none.blocks, none.pictures, on(none)]).toEqual([[], {}, []]);
});
test('sticksOut looks at the edges of the block as it lies', () => {
  expect(sticksOut(makeDesign(), 's')).toBe(false);
  for (const to of [{ right: -1, bottom: 0 }, { right: 33, bottom: 0 }, { right: 0, bottom: -1 }, { right: 0, bottom: 46 }]) {
    expect(sticksOut(movePlacement(makeDesign(), 's', 'p-s', to), 's')).toBe(true);
  }
  expect(sticksOut(movePlacement(makeDesign(), 's', 'p-s', { right: 32, bottom: 45 }), 's')).toBe(false);
});

describe('saving a framed area', () => {
  const ids = { block: 'b2', version: 'v2' };
  test('takes the colours as they are seen, without background and holes', () => {
    let d = { ...makeDesign(), yarns: [...makeDesign().yarns, makeYarn('紅', [200, 0, 0])] };
    d = applyInk(d, 's', [c(17, 22)], { kind: 'yarn', index: 2 });
    d = applyInk(d, 's', [c(18, 22)], { kind: 'none' });
    // Dragged from the lower right to the upper left
    const after = saveArea(d, 's', c(19, 22), c(15, 21), ids)!;
    expect(after.blocks[1]).toMatchObject({ id: 'b2', name: '圖塊 2', pictureId: null, versions: [{ id: 'v2', sizeId: null, cols: 5, rows: 2 }] });
    const T = TRANSPARENT;
    expect([...versionGrid(after.blocks[1].versions[0]).cells]).toEqual([T, T, T, T, T, T, 1, 2, T, 1]);
    expect(buildChart(after, 's')).toEqual(buildChart(d, 's'));
  });
  test('refuses plain background', () => {
    expect(saveArea(makeDesign(), 's', c(0, 0), c(5, 5), ids)).toBeNull();
  });
  test('gives a name that is still free', () => {
    const d = makeDesign({ blocks: [{ ...makeDesign().blocks[0], name: '圖塊 2' }] });
    expect(saveArea(d, 's', c(16, 22), c(20, 30), ids)!.blocks[1].name).toBe('圖塊 3');
  });
});

describe('copying the layout to other sizes', () => {
  test('keeps proportions, mirrors and order, and takes the version made for each size', () => {
    let d = placeVersion({ ...makeDesign(), placements: {} }, 's', 'v-s', 'a');
    d = movePlacement(d, 's', 'a', { right: 0, bottom: 45 });
    d = { ...d, placements: { s: [{ ...d.placements.s[0], mirrored: true }, makePlacement('b', 'v-s', 16, 0)] } };
    const after = copyLayout(d, 's', counter());
    expect(after.placements.s).toBe(d.placements.s);
    const [a, b] = after.placements.l;
    // The middle was 24 of 80 from the right, so 36 of 120; 72 wide
    expect(a).toMatchObject({ versionId: 'v-l', right: 0, mirrored: true });
    expect(a.bottom + 101 / 2).toBeCloseTo(((45 + 67 / 2) / 112) * 168, 0);
    expect(b).toMatchObject({ versionId: 'v-l', right: 24, bottom: 0 });
    expect(new Set([...after.placements.m, ...after.placements.l].map((x) => x.id)).size).toBe(4);
  });
  test('leaves versions of a chosen size alone, and measures turned ones again', () => {
    const custom = makeVersion('own', 10, 14);
    const base = makeDesign();
    let d: Design = { ...base, blocks: [{ ...base.blocks[0], versions: [...base.blocks[0].versions, custom] }], placements: {} };
    d = turnShown(placeVersion(placeVersion(d, 's', 'own', 'a'), 's', 'v-s', 'b'), 's', 'b');
    const [a, b] = copyLayout(d, 's', counter()).placements.l;
    expect(a).toMatchObject({ versionId: 'own', right: 55, bottom: 77 });
    expect(b).toMatchObject({ versionId: 'v-l', turns: 1 });
    expect(shownSize(b, base.blocks[0].versions[2])).toEqual({ cols: 72, rows: 101 });
  });
  test('says which other sizes would lose something', () => {
    expect(sizesWithBlocks(makeDesign(), 's')).toEqual(['M', 'L']);
    expect(sizesWithBlocks({ ...makeDesign(), placements: { s: makeDesign().placements.s, m: [] } }, 's')).toEqual([]);
  });
});

describe('deleting one size of a block', () => {
  test('takes it off the fabric and leaves the other ones', () => {
    const d = placeVersion(makeDesign(), 'm', 'v-s', 'extra');
    const after = deleteVersion(d, 'v-s');
    expect(after.blocks[0].versions.map((v) => v.id)).toEqual(['v-m', 'v-l']);
    expect(after.placements).toEqual({ ...makeDesign().placements, s: [] });
    expect(after.pictures).toBe(d.pictures);
  });
  test('is refused for the last one', () => {
    const d = deleteVersion(deleteVersion(makeDesign(), 'v-s'), 'v-m');
    expect(() => deleteVersion(d, 'v-l')).toThrow();
  });
});
