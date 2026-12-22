import { setCells, type CellPosition } from './chart';
import { gridSize } from './gauge';
import { stitchById, WIDEST_STITCH } from './stitches';
import type { Design, SizeLayer } from './types';

/** What a drawing tool puts on the cells it covers. */
export type Ink =
  | { kind: 'yarn'; index: number }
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

function fabric(design: Design, sizeId: string) {
  const size = design.sizes.find((s) => s.id === sizeId);
  if (!size) throw new Error(`Unknown size: ${sizeId}`);
  return gridSize(size, design.gauge);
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
  const { cols, rows } = fabric(design, sizeId);
  const inside = cells.filter((c) => c.col >= 0 && c.col < cols && c.row >= 0 && c.row < rows);
  if (ink.kind === 'stitch') return placeStitches(design, sizeId, inside, ink.id, mirror, whole);

  const all = mirror ? [...inside, ...inside.map((c) => ({ col: cols - 1 - c.col, row: c.row }))] : inside;
  if (ink.kind === 'yarn') return setCells(design, sizeId, all, ink.index);

  if (ink.kind === 'clearStitch') {
    const layer = editLayer(design.stitches[sizeId], cols, rows);
    for (const { col, row } of all) removeOverlaps(layer.row(row), col, 1);
    return { ...design, stitches: { ...design.stitches, [sizeId]: layer.finish() } };
  }
  const layer = editLayer<1>(design.shapes[sizeId], cols, rows);
  for (const { col, row } of all) {
    if (ink.kind === 'none') layer.row(row)[col] = 1;
    else delete layer.row(row)[col];
  }
  return { ...design, shapes: { ...design.shapes, [sizeId]: layer.finish() } };
}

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
  const { cols, rows } = fabric(design, sizeId);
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

/** Stretches a fabric shape to another stitch count, so necklines survive a new gauge or size. */
function resample(layer: SizeLayer<1>, cols: number, rows: number): SizeLayer<1> {
  const marks: SizeLayer<1>['marks'] = {};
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

function fitLayers(design: Design, layers: Record<string, SizeLayer<1>>) {
  let fitted = layers;
  for (const { id } of design.sizes) {
    const layer = layers[id];
    if (!layer) continue;
    const { cols, rows } = fabric(design, id);
    if (layer.cols !== cols || layer.rows !== rows) fitted = { ...fitted, [id]: resample(layer, cols, rows) };
  }
  return fitted;
}

/** Brings fabric shapes and highlights in line with the current stitch counts. */
export function fitShapes(design: Design): Design {
  const shapes = fitLayers(design, design.shapes);
  const highlights = fitLayers(design, design.highlights);
  return shapes === design.shapes && highlights === design.highlights ? design : { ...design, shapes, highlights };
}

const without = <T>(layers: Record<string, T>, sizeId: string) =>
  Object.fromEntries(Object.entries(layers).filter(([id]) => id !== sizeId));

/** Outlines a part of the chart; when all of it is lit already, stops outlining it. */
export function toggleHighlight(design: Design, sizeId: string, cells: CellPosition[]): Design {
  const { cols, rows } = fabric(design, sizeId);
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
    const { cols, rows } = fabric(design, id);
    return [id, id === fromId ? from : resample(from, cols, rows)];
  }));
  return { ...design, shapes };
}

export function clearShape(design: Design, sizeId: string): Design {
  return { ...design, shapes: without(design.shapes, sizeId) };
}
