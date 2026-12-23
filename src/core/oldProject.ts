import { encodeRuns } from './blocks';
import { hasCommonParts, isColor, isCount, isNumber, isObject, isPictureUrl, isPositive, isProjectOf } from './checks';
import { gridSize, MAX_COLS, MAX_ROWS, validateSize } from './gauge';
import { TRANSPARENT } from './grid';
import { rasterize, removeIsolated } from './rasterize';
import type { Block, Design, Grid, Placement, Project, Rgb, RgbaImage, SizeLayer, SymbolStyle, Version, Yarn } from './types';

// Format 1 kept one picture and calculated the chart from it every time. This file is the only one that still knows it.

export interface OldYarn extends Yarn { matchColor: Rgb | null }
/** Positions count from the top left corner of the picture and may be negative. */
export interface OldEdits { motifCols: number; motifRows: number; rows: Record<string, Record<string, number>> }
type Kept = Omit<Design, 'pictures' | 'blocks' | 'placements' | 'paint' | 'yarns' | 'symbolStyle'>;
export interface OldDesign extends Kept {
  imageDataUrl: string; imageAspect: number;
  /** 'scale' made the picture follow the size, 'fixed' kept it the same on all of them. */
  mode: 'scale' | 'fixed';
  motif: { baseSizeId: string; widthCm: number; topCm: number; offsetXCm: number };
  yarns: OldYarn[]; removeIsolated: boolean;
  /** By size when scaling; 'shared' when fixed. */
  edits: Record<string, OldEdits>;
  symbolStyle: { paper: Rgb | null; ink: Rgb | null; glow: Rgb };
}
export interface OldProject extends Omit<Project, 'formatVersion' | 'design' | 'previousDesign'> {
  formatVersion: 1; design: OldDesign; previousDesign: OldDesign | null;
}
export type StoredProject = Project | OldProject;

export const isOldProject = (project: StoredProject): project is OldProject => project.formatVersion === 1;

export function oldLayout(design: OldDesign, sizeId: string) {
  const { gauge, motif } = design;
  const sizeById = (id: string) => design.sizes.find((s) => s.id === id)!;
  const size = sizeById(sizeId);
  const { cols, rows } = gridSize(size, gauge);
  if (design.source === 'blank') return { cols, rows, motifCols: cols, motifRows: rows, originCol: 0, originRow: 0 };
  const k = design.mode === 'scale' ? size.widthCm / sizeById(motif.baseSizeId).widthCm : 1;
  const stitches = (cm: number) => Math.round((cm * k * gauge.stitchesPer10cm) / 10);
  const rowsOf = (cm: number) => Math.round((cm * k * gauge.rowsPer10cm) / 10);
  const motifCols = Math.max(1, stitches(motif.widthCm));
  const motifRows = Math.max(1, rowsOf(motif.widthCm * design.imageAspect));
  return {
    cols, rows, motifCols, motifRows,
    originCol: Math.floor((cols - motifCols) / 2) + stitches(motif.offsetXCm),
    originRow: rowsOf(motif.topCm),
  };
}

export function oldMotif(design: OldDesign, image: RgbaImage, sizeId: string): Grid {
  const { motifCols, motifRows } = oldLayout(design, sizeId);
  const matched = design.yarns.flatMap((y, index) => (y.matchColor ? [{ index, color: y.matchColor }] : []));
  const BACKGROUND = 255;
  const raw = rasterize(image, motifCols, motifRows, matched.map((m) => m.color), BACKGROUND);
  const motif = { ...raw, cells: raw.cells.map((c) => matched[c]?.index ?? design.backgroundIndex) };
  return design.removeIsolated ? removeIsolated(motif) : motif;
}

/** Adds what the first releases did not store yet. */
export function completeOldProject(project: OldProject): OldProject {
  const complete = (design: OldDesign): OldDesign => ({
    ...design, source: design.source ?? 'image', shapes: design.shapes ?? {}, stitches: design.stitches ?? {}, symbolSet: design.symbolSet ?? 'us',
    outline: design.outline ?? 'off', highlights: design.highlights ?? {},
    blank: design.blank ?? 'knit', symbolStyle: design.symbolStyle ?? { paper: null, ink: null, glow: [255, 221, 87] },
  });
  return {
    ...project,
    design: complete(project.design),
    previousDesign: project.previousDesign && complete(project.previousDesign),
    previousProgress: project.previousProgress ?? {},
  };
}

/** The pictures convertProject needs. */
export const picturesOf = (old: OldProject): string[] =>
  [...new Set([old.design, old.previousDesign].flatMap((d) => (d?.imageDataUrl ? [d.imageDataUrl] : [])))];

const eachMark = (edits: OldEdits, visit: (col: number, row: number, yarn: number) => void) => {
  for (const [r, row] of Object.entries(edits.rows)) for (const c in row) visit(Number(c), Number(r), row[c]);
};

/** The picture with everything drawn on it by hand; `whole` also takes in what was drawn around it. */
function toVersion(design: OldDesign, image: RgbaImage, id: string, forSize: string | null, sizeId: string, edits: OldEdits | null, whole: boolean): Version {
  const motif = oldMotif(design, image, sizeId);
  let [left, top, right, bottom] = [0, 0, motif.cols, motif.rows];
  if (whole && edits) {
    eachMark(edits, (col, row, yarn) => {
      if (yarn === design.backgroundIndex) return;
      left = Math.min(left, col);
      top = Math.min(top, row);
      right = Math.max(right, col + 1);
      bottom = Math.max(bottom, row + 1);
    });
  }
  const cols = Math.min(MAX_COLS, right - left);
  const rows = Math.min(MAX_ROWS, bottom - top);
  const cells = new Uint8Array(cols * rows).fill(TRANSPARENT);
  let edited = false;
  const put = (col: number, row: number, yarn: number) => {
    const [c, r] = [col - left, row - top];
    if (c < 0 || c >= cols || r < 0 || r >= rows) return false;
    cells[r * cols + c] = yarn === design.backgroundIndex ? TRANSPARENT : yarn;
    return true;
  };
  motif.cells.forEach((yarn, i) => put(i % motif.cols, Math.floor(i / motif.cols), yarn));
  if (edits) eachMark(edits, (col, row, yarn) => { edited = put(col, row, yarn) || edited; });
  return { id, sizeId: forSize, cols, rows, runs: encodeRuns(cells, cols), edited };
}

function convertDesign(old: OldDesign, image: RgbaImage | undefined): Design {
  const { imageDataUrl, imageAspect, mode, motif: _motif, yarns, removeIsolated: clean, edits, symbolStyle, ...kept } = old;
  const design: Design = {
    ...kept, symbolStyle: convertStyle(symbolStyle), yarns: yarns.map(({ matchColor: _, ...yarn }) => yarn),
    pictures: {}, blocks: [], placements: {}, paint: {},
  };
  const matching = (d: OldDesign, sizeId: string): OldEdits | null => {
    const layer = d.edits[d.mode === 'scale' ? sizeId : 'shared'];
    const { motifCols, motifRows } = oldLayout(d, sizeId);
    return layer && layer.motifCols === motifCols && layer.motifRows === motifRows ? layer : null;
  };
  // What was drawn beside the picture stays on the fabric.
  for (const { id } of old.sizes) {
    const layer = matching(old, id);
    if (!layer) continue;
    const { cols, rows, motifCols, motifRows, originCol, originRow } = oldLayout(old, id);
    const marks: SizeLayer<number>['marks'] = {};
    eachMark(layer, (c, r, yarn) => {
      if (old.source === 'image' && c >= 0 && c < motifCols && r >= 0 && r < motifRows) return;
      const [col, row] = [originCol + c, originRow + r];
      if (yarn === old.backgroundIndex || col < 0 || col >= cols || row < 0 || row >= rows) return;
      (marks[row] ??= {})[col] = yarn;
    });
    if (Object.keys(marks).length > 0) design.paint[id] = { cols, rows, marks };
  }
  if (old.source === 'blank') return design;
  if (!image) throw new Error('The picture of this project is missing');

  const scaled: OldDesign = { ...old, mode: 'scale' };
  const fixed: OldDesign = { ...old, mode: 'fixed' };
  const versions: Version[] = mode === 'scale'
    ? old.sizes.map(({ id }) => toVersion(old, image, `v-${id}`, id, id, matching(old, id), false))
    : [toVersion(old, image, 'v-shared', null, old.sizes[0].id, matching(old, old.sizes[0].id), false)];
  for (const { id } of old.sizes) {
    const { cols, rows, originCol, originRow } = oldLayout(old, id);
    const version = mode === 'scale' ? versions.find((v) => v.sizeId === id)! : versions[0];
    const placement: Placement = {
      id: `p-${id}`, versionId: version.id, mirrored: false, turns: 0, turned: null,
      right: cols - originCol - version.cols, bottom: rows - originRow - version.rows,
    };
    design.placements[id] = [placement];
  }
  // Work done in the other mode was hidden, not gone.
  const drawnOn = (layer: OldEdits | null) => layer && Object.keys(layer.rows).length > 0;
  if (mode === 'scale') {
    const layer = matching(fixed, old.sizes[0].id);
    if (drawnOn(layer)) versions.push(toVersion(fixed, image, 'v-other', null, old.sizes[0].id, layer, true));
  } else {
    for (const { id } of old.sizes) {
      const layer = matching(scaled, id);
      if (drawnOn(layer)) versions.push(toVersion(scaled, image, `v-other-${id}`, null, id, layer, true));
    }
  }
  const block: Block = { id: 'block-1', name: '圖案', pictureId: 'picture-1', versions, clean };
  return { ...design, blocks: [block], pictures: { 'picture-1': { dataUrl: imageDataUrl, aspect: imageAspect } } };
}

const convertStyle = ({ paper, ...style }: OldDesign['symbolStyle']): SymbolStyle =>
  ({ ...style, yarns: paper ? 'hide' : 'pale', paper: paper ?? [255, 255, 255] });

/** Every chart looks exactly as before. Throws when a picture is missing. */
export function convertProject(project: OldProject, images: Map<string, RgbaImage>): Project {
  const old = completeOldProject(project);
  const convert = (design: OldDesign) => convertDesign(design, images.get(design.imageDataUrl));
  return {
    ...old,
    formatVersion: 2,
    design: convert(old.design),
    previousDesign: old.previousDesign && convert(old.previousDesign),
  };
}

const isPosition = (key: string) => /^-?\d+$/.test(key);

function isOldDesign(value: unknown): value is OldDesign {
  if (!isObject(value) || !hasCommonParts(value)) return false;
  const { motif, edits } = value;
  const [sizes, yarns] = [value.sizes as { id: string }[], value.yarns as Record<string, unknown>[]];
  if (!isObject(motif) || !isObject(edits)) return false;
  return (
    (value.source === 'blank'
      ? value.imageDataUrl === '' && value.mode === 'scale'
      : value.source === 'image' && isPictureUrl(value.imageDataUrl)) &&
    isPositive(value.imageAspect) &&
    (value.mode === 'scale' || value.mode === 'fixed') &&
    sizes.some((s) => s.id === motif.baseSizeId) &&
    isPositive(motif.widthCm) && isNumber(motif.topCm) && isNumber(motif.offsetXCm) &&
    yarns.every((y) => y.matchColor === null || isColor(y.matchColor)) &&
    typeof value.removeIsolated === 'boolean' &&
    Object.values(edits).every((layer) =>
      isObject(layer) && isCount(layer.motifCols) && isCount(layer.motifRows) && isObject(layer.rows) &&
      Object.entries(layer.rows).every(([r, row]) =>
        isPosition(r) && isObject(row) && Object.entries(row).every(([c, yarn]) => isPosition(c) && isCount(yarn) && yarn < yarns.length))) &&
    isObject(value.symbolStyle) && isColor(value.symbolStyle.glow) &&
    [value.symbolStyle.paper, value.symbolStyle.ink].every((c) => c === null || isColor(c)) &&
    fitsLimits(value as unknown as OldDesign)
  );
}

const fitsLimits = (design: OldDesign) => design.sizes.every((size) => {
  if (validateSize(size, design.gauge)) return false;
  const { motifCols, motifRows } = oldLayout(design, size.id);
  return motifCols <= MAX_COLS && motifRows <= MAX_ROWS;
});

/** Checks a file of format 1 and completes it, or returns null. */
export function readOldProject(value: Record<string, unknown>): OldProject | null {
  if (!isObject(value.design) || (value.previousDesign !== null && !isObject(value.previousDesign))) return null;
  const project = completeOldProject(value as unknown as OldProject);
  return isProjectOf(project as unknown as Record<string, unknown>, isOldDesign) ? project : null;
}
