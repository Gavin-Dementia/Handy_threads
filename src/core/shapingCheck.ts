import type { Chart } from './chart';
import { NO_STITCH } from './grid';

/** By how many stitches a symbol makes its row longer or shorter. */
export const STITCH_CHANGE: Record<string, number> = {
  k2tog: -1, ssk: -1, p2tog: -1, ssp: -1, k2togtbl: -1,
  k3tog: -2, sk2p: -2, s2kp2: -2, p3tog: -2, sssp: -2, dec4c: -3, dec5: -4,
  yo: 1, yotw: 1, m1l: 1, m1r: 1, m1p: 1, kfb: 1, inc3: 2, inc5: 4,
};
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
  for (const { id, row } of stitches) if (STITCH_CHANGE[id]) changes.set(row, (changes.get(row) ?? 0) + STITCH_CHANGE[id]);
  for (const { id, row } of stitches) if (UNCOUNTED.has(id)) changes.delete(row);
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
