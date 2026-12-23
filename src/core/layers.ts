import type { Layer } from './area';
import { blockMarks } from './blockParts';
import { setCells, surfaceSize, type CellPosition, type PlacedStitch } from './chart';
import { findVersion } from './blocks';
import { blankStitch } from './craft';
import { TRANSPARENT } from './grid';
import { stitchById, WIDEST_STITCH } from './stitches';
import type { Design, SizeLayer } from './types';

/** What a drawing tool puts on the cells it covers. */
export type Ink =
  | { kind: 'yarn'; index: number }
  /** Takes painted colours away; makes holes in a block. */
  | { kind: 'erase' }
  | { kind: 'none' }
  | { kind: 'restore' }
  | { kind: 'stitch'; id: string }
  | { kind: 'clearStitch' };

export interface InkOptions {
  /** Repeats everything on the other half of the fabric. */
  mirror?: boolean;
  /** Places wide stitches only where the area covers them completely. */
  whole?: boolean;
}

/** Copies a layer's rows only when they are written to, so undo steps share the rest. */
function editLayer<T>(layer: SizeLayer<T> | undefined, cols: number, rows: number) {
  const usable = layer && layer.cols === cols && layer.rows === rows;
  const marks: SizeLayer<T>['marks'] = usable ? { ...layer.marks } : {};
  const copied = new Set<number>();
  const row = (r: number) => {
    if (!copied.has(r)) {
      marks[r] = { ...marks[r] };
      copied.add(r);
    }
    return marks[r];
  };
  const finish = (): SizeLayer<T> => {
    for (const r of copied) if (Object.keys(marks[r]).length === 0) delete marks[r];
    return { cols, rows, marks };
  };
  return { row, finish };
}

export function applyInk(
  design: Design, sizeId: string, cells: CellPosition[], ink: Ink, { mirror = false, whole = false }: InkOptions = {},
): Design {
  const { cols, rows } = surfaceSize(design, sizeId);
  const inside = cells.filter((c) => c.col >= 0 && c.col < cols && c.row >= 0 && c.row < rows);
  if (ink.kind === 'stitch') return placeStitches(design, sizeId, inside, ink.id, mirror, whole);

  const all = mirror ? [...inside, ...inside.map((c) => ({ col: cols - 1 - c.col, row: c.row }))] : inside;
  if (ink.kind === 'yarn') return setCells(design, sizeId, all, ink.index);
  if (ink.kind === 'erase') return setCells(design, sizeId, all, TRANSPARENT);

  if (ink.kind === 'clearStitch') {
    const layer = editLayer(design.stitches[sizeId], cols, rows);
    // Stitches of a block stay in the block, so the plain stitch covers them.
    const below = coveredCells(blockMarks(design, sizeId, cols, rows).stitches, cols);
    for (const { col, row } of all) {
      removeOverlaps(layer.row(row), col, 1);
      if (below.has(row * cols + col)) layer.row(row)[col] = blankStitch(design);
    }
    return { ...design, stitches: { ...design.stitches, [sizeId]: layer.finish() } };
  }
  const layer = editLayer<0 | 1>(design.shapes[sizeId], cols, rows);
  const { holes } = blockMarks(design, sizeId, cols, rows);
  for (const { col, row } of all) {
    if (ink.kind === 'none') layer.row(row)[col] = 1;
    else if (holes?.[row * cols + col]) layer.row(row)[col] = 0;
    else delete layer.row(row)[col];
  }
  return { ...design, shapes: { ...design.shapes, [sizeId]: layer.finish() } };
}

const coveredCells = (stitches: PlacedStitch[], cols: number) =>
  new Set(stitches.flatMap(({ col, row, id }) => Array.from({ length: stitchById(id)?.width ?? 1 }, (_, i) => row * cols + col + i)));

/** Drops stitches of one row that touch the given columns, including cables starting further left. */
function removeOverlaps(row: Record<string, string>, col: number, width: number) {
  for (let c = col - WIDEST_STITCH + 1; c < col + width; c++) {
    const id = row[c];
    if (id !== undefined && c + (stitchById(id)?.width ?? 1) > col) delete row[c];
  }
}

function placeStitches(
  design: Design, sizeId: string, cells: CellPosition[], id: string, mirror: boolean, whole: boolean,
): Design {
  const { cols, rows } = surfaceSize(design, sizeId);
  const stitch = stitchById(id);
  if (!stitch) throw new Error(`Unknown stitch: ${id}`);
  const { width } = stitch;
  const layer = editLayer(design.stitches[sizeId], cols, rows);
  const place = (row: number, col: number, what: string) => {
    removeOverlaps(layer.row(row), col, width);
    layer.row(row)[col] = what;
  };

  const byRow = new Map<number, Set<number>>();
  for (const { col, row } of cells) byRow.set(row, (byRow.get(row) ?? new Set()).add(col));
  for (const [row, wanted] of byRow) {
    const placed: number[] = [];
    let free = 0;
    for (const col of [...wanted].sort((a, b) => a - b)) {
      if (col < free || col + width > cols) continue;
      if (whole && Array.from({ length: width }, (_, i) => col + i).some((c) => !wanted.has(c))) continue;
      place(row, col, id);
      placed.push(col);
      free = col + width;
    }
    if (!mirror) continue;
    for (const col of placed) {
      const other = cols - col - width;
      if (!placed.some((p) => Math.abs(p - other) < width)) place(row, other, stitch.mirror ?? id);
    }
  }
  return { ...design, stitches: { ...design.stitches, [sizeId]: layer.finish() } };
}

/** Stretches a fabric shape to the stitch count of another size. */
function resample(layer: SizeLayer<0 | 1>, cols: number, rows: number): SizeLayer<0 | 1> {
  const marks: SizeLayer<0 | 1>['marks'] = {};
  for (let row = 0; row < rows; row++) {
    const source = layer.marks[Math.floor(((row + 0.5) * layer.rows) / rows)];
    if (!source) continue;
    const next: Record<string, 1> = {};
    for (let col = 0; col < cols; col++) {
      if (source[Math.floor(((col + 0.5) * layer.cols) / cols)]) next[col] = 1;
    }
    if (Object.keys(next).length > 0) marks[row] = next;
  }
  return { cols, rows, marks };
}

const without = <T>(layers: Record<string, T>, sizeId: string) =>
  Object.fromEntries(Object.entries(layers).filter(([id]) => id !== sizeId));

/** Outlines a part of the chart; when all of it is lit already, stops outlining it. */
export function toggleHighlight(design: Design, sizeId: string, cells: CellPosition[]): Design {
  const { cols, rows } = surfaceSize(design, sizeId);
  const old = design.highlights[sizeId];
  const lit = old && old.cols === cols && old.rows === rows && cells.every(({ col, row }) => old.marks[row]?.[col]);
  const layer = editLayer<1>(old, cols, rows);
  for (const { col, row } of cells) {
    if (lit) delete layer.row(row)[col];
    else layer.row(row)[col] = 1;
  }
  return { ...design, outline: 'picked', highlights: { ...design.highlights, [sizeId]: layer.finish() } };
}

export const clearHighlight = (design: Design, sizeId: string): Design =>
  ({ ...design, highlights: without(design.highlights, sizeId) });

export function copyShapeToAll(design: Design, fromId: string): Design {
  const from = design.shapes[fromId];
  if (!from) return design;
  const shapes = Object.fromEntries(design.sizes.map(({ id }) => {
    const { cols, rows } = surfaceSize(design, id);
    return [id, id === fromId ? from : resample(from, cols, rows)];
  }));
  return { ...design, shapes: { ...design.shapes, ...shapes } };
}

/**
 * Puts the stitches of one size on all others, as many stitches wide and high as they are: stretching would tear cables apart.
 * Rows count from the bottom, and the middle stays the middle. `left` is how many did not fit somewhere.
 */
export function copyStitchesToAll(design: Design, fromId: string): { design: Design; left: number } {
  const from = design.stitches[fromId];
  if (!from) return { design, left: 0 };
  let left = 0;
  const stitches = Object.fromEntries(design.sizes.map(({ id }): [string, SizeLayer<string>] => {
    if (id === fromId) return [id, from];
    const { cols, rows } = surfaceSize(design, id);
    const across = Math.floor((cols - from.cols) / 2);
    const down = rows - from.rows;
    const marks: SizeLayer<string>['marks'] = {};
    for (const [r, row] of Object.entries(from.marks)) {
      for (const [c, stitch] of Object.entries(row)) {
        const [col, to] = [Number(c) + across, Number(r) + down];
        if (to < 0 || col < 0 || col + (stitchById(stitch)?.width ?? 1) > cols) left++;
        else (marks[to] ??= {})[col] = stitch;
      }
    }
    return [id, { cols, rows, marks }];
  }));
  return { design: { ...design, stitches: { ...design.stitches, ...stitches } }, left };
}

const ERASERS: Record<Layer, Ink> = { color: { kind: 'erase' }, stitch: { kind: 'clearStitch' }, shape: { kind: 'restore' } };

/** Takes away what one layer holds on these cells, or returns the same design when there is nothing. */
export function eraseArea(design: Design, id: string, layer: Layer, cells: CellPosition[]): Design {
  const next = applyInk(design, id, cells, ERASERS[layer]);
  const held = (d: Design) => JSON.stringify([findVersion(d.blocks, id)?.version.runs, d[DRAWN[layer]][id]?.marks ?? {}]);
  return held(next) === held(design) ? design : next;
}

const DRAWN = { picture: 'placements', color: 'paint', stitch: 'stitches', shape: 'shapes' } as const;

/** Empties one size of what one mode puts there. Blocks stay in the list. */
export function clearLayer(design: Design, sizeId: string, what: keyof typeof DRAWN): Design {
  const key = DRAWN[what];
  const here = design[key][sizeId];
  const empty = !here || (Array.isArray(here) ? here.length === 0 : Object.keys(here.marks).length === 0);
  return empty ? design : { ...design, [key]: without<unknown>(design[key], sizeId) };
}

/** Empties every size. Blocks, yarns, sizes and gauge stay. */
export function startOver(design: Design): Design {
  const { placements, paint, stitches, shapes, highlights } = design;
  const isSize = (id: string) => design.sizes.some((s) => s.id === id);
  const empty = [paint, stitches, shapes, highlights].every((layers) => Object.entries(layers).every(([id, { marks }]) => !isSize(id) || Object.keys(marks).length === 0))
    && Object.values(placements).every((list) => list.length === 0);
  // What belongs to a block is kept under the id of its version.
  const ofBlocks = <T,>(layers: Record<string, T>) => Object.fromEntries(Object.entries(layers).filter(([id]) => !isSize(id)));
  return empty ? design : { ...design, placements: {}, paint: {}, stitches: ofBlocks(stitches), shapes: ofBlocks(shapes), highlights: {} };
}
