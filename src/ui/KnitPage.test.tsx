// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useReducer, useState } from 'react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { makeDesign, makeProject } from '../core/testing';
import { editorReducer, initialState } from './editorState';
import { KnitPage } from './KnitPage';

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const white = { width: 1, height: 1, data: new Uint8ClampedArray([255, 255, 255, 255]) };
// Motif: 10 cm = 20 stitches wide, centred on 80, and reaching the bottom edge
const design = makeDesign({ motif: { baseSizeId: 's', widthCm: 10, topCm: 30, offsetXCm: 0 } });

function Harness({ progress = {} }: { progress?: Record<string, number> }) {
  const [state, dispatch] = useReducer(editorReducer, makeProject({ design, progress }), initialState);
  const [sizeId, setSizeId] = useState('s');
  return <KnitPage project={state.project} dispatch={dispatch} image={white} sizeId={sizeId} onSize={setSizeId} />;
}
const next = () => userEvent.click(screen.getByRole('button', { name: '+1 行' }));
const undo = () => userEvent.click(screen.getByRole('button', { name: '復原' }));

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
  expect(screen.getByRole('button', { name: '復原' })).toBeDisabled();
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
