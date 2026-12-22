import { expect, test } from 'vitest';
import { RUSSIAN, symbolFor } from './russian';
import { stitchById, STITCHES } from './stitches';

const lookOf = (id: string, set: 'us' | 'ru') => JSON.stringify(symbolFor(stitchById(id)!, set).paths);

test('no two stitches look the same within the Russian set', () => {
  const looks = STITCHES.map((s) => `${s.width} ${lookOf(s.id, 'ru')}`);
  expect(new Set(looks).size).toBe(looks.length);
});
test('only known stitches are redrawn', () => {
  for (const id of Object.keys(RUSSIAN)) expect(stitchById(id), id).toBeDefined();
});
test('says when a stitch has no Russian symbol and keeps the American one', () => {
  const s = stitchById('inc5')!;
  expect(symbolFor(s, 'ru')).toEqual({ paths: s.paths, abbr: s.abbr, borrowed: true });
  expect(symbolFor(stitchById('k2tog')!, 'ru')).toMatchObject({ abbr: '2 п. вместе лиц.', borrowed: false });
  expect(symbolFor(stitchById('k2tog')!, 'us')).toMatchObject({ abbr: 'k2tog', borrowed: false });
});
test('every cable has a Russian symbol, and mirrored cables differ', () => {
  for (const s of STITCHES.filter((x) => x.group === 'cable')) {
    expect(RUSSIAN[s.id], s.id).toBeDefined();
    expect(lookOf(s.id, 'ru')).not.toBe(lookOf(s.mirror!, 'ru'));
  }
});
