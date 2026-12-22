import type { PlacedStitch } from './chart';
import { NO_STITCH } from './grid';
import { stitchById } from './stitches';
import type { Grid, Project } from './types';

export interface RowInstruction {
  direction: 'rtl' | 'ltr';
  /** yarnIndex null is a gap between two pieces. A cable counts as one. */
  runs: { yarnIndex: number | null; count: number; stitchId?: string }[];
}

const rowCells = (grid: Grid, row: number) => [...grid.cells.subarray(row * grid.cols, (row + 1) * grid.cols)];

/** Colour runs of one knitted row, in working order. Row 1 is at the bottom of the chart. */
export function rowInstruction(
  grid: Grid, rowNumber: number, construction: 'flat' | 'round', stitches: PlacedStitch[] = [],
): RowInstruction {
  const row = grid.rows - rowNumber;
  const cells = rowCells(grid, row);
  const first = cells.findIndex((c) => c !== NO_STITCH);
  const last = cells.findLastIndex((c) => c !== NO_STITCH);
  const symbols = new Map(stitches.filter((s) => s.row === row).map((s) => [s.col, s.id]));
  const steps: { yarnIndex: number | null; stitchId?: string }[] = [];
  for (let col = first; first >= 0 && col <= last; ) {
    const stitchId = symbols.get(col);
    steps.push({ yarnIndex: cells[col] === NO_STITCH ? null : cells[col], stitchId });
    col += stitchId ? (stitchById(stitchId)?.width ?? 1) : 1;
  }
  const direction = construction === 'round' || rowNumber % 2 === 1 ? 'rtl' : 'ltr';
  if (direction === 'rtl') steps.reverse();
  const runs: RowInstruction['runs'] = [];
  for (const step of steps) {
    const previous = runs.at(-1);
    if (previous && previous.yarnIndex === step.yarnIndex && previous.stitchId === step.stitchId) previous.count++;
    else runs.push({ ...step, count: 1 });
  }
  return { direction, runs };
}

export function clampProgress(completed: number, totalRows: number): number {
  return Math.min(totalRows, Math.max(0, completed));
}

export function setProgress(project: Project, sizeId: string, completed: number, totalRows: number): Project {
  return { ...project, progress: { ...project.progress, [sizeId]: clampProgress(completed, totalRows) } };
}

export interface RowShaping {
  stitches: number;
  /** Stitches gained (+) or lost (−) against the row below, by side of the chart. */
  left: number;
  right: number;
  middle: number;
  /** Separate stretches of fabric in this row. */
  pieces: number;
}

function outline(grid: Grid, rowNumber: number) {
  const cells = rowCells(grid, grid.rows - rowNumber);
  const present = cells.map((c) => c !== NO_STITCH);
  const first = present.indexOf(true);
  const last = present.lastIndexOf(true);
  const stitches = present.filter(Boolean).length;
  const pieces = present.filter((p, i) => p && !present[i - 1]).length;
  return { first, last, stitches, pieces, gap: stitches === 0 ? 0 : last - first + 1 - stitches };
}

export function rowShaping(grid: Grid, rowNumber: number): RowShaping {
  const now = outline(grid, rowNumber);
  const same = { stitches: now.stitches, left: 0, right: 0, middle: 0, pieces: now.pieces };
  if (rowNumber <= 1 || now.stitches === 0) return same;
  const below = outline(grid, rowNumber - 1);
  if (below.stitches === 0) return same;
  // `|| 0` turns -0 into 0
  return { ...same, left: below.first - now.first || 0, right: now.last - below.last || 0, middle: below.gap - now.gap || 0 };
}
