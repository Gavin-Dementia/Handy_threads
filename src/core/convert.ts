import { encodeRuns, findVersion, shownSize, sidewaysSize } from './blocks';
import { MAX_COLS, MAX_ROWS } from './gauge';
import { TRANSPARENT } from './grid';
import { rasterize, removeIsolated } from './rasterize';
import type { Block, Design, Gauge, Picture, Placement, Rgb, RgbaImage, Version, Yarn } from './types';

export interface Counts { cols: number; rows: number }

/** Stitches and rows of a picture `widthCm` wide, made smaller when that is over the limit. */
export function countsFor(widthCm: number, aspect: number, { stitchesPer10cm, rowsPer10cm }: Gauge): Counts {
  const cols = (widthCm * stitchesPer10cm) / 10;
  const rows = (widthCm * aspect * rowsPer10cm) / 10;
  const k = Math.min(1, MAX_COLS / cols, MAX_ROWS / rows);
  return { cols: Math.max(1, Math.round(cols * k)), rows: Math.max(1, Math.round(rows * k)) };
}

export const rowsForCols = (cols: number, aspect: number, { stitchesPer10cm, rowsPer10cm }: Gauge): number =>
  Math.max(1, Math.round((cols * aspect * rowsPer10cm) / stitchesPer10cm));

/** Turns a picture into the cells of a block. What has the colour of the background becomes transparent. */
export function convert(image: RgbaImage, { cols, rows }: Counts, colors: Rgb[], backgroundIndex: number, clean: boolean): number[][] {
  const raw = rasterize(image, cols, rows, colors, backgroundIndex);
  const { cells } = clean ? removeIsolated(raw) : raw;
  return encodeRuns(cells.map((c) => (c === backgroundIndex ? TRANSPARENT : c)), cols);
}

export interface ConvertOptions {
  /** Width on the size that is being looked at. */
  widthCm: number;
  /** The same stitch count on every size, instead of following its width. */
  sameSize: boolean;
  /** Removes stitches without a neighbour of the same colour. */
  clean: boolean;
}

/** Adds a picture as a block with a version for every size. It is not placed anywhere yet. */
export function addPicture(
  design: Design, image: RgbaImage, picture: Picture, name: string, baseSizeId: string, options: ConvertOptions, newId: () => string,
): { design: Design; block: Block } {
  const base = design.sizes.find((s) => s.id === baseSizeId)!;
  const colors = design.yarns.map((y) => y.color);
  const done = new Map<string, number[][]>();
  const versions = design.sizes.map((size): Version => {
    const counts = countsFor(options.widthCm * (options.sameSize ? 1 : size.widthCm / base.widthCm), picture.aspect, design.gauge);
    const key = `${counts.cols} ${counts.rows}`;
    if (!done.has(key)) done.set(key, convert(image, counts, colors, design.backgroundIndex, options.clean));
    return { id: newId(), sizeId: size.id, ...counts, runs: done.get(key)!, edited: false };
  });
  const block: Block = { id: newId(), name, pictureId: newId(), versions };
  return { design: { ...design, pictures: { ...design.pictures, [block.pictureId!]: picture }, blocks: [...design.blocks, block] }, block };
}

const fromPicture = (design: Design, block: Block, image: RgbaImage, cols: number, clean: boolean) => {
  const rows = rowsForCols(cols, design.pictures[block.pictureId!].aspect, design.gauge);
  return { cols, rows, runs: convert(image, { cols, rows }, design.yarns.map((y) => y.color), design.backgroundIndex, clean), edited: false };
};

/** Redoes one version from its picture, with the yarns and gauge of now. Placements stay around their middle. */
export function reconvert(design: Design, versionId: string, image: RgbaImage, cols: number, clean: boolean): Design {
  const found = findVersion(design.blocks, versionId);
  if (!found) return design; // gone while its picture was being read
  const { block, version } = found;
  const next: Version = { ...version, ...fromPicture(design, block, image, cols, clean) };
  const refit = (p: Placement): Placement => {
    if (p.versionId !== versionId) return p;
    const old = shownSize(p, version);
    const fitted = { ...p, turned: p.turned && sidewaysSize(next, design.gauge) };
    const now = shownSize(fitted, next);
    return { ...fitted, right: p.right + Math.floor((old.cols - now.cols) / 2), bottom: p.bottom + Math.floor((old.rows - now.rows) / 2) };
  };
  return {
    ...design,
    blocks: design.blocks.map((b) => (b === block ? { ...b, versions: b.versions.map((v) => (v === version ? next : v)) } : b)),
    placements: Object.fromEntries(Object.entries(design.placements).map(([id, all]) => [id, all.map(refit)])),
  };
}

export function addVersion(design: Design, blockId: string, image: RgbaImage, cols: number, clean: boolean, id: string): Design {
  return {
    ...design,
    blocks: design.blocks.map((b) => (b.id === blockId
      ? { ...b, versions: [...b.versions, { id, sizeId: null, ...fromPicture(design, b, image, cols, clean) }] } : b)),
  };
}

export const isEmpty = (version: Version): boolean => version.runs.every((row) => row.every((n, i) => i % 2 === 0 || n === -1));

/** Whether nothing but one untouched picture depends on the yarns. */
export function canRecolor({ blocks, paint }: Design): boolean {
  return blocks.length === 1 && blocks[0].pictureId !== null && !blocks[0].versions.some((v) => v.edited)
    && !Object.values(paint).some((layer) => Object.keys(layer.marks).length > 0);
}

/** Replaces all yarns, for a project with nothing but its first picture. Versions keep their size. */
export function recolor(design: Design, image: RgbaImage, yarns: Yarn[]): Design {
  if (!canRecolor(design)) return design;
  const colors = yarns.map((y) => y.color);
  return {
    ...design, yarns, backgroundIndex: 0,
    blocks: design.blocks.map((b) => ({ ...b, versions: b.versions.map((v) => ({ ...v, runs: convert(image, v, colors, 0, false) })) })),
  };
}
