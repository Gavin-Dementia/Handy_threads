import { expect, test } from 'vitest';
import { shapingGapText } from './shapingGapText';

test('names three rows at most and says how many there are', () => {
  const gaps = [{ row: 2, symbols: -2, shape: 0 }, { row: 5, symbols: 0, shape: -1 }, { row: 7, symbols: 1, shape: 3 }, { row: 9, symbols: 1, shape: 0 }];
  expect(shapingGapText(gaps.slice(0, 1))).toMatch(/：第 2 行（符號減 2 針，外形不變）。/);
  const text = shapingGapText(gaps);
  expect(text).toContain('第 5 行（符號加減相抵，外形減 1 針）、第 7 行（符號加 1 針，外形加 3 針）等 4 行。');
  expect(text).not.toContain('第 9 行');
});
