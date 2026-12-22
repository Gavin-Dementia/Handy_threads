import type { CellPosition } from './chart';
import type { Gauge } from './types';

const box = (a: CellPosition, b: CellPosition) => ({
  c0: Math.min(a.col, b.col), c1: Math.max(a.col, b.col),
  r0: Math.min(a.row, b.row), r1: Math.max(a.row, b.row),
});

export function lineCells(a: CellPosition, b: CellPosition): CellPosition[] {
  const steps = Math.max(Math.abs(b.col - a.col), Math.abs(b.row - a.row));
  if (steps === 0) return [a];
  return Array.from({ length: steps + 1 }, (_, i) => ({
    col: Math.round(a.col + ((b.col - a.col) * i) / steps),
    row: Math.round(a.row + ((b.row - a.row) * i) / steps),
  }));
}

/** Cells of the box that satisfy `inside`; without `filled`, only those touching the outside. */
function shapeCells(a: CellPosition, b: CellPosition, filled: boolean, inside: (c: number, r: number) => boolean) {
  const { c0, c1, r0, r1 } = box(a, b);
  const cells: CellPosition[] = [];
  for (let row = r0; row <= r1; row++) {
    for (let col = c0; col <= c1; col++) {
      if (!inside(col, row)) continue;
      const edge = !inside(col - 1, row) || !inside(col + 1, row) || !inside(col, row - 1) || !inside(col, row + 1);
      if (filled || edge) cells.push({ col, row });
    }
  }
  return cells;
}

export function rectCells(a: CellPosition, b: CellPosition, filled: boolean): CellPosition[] {
  const { c0, c1, r0, r1 } = box(a, b);
  return shapeCells(a, b, filled, (c, r) => c >= c0 && c <= c1 && r >= r0 && r <= r1);
}

export function ellipseCells(a: CellPosition, b: CellPosition, filled: boolean): CellPosition[] {
  const { c0, c1, r0, r1 } = box(a, b);
  const rx = (c1 - c0 + 1) / 2;
  const ry = (r1 - r0 + 1) / 2;
  const cx = c0 + rx;
  const cy = r0 + ry;
  return shapeCells(a, b, filled, (c, r) => ((c + 0.5 - cx) / rx) ** 2 + ((r + 0.5 - cy) / ry) ** 2 <= 1);
}

/** Moves `b` so that the box from `a` is as tall as it is wide once knitted. */
export function constrain(a: CellPosition, b: CellPosition, gauge: Gauge): CellPosition {
  const dCol = b.col - a.col;
  const dRow = b.row - a.row;
  const cm = Math.max((Math.abs(dCol) + 1) / gauge.stitchesPer10cm, (Math.abs(dRow) + 1) / gauge.rowsPer10cm);
  const reach = (perCm: number) => Math.max(0, Math.round(cm * perCm) - 1);
  return {
    col: a.col + (dCol < 0 ? -1 : 1) * reach(gauge.stitchesPer10cm),
    row: a.row + (dRow < 0 ? -1 : 1) * reach(gauge.rowsPer10cm),
  };
}
