import { defaultStyle } from './SymbolStyleBar';
import { addPicture, type ColorUse, type ConvertOptions } from '../core/convert';
import { gridSize } from '../core/gauge';
import { extractPalette, isCutOut } from '../core/palette';
import { placeVersion, updatePlacement } from '../core/placing';
import { CRAFTS } from '../core/craft';
import type { Craft, Design, Gauge, Picture, PictureColor, Project, Rgb, RgbaImage, Size, Yarn } from '../core/types';
import { newId } from '../platform/id';

const MAX_SIDE = 2000;
export const SYMBOLS = ['', '●', '✕', '▲', '■', '○', '◆', '＋', '△', '□', '◇', '★', '▼', '▽', '◎', '▶', '◀', '▷', '◁', '⊕', '⊗', '⊙', '☆', '＃'];

export interface Crop {
  x: number;
  y: number;
  width: number;
  height: number;
}

export async function decodeImage(source: Blob | string): Promise<ImageBitmap> {
  const blob = typeof source === 'string' ? await (await fetch(source)).blob() : source;
  return createImageBitmap(blob, { imageOrientation: 'from-image' });
}

function draw(bitmap: ImageBitmap, crop: Crop, width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, crop.x, crop.y, crop.width, crop.height, 0, 0, width, height);
  return { canvas, ctx };
}

/** PNG keeps transparency, which becomes the background yarn. */
export async function cropToDataUrl(bitmap: ImageBitmap, crop: Crop): Promise<string> {
  const scale = Math.min(1, MAX_SIDE / Math.max(crop.width, crop.height));
  const width = Math.max(1, Math.round(crop.width * scale));
  const height = Math.max(1, Math.round(crop.height * scale));
  return draw(bitmap, crop, width, height).canvas.toDataURL('image/png');
}

export function toRgba(bitmap: ImageBitmap): RgbaImage {
  const { width, height } = bitmap;
  const { ctx } = draw(bitmap, { x: 0, y: 0, width, height }, width, height);
  return { width, height, data: ctx.getImageData(0, 0, width, height).data as Uint8ClampedArray };
}

/** Fills the width it is given, but never more than the height set as `--picture-height`. */
export const asLargeAsFits = (ratio: number) => ({ width: `min(100%, calc(var(--picture-height) * ${ratio}))`, aspectRatio: String(ratio) });

/** Decodes a stored picture. */
export const loadImage = async (dataUrl: string): Promise<RgbaImage> => toRgba(await decodeImage(dataUrl));

/** Yarns of these colours, named and marked unlike the ones that are there already. */
export function newYarns(colors: Rgb[], existing: Yarn[] = []): Yarn[] {
  const yarns = [...existing];
  return colors.map((color) => {
    const name = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map((l) => `線 ${l}`).find((n) => !yarns.some((y) => y.name === n)) ?? '線';
    const symbol = SYMBOLS.find((s) => !yarns.some((y) => y.symbol === s)) ?? '';
    const yarn: Yarn = { id: newId(), name, color, symbol, ballLengthM: null, ballsOwned: null };
    yarns.push(yarn);
    return yarn;
  });
}

/** A colour found in a picture and what to knit it with. */
export interface ColorPick { color: Rgb; use: ColorUse }
/** Adds the new yarns that were asked for. */
export function settleColors(yarns: Yarn[], picks: ColorPick[]): { yarns: Yarn[]; colors: PictureColor[] } {
  const added = newYarns(picks.filter((p) => p.use === 'new').map((p) => p.color), yarns);
  const rest = [...added];
  const colors = picks.map(({ color, use }) => ({ color, yarnId: use === 'none' ? null : use === 'new' ? rest.shift()!.id : use.yarnId }));
  return { yarns: [...yarns, ...added], colors };
}
export const MAX_PICTURE_COLORS = 12;

/** Small enough to look for colours and show the result while the form is being filled in. */
export function sampleOf(bitmap: ImageBitmap, crop: Crop): RgbaImage {
  const scale = Math.min(1, 400 / Math.max(crop.width, crop.height));
  const [width, height] = [crop.width, crop.height].map((v) => Math.max(1, Math.round(v * scale)));
  const { ctx } = draw(bitmap, crop, width, height);
  return { width, height, data: ctx.getImageData(0, 0, width, height).data as Uint8ClampedArray };
}

/**
 * Yarns to begin with. The most common colour of a picture becomes the background, but a picture without
 * a background would then vanish in its own main colour, so it gets light fabric to lie on.
 */
export const groundFor = (image: RgbaImage): Yarn[] => (isCutOut(image) ? newYarns([LIGHT]) : []);
const LIGHT: Rgb = [245, 240, 230];

/** All colours of a picture as yarns of a new project. */
export const colorsFromImage = (image: RgbaImage, count: number) =>
  settleColors(groundFor(image), extractPalette(image, count).map((color) => ({ color, use: 'new' })));

type Start = Pick<Design, 'source' | 'gauge' | 'sizes' | 'yarns' | 'craft'>;

const startProject = (name: string, start: Start): Project => ({
  formatVersion: 2,
  id: newId(),
  name,
  updatedAt: new Date().toISOString(),
  design: {
    ...start,
    pictures: {},
    blocks: [],
    placements: {},
    paint: {},
    backgroundIndex: 0,
    technique: 'stranded',
    maxFloatCm: 2.5,
    stitchLengthCm: null,
    construction: 'flat',
    shapes: {},
    stitches: {},
    symbolSet: 'us',
    outline: 'off',
    highlights: {},
    blank: 'knit',
    symbolStyle: defaultStyle(start.source === 'blank' ? 'hide' : 'edges'),
  },
  previousDesign: null,
  previousProgress: {},
  progress: {},
});

export interface ImportChoice extends Omit<ConvertOptions, 'colors'> {
  picks: ColorPick[];
  /** The yarns the picks refer to, for a new project. */
  ground: Yarn[];
}
/** Width that leaves room around a picture on a fabric of this size. */
export const roomyWidth = (size: { widthCm: number; heightCm: number }, aspect: number): number =>
  Math.round(Math.min(size.widthCm * 0.6, (size.heightCm * 0.7) / aspect) * 10) / 10;

export const FIRST_SIZE = { name: 'S', widthCm: 40, heightCm: 40 };
export type Fabric = Pick<Size, 'widthCm' | 'heightCm'>;
/** The larger sizes keep their relation to the first one. */
export const firstSizes = ({ widthCm, heightCm }: Fabric) =>
  ([['S', 1], ['M', 1.25], ['L', 1.5]] as const).map(([name, k]) => ({ name, widthCm: widthCm * k, heightCm: heightCm * k }));
/** Distance of the picture from the upper edge, as a part of the height. */
const FROM_TOP = 0.2;

const pictureOf = (dataUrl: string, image: RgbaImage): Picture => ({ dataUrl, aspect: image.height / image.width });

/** The picture is placed on every size, a little below the upper edge. */
export function newProject(name: string, blockName: string, dataUrl: string, image: RgbaImage, choice: ImportChoice, fabric: Fabric = FIRST_SIZE, craft: Craft = 'knit'): Project {
  const sizes = firstSizes(fabric).map((size) => ({ ...size, id: newId() }));
  const { yarns, colors } = settleColors(choice.ground, choice.picks);
  const project = startProject(name, {
    source: 'image', craft, gauge: CRAFTS[craft].firstGauge, sizes, yarns,
  });
  let { design, block } = addPicture(project.design, image, pictureOf(dataUrl, image), blockName, sizes[0].id, { ...choice, colors }, newId);
  for (const [i, size] of sizes.entries()) {
    const id = newId();
    const version = block.versions[i];
    design = placeVersion(design, size.id, version.id, id);
    const k = choice.sameSize ? 1 : size.widthCm / sizes[0].widthCm;
    const { rows } = gridSize(size, design.gauge);
    // A tall picture moves up as far as the middle, so that its lower rows are not cut off
    const top = Math.min(
      Math.round((FROM_TOP * fabric.heightCm * k * design.gauge.rowsPer10cm) / 10),
      Math.max(0, Math.floor((rows - version.rows) / 2)),
    );
    design = updatePlacement(design, size.id, id, (p) => ({ ...p, bottom: rows - top - version.rows }));
  }
  return { ...project, design };
}

/** Adds a picture to a project and places it on the size being looked at. */
export function importPicture(design: Design, sizeId: string, blockName: string, dataUrl: string, image: RgbaImage, choice: ImportChoice) {
  const { yarns, colors } = settleColors(design.yarns, choice.picks);
  const added = addPicture({ ...design, yarns }, image, pictureOf(dataUrl, image), blockName, sizeId, { ...choice, colors }, newId);
  const version = added.block.versions.find((v) => v.sizeId === sizeId)!;
  const placementId = newId();
  return { design: placeVersion(added.design, sizeId, version.id, placementId), placementId };
}

/** A chart to draw from scratch, with one size and one light yarn. */
export function newBlankProject(name: string, cols: number, rows: number, gauge: Gauge, craft: Craft = 'knit'): Project {
  const size = { id: newId(), name: '1', widthCm: (cols * 10) / gauge.stitchesPer10cm, heightCm: (rows * 10) / gauge.rowsPer10cm };
  return startProject(name, { source: 'blank', craft, gauge, sizes: [size], yarns: newYarns([LIGHT]) });
}
