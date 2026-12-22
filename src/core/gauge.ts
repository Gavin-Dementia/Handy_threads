import type { Gauge, Size } from './types';

export const MAX_COLS = 500;
export const MAX_ROWS = 800;

export function gridSize(size: Size, gauge: Gauge) {
  const cols = Math.max(1, Math.round((size.widthCm * gauge.stitchesPer10cm) / 10));
  const rows = Math.max(1, Math.round((size.heightCm * gauge.rowsPer10cm) / 10));
  return {
    cols,
    rows,
    actualWidthCm: (cols * 10) / gauge.stitchesPer10cm,
    actualHeightCm: (rows * 10) / gauge.rowsPer10cm,
  };
}

export function validateSize(size: Size, gauge: Gauge): 'invalid-number' | 'too-large' | null {
  const values = [size.widthCm, size.heightCm, gauge.stitchesPer10cm, gauge.rowsPer10cm];
  if (values.some((v) => !Number.isFinite(v) || v <= 0)) return 'invalid-number';
  const { cols, rows } = gridSize(size, gauge);
  return cols > MAX_COLS || rows > MAX_ROWS ? 'too-large' : null;
}
