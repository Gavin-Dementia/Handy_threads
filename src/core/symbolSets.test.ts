import { expect, test } from 'vitest';
import { stitchById, STITCHES } from './stitches';
import { SYMBOL_SETS, symbolFor, type SymbolSet } from './symbolSets';

const of = (id: string, set: SymbolSet) => symbolFor(stitchById(id)!, set);

test('no two stitches look the same within any set', () => {
  for (const set of SYMBOL_SETS) {
    const looks = STITCHES.map((s) => `${s.width} ${JSON.stringify(symbolFor(s, set).paths)}`);
    expect(new Set(looks).size, set).toBe(looks.length);
  }
});
test('says where a borrowed symbol comes from', () => {
  expect(of('k2tog', 'us')).toMatchObject({ abbr: 'k2tog', borrowedFrom: null });
  expect(of('k2tog', 'ru')).toMatchObject({ abbr: '2 п. вместе лиц.', borrowedFrom: null });
  expect(of('k2tog', 'jp')).toMatchObject({ abbr: '左上2目一度', borrowedFrom: null });
  expect(of('inc5', 'ru')).toMatchObject({ abbr: '1-to-5', borrowedFrom: 'us' });
  expect(of('garter', 'ru').borrowedFrom).toBeNull();
  expect(of('garter', 'us').borrowedFrom).toBe('ru');
  expect(of('garter', 'jp').borrowedFrom).toBe('ru');
});
test('knit and every cable have a symbol of their own in all sets', () => {
  for (const s of STITCHES.filter((x) => x.group === 'cable' || x.id === 'knit')) {
    for (const set of SYMBOL_SETS) expect(symbolFor(s, set).borrowedFrom, `${s.id} ${set}`).toBeNull();
  }
});
test('six-stitch cables exist and lie inside their box', () => {
  for (const id of ['c33l', 'c33r', 'c33lp', 'c33rp']) {
    expect(stitchById(id)?.width).toBe(6);
    const numbers = of(id, 'jp').paths.flatMap((p) => [...p.d.matchAll(/[ML](-?[\d.]+),(-?[\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])]));
    expect(numbers.length).toBeGreaterThan(6);
    for (const [x, y] of numbers) expect(x >= 0 && x <= 600 && y >= 0 && y <= 100, `${id} ${x},${y}`).toBe(true);
  }
});
