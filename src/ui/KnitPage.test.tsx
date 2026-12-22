// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useReducer, useState } from 'react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { applyInk } from '../core/layers';
import { makeDesign, makePlacement, makeProject, makeVersion } from '../core/testing';
import type { Design } from '../core/types';
import { editorReducer, initialState } from './editorState';
import { KnitPage } from './KnitPage';

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

// Motif: 10 cm = 20 stitches wide, centred on 80, and reaching the bottom edge
const design = makeDesign({
  blocks: [{ id: 'b', name: 'b', pictureId: null, versions: [makeVersion('v', 20, 28)] }], placements: { s: [makePlacement('p', 'v', 30, 0)] },
});

function Harness({ progress = {}, use = design }: { progress?: Record<string, number>; use?: Design }) {
  const [state, dispatch] = useReducer(editorReducer, makeProject({ design: use, progress }), initialState);
  const [sizeId, setSizeId] = useState('s');
  return <KnitPage project={state.project} dispatch={dispatch} sizeId={sizeId} onSize={setSizeId} centred={false} onCentred={() => {}} />;
}
const next = () => userEvent.click(screen.getByRole('button', { name: '+1 行' }));
const undo = () => userEvent.click(screen.getByRole('button', { name: '上一步' }));

test('shows the row to knit, its direction and its colours', async () => {
  render(<Harness />);
  expect(screen.getByRole('heading')).toHaveTextContent('第 1 行／共 112 行');
  expect(screen.getByText(/由右往左/)).toBeInTheDocument();
  expect(screen.getByTestId('runs')).toHaveTextContent('灰 30、白 20、灰 30');
  await next();
  expect(screen.getByRole('heading')).toHaveTextContent('第 2 行');
  expect(screen.getByText(/由左往右/)).toBeInTheDocument();
});
test('undo goes back one tap', async () => {
  render(<Harness />);
  expect(screen.getByRole('button', { name: '上一步' })).toBeDisabled();
  await next();
  await next();
  await undo();
  expect(screen.getByRole('heading')).toHaveTextContent('第 2 行');
});
test('a mistaken jump can be undone', async () => {
  render(<Harness progress={{ s: 49 }} />);
  await userEvent.clear(screen.getByLabelText('跳到第幾行'));
  await userEvent.type(screen.getByLabelText('跳到第幾行'), '5{Enter}');
  expect(screen.getByRole('heading')).toHaveTextContent('第 5 行');
  await undo();
  expect(screen.getByRole('heading')).toHaveTextContent('第 50 行');
});
test('rejects a row that does not exist', async () => {
  render(<Harness />);
  await userEvent.clear(screen.getByLabelText('跳到第幾行'));
  await userEvent.type(screen.getByLabelText('跳到第幾行'), '113{Enter}');
  expect(screen.getByRole('alert')).toHaveTextContent('請輸入 1 到 112');
  expect(screen.getByRole('heading')).toHaveTextContent('第 1 行');
});
test('stops after the last row', async () => {
  render(<Harness progress={{ s: 111 }} />);
  await next();
  expect(screen.getByRole('heading')).toHaveTextContent('完成');
  expect(screen.getByRole('button', { name: '+1 行' })).toBeDisabled();
  await undo();
  expect(screen.getByRole('heading')).toHaveTextContent('第 112 行');
});
test('every size keeps its own row', async () => {
  render(<Harness progress={{ s: 10, m: 3 }} />);
  await userEvent.click(screen.getByRole('button', { name: '尺寸 M' }));
  expect(screen.getByRole('heading')).toHaveTextContent('第 4 行／共 140 行');
  await next();
  await userEvent.click(screen.getByRole('button', { name: '尺寸 S' }));
  expect(screen.getByRole('heading')).toHaveTextContent('第 11 行');
});

test('tells how the fabric is shaped in this row', () => {
  // Row 2 is chart row 110: one stitch gone on each side, and a gap in the middle
  let d = applyInk(design, 's', [{ col: 0, row: 110 }], { kind: 'none' }, { mirror: true });
  d = applyInk(d, 's', Array.from({ length: 20 }, (_, i) => ({ col: 30 + i, row: 110 })), { kind: 'none' });
  render(<Harness use={d} progress={{ s: 1 }} />);
  expect(screen.getByTestId('shaping')).toHaveTextContent('這行 58 針：圖左減 1 針、圖右減 1 針、中間收 20 針，分成 2 片');
  expect(screen.getByTestId('runs')).toHaveTextContent('灰 29、空隙 20、灰 29');
});
test('names stitches, explains them, and warns about wrong-side rows', () => {
  const d = applyInk(design, 's', [{ col: 0, row: 110 }], { kind: 'stitch', id: 'k2tog' });
  render(<Harness use={d} progress={{ s: 1 }} />);
  expect(screen.getByTestId('runs')).toHaveTextContent('灰 左上二併針 1、灰 29');
  expect(screen.getByText(/2 針一起織下針/)).toBeInTheDocument();
  expect(screen.getByText(/反面行/)).toBeInTheDocument();
});

test('empty cells are called purl when the chart says so', () => {
  const d = applyInk({ ...design, blank: 'purl' }, 's', [{ col: 0, row: 110 }], { kind: 'stitch', id: 'knit' });
  render(<Harness use={d} progress={{ s: 1 }} />);
  expect(screen.getByTestId('runs')).toHaveTextContent('灰 下針 1、灰 上針 29');
});
