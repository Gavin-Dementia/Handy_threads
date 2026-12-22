import { DEFAULT_STYLE } from './SymbolStyleBar';
import { extractPalette } from '../core/palette';
import type { Design, Gauge, Project, RgbaImage, Yarn } from '../core/types';
import { newId } from '../platform/id';

const MAX_SIDE = 2000;
export const SYMBOLS = ['', '●', '✕', '▲', '■', '○', '◆', '＋', '△', '□', '◇', '★'];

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

export function yarnsFromImage(image: RgbaImage, count: number): Yarn[] {
  return extractPalette(image, count).map((color, i) => ({
    id: newId(),
    name: `線 ${String.fromCharCode(65 + i)}`,
    color,
    matchColor: color,
    symbol: SYMBOLS[i],
    ballLengthM: null,
    ballsOwned: null,
  }));
}

type Start = Pick<Design, 'source' | 'imageDataUrl' | 'imageAspect' | 'gauge' | 'sizes' | 'motif' | 'yarns'>;

const startProject = (name: string, start: Start): Project => ({
  formatVersion: 1,
  id: newId(),
  name,
  updatedAt: new Date().toISOString(),
  design: {
    ...start,
    mode: 'scale',
    backgroundIndex: 0,
    removeIsolated: false,
    technique: 'stranded',
    maxFloatCm: 2.5,
    stitchLengthCm: null,
    construction: 'flat',
    edits: {},
    shapes: {},
    stitches: {},
    symbolSet: 'us',
    outline: 'off',
    highlights: {},
    blank: 'knit',
    symbolStyle: DEFAULT_STYLE,
  },
  previousDesign: null,
  previousProgress: {},
  progress: {},
});

/** The picture starts inside a 24 × 28 cm box, which fits the smallest default size. */
export function newProject(name: string, imageDataUrl: string, image: RgbaImage): Project {
  const sizes = [['S', 40], ['M', 50], ['L', 60]].map(([label, cm]) => ({
    id: newId(), name: label as string, widthCm: cm as number, heightCm: cm as number,
  }));
  const imageAspect = image.height / image.width;
  return startProject(name, {
    source: 'image',
    imageDataUrl,
    imageAspect,
    gauge: { stitchesPer10cm: 20, rowsPer10cm: 28 },
    sizes,
    motif: { baseSizeId: sizes[0].id, widthCm: Math.min(24, 28 / imageAspect), topCm: 8, offsetXCm: 0 },
    yarns: yarnsFromImage(image, 4),
  });
}

/** A chart to draw from scratch, with one size and one light yarn. */
export function newBlankProject(name: string, cols: number, rows: number, gauge: Gauge): Project {
  const size = { id: newId(), name: '1', widthCm: (cols * 10) / gauge.stitchesPer10cm, heightCm: (rows * 10) / gauge.rowsPer10cm };
  return startProject(name, {
    source: 'blank',
    imageDataUrl: '',
    imageAspect: 1,
    gauge,
    sizes: [size],
    motif: { baseSizeId: size.id, widthCm: 1, topCm: 0, offsetXCm: 0 },
    yarns: [{ id: newId(), name: '線 A', color: [245, 240, 230], matchColor: null, symbol: '', ballLengthM: null, ballsOwned: null }],
  });
}
