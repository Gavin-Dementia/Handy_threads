// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, test } from 'vitest';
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
