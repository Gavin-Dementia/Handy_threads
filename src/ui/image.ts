import { DEFAULT_STYLE } from './SymbolStyleBar';
import { extractPalette } from '../core/palette';
import type { Project, RgbaImage, Yarn } from '../core/types';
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

/** The picture starts inside a 24 × 28 cm box, which fits the smallest default size. */
export function newProject(name: string, imageDataUrl: string, image: RgbaImage): Project {
  const sizes = [['S', 40], ['M', 50], ['L', 60]].map(([label, cm]) => ({
    id: newId(), name: label as string, widthCm: cm as number, heightCm: cm as number,
  }));
  return {
    formatVersion: 1,
    id: newId(),
    name,
    updatedAt: new Date().toISOString(),
    design: {
      source: 'image',
      imageDataUrl,
      imageAspect: image.height / image.width,
      gauge: { stitchesPer10cm: 20, rowsPer10cm: 28 },
      sizes,
      mode: 'scale',
      motif: { baseSizeId: sizes[0].id, widthCm: Math.min(24, 28 / (image.height / image.width)), topCm: 8, offsetXCm: 0 },
      yarns: yarnsFromImage(image, 4),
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
  };
}
