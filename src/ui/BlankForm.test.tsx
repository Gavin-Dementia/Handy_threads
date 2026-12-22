// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, test, vi } from 'vitest';
import { gridSize } from '../core/gauge';
import { parseProject, serializeProject } from '../core/projectFile';
import type { Gauge } from '../core/types';
import { BlankForm } from './BlankForm';
import { newBlankProject } from './image';

afterEach(cleanup);

function form(result: () => Promise<void> = async () => {}) {
  const onDone = vi.fn<(name: string, cols: number, rows: number, gauge: Gauge) => Promise<void>>(result);
  render(<BlankForm onDone={onDone} onCancel={vi.fn()} />);
  return onDone;
}
/** Types without leaving the field, as someone going straight for the button would. */
const type = async (label: string, text: string) => {
  await userEvent.clear(screen.getByLabelText(label));
  if (text) await userEvent.type(screen.getByLabelText(label), text);
};
const begin = () => userEvent.click(screen.getByRole('button', { name: '開始畫' }));

test('starts with usable values', async () => {
  const onDone = form();
  await begin();
  expect(onDone).toHaveBeenCalledWith('未命名作品', 40, 40, { stitchesPer10cm: 20, rowsPer10cm: 28 });
});
test('passes on what was typed last', async () => {
  const onDone = form();
  await type('作品名稱', ' 麻花圍巾 ');
  await type('行數', '120');
  await type('10 cm 針數', '17');
  await type('針數', '61');
  await begin();
  expect(onDone).toHaveBeenCalledWith('麻花圍巾', 61, 120, { stitchesPer10cm: 17, rowsPer10cm: 28 });
});
test('uses a number still being typed when the button is pressed without leaving the field', async () => {
  const onDone = form();
  await type('針數', '61');
  expect(screen.getByLabelText('針數')).toHaveFocus();
  fireEvent.click(screen.getByRole('button', { name: '開始畫' }));
  expect(onDone).toHaveBeenCalledWith('未命名作品', 61, 40, { stitchesPer10cm: 20, rowsPer10cm: 28 });
});
test('shows the size in centimetres', async () => {
  form();
  expect(screen.getByText('約 20 × 14.3 cm')).toBeInTheDocument();
  await type('針數', '60{Enter}');
  expect(screen.getByText('約 30 × 14.3 cm')).toBeInTheDocument();
});
test.each([
  ['針數', '0', '請輸入大於 0 的數字'],
  ['針數', '', '請輸入大於 0 的數字'],
  ['針數', '3.5', '請輸入 1 到 500 的整數'],
  ['針數', '501', '請輸入 1 到 500 的整數'],
  ['行數', '801', '請輸入 1 到 800 的整數'],
])('does not start while %s is "%s"', async (label, text, message) => {
  const onDone = form();
  await type(label, text);
  await begin();
  expect(screen.getByRole('alert')).toHaveTextContent(message);
  expect(screen.getByLabelText(label)).toHaveFocus();
  expect(onDone).not.toHaveBeenCalled();
});
test('keeps everything when the project cannot be stored', async () => {
  const onDone = form(() => Promise.reject(new Error('full')));
  await type('作品名稱', '麻花');
  await type('針數', '61');
  await begin();
  expect(await screen.findByRole('alert')).toHaveTextContent('無法存取瀏覽器的儲存空間。請確認不是無痕模式，且裝置還有空間');
  expect(screen.getByLabelText('作品名稱')).toHaveValue('麻花');
  expect(screen.getByLabelText('針數')).toHaveValue('61');
  await begin();
  expect(onDone).toHaveBeenCalledTimes(2);
});

test('a new blank project has the wanted counts and can be reopened from a file', () => {
  const p = newBlankProject('麻花', 41, 30, { stitchesPer10cm: 17, rowsPer10cm: 23 });
  expect(p.name).toBe('麻花');
  expect(p.design.sizes).toHaveLength(1);
  expect(p.design.yarns).toHaveLength(1);
  expect(gridSize(p.design.sizes[0], p.design.gauge)).toMatchObject({ cols: 41, rows: 30 });
  expect(parseProject(serializeProject(p))).toEqual({ ok: true, project: p });
});
