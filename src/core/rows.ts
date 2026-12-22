import type { Grid, Project } from './types';

export interface RowInstruction {
  direction: 'rtl' | 'ltr';
  runs: { yarnIndex: number; count: number }[];
}

/** Colour runs of one knitted row, in working order. Row 1 is at the bottom of the chart. */
export function rowInstruction(grid: Grid, rowNumber: number, construction: 'flat' | 'round'): RowInstruction {
  const start = (grid.rows - rowNumber) * grid.cols;
  const cells = [...grid.cells.subarray(start, start + grid.cols)];
  const direction = construction === 'round' || rowNumber % 2 === 1 ? 'rtl' : 'ltr';
  if (direction === 'rtl') cells.reverse();
  const runs: RowInstruction['runs'] = [];
  for (const yarnIndex of cells) {
    const last = runs.at(-1);
    if (last?.yarnIndex === yarnIndex) last.count++;
    else runs.push({ yarnIndex, count: 1 });
  }
  return { direction, runs };
}

export function clampProgress(completed: number, totalRows: number): number {
  return Math.min(totalRows, Math.max(0, completed));
}

export function setProgress(project: Project, sizeId: string, completed: number, totalRows: number): Project {
  return { ...project, progress: { ...project.progress, [sizeId]: clampProgress(completed, totalRows) } };
}
