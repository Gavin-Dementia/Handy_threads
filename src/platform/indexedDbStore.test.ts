import 'fake-indexeddb/auto';
import { beforeEach, expect, test } from 'vitest';
import { makeProject } from '../core/testing';
import { createIndexedDbStore } from './indexedDbStore';
import { ConflictError, type ProjectStore } from './types';

let store: ProjectStore;
let n = 0;
beforeEach(() => { store = createIndexedDbStore(`test-${n++}`); });

test('saves, loads and removes a project', async () => {
  await store.save(makeProject());
  expect(await store.load('p1')).toEqual(makeProject());
  await store.remove('p1');
  expect(await store.load('p1')).toBeNull();
  expect(await store.list()).toEqual([]);
});
test('lists newest first, without the design', async () => {
  await store.save(makeProject({ id: 'old', updatedAt: '2026-01-01T00:00:00.000Z' }));
  await store.save(makeProject({ id: 'new', updatedAt: '2026-06-01T00:00:00.000Z' }));
  expect(await store.list()).toEqual([
    { id: 'new', name: '貓咪毛衣', updatedAt: '2026-06-01T00:00:00.000Z' },
    { id: 'old', name: '貓咪毛衣', updatedAt: '2026-01-01T00:00:00.000Z' },
  ]);
});
test('saving again replaces the project', async () => {
  await store.save(makeProject());
  await store.save(makeProject({ name: '圍巾' }));
  expect((await store.list()).map((p) => p.name)).toEqual(['圍巾']);
});
test('save rejects when the browser cannot store the project', async () => {
  const unstorable = { ...makeProject(), name: (() => 1) as unknown as string };
  await expect(store.save(unstorable)).rejects.toThrow();
});

test('refuses to overwrite a version this tab has never seen', async () => {
  await store.save(makeProject({ updatedAt: 'v1' }));
  const mine = new Set(['v1']);
  await store.save(makeProject({ updatedAt: 'v2', name: 'other tab' }), new Set(['v1']));
  await expect(store.save(makeProject({ updatedAt: 'v3' }), mine)).rejects.toBeInstanceOf(ConflictError);
  expect((await store.load('p1'))!.name).toBe('other tab');
});
test('does not bring back a project deleted elsewhere', async () => {
  await expect(store.save(makeProject(), new Set(['v1']))).rejects.toBeInstanceOf(ConflictError);
  expect(await store.load('p1')).toBeNull();
});
