import { describe, expect, test } from 'vitest';
import { setCells } from './chart';
import { makeOldDesign } from './oldChart.fixture';
import type { OldProject } from './oldProject';
import { parseProject, serializeProject } from './projectFile';
import { makeBlankDesign, makeDesign, makeProject, makeVersion, makeYarn } from './testing';

const full = () => makeProject({
  design: setCells(makeDesign(), 's', [{ col: 1, row: 2 }], 1),
  previousDesign: makeDesign({ technique: 'intarsia' }),
  progress: { s: 24 },
});
/** Parses a valid file after damaging it. */
const damaged = (change: (p: any) => void) => {
  const p = JSON.parse(serializeProject(full()));
  change(p);
  return parseProject(JSON.stringify(p));
};

test('a project survives a round trip', () => {
  expect(parseProject(serializeProject(full()))).toEqual({ ok: true, project: full() });
});

/** The same for a file of format 1. */
const old = (): OldProject => ({
  ...makeProject({ progress: { s: 24 } }), formatVersion: 1,
  design: makeOldDesign({ edits: { s: { motifCols: 48, motifRows: 67, rows: { '-2': { 1: 1 } } } } }),
  previousDesign: makeOldDesign({ mode: 'fixed' }),
});
const damagedOld = (change: (p: any) => void) => {
  const p = JSON.parse(serializeProject(old()));
  change(p);
  return parseProject(JSON.stringify(p));
};

describe('files of format 1', () => {
  test('are accepted and stay as they are until they are opened', () => {
    expect(parseProject(serializeProject(old()))).toEqual({ ok: true, project: old() });
  });
  test('may be from before shapes and stitches existed', () => {
    const result = damagedOld((p) => {
      for (const d of [p.design, p.previousDesign]) for (const key of ['shapes', 'stitches', 'symbolSet', 'outline', 'highlights', 'blank', 'symbolStyle', 'source']) delete d[key];
    });
    expect(result).toEqual({ ok: true, project: old() });
  });
  test.each<[string, (p: any) => void]>([
    ['a picture over the limit', (p) => { p.design.motif.widthCm = 9999; }],
    ['a base size that does not exist', (p) => { p.design.motif.baseSizeId = 'nope'; }],
    ['an edit with an unknown yarn', (p) => { p.design.edits.s.rows['0'] = { 0: 9 }; }],
    ['an edit with a malformed position', (p) => { p.design.edits.s.rows['x'] = { 0: 0 }; }],
    ['a remote picture', (p) => { p.design.imageDataUrl = 'https://example.com/a.png'; }],
    ['a picture project without its picture', (p) => { p.design.imageDataUrl = ''; }],
    ['a blank project in fixed mode', (p) => { Object.assign(p.design, { source: 'blank', imageDataUrl: '', mode: 'fixed', edits: {} }); }],
    ['a zero size', (p) => { p.design.sizes[0].widthCm = 0; }],
    ['a broken previous version', (p) => { p.previousDesign.yarns = []; }],
    ['a missing design', (p) => { delete p.design; }],
  ])('are rejected with %s', (_, change) => {
    expect(damagedOld(change)).toEqual({ ok: false, reason: 'invalid' });
  });
});

test('a blank project survives a round trip', () => {
  const p = makeProject({ design: makeBlankDesign() });
  expect(parseProject(serializeProject(p))).toEqual({ ok: true, project: p });
});

test('three large, noisy sizes still fit into a file', () => {
  const noise = Array.from({ length: 400_000 }, (_, i) => (i * 7919) % 4);
  const yarns = ['a', 'b', 'c', 'd'].map((id, i) => makeYarn(id, [i, i, i]));
  const versions = ['x', 'y', 'z'].map((id) => makeVersion(id, 500, 800, noise));
  const p = makeProject({ design: makeDesign({ yarns, blocks: [{ id: 'b', name: 'b', pictureId: null, versions }], placements: {} }) });
  const text = serializeProject(p);
  expect(text.length).toBeLessThan(10_000_000);
  expect(parseProject(text)).toEqual({ ok: true, project: p });
});

describe('parseProject rejects', () => {
  test('text that is not JSON', () => {
    expect(parseProject('{')).toEqual({ ok: false, reason: 'not-json' });
  });
  test('a newer format', () => {
    expect(damaged((p) => { p.formatVersion = 3; })).toEqual({ ok: false, reason: 'unsupported-version' });
  });
  test.each<[string, (p: any) => void]>([
    ['a missing gauge', (p) => { delete p.design.gauge; }],
    ['a zero size', (p) => { p.design.sizes[0].widthCm = 0; }],
    ['a chart over the limit', (p) => { p.design.sizes[0].widthCm = 9999; }],
    ['no sizes', (p) => { p.design.sizes = []; }],
    ['a background that does not exist', (p) => { p.design.backgroundIndex = 5; }],
    ['a yarn colour out of range', (p) => { p.design.yarns[0].color = [0, 0, 300]; }],
    ['a broken previous version', (p) => { p.previousDesign.yarns = []; }],
    ['a non-numeric progress', (p) => { p.progress.s = 'x'; }],
    ['a non-numeric earlier progress', (p) => { p.previousProgress = { s: 'x' }; }],
    ['an unknown stitch', (p) => { p.design.stitches = { s: { cols: 80, rows: 112, marks: { 0: { 0: 'nope' } } } }; }],
    ['an unknown symbol set', (p) => { p.design.symbolSet = 'xx'; }],
    ['an unknown outline', (p) => { p.design.outline = 'xx'; }],
    ['broken highlights', (p) => { p.design.highlights = { s: 1 }; }],
    ['an unknown blank stitch', (p) => { p.design.blank = 'xx'; }],
    ['a broken symbol colour', (p) => { p.design.symbolStyle = { yarns: 'pale', paper: [255, 255, 255], ink: [1], glow: [1, 2, 3] }; }],
    ['an unknown way to show yarns', (p) => { p.design.symbolStyle = { ...p.design.symbolStyle, yarns: 'x' }; }],
    ['no paper colour', (p) => { p.design.symbolStyle = { ...p.design.symbolStyle, paper: null }; }],
    ['a broken shape', (p) => { p.design.shapes = { s: { cols: 80, rows: 112, marks: { 0: { x: 1 } } } }; }],
    ['an unknown source', (p) => { p.design.source = 'xx'; }],
    ['paint in an unknown yarn', (p) => { p.design.paint.s.marks['2'] = { 0: 9 }; }],
    ['a remote picture', (p) => { p.design.pictures.photo.dataUrl = 'https://example.com/a.png'; }],
    ['a block without its picture', (p) => { p.design.pictures = {}; }],
    ['a block with broken colours', (p) => { p.design.blocks[0].colors = [{ color: [1, 2], yarnId: null }]; }],
    ['a block that is neither cleaned nor not', (p) => { p.design.blocks[0].clean = 1; }],
    ['a block without versions', (p) => { p.design.blocks[0].versions = []; }],
    ['a block over the limit', (p) => { p.design.blocks[0].versions[0].cols = 501; }],
    ['a block with a row missing', (p) => { p.design.blocks[0].versions[0].runs.pop(); }],
    ['a block with a row that is too short', (p) => { p.design.blocks[0].versions[0].runs[3] = [47, 1]; }],
    ['a block with half a run', (p) => { p.design.blocks[0].versions[0].runs[3] = [48]; }],
    ['a block with an unknown yarn', (p) => { p.design.blocks[0].versions[0].runs[3] = [48, 2]; }],
    ['two versions with the same id', (p) => { p.design.blocks[0].versions[1].id = 'v-s'; }],
    ['a version with the id of a size', (p) => { p.design.blocks[0].versions[1].id = 'l'; }],
    ['a placement of nothing', (p) => { p.design.placements.s[0].versionId = 'nope'; }],
    ['a placement between two stitches', (p) => { p.design.placements.s[0].right = 0.5; }],
    ['a turned placement without its size', (p) => { p.design.placements.s[0].turns = 1; }],
    ['two placements with the same id', (p) => { p.design.placements.m[0].id = 'p-s'; }],
    ['a missing name', (p) => { delete p.name; }],
  ])('%s', (_, change) => {
    expect(damaged(change)).toEqual({ ok: false, reason: 'invalid' });
  });
  test.each(['null', '[]', '3', '{"formatVersion":1}'])('JSON that is not a project: %s', (text) => {
    expect(parseProject(text).ok).toBe(false);
  });
});
