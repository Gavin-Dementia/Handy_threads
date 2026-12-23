import { dropParts } from './blockParts';
import { encodeRuns, findVersion, shownSize, sidewaysSize } from './blocks';
import { nearestLab, srgbToOklab } from './color';
import { MAX_COLS, MAX_ROWS } from './gauge';
import { TRANSPARENT } from './grid';
import { rasterize, removeIsolated } from './rasterize';
import type { Block, Design, Gauge, Picture, PictureColor, Placement, Rgb, RgbaImage, Version, Yarn } from './types';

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

/** What a colour of a picture is knitted with: a yarn that is there, a new one, or nothing at all. */
export type ColorUse = { yarnId: string } | 'new' | 'none';
/** OKLab distance below which two colours are the same yarn: white and off-white, but not white and light grey. */
const SAME_YARN = 0.06;

const closestYarn = (color: Rgb, yarns: Yarn[]) => nearestLab(srgbToOklab(color), yarns.map((y) => srgbToOklab(y.color)));

/** Suggests yarns for the colours of a picture, the most important first. `room` is how many yarns may be added. */
export function matchColors(colors: Rgb[], yarns: Yarn[], room: number): ColorUse[] {
  return colors.map((color) => {
    const closest = yarns[closestYarn(color, yarns)];
    if (closest) {
      const [a, b] = [srgbToOklab(color), srgbToOklab(closest.color)];
      if (room <= 0 || Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < SAME_YARN) return { yarnId: closest.id };
    }
    room--;
    return 'new';
  });
}

/** Every stitch takes the closest colour of the picture itself, and then the yarn chosen for that colour. */
export function convertColors(image: RgbaImage, { cols, rows }: Counts, colors: PictureColor[], design: Pick<Design, 'yarns' | 'backgroundIndex'>, clean: boolean): number[][] {
  const { yarns, backgroundIndex } = design;
  const cellOf = colors.map(({ color, yarnId }) => {
    if (yarnId === null) return TRANSPARENT;
    const index = yarns.findIndex((y) => y.id === yarnId);
    const yarn = index < 0 ? closestYarn(color, yarns) : index;
    return yarn === backgroundIndex ? TRANSPARENT : yarn;
  });
  const raw = rasterize(image, cols, rows, colors.map((c) => c.color), colors.length);
  const grid = { ...raw, cells: raw.cells.map((c) => cellOf[c] ?? TRANSPARENT) };
  return encodeRuns((clean ? removeIsolated(grid) : grid).cells, cols);
}

const convertFor = (design: Design, image: RgbaImage, counts: Counts, colors: PictureColor[] | undefined, clean: boolean) =>
  (colors ? convertColors(image, counts, colors, design, clean) : convert(image, counts, design.yarns.map((y) => y.color), design.backgroundIndex, clean));

/** Turns a picture into the cells of a block, with the closest yarn for each. What has the colour of the background becomes transparent. */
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
  /** Yarns for the colours of the picture; the closest yarn for every stitch when left out. */
  colors?: PictureColor[];
}

/** Adds a picture as a block with a version for every size. It is not placed anywhere yet. */
export function addPicture(
  design: Design, image: RgbaImage, picture: Picture, name: string, baseSizeId: string, options: ConvertOptions, newId: () => string,
): { design: Design; block: Block } {
  const base = design.sizes.find((s) => s.id === baseSizeId)!;
  const done = new Map<string, number[][]>();
  const versions = design.sizes.map((size): Version => {
    const counts = countsFor(options.widthCm * (options.sameSize ? 1 : size.widthCm / base.widthCm), picture.aspect, design.gauge);
    const key = `${counts.cols} ${counts.rows}`;
    if (!done.has(key)) done.set(key, convertFor(design, image, counts, options.colors, options.clean));
    return { id: newId(), sizeId: size.id, ...counts, runs: done.get(key)!, edited: false };
  });
  const block: Block = { id: newId(), name, pictureId: newId(), versions, ...remember(options.clean, options.colors) };
  return { design: { ...design, pictures: { ...design.pictures, [block.pictureId!]: picture }, blocks: [...design.blocks, block] }, block };
}

const fromPicture = (design: Design, block: Block, image: RgbaImage, cols: number, clean: boolean, colors: PictureColor[] | undefined) => {
  const rows = rowsForCols(cols, design.pictures[block.pictureId!].aspect, design.gauge);
  return { cols, rows, runs: convertFor(design, image, { cols, rows }, colors, clean), edited: false };
};

const remember = (clean: boolean, colors: PictureColor[] | undefined) => ({ clean, ...(colors && { colors }) });

/** Redoes one version from its picture, with the yarns and gauge of now. `colors` replaces the earlier choice. Placements stay around their middle. */
export function reconvert(design: Design, versionId: string, image: RgbaImage, cols: number, clean: boolean, colors?: PictureColor[]): Design {
  const found = findVersion(design.blocks, versionId);
  if (!found) return design; // gone while its picture was being read
  const { block, version } = found;
  const next: Version = { ...version, ...fromPicture(design, block, image, cols, clean, colors ?? block.colors) };
  const refit = (p: Placement): Placement => {
    if (p.versionId !== versionId) return p;
    const old = shownSize(p, version);
    const fitted = { ...p, turned: p.turned && sidewaysSize(next, design.gauge) };
    const now = shownSize(fitted, next);
    return { ...fitted, right: p.right + Math.floor((old.cols - now.cols) / 2), bottom: p.bottom + Math.floor((old.rows - now.rows) / 2) };
  };
  // Stitches and shape were drawn for the old number of stitches.
  const kept = next.cols === version.cols && next.rows === version.rows ? design : dropParts(design, [versionId]);
  return {
    ...kept,
    blocks: design.blocks.map((b) => (b === block ? { ...b, ...remember(clean, colors), versions: b.versions.map((v) => (v === version ? next : v)) } : b)),
    placements: Object.fromEntries(Object.entries(design.placements).map(([id, all]) => [id, all.map(refit)])),
  };
}

export function addVersion(design: Design, blockId: string, image: RgbaImage, cols: number, clean: boolean, id: string, colors?: PictureColor[]): Design {
  return {
    ...design,
    blocks: design.blocks.map((b) => (b.id === blockId
      ? { ...b, ...remember(clean, colors), versions: [...b.versions, { id, sizeId: null, ...fromPicture(design, b, image, cols, clean, colors ?? b.colors) }] } : b)),
  };
}

export const isEmpty = (version: Version): boolean => version.runs.every((row) => row.every((n, i) => i % 2 === 0 || n === -1));

/** Whether nothing but one untouched picture depends on the yarns. */
export function canRecolor({ blocks, paint }: Design): boolean {
  return blocks.length === 1 && blocks[0].pictureId !== null && !blocks[0].versions.some((v) => v.edited)
    && !Object.values(paint).some((layer) => Object.keys(layer.marks).length > 0);
}

/** Replaces all yarns, for a project with nothing but its first picture. The first one is the background. Versions keep their size. */
export function recolor(
  design: Design, image: RgbaImage, yarns: Yarn[], colors = yarns.map((y): PictureColor => ({ color: y.color, yarnId: y.id })),
): Design {
  if (!canRecolor(design)) return design;
  const next = { ...design, yarns, backgroundIndex: 0 };
  return { ...next, blocks: design.blocks.map((b) => ({ ...b, colors, versions: b.versions.map((v) => ({ ...v, runs: convertColors(image, v, colors, next, b.clean ?? false) })) })) };
}
