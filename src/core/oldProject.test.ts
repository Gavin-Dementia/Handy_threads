import { describe, expect, test } from 'vitest';
import { versionGrid } from './blocks';
import { buildChart } from './chart';
import { makeOldDesign, oldChart, oldYarn } from './oldChart.fixture';
import { convertProject, picturesOf, type OldDesign, type OldEdits, type OldProject } from './oldProject';
import { makeProject } from './testing';
import type { RgbaImage } from './types';

/** Uneven in both directions, with loose specks and a see-through corner. */
const image: RgbaImage = { width: 40, height: 40, data: new Uint8ClampedArray(6400) };
for (let i = 0; i < 1600; i++) {
  const [x, y] = [i % 40, Math.floor(i / 40)];
  const color = x < 6 && y < 6 ? [0, 0, 0, 0] : (x - 14) ** 2 + (y - 18) ** 2 < 120 ? [190, 20, 30, 255] : (x * 7 + y * 3) % 23 === 0 ? [20, 20, 160, 255] : [255, 255, 255, 255];
  image.data.set(color, i * 4);
}
const url = 'data:image/png;base64,AAAA';
const yarns = [oldYarn('灰', [128, 128, 128]), oldYarn('白', [255, 255, 255]), oldYarn('紅', [200, 0, 0]), { ...oldYarn('新', [0, 0, 150]), matchColor: null }];
const base = (change: Partial<OldDesign> = {}) => makeOldDesign({ yarns, backgroundIndex: 1, ...change });
const project = (design: OldDesign, change: Partial<OldProject> = {}): OldProject =>
  ({ ...makeProject({ progress: { s: 7 } }), formatVersion: 1, design, previousDesign: null, ...change });
const convert = (design: OldDesign) => convertProject(project(design), new Map([[url, image]])).design;
/** Touches inside and outside the picture, also in the background colour. */
const edits = (motifCols: number, motifRows: number): OldEdits =>
  ({ motifCols, motifRows, rows: { '-3': { '-4': 2, 5: 3 }, 0: { '-1': 0, 0: 2, 1: 1 }, 20: { 20: 1, 21: 3, [motifCols]: 2, 400: 2 }, 300: { 3: 2 } } });

const cases: [string, OldDesign][] = [
  ['A', base()],
  ['B', base({ mode: 'fixed' })],
  ['A with edits', base({ edits: { s: edits(48, 67), l: edits(72, 101) } })],
  ['B with edits', base({ mode: 'fixed', edits: { shared: edits(48, 67) } })],
  ['A with edits left over from another stitch count', base({ edits: { s: edits(47, 67) } })],
  ['a picture larger than the fabric', base({ motif: { baseSizeId: 's', widthCm: 60, topCm: -2, offsetXCm: 3 }, edits: { s: edits(120, 168) } })],
  ['a picture beside the fabric', base({ mode: 'fixed', motif: { baseSizeId: 's', widthCm: 24, topCm: 30, offsetXCm: -35 } })],
  ['another base size and an odd margin', base({ sizes: [{ id: 's', name: 'S', widthCm: 40.5, heightCm: 40 }, { id: 'm', name: 'M', widthCm: 50, heightCm: 51 }], motif: { baseSizeId: 'm', widthCm: 24.3, topCm: 8, offsetXCm: 0 } })],
  ['single stitches removed', base({ removeIsolated: true })],
  ['a shape, stitches and highlights', base({
    edits: { s: edits(48, 67) }, outline: 'picked',
    shapes: { s: { cols: 80, rows: 112, marks: { 0: { 0: 1, 1: 1 }, 30: { 30: 1 } } } },
    stitches: { s: { cols: 80, rows: 112, marks: { 30: { 28: 'c22l', 40: 'purl' } } } },
    highlights: { s: { cols: 80, rows: 112, marks: { 9: { 9: 1 } } } },
  })],
  ['a blank chart', base({ source: 'blank', imageDataUrl: '', edits: { s: { motifCols: 80, motifRows: 112, rows: { 3: { 4: 2, '-1': 2 }, '-1': { 0: 2 } } } } })],
];
describe.each(cases)('an old project with %s', (_, old) => {
  test.each(old.sizes.map((s) => s.id))('looks the same in size %s', (sizeId) => {
    const before = oldChart(old, image, sizeId);
    const after = buildChart(convert(old), sizeId);
    expect(after.grid.cells).toEqual(before.grid.cells);
    expect(after).toEqual(before);
    if (old.source === 'image' && old.motif.topCm === 8) expect(new Set(before.grid.cells).size).toBeGreaterThan(2);
  });
});

describe('the block made from an old picture', () => {
  test('has one version per size when scaling, one for all when fixed', () => {
    const a = convert(base({ edits: { s: edits(48, 67) } }));
    expect(a.blocks[0].versions.map((v) => [v.sizeId, v.cols, v.edited])).toEqual([['s', 48, true], ['m', 60, false], ['l', 72, false]]);
    const b = convert(base({ mode: 'fixed' }));
    expect(b.blocks[0].versions).toHaveLength(1);
    expect(new Set(Object.values(b.placements).map(([p]) => p.versionId)).size).toBe(1);
    expect(b.pictures[b.blocks[0].pictureId!]).toEqual({ dataUrl: url, aspect: 1 });
  });
  test('remembers whether single stitches were removed', () => {
    expect([true, false].map((removeIsolated) => convert(base({ removeIsolated })).blocks[0].clean)).toEqual([true, false]);
  });
  test('keeps the picture transparent where it has the background colour', () => {
    const cells = versionGrid(convert(base()).blocks[0].versions[0]).cells;
    expect(cells).not.toContain(1);
    expect(cells).toContain(254);
  });
  test('keeps the edits of the mode that was switched off, also those beside the picture', () => {
    const toA = convert(base({ edits: { shared: edits(48, 67) } })).blocks[0].versions;
    expect(toA).toHaveLength(4);
    const other = toA[3];
    expect(other).toMatchObject({ sizeId: null, edited: true });
    // From -4 to 400 and from -3 to 300, counted from the corner of the picture
    expect([other.cols, other.rows]).toEqual([405, 304]);
    expect(versionGrid(other).cells[0]).toBe(2);
    expect(versionGrid(other).cells[(20 + 3) * 405 + 21 + 4]).toBe(3);
    const toB = convert(base({ mode: 'fixed', edits: { m: edits(60, 84) } })).blocks[0].versions;
    expect(toB.map((v) => v.sizeId)).toEqual([null, null]);
  });
});

describe('the rest of an old project', () => {
  test('is kept', () => {
    const old = project(base(), { previousDesign: base({ mode: 'fixed' }), previousProgress: { s: 3 } });
    const after = convertProject(old, new Map([[url, image]]));
    expect(after).toMatchObject({ formatVersion: 2, id: old.id, name: old.name, updatedAt: old.updatedAt, progress: { s: 7 }, previousProgress: { s: 3 } });
    expect(buildChart(after.previousDesign!, 'l').grid).toEqual(oldChart(old.previousDesign!, image, 'l').grid);
    expect(after.design.yarns[0]).not.toHaveProperty('matchColor');
  });
  test('names every picture it needs, and refuses to go on without one', () => {
    const other = 'data:image/png;base64,BBBB';
    const old = project(base(), { previousDesign: base({ imageDataUrl: other }) });
    expect(picturesOf(old)).toEqual([url, other]);
    expect(() => convertProject(old, new Map([[url, image]]))).toThrow();
    expect(picturesOf(project(cases.at(-1)![1]))).toEqual([]);
  });
});

test('the symbol view keeps its paper', () => {
  const styled = (paper: [number, number, number] | null) => convert(makeOldDesign({ symbolStyle: { paper, ink: [1, 2, 3], glow: [4, 5, 6] } })).symbolStyle;
  expect(styled(null)).toEqual({ yarns: 'pale', paper: [255, 255, 255], ink: [1, 2, 3], glow: [4, 5, 6] });
  expect(styled([250, 240, 230])).toEqual({ yarns: 'hide', paper: [250, 240, 230], ink: [1, 2, 3], glow: [4, 5, 6] });
});
