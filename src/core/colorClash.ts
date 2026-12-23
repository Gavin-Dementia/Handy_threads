import type { CellPosition, Chart } from './chart';
import { traitsOf } from './craft';
import { NO_STITCH } from './grid';
import { stitchById } from './stitches';
import type { Design } from './types';

/** Stitches with the bump at the front, where the yarn of the row below shows. */
const PURLS = new Set(['purl', 'p1tbl', 'p2tog', 'ssp', 'p3tog', 'sssp', 'm1p']);

/** Neighbouring stitches in one row whose symbols and yarn colours affect each other. */
export interface Clash extends CellPosition { width: number }

/** Purls above another colour, and cables that cross two colours. From top to bottom, right after left. */
export function findClashes({ grid, stitches }: Chart, design: Design): Clash[] {
  if (!traitsOf(design).reversed) return [];
  const { cols, rows, cells } = grid;
  const isPurl = new Uint8Array(cells.length).fill(design.blank === 'purl' ? 1 : 0);
  const clashes: Clash[] = [];
  for (const { id, row, col } of stitches) {
    const width = stitchById(id)?.width ?? 1;
    const from = row * cols + col;
    isPurl.fill(PURLS.has(id) ? 1 : 0, from, from + width);
    if (width > 1 && cells.subarray(from, from + width).some((yarn) => yarn !== cells[from])) clashes.push({ row, col, width });
  }
  const showsBelow = (i: number) => {
    const below = cells[i + cols];
    return isPurl[i] === 1 && cells[i] !== NO_STITCH && below !== NO_STITCH && below !== cells[i];
  };
  for (let row = 0; row < rows - 1; row++) {
    for (let col = 0; col < cols; col++) {
      const start = col;
      while (col < cols && showsBelow(row * cols + col)) col++;
      if (col > start) clashes.push({ row, col: start, width: col - start });
    }
  }
  return clashes.sort((a, b) => a.row - b.row || a.col - b.col);
}
