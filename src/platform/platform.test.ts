import { afterEach, expect, test, vi } from 'vitest';
import { newId } from './id';
import { VoidOfflineSupport } from './voidOfflineSupport';

afterEach(() => vi.unstubAllGlobals());

test('the offline stub reports itself unavailable and does nothing', async () => {
  const offline = new VoidOfflineSupport();
  expect(offline.available).toBe(false);
  await expect(offline.prepare()).resolves.toBeUndefined();
  await expect(offline.requestPersistentStorage()).resolves.toBeUndefined();
});
test('newId works without crypto.randomUUID, as on a phone over plain HTTP', () => {
  const real = globalThis.crypto;
  vi.stubGlobal('crypto', { getRandomValues: real.getRandomValues.bind(real) });
  expect(newId()).toMatch(/^[0-9a-f]{32}$/);
  expect(newId()).not.toBe(newId());
});
