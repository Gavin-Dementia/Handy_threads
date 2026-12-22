import { NO_STITCH } from './grid';
import { oldLayout, oldMotif, type OldDesign } from './oldProject';
import { stitchById } from './stitches';
import { makeDesign, makeYarn } from './testing';
import type { Grid, RgbaImage } from './types';

/** Test fixture: what format 1 drew, copied unchanged from the last release that used it. */
export function oldChart(design: OldDesign, image: RgbaImage, sizeId: string) {
  const layout = oldLayout(design, sizeId);
  const { cols, rows, originCol, originRow } = layout;
  const motif: Grid = design.source === 'blank'
    ? { cols, rows, cells: new Uint8Array(cols * rows).fill(design.backgroundIndex) }
    : oldMotif(design, image, sizeId);
  const cells = new Uint8Array(cols * rows).fill(design.backgroundIndex);
  const put = (col: number, row: number, yarn: number) => {
    if (col >= 0 && col < cols && row >= 0 && row < rows) cells[row * cols + col] = yarn;
  };
  for (let r = 0; r < motif.rows; r++) {
    for (let c = 0; c < motif.cols; c++) put(originCol + c, originRow + r, motif.cells[r * motif.cols + c]);
  }
  const layer = design.edits[design.mode === 'scale' ? sizeId : 'shared'];
  if (layer && layer.motifCols === layout.motifCols && layer.motifRows === layout.motifRows) {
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
  const stitches: { col: number; row: number; id: string }[] = [];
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
  return { grid: { cols, rows, cells }, stitches, highlight };
}

/** Test fixture: a valid design of format 1 with three sizes and two yarns. */
export function makeOldDesign(overrides: Partial<OldDesign> = {}): OldDesign {
  const { pictures: _p, blocks: _b, placements: _l, paint: _t, yarns: _y, symbolStyle: _s, ...kept } = makeDesign();
  return {
    ...kept,
    imageDataUrl: 'data:image/png;base64,AAAA',
    imageAspect: 1,
    mode: 'scale',
    motif: { baseSizeId: 's', widthCm: 24, topCm: 8, offsetXCm: 0 },
    yarns: [oldYarn('灰', [128, 128, 128]), oldYarn('白', [255, 255, 255])],
    removeIsolated: false,
    edits: {},
    symbolStyle: { paper: null, ink: null, glow: [255, 221, 87] },
    ...overrides,
  };
}
export const oldYarn = (id: string, color: [number, number, number]) => ({ ...makeYarn(id, color), matchColor: color });
