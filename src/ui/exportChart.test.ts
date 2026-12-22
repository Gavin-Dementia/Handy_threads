import { expect, test } from 'vitest';
import { safeFilename } from './download';
import { pngZoom } from './exportChart';

test('file names keep Chinese and lose characters Windows forbids', () => {
  expect(safeFilename('貓咪\\/:*?"<>|毛衣-S')).toBe('貓咪毛衣-S');
  expect(safeFilename('???')).toBe('未命名作品');
});
test('exported stitches are large, but the picture stays within 8000 px', () => {
  const fine = { stitchesPer10cm: 20, rowsPer10cm: 28 };
  expect(pngZoom({ cols: 80, rows: 112 }, fine)).toBe(24);
  const z = pngZoom({ cols: 500, rows: 800 }, fine);
  expect(500 * z + 28).toBeLessThanOrEqual(8000);
  expect((800 * z * 20) / 28 + 28).toBeLessThanOrEqual(8000);
});

test('exported pictures stay within the canvas area iPhones allow', () => {
  const gauge = { stitchesPer10cm: 20, rowsPer10cm: 28 };
  const z = pngZoom({ cols: 500, rows: 800 }, gauge);
  expect((500 * z + 28) * ((800 * z * 20) / 28 + 28)).toBeLessThanOrEqual(16_000_000);
});
