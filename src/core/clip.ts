import { setCells, type CellPosition } from './chart';
import { rectCells } from './cells';
import { NO_STITCH } from './grid';
import type { Design, Grid } from './types';

export function copyArea(grid: Grid, a: CellPosition, b: CellPosition): Grid {
  const c0 = Math.min(a.col, b.col);
  const r0 = Math.min(a.row, b.row);
  const cols = Math.abs(a.col - b.col) + 1;
  const rows = Math.abs(a.row - b.row) + 1;
  const cells = new Uint8Array(cols * rows);
  for (let r = 0; r < rows; r++) {
    const start = (r0 + r) * grid.cols + c0;
    cells.set(grid.cells.subarray(start, start + cols), r * cols);
  }
  return { cols, rows, cells };
}

export function flipClip(clip: Grid, direction: 'horizontal' | 'vertical'): Grid {
  const { cols, rows, cells } = clip;
  return {
    cols, rows,
    cells: cells.map((_, i) => {
      const c = i % cols;
      const r = Math.floor(i / cols);
      return direction === 'horizontal' ? cells[r * cols + (cols - 1 - c)] : cells[(rows - 1 - r) * cols + c];
    }),
  };
}

/** Paints a copied area with its top left corner at `at`. */
export function pasteClip(design: Design, sizeId: string, clip: Grid, at: CellPosition): Design {
  const byYarn = new Map<number, CellPosition[]>();
  clip.cells.forEach((yarn, i) => {
    if (yarn === NO_STITCH) return;
    const cell = { col: at.col + (i % clip.cols), row: at.row + Math.floor(i / clip.cols) };
    if (!byYarn.has(yarn)) byYarn.set(yarn, []);
    byYarn.get(yarn)!.push(cell);
  });
  let next = design;
  for (const [yarn, cells] of byYarn) next = setCells(next, sizeId, cells, yarn);
  return next;
}

export function eraseArea(design: Design, sizeId: string, a: CellPosition, b: CellPosition): Design {
  return setCells(design, sizeId, rectCells(a, b, true), design.backgroundIndex);
}
