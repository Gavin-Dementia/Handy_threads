// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useLayoutEffect, useState } from 'react';
import { afterEach, expect, test, vi } from 'vitest';
import { NumberField } from './NumberField';

afterEach(cleanup);
const type = async (text: string, props = {}) => {
  const onCommit = vi.fn();
  render(<NumberField label="寬" value={40} onCommit={onCommit} {...props} />);
  const input = screen.getByLabelText('寬');
  await userEvent.clear(input);
  if (text) await userEvent.type(input, text);
  return { onCommit, input };
};

test.each(['', '0', '-1', 'abc', '2.'])('"%s" shows an error and is never committed', async (text) => {
  const { onCommit } = await type(text);
  expect(screen.getByRole('alert')).toHaveTextContent('請輸入大於 0 的數字');
  await userEvent.tab();
  expect(onCommit).not.toHaveBeenCalled();
});
test('commits once, after leaving the field', async () => {
  const { onCommit } = await type('2.5');
  expect(onCommit).not.toHaveBeenCalled();
  await userEvent.tab();
  expect(onCommit.mock.calls).toEqual([[2.5]]);
});
test('Enter also commits', async () => {
  const { onCommit } = await type('25{Enter}');
  expect(onCommit.mock.calls).toEqual([[25]]);
});
test('accepts full-width digits from a Chinese keyboard', async () => {
  const { onCommit } = await type('２５．５{Enter}');
  expect(onCommit).toHaveBeenCalledWith(25.5);
});
test('shows the caller’s own problem and does not commit', async () => {
  const { onCommit } = await type('999{Enter}', { validate: (v: number) => (v > 500 ? '太大' : null) });
  expect(screen.getByRole('alert')).toHaveTextContent('太大');
  expect(onCommit).not.toHaveBeenCalled();
});
test('negative numbers are allowed where they make sense', async () => {
  const { onCommit } = await type('-3{Enter}', { rule: 'any' });
  expect(onCommit).toHaveBeenCalledWith(-3);
});
test('an optional field can be cleared', async () => {
  const onClear = vi.fn();
  await type('{Enter}', { onClear });
  expect(onClear).toHaveBeenCalled();
  expect(screen.queryByRole('alert')).toBeNull();
});
test('follows a value changed elsewhere, such as by undo', () => {
  const view = render(<NumberField label="寬" value={40} onCommit={vi.fn()} />);
  view.rerender(<NumberField label="寬" value={50} onCommit={vi.fn()} />);
  expect(screen.getByLabelText('寬')).toHaveValue('50');
});

test('leaving right after Enter keeps the new number', async () => {
  const committed: number[] = [];
  function Parent() {
    const [value, setValue] = useState(20);
    // Leaves the field as early as possible once the new number is there
    useLayoutEffect(() => { if (value !== 20) (document.activeElement as HTMLElement).blur(); }, [value]);
    return <NumberField label="寬" value={value} onCommit={(v) => { committed.push(v); setValue(v); }} />;
  }
  render(<Parent />);
  const field = screen.getByLabelText('寬');
  await userEvent.clear(field);
  await userEvent.type(field, '26{Enter}');
  expect(committed).toEqual([26]);
  expect(field).toHaveValue('26');
});
