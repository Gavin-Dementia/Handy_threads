import { gridSize } from './gauge';
import { NO_STITCH } from './grid';
import { editKey, layoutMotif, type Layout } from './layout';
import { rasterize, removeIsolated } from './rasterize';
import { stitchById } from './stitches';
import type { Design, EditLayer, Grid, RgbaImage } from './types';

export interface CellPosition {
  col: number;
  row: number;
}

export interface PlacedStitch extends CellPosition {
  id: string;
}

export interface Chart {
  grid: Grid;
  layout: Layout;
  /** Ordered by row, then column. */
  stitches: PlacedStitch[];
  /** 1 for every cell the user wants outlined; null when there are none. */
  highlight: Uint8Array | null;
}

/** The automatic conversion of the picture alone. Costly, so callers may cache it. */
export function rasterizeMotif(design: Design, image: RgbaImage, sizeId: string): Grid {
  const { motifCols, motifRows } = layoutMotif(design, sizeId);
  if (design.source === 'blank') {
    return { cols: motifCols, rows: motifRows, cells: new Uint8Array(motifCols * motifRows).fill(design.backgroundIndex) };
  }
  const matched = design.yarns.flatMap((y, index) => (y.matchColor ? [{ index, color: y.matchColor }] : []));
  const BACKGROUND = 255;
  const raw = rasterize(image, motifCols, motifRows, matched.map((m) => m.color), BACKGROUND);
  const motif = { ...raw, cells: raw.cells.map((c) => matched[c]?.index ?? design.backgroundIndex) };
  return design.removeIsolated ? removeIsolated(motif) : motif;
}

/** Places the motif on the fabric, then applies manual edits, the fabric shape and stitch symbols. */
export function composeChart(design: Design, motif: Grid, sizeId: string): Chart {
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
  const shape = design.shapes[sizeId];
  if (shape && shape.cols === cols && shape.rows === rows) {
    for (const [r, row] of Object.entries(shape.marks)) {
      for (const c in row) put(Number(c), Number(r), NO_STITCH);
    }
  }
  const stitches: PlacedStitch[] = [];
  const symbols = design.stitches[sizeId];
  if (symbols && symbols.cols === cols && symbols.rows === rows) {
    for (const [r, marks] of Object.entries(symbols.marks)) {
      for (const [c, id] of Object.entries(marks)) {
        const start = Number(r) * cols + Number(c);
        const covered = cells.subarray(start, start + (stitchById(id)?.width ?? 1));
        if (!covered.includes(NO_STITCH)) stitches.push({ col: Number(c), row: Number(r), id });
      }
    }
  }
  let highlight: Uint8Array | null = null;
  const lit = design.highlights[sizeId];
  if (lit && lit.cols === cols && lit.rows === rows && Object.keys(lit.marks).length > 0) {
    highlight = new Uint8Array(cols * rows);
    for (const [r, row] of Object.entries(lit.marks)) for (const c in row) highlight[Number(r) * cols + Number(c)] = 1;
  }
  return { grid: { cols, rows, cells }, layout, stitches, highlight };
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
  const blank = design.source === 'blank';
  for (const { col, row } of cells) {
    // A picture may hang over the fabric; a blank chart has nothing outside it.
    if (blank && (col < 0 || col >= layout.cols || row < 0 || row >= layout.rows)) continue;
    const r = row - layout.originRow;
    changed[r] ??= { ...oldRows[r] };
    // Without a picture underneath, background is simply the absence of a mark.
    if (blank && yarnIndex === design.backgroundIndex) delete changed[r][col - layout.originCol];
    else changed[r][col - layout.originCol] = yarnIndex;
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
  const edits = Object.entries(after.edits)
    .filter(([key, layer]) => {
      if (Object.keys(layer.rows).length === 0) return false;
      if (newPicture || newPalette) return true;
      const shared = key === 'shared';
      const sizeId = shared ? after.sizes[0].id : key;
      if (!after.sizes.some((s) => s.id === sizeId)) return false;
      return !matches(layer, layoutMotif({ ...after, mode: shared ? 'fixed' : 'scale' }, sizeId));
    })
    .map(([key]) => key);
  const stitches = after.sizes.flatMap((size) => {
    const layer = after.stitches[size.id];
    if (!layer || Object.keys(layer.marks).length === 0) return [];
    const { cols, rows } = gridSize(size, after.gauge);
    return layer.cols === cols && layer.rows === rows ? [] : [STITCH_KEY + size.id];
  });
  return [...edits, ...stitches];
}

const STITCH_KEY = 'stitch:';

export function dropEdits(design: Design, keys: string[]): Design {
  return {
    ...design,
    edits: Object.fromEntries(Object.entries(design.edits).filter(([k]) => !keys.includes(k))),
    stitches: Object.fromEntries(Object.entries(design.stitches).filter(([k]) => !keys.includes(STITCH_KEY + k))),
  };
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
            r, Object.fromEntries(Object.entries(row)
              .filter(([, yarn]) => design.source !== 'blank' || yarn !== index)
              .map(([c, yarn]) => [c, remap(yarn)])),
          ])),
        },
      ]),
    ),
  };
}
