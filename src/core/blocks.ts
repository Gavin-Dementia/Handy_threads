import type { Direction } from './area';
import type { CellPosition } from './chart';
import { TRANSPARENT } from './grid';
import type { Block, Gauge, Grid, Placement, Version } from './types';

const CLEAR = -1;
interface Extent { cols: number; rows: number }

function encodeRow(cells: Uint8Array): number[] {
  const runs: number[] = [];
  for (const cell of cells) {
    const value = cell === TRANSPARENT ? CLEAR : cell;
    if (runs.at(-1) === value && runs.length > 0) runs[runs.length - 2]++;
    else runs.push(1, value);
  }
  return runs;
}

export const encodeRuns = (cells: Uint8Array, cols: number): number[][] =>
  Array.from({ length: cells.length / cols }, (_, row) => encodeRow(cells.subarray(row * cols, (row + 1) * cols)));

const grids = new WeakMap<Version, Grid>();

/** The cells of a version. Shared between callers, so they must not be written to. */
export function versionGrid(version: Version): Grid {
  let grid = grids.get(version);
  if (!grid) {
    const { cols, rows, runs } = version;
    const cells = new Uint8Array(cols * rows);
    runs.forEach((row, r) => {
      let at = r * cols;
      for (let i = 0; i < row.length; i += 2) {
        cells.fill(row[i + 1] === CLEAR ? TRANSPARENT : row[i + 1], at, at + row[i]);
        at += row[i];
      }
    });
    grid = { cols, rows, cells };
    grids.set(version, grid);
  }
  return grid;
}

export function findVersion(blocks: Block[], id: string): { block: Block; version: Version } | null {
  for (const block of blocks) {
    const version = block.versions.find((v) => v.id === id);
    if (version) return { block, version };
  }
  return null;
}

export function setVersionCells(version: Version, cells: CellPosition[], value: number): Version {
  const { cols, rows, runs } = version;
  const old = versionGrid(version).cells;
  const changed = new Map<number, Uint8Array>();
  for (const { col, row } of cells) {
    if (col < 0 || col >= cols || row < 0 || row >= rows) continue;
    if (!changed.has(row)) changed.set(row, old.slice(row * cols, (row + 1) * cols));
    changed.get(row)![col] = value;
  }
  return { ...version, edited: true, runs: runs.map((row, r) => (changed.has(r) ? encodeRow(changed.get(r)!) : row)) };
}

const isSideways = (p: Placement) => p.turns % 2 === 1;

export const shownSize = (placement: Placement, version: Version): Extent =>
  (isSideways(placement) && placement.turned) || { cols: version.cols, rows: version.rows };

export function topLeft(placement: Placement, version: Version, fabric: Extent): CellPosition {
  const { cols, rows } = shownSize(placement, version);
  return { col: fabric.cols - placement.right - cols, row: fabric.rows - placement.bottom - rows };
}

/** For every shown column and row: which part of the version's cell index it contributes. */
export function sourceMaps(placement: Placement, version: Version) {
  const shown = shownSize(placement, version);
  const { mirrored, turns } = placement;
  const along = (length: number, source: number, backwards: boolean, step: number) =>
    Int32Array.from({ length }, (_, i) => Math.floor(((backwards ? length - 1 - i : i) + 0.5) / length * source) * step);
  const { cols, rows } = version;
  // Turning swaps the axes; the mirror acts on the version's columns, wherever those have ended up.
  return isSideways(placement)
    ? { byCol: along(shown.cols, rows, turns === 1, cols), byRow: along(shown.rows, cols, (turns === 3) !== mirrored, 1) }
    : { byCol: along(shown.cols, cols, (turns === 2) !== mirrored, 1), byRow: along(shown.rows, rows, turns === 2, cols) };
}

/** Index of the version's cell that is seen at a position counted from the placement's top left corner. */
export function sourceCell(placement: Placement, version: Version, col: number, row: number): number {
  const { byCol, byRow } = sourceMaps(placement, version);
  return byCol[col] + byRow[row];
}

/** Mirrors what is seen, however it was turned before. */
export function mirrorPlacement(p: Placement, direction: Direction): Placement {
  const turns = ((direction === 'horizontal' ? 4 : 6) - p.turns) % 4 as Placement['turns'];
  return { ...p, mirrored: !p.mirrored, turns };
}

/** What a version measures lying on its side: the same centimetres, counted in the other direction. */
export const sidewaysSize = ({ cols, rows }: Extent, { stitchesPer10cm, rowsPer10cm }: Gauge): Extent => ({
  cols: Math.max(1, Math.round((rows * stitchesPer10cm) / rowsPer10cm)),
  rows: Math.max(1, Math.round((cols * rowsPer10cm) / stitchesPer10cm)),
});

/** A quarter turn clockwise around the middle. Always taken from the version itself, so nothing wears off. */
export function turnPlacement(p: Placement, version: Version, gauge: Gauge): Placement {
  const lying = isSideways(p) ? shownSize(p, version) : sidewaysSize(version, gauge);
  // The same rounding there and back, so that four turns end where they began.
  const right = Math.floor((version.cols - lying.cols) / 2);
  const bottom = Math.floor((version.rows - lying.rows) / 2);
  const way = isSideways(p) ? -1 : 1;
  return {
    ...p,
    right: p.right + way * right,
    bottom: p.bottom + way * bottom,
    turns: ((p.turns + 1) % 4) as Placement['turns'],
    turned: isSideways(p) ? null : lying,
  };
}

let last: { blocks: Block[]; placements: Placement[]; cols: number; rows: number; cells: Uint8Array } | null = null;

/**
 * All blocks of one size, with TRANSPARENT where the fabric is bare. Drawing asks for the same
 * stack again and again, so the latest one is kept; callers must not write to it.
 */
export function stackBlocks(blocks: Block[], placements: Placement[], cols: number, rows: number): Uint8Array {
  if (last && last.blocks === blocks && last.placements === placements && last.cols === cols && last.rows === rows) return last.cells;
  const cells = new Uint8Array(cols * rows).fill(TRANSPARENT);
  for (const placement of placements) {
    const version = findVersion(blocks, placement.versionId)?.version;
    if (!version) continue;
    const source = versionGrid(version).cells;
    const { byCol, byRow } = sourceMaps(placement, version);
    const at = topLeft(placement, version, { cols, rows });
    const [c0, c1] = [Math.max(0, -at.col), Math.min(byCol.length, cols - at.col)];
    for (let r = Math.max(0, -at.row); r < Math.min(byRow.length, rows - at.row); r++) {
      const start = (at.row + r) * cols + at.col;
      for (let c = c0; c < c1; c++) {
        const cell = source[byCol[c] + byRow[r]];
        if (cell !== TRANSPARENT) cells[start + c] = cell;
      }
    }
  }
  last = { blocks, placements, cols, rows, cells };
  return cells;
}

/** The topmost block with a colour, or anything else that `isMarked` knows of, at this position. */
export function placementAt(
  blocks: Block[], placements: Placement[], cols: number, rows: number, at: CellPosition,
  isMarked: (versionId: string, cell: number) => boolean = () => false,
): Placement | null {
  return placements.findLast((placement) => {
    const version = findVersion(blocks, placement.versionId)?.version;
    if (!version) return false;
    const shown = shownSize(placement, version);
    const corner = topLeft(placement, version, { cols, rows });
    const [col, row] = [at.col - corner.col, at.row - corner.row];
    if (col < 0 || col >= shown.cols || row < 0 || row >= shown.rows) return false;
    const cell = sourceCell(placement, version, col, row);
    return versionGrid(version).cells[cell] !== TRANSPARENT || isMarked(version.id, cell);
  }) ?? null;
}
