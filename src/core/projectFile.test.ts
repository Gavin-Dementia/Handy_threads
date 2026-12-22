import { describe, expect, test } from 'vitest';
import { setCells } from './chart';
import { parseProject, serializeProject } from './projectFile';
import { makeBlankDesign, makeDesign, makeProject } from './testing';

const full = () => makeProject({
  design: setCells(makeDesign(), 's', [{ col: 1, row: 2 }], 1),
  previousDesign: makeDesign({ mode: 'fixed' }),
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

test('files made before shapes and stitches existed still open', () => {
  const old = JSON.parse(serializeProject(full()));
  for (const d of [old.design, old.previousDesign]) { delete d.shapes; delete d.stitches; delete d.symbolSet; delete d.outline; delete d.highlights; delete d.blank; delete d.symbolStyle; delete d.source; }
  expect(parseProject(JSON.stringify(old))).toEqual({ ok: true, project: full() });
});

test('a blank project survives a round trip', () => {
  const p = makeProject({ design: makeBlankDesign() });
  expect(parseProject(serializeProject(p))).toEqual({ ok: true, project: p });
});

test('a yarn that is not matched yet is allowed', () => {
  const p = full();
  p.design.yarns[1] = { ...p.design.yarns[1], matchColor: null };
  expect(parseProject(serializeProject(p)).ok).toBe(true);
});

describe('parseProject rejects', () => {
  test('text that is not JSON', () => {
    expect(parseProject('{')).toEqual({ ok: false, reason: 'not-json' });
  });
  test('a newer format', () => {
    expect(damaged((p) => { p.formatVersion = 2; })).toEqual({ ok: false, reason: 'unsupported-version' });
  });
  test.each<[string, (p: any) => void]>([
    ['a missing gauge', (p) => { delete p.design.gauge; }],
    ['a zero size', (p) => { p.design.sizes[0].widthCm = 0; }],
    ['a chart over the limit', (p) => { p.design.sizes[0].widthCm = 9999; }],
    ['a picture over the limit', (p) => { p.design.motif.widthCm = 9999; }],
    ['no sizes', (p) => { p.design.sizes = []; }],
    ['a base size that does not exist', (p) => { p.design.motif.baseSizeId = 'nope'; }],
    ['an edit with an unknown yarn', (p) => { p.design.edits.s.rows['0'] = { 0: 9 }; }],
    ['an edit with a malformed position', (p) => { p.design.edits.s.rows['x'] = { 0: 0 }; }],
    ['a background that does not exist', (p) => { p.design.backgroundIndex = 5; }],
    ['a yarn colour out of range', (p) => { p.design.yarns[0].color = [0, 0, 300]; }],
    ['a remote picture', (p) => { p.design.imageDataUrl = 'https://example.com/a.png'; }],
    ['a broken previous version', (p) => { p.previousDesign.yarns = []; }],
    ['a non-numeric progress', (p) => { p.progress.s = 'x'; }],
    ['a non-numeric earlier progress', (p) => { p.previousProgress = { s: 'x' }; }],
    ['an unknown stitch', (p) => { p.design.stitches = { s: { cols: 80, rows: 112, marks: { 0: { 0: 'nope' } } } }; }],
    ['an unknown symbol set', (p) => { p.design.symbolSet = 'xx'; }],
    ['an unknown outline', (p) => { p.design.outline = 'xx'; }],
    ['broken highlights', (p) => { p.design.highlights = { s: 1 }; }],
    ['an unknown blank stitch', (p) => { p.design.blank = 'xx'; }],
    ['a broken symbol colour', (p) => { p.design.symbolStyle = { paper: null, ink: [1], glow: [1, 2, 3] }; }],
    ['a broken shape', (p) => { p.design.shapes = { s: { cols: 80, rows: 112, marks: { 0: { x: 1 } } } }; }],
    ['an unknown source', (p) => { p.design.source = 'xx'; }],
    ['a picture project without its picture', (p) => { p.design.imageDataUrl = ''; }],
    ['a blank project in fixed mode', (p) => { Object.assign(p.design, { source: 'blank', imageDataUrl: '', mode: 'fixed', edits: {} }); }],
    ['a missing name', (p) => { delete p.name; }],
  ])('%s', (_, change) => {
    expect(damaged(change)).toEqual({ ok: false, reason: 'invalid' });
  });
  test.each(['null', '[]', '3', '{"formatVersion":1}'])('JSON that is not a project: %s', (text) => {
    expect(parseProject(text).ok).toBe(false);
  });
});
