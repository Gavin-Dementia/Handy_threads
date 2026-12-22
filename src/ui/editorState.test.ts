import { describe, expect, test } from 'vitest';
import { setCells } from '../core/chart';
import { gridSize } from '../core/gauge';
import { resizeBlank } from '../core/resize';
import { makeBlankDesign, makeDesign, makeProject } from '../core/testing';
import type { Design } from '../core/types';
import { editorReducer, initialState, type EditorState, type Question } from './editorState';

const thick = { stitchesPer10cm: 14, rowsPer10cm: 20 };
/** Painted near the upper left corner, where a thicker gauge cuts. */
const edited = () => setCells(makeDesign(), 's', [{ col: 2, row: 3 }], 1);
const start = (design: Design = makeDesign(), progress = {}) => initialState(makeProject({ design, progress }));
const apply = (s: EditorState, design: Design) => editorReducer(s, { type: 'applyDesign', design });

test('a safe change applies at once and can be undone and redone', () => {
  const s0 = start();
  const s1 = apply(s0, { ...s0.project.design, gauge: thick });
  expect(s1.project.design.gauge).toEqual(thick);
  const s2 = editorReducer(s1, { type: 'undo' });
  expect(s2.project.design).toEqual(s0.project.design);
  expect(editorReducer(s2, { type: 'redo' }).project.design.gauge).toEqual(thick);
});
test('a new change clears redo', () => {
  const s0 = start();
  let s = apply(s0, { ...s0.project.design, gauge: thick });
  s = editorReducer(s, { type: 'undo' });
  s = apply(s, { ...s0.project.design, maxFloatCm: 3 });
  expect(s.future).toEqual([]);
});
test('undo and redo do nothing at the ends', () => {
  const s = start();
  expect(editorReducer(s, { type: 'undo' })).toBe(s);
  expect(editorReducer(s, { type: 'redo' })).toBe(s);
});
test('history keeps the last 100 steps', () => {
  let s = start();
  for (let i = 1; i <= 120; i++) s = apply(s, { ...s.project.design, maxFloatCm: i });
  expect(s.past).toHaveLength(100);
});

describe('changes that would cut off what was painted', () => {
  const pending = () => {
    const s = start(edited());
    return { s, p: apply(s, { ...s.project.design, gauge: thick }) };
  };
  test('wait for an answer', () => {
    const { s, p } = pending();
    expect(p.project).toBe(s.project);
    expect(p.pending?.reason).toBe('cut');
  });
  test('cancelling changes nothing', () => {
    const { s, p } = pending();
    expect(editorReducer(p, { type: 'cancelPending' })).toEqual(s);
  });
  test('confirming keeps the old version for restoring', () => {
    const { s, p } = pending();
    const done = editorReducer(p, { type: 'confirmPending' });
    expect(done.pending).toBeNull();
    expect(done.project.design).toMatchObject({ gauge: thick, paint: { s: { marks: {} } } });
    expect(done.project.previousDesign).toEqual(s.project.design);
    const back = editorReducer(done, { type: 'restorePrevious' });
    expect(back.project.design).toEqual(s.project.design);
    expect(back.project.previousDesign).toEqual(done.project.design);
  });
  test('restoring without a previous version does nothing', () => {
    const s = start();
    expect(editorReducer(s, { type: 'restorePrevious' })).toBe(s);
  });
});

describe('progress', () => {
  test('is limited to the new number of rows, and comes back with undo', () => {
    const s0 = start(makeDesign(), { s: 100, m: 7 });
    const s1 = apply(s0, { ...s0.project.design, gauge: thick });
    expect(s1.project.progress).toEqual({ s: 80, m: 7 });
    expect(editorReducer(s1, { type: 'undo' }).project.progress).toEqual({ s: 100, m: 7 });
  });
  test('of a deleted size is removed, and comes back with undo', () => {
    const s0 = start(makeDesign(), { m: 7 });
    const s1 = apply(s0, { ...s0.project.design, sizes: s0.project.design.sizes.filter((z) => z.id !== 'm') });
    expect(s1.project.progress).toEqual({});
    expect(editorReducer(s1, { type: 'undo' }).project.progress).toEqual({ m: 7 });
  });
  test('made after an unrelated change survives undoing that change', () => {
    let s = start(makeDesign(), { s: 10 });
    s = apply(s, { ...s.project.design, maxFloatCm: 4 });
    s = editorReducer(s, { type: 'setProgress', sizeId: 's', completed: 20 });
    expect(editorReducer(s, { type: 'undo' }).project.progress).toEqual({ s: 20 });
  });
  test('cannot pass the last row', () => {
    const s = editorReducer(start(), { type: 'setProgress', sizeId: 's', completed: 999 });
    expect(s.project.progress).toEqual({ s: 112 });
  });
});

test('rename changes only the name', () => {
  expect(editorReducer(start(), { type: 'rename', name: '圍巾' }).project.name).toBe('圍巾');
});

test('restoring the previous version brings its row counter back', () => {
  const s = start(edited(), { s: 100 });
  const p = apply(s, { ...s.project.design, gauge: thick });
  const done = editorReducer(p, { type: 'confirmPending' });
  expect(done.project.progress).toEqual({ s: 80 });
  expect(editorReducer(done, { type: 'restorePrevious' }).project.progress).toEqual({ s: 100 });
});
test('a chart that would get too large is refused', () => {
  const s = start();
  const refused = apply(s, { ...s.project.design, gauge: { stitchesPer10cm: 200, rowsPer10cm: 28 } });
  expect(refused.project).toBe(s.project);
  expect(refused.refused).toBe(true);
  expect(apply(refused, { ...s.project.design, maxFloatCm: 3 }).refused).toBe(false);
});
test('another gauge keeps what was painted near the bottom right, without a question', () => {
  const s = start(setCells(makeDesign(), 's', [{ col: 70, row: 100 }], 1));
  const next = apply(s, { ...s.project.design, gauge: thick });
  expect(next.pending).toBeNull();
  expect(next.project.design.paint.s).toEqual({ cols: 56, rows: 80, marks: { 68: { 46: 1 } } });
});

describe('questions asked by the caller', () => {
  const ask = (reason: Question) => {
    const s = start();
    const design = { ...s.project.design, blocks: [], placements: {} };
    return { s, design, asked: editorReducer(s, { type: 'applyDesign', design, ask: reason }) };
  };
  test.each(['reconvert', 'layout', 'deleteBlock', 'restart'] as const)('%s waits, can be cancelled and undone', (reason) => {
    const { s, design, asked } = ask(reason);
    expect(asked.project).toBe(s.project);
    expect(asked.pending?.reason).toBe(reason);
    expect(editorReducer(asked, { type: 'cancelPending' })).toEqual(s);
    const done = editorReducer(asked, { type: 'confirmPending' });
    expect(done.project.design).toEqual(design);
    expect(done.project.previousDesign).toEqual(reason === 'reconvert' || reason === 'restart' ? s.project.design : null);
    expect(editorReducer(done, { type: 'undo' }).project.design).toEqual(s.project.design);
  });
});

describe('resizing a blank chart', () => {
  /** Another yarn in the top row. */
  const painted = () => setCells(makeBlankDesign(), 's', [{ col: 5, row: 0 }], 1);
  const resize = (s: EditorState, cols: number, rows: number) => apply(s, resizeBlank(s.project.design, 's', cols, rows));
  const rows = (s: EditorState) => gridSize(s.project.design.sizes[0], s.project.design.gauge).rows;

  test('applies at once when nothing is cut off, and one undo brings everything back', () => {
    const s = start(painted());
    const bigger = resize(s, 40, 50);
    expect(bigger.pending).toBeNull();
    expect(rows(bigger)).toBe(50);
    expect(editorReducer(bigger, { type: 'undo' }).project.design).toEqual(s.project.design);
  });
  test('asks before cutting off what was drawn', () => {
    const s = start(painted());
    const asked = resize(s, 40, 39);
    expect(asked.project).toBe(s.project);
    expect(asked.pending?.reason).toBe('cut');
    expect(editorReducer(asked, { type: 'cancelPending' })).toEqual(s);
  });
  test('keeps the old version after cutting', () => {
    const s = start(painted());
    const cut = editorReducer(resize(s, 40, 39), { type: 'confirmPending' });
    expect(cut.pending).toBeNull();
    expect(rows(cut)).toBe(39);
    expect(cut.project.previousDesign).toEqual(s.project.design);
    expect(editorReducer(cut, { type: 'undo' }).project.design).toEqual(s.project.design);
  });
  const knit = (s: EditorState, completed: number) => editorReducer(s, { type: 'setProgress', sizeId: 's', completed });
  const progress = (s: EditorState) => s.project.progress.s;
  test('undo keeps rows knitted after resizing', () => {
    const s = knit(resize(start(painted(), { s: 5 }), 40, 50), 30);
    const undone = editorReducer(s, { type: 'undo' });
    expect(progress(undone)).toBe(30);
    expect(progress(editorReducer(undone, { type: 'redo' }))).toBe(30);
  });
  test('restoring the previous version keeps rows knitted after cutting', () => {
    const cut = editorReducer(resize(start(painted(), { s: 5 }), 40, 35), { type: 'confirmPending' });
    expect(progress(editorReducer(knit(cut, 28), { type: 'restorePrevious' }))).toBe(28);
  });
  test('undo brings back finished rows that were cut off', () => {
    const s = resize(start(makeBlankDesign(), { s: 35 }), 40, 30);
    expect(progress(s)).toBe(30);
    expect(progress(editorReducer(s, { type: 'undo' }))).toBe(35);
  });
  test('keeps the row counter when rows are added', () => {
    expect(resize(start(painted(), { s: 12 }), 40, 50).project.progress).toEqual({ s: 12 });
  });
});

test('a design that did not change leaves history and open questions alone', () => {
  const s = start();
  const undone = editorReducer(apply(s, { ...s.project.design, maxFloatCm: 3 }), { type: 'undo' });
  expect(undone.future).toHaveLength(1);
  expect(apply(undone, undone.project.design)).toBe(undone);
  const asked = editorReducer(s, { type: 'applyDesign', design: { ...s.project.design }, ask: 'layout' });
  expect(apply(asked, asked.project.design)).toBe(asked);
});
