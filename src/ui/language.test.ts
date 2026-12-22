import { expect, test } from 'vitest';
import { translate } from './language';

const words = { 圖片: 'Picture', '織片 {cols} 針 × {rows} 行': 'Fabric {cols} sts × {rows} rows' };

test('shows the Chinese text where there is no translation yet', () => {
  expect(translate({}, '圖片')).toBe('圖片');
  expect(translate(words, '外形')).toBe('外形');
  expect(translate(words, 'constructor')).toBe('constructor');
});
test('fills in values after translating, wherever they stand', () => {
  expect(translate(words, '圖片')).toBe('Picture');
  expect(translate(words, '織片 {cols} 針 × {rows} 行', { cols: 80, rows: 112 })).toBe('Fabric 80 sts × 112 rows');
  expect(translate({}, '織片 {cols} 針 × {rows} 行', { cols: 80, rows: 112 })).toBe('織片 80 針 × 112 行');
  // A name is shown as it is, whatever it contains
  expect(translate({}, '選到的：{name}', { name: '{name} $&' })).toBe('選到的：{name} $&');
});
