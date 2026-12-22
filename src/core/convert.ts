import { encodeRuns } from './blocks';
import { MAX_COLS, MAX_ROWS } from './gauge';
import { TRANSPARENT } from './grid';
import { rasterize, removeIsolated } from './rasterize';
import type { Gauge, Rgb, RgbaImage } from './types';

export interface Counts { cols: number; rows: number }

/** Stitches and rows of a picture `widthCm` wide, made smaller when that is over the limit. */
export function countsFor(widthCm: number, aspect: number, { stitchesPer10cm, rowsPer10cm }: Gauge): Counts {
  const cols = (widthCm * stitchesPer10cm) / 10;
  const rows = (widthCm * aspect * rowsPer10cm) / 10;
  const k = Math.min(1, MAX_COLS / cols, MAX_ROWS / rows);
  return { cols: Math.max(1, Math.round(cols * k)), rows: Math.max(1, Math.round(rows * k)) };
}

export const rowsForCols = (cols: number, aspect: number, { stitchesPer10cm, rowsPer10cm }: Gauge): number =>
  Math.max(1, Math.round((cols * aspect * rowsPer10cm) / stitchesPer10cm));

/** Turns a picture into the cells of a block. What has the colour of the background becomes transparent. */
export function convert(image: RgbaImage, { cols, rows }: Counts, colors: Rgb[], backgroundIndex: number, clean: boolean): number[][] {
  const raw = rasterize(image, cols, rows, colors, backgroundIndex);
  const { cells } = clean ? removeIsolated(raw) : raw;
  return encodeRuns(cells.map((c) => (c === backgroundIndex ? TRANSPARENT : c)), cols);
}
