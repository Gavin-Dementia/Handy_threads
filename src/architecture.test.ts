import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { expect, test } from 'vitest';

const files = (readdirSync('src', { recursive: true }) as string[])
  .filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f))
  .map((f) => ({ name: relative('.', join('src', f)).replaceAll('\\', '/'), text: readFileSync(join('src', f), 'utf8') }));

test('core only imports from core', () => {
  const core = files.filter((f) => f.name.startsWith('src/core/'));
  expect(core.length).toBeGreaterThan(5);
  for (const f of core) {
    const imports = [...f.text.matchAll(/from '([^']+)'/g)].map((m) => m[1]);
    expect(imports.filter((i) => !i.startsWith('./')), f.name).toEqual([]);
  }
});
test('platform implementations are chosen only in main.tsx', () => {
  for (const name of ['VoidOfflineSupport(', 'createIndexedDbStore(']) {
    const users = files.filter((f) => f.text.includes(name) && !f.text.includes(`export function ${name}`));
    expect(users.map((f) => f.name)).toEqual(['src/main.tsx']);
  }
});
test('nothing depends on features that need HTTPS', () => {
  for (const f of files) expect(f.text, f.name).not.toMatch(/crypto\.randomUUID\(|wakeLock|serviceWorker/);
});
