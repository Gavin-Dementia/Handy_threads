// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { makeOldDesign } from '../core/oldChart.fixture';
import type { StoredProject } from '../core/oldProject';
import { makeProject } from '../core/testing';
import { createIndexedDbStore } from '../platform/indexedDbStore';
import type { OfflineSupport } from '../platform/types';
import { App } from './App';

afterEach(cleanup);

test('works with any offline implementation and never mentions offline when unavailable', async () => {
  const offline: OfflineSupport = { available: false, prepare: async () => {}, requestPersistentStorage: async () => {} };
  render(<App platform={{ store: createIndexedDbStore(), offline }} />);
  expect(await screen.findByText(/還沒有作品/)).toBeInTheDocument();
  expect(document.body.textContent).not.toContain('離線');
});
test('explains when a project no longer exists', async () => {
  location.hash = '#p/missing';
  render(<App platform={{ store: createIndexedDbStore(), offline: { available: false } as OfflineSupport }} />);
  expect(await screen.findByRole('alert')).toHaveTextContent('找不到這件作品');
  location.hash = '';
});
test('an old project whose picture cannot be read is left alone', async () => {
  // jsdom cannot decode pictures at all
  const old: StoredProject = { ...makeProject(), formatVersion: 1, design: makeOldDesign(), previousDesign: null };
  const save = vi.fn();
  location.hash = '#p/p1';
  render(<App platform={{ store: { load: async () => old, save, list: async () => [], remove: vi.fn() }, offline: { available: false } as OfflineSupport }} />);
  expect(await screen.findByRole('alert')).toHaveTextContent('這件作品的圖片無法讀取，所以沒有打開。原本的作品沒有改動。');
  expect(save).not.toHaveBeenCalled();
  location.hash = '';
});
