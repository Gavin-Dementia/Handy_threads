import { describe, expect, test } from 'vitest';
import { editKey, layoutMotif } from './layout';
import { makeDesign } from './testing';
import type { MotifMode } from './types';

const at = (mode: MotifMode, id: string) => layoutMotif(makeDesign({ mode }), id);
const withMotif = (widthCm: number, extra = {}) =>
  makeDesign({ motif: { baseSizeId: 's', widthCm, topCm: 8, offsetXCm: 0, ...extra } });

describe('layoutMotif', () => {
  test('scale mode grows the motif with the size', () => {
    expect(at('scale', 's')).toMatchObject({ motifCols: 48, motifRows: 67, originCol: 16, originRow: 22 });
    expect(at('scale', 'm')).toMatchObject({ motifCols: 60, motifRows: 84, originCol: 20, originRow: 28 });
    expect(at('scale', 'l')).toMatchObject({ motifCols: 72, motifRows: 101 });
  });
  test('fixed mode only changes the margins', () => {
    expect(at('fixed', 'l')).toMatchObject({ cols: 120, motifCols: 48, motifRows: 67, originCol: 36, originRow: 22 });
  });
  test('puts the odd stitch on the right', () => {
    const d = makeDesign({ sizes: [{ id: 's', name: 'S', widthCm: 40.5, heightCm: 40 }] });
    expect(layoutMotif(d, 's')).toMatchObject({ cols: 81, originCol: 16, oddMargin: true });
    expect(at('scale', 's').oddMargin).toBe(false);
  });
  test('a deliberate offset is not reported as an odd margin', () => {
    const d = makeDesign({ sizes: [{ id: 's', name: 'S', widthCm: 40.5, heightCm: 40 }], motif: { baseSizeId: 's', widthCm: 24, topCm: 8, offsetXCm: 5 } });
    expect(layoutMotif(d, 's').oddMargin).toBe(false);
  });
  test('moves sideways by the offset', () => {
    expect(layoutMotif(withMotif(24, { offsetXCm: -2 }), 's').originCol).toBe(12);
  });
  test('reports overflow on every side', () => {
    expect(at('scale', 's').overflow).toBe(false);
    expect(layoutMotif(withMotif(50), 's').overflow).toBe(true);
    expect(layoutMotif(withMotif(24, { topCm: 30 }), 's').overflow).toBe(true);
    expect(layoutMotif(withMotif(24, { topCm: -1 }), 's').overflow).toBe(true);
    expect(layoutMotif(withMotif(24, { offsetXCm: 15 }), 's').overflow).toBe(true);
  });
  test('keeps at least one stitch for a tiny motif', () => {
    expect(layoutMotif(withMotif(0.01), 's')).toMatchObject({ motifCols: 1, motifRows: 1 });
  });
  test('uses the image aspect ratio', () => {
    expect(layoutMotif(makeDesign({ imageAspect: 0.5 }), 's').motifRows).toBe(34);
  });
});

test('editKey is per size when scaling and shared when fixed', () => {
  expect(editKey(makeDesign({ mode: 'scale' }), 'm')).toBe('m');
  expect(editKey(makeDesign({ mode: 'fixed' }), 'm')).toBe('shared');
});
