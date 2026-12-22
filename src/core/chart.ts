import { editKey, layoutMotif, type Layout } from './layout';
import { rasterize, removeIsolated } from './rasterize';
import type { Design, EditLayer, Grid, RgbaImage } from './types';

export interface CellPosition {
  col: number;
  row: number;
}

/** The automatic conversion of the picture alone. Costly, so callers may cache it. */
export function rasterizeMotif(design: Design, image: RgbaImage, sizeId: string): Grid {
  const { motifCols, motifRows } = layoutMotif(design, sizeId);
  const matched = design.yarns.flatMap((y, index) => (y.matchColor ? [{ index, color: y.matchColor }] : []));
  const BACKGROUND = 255;
  const raw = rasterize(image, motifCols, motifRows, matched.map((m) => m.color), BACKGROUND);
  const motif = { ...raw, cells: raw.cells.map((c) => matched[c]?.index ?? design.backgroundIndex) };
  return design.removeIsolated ? removeIsolated(motif) : motif;
}

/** Places the motif on the fabric and applies manual edits. */
export function composeChart(design: Design, motif: Grid, sizeId: string): { grid: Grid; layout: Layout } {
  const layout = layoutMotif(design, sizeId);
  const { cols, rows, originCol, originRow } = layout;
  const cells = new Uint8Array(cols * rows).fill(design.backgroundIndex);
  const put = (col: number, row: number, yarn: number) => {
    if (col >= 0 && col < cols && row >= 0 && row < rows) cells[row * cols + col] = yarn;
  };
  for (let r = 0; r < motif.rows; r++) {
    for (let c = 0; c < motif.cols; c++) put(originCol + c, originRow + r, motif.cells[r * motif.cols + c]);
  }
  const layer = design.edits[editKey(design, sizeId)];
  if (layer && matches(layer, layout)) {
    for (const [r, row] of Object.entries(layer.rows)) {
      for (const c in row) put(originCol + Number(c), originRow + Number(r), row[c]);
    }
  }
  return { grid: { cols, rows, cells }, layout };
}

export function buildChart(design: Design, image: RgbaImage, sizeId: string) {
  return composeChart(design, rasterizeMotif(design, image, sizeId), sizeId);
}

const matches = (layer: EditLayer, layout: Layout) =>
  layer.motifCols === layout.motifCols && layer.motifRows === layout.motifRows;

export function setCells(design: Design, sizeId: string, cells: CellPosition[], yarnIndex: number): Design {
  const layout = layoutMotif(design, sizeId);
  const key = editKey(design, sizeId);
  const old = design.edits[key];
  const oldRows = old && matches(old, layout) ? old.rows : {};
  const changed: EditLayer['rows'] = {};
  for (const { col, row } of cells) {
    const r = row - layout.originRow;
    changed[r] ??= { ...oldRows[r] };
    changed[r][col - layout.originCol] = yarnIndex;
  }
  const layer: EditLayer = {
    motifCols: layout.motifCols, motifRows: layout.motifRows, rows: { ...oldRows, ...changed },
  };
  return { ...design, edits: { ...design.edits, [key]: layer } };
}

export function floodCells(grid: Grid, col: number, row: number): CellPosition[] {
  const { cols, rows, cells } = grid;
  const target = cells[row * cols + col];
  const seen = new Uint8Array(cells.length);
  const stack = [{ col, row }];
  const found: CellPosition[] = [];
  while (stack.length > 0) {
    const p = stack.pop()!;
    if (p.col < 0 || p.col >= cols || p.row < 0 || p.row >= rows) continue;
    const i = p.row * cols + p.col;
    if (seen[i] || cells[i] !== target) continue;
    seen[i] = 1;
    found.push(p);
    stack.push(
      { col: p.col - 1, row: p.row }, { col: p.col + 1, row: p.row },
      { col: p.col, row: p.row - 1 }, { col: p.col, row: p.row + 1 },
    );
  }
  return found;
}

/** Edit layers that `after` can no longer line up with, including the layer of the inactive mode. */
export function staleEditKeys(before: Design, after: Design): string[] {
  const known = new Set(before.yarns.map((y) => y.id));
  const newPicture = before.imageDataUrl !== after.imageDataUrl;
  const newPalette = !after.yarns.some((y) => known.has(y.id));
  return Object.entries(after.edits)
    .filter(([key, layer]) => {
      if (Object.keys(layer.rows).length === 0) return false;
      if (newPicture || newPalette) return true;
      const shared = key === 'shared';
      const sizeId = shared ? after.sizes[0].id : key;
      if (!after.sizes.some((s) => s.id === sizeId)) return false;
      return !matches(layer, layoutMotif({ ...after, mode: shared ? 'fixed' : 'scale' }, sizeId));
    })
    .map(([key]) => key);
}

export function dropEdits(design: Design, keys: string[]): Design {
  return { ...design, edits: Object.fromEntries(Object.entries(design.edits).filter(([k]) => !keys.includes(k))) };
}

export function removeYarn(design: Design, index: number): Design {
  if (design.yarns.length <= 1) throw new Error('Cannot remove the last yarn');
  if (index === design.backgroundIndex) throw new Error('Cannot remove the background yarn');
  const shift = (i: number) => (i > index ? i - 1 : i);
  const backgroundIndex = shift(design.backgroundIndex);
  const remap = (i: number) => (i === index ? backgroundIndex : shift(i));
  return {
    ...design,
    yarns: design.yarns.filter((_, i) => i !== index),
    backgroundIndex,
    edits: Object.fromEntries(
      Object.entries(design.edits).map(([key, layer]) => [
        key,
        {
          ...layer,
          rows: Object.fromEntries(Object.entries(layer.rows).map(([r, row]) => [
            r, Object.fromEntries(Object.entries(row).map(([c, yarn]) => [c, remap(yarn)])),
          ])),
        },
      ]),
    ),
  };
}
