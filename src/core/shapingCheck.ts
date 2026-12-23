import type { Chart } from './chart';
import { NO_STITCH } from './grid';
import { loopsOf } from './stitchLoops';
import { stitchById } from './stitches';

/** How many stitches these take away or add to a row depends on how they are used. */
const UNCOUNTED = new Set(['caston', 'bindoff']);

/** A row whose symbols change the stitch count by another number than its shape does. */
export interface ShapingGap {
  /** Counted from 1 at the bottom. */
  row: number;
  symbols: number;
  shape: number;
}

/** Only looks at rows with decreases or increases, because a shape can also be knitted without symbols. */
export function findShapingGaps({ grid: { cols, rows, cells }, stitches }: Chart): ShapingGap[] {
  const changes = new Map<number, number>();
  const add = (row: number, change: number) => { if (change !== 0) changes.set(row, (changes.get(row) ?? 0) + change); };
  for (const { id, row } of stitches) {
    const width = stitchById(id)?.width ?? 1;
    const { uses, makes } = loopsOf(id);
    add(row, width - uses);
    // Several stitches worked into one have a single cell here; the row above has room for them.
    if (row > 0) add(row - 1, makes - width);
  }
  for (const { id, row } of stitches) if (UNCOUNTED.has(id)) { changes.delete(row); changes.delete(row - 1); }
  const count = (row: number) => cells.subarray(row * cols, (row + 1) * cols).filter((c) => c !== NO_STITCH).length;
  const gaps: ShapingGap[] = [];
  for (const [row, symbols] of changes) {
    const below = row + 1 < rows ? count(row + 1) : 0;
    if (below === 0) continue;
    const shape = count(row) - below;
    if (shape !== symbols) gaps.push({ row: rows - row, symbols, shape });
  }
  return gaps.sort((a, b) => a.row - b.row);
}
