// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { makeProject } from '../core/testing';
import { ConflictError, type ProjectStore } from '../platform/types';
import { useAutosave } from './useAutosave';

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

function setup(save = vi.fn(async (_: unknown): Promise<void> => {})) {
  const store = { save } as unknown as ProjectStore;
  const hook = renderHook(({ project }) => useAutosave(project, store), { initialProps: { project: makeProject() } });
  return { save, ...hook };
}
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

test('opening a project does not save it', async () => {
  const { save, result } = setup();
  await wait(2000);
  expect(save).not.toHaveBeenCalled();
  expect(result.current.status).toBe('saved');
});
test('saves the latest version once, 500 ms after the last change', async () => {
  const { save, rerender, result } = setup();
  rerender({ project: makeProject({ name: 'a' }) });
  await wait(300);
  rerender({ project: makeProject({ name: 'b' }) });
  await wait(499);
  expect(save).not.toHaveBeenCalled();
  expect(result.current.status).toBe('saving');
  await wait(1);
  expect(save).toHaveBeenCalledTimes(1);
  expect(save.mock.calls[0][0]).toMatchObject({ name: 'b' });
  expect((save.mock.calls[0][0] as { updatedAt: string }).updatedAt).not.toBe(makeProject().updatedAt);
  expect(result.current.status).toBe('saved');
});
test('saves a knitted row at once', () => {
  const { save, rerender } = setup();
  const project = makeProject();
  rerender({ project });
  save.mockClear();
  rerender({ project: { ...project, progress: { s: 1 } } });
  expect(save).toHaveBeenCalledTimes(1);
  expect(save.mock.calls[0][0]).toMatchObject({ progress: { s: 1 } });
});
test('reports a failed save', async () => {
  const { rerender, result } = setup(vi.fn(async () => { throw new Error('full'); }));
  rerender({ project: makeProject({ name: 'a' }) });
  await wait(500);
  expect(result.current.status).toBe('failed');
});
test('a late failure does not bring back an older version', async () => {
  const rejects: ((e: Error) => void)[] = [];
  const save = vi.fn((_: unknown) => new Promise<void>((resolve, reject) => {
    if (rejects.length === 0) rejects.push(reject);
    else resolve();
  }));
  const { rerender, unmount } = setup(save);
  rerender({ project: makeProject({ name: 'old' }) });
  await wait(500);
  rerender({ project: makeProject({ name: 'new' }) });
  await wait(500);
  rejects[0](new Error('full'));
  await wait(0);
  unmount();
  expect(save.mock.calls.map((c) => (c[0] as { name: string }).name)).toEqual(['old', 'new']);
});
test('stops saving after another tab changed the project', async () => {
  const save = vi.fn(async (_: unknown) => { throw new ConflictError(); });
  const { rerender, result, unmount } = setup(save);
  rerender({ project: makeProject({ name: 'a' }) });
  await wait(500);
  expect(result.current.status).toBe('conflict');
  rerender({ project: makeProject({ name: 'b' }) });
  await wait(500);
  unmount();
  expect(save).toHaveBeenCalledTimes(1);
});
test('saves at once when leaving the page', () => {
  const { save, rerender, unmount } = setup();
  rerender({ project: makeProject({ name: 'a' }) });
  unmount();
  expect(save).toHaveBeenCalledTimes(1);
});
test('saves at once when the phone screen turns off', () => {
  const { save, rerender } = setup();
  rerender({ project: makeProject({ name: 'a' }) });
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
  act(() => { document.dispatchEvent(new Event('visibilitychange')); });
  expect(save).toHaveBeenCalledTimes(1);
  vi.restoreAllMocks();
});
