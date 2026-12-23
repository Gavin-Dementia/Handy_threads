import { MAX_YARN_COUNT } from './grid';
import { stitchById } from './stitches';
import { SYMBOL_SETS } from './symbolSets';

export const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
export const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
export const isPositive = (v: unknown): v is number => isNumber(v) && v > 0;
export const isString = (v: unknown): v is string => typeof v === 'string';
export const isCount = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0;
export const isPictureUrl = (v: unknown) => isString(v) && v.startsWith('data:image/');
const isOptionalAmount = (v: unknown) => v === null || (isNumber(v) && v >= 0);
export const isColor = (v: unknown) =>
  Array.isArray(v) && v.length === 3 && v.every((c) => isCount(c) && c <= 255);

export const isLayers = (value: unknown, isMark: (v: unknown) => boolean) =>
  isObject(value) && Object.values(value).every((layer) =>
    isObject(layer) && isCount(layer.cols) && isCount(layer.rows) && isObject(layer.marks) &&
    Object.entries(layer.marks).every(([r, row]) =>
      /^\d+$/.test(r) && isObject(row) && Object.entries(row).every(([c, mark]) => /^\d+$/.test(c) && isMark(mark))));

/** What designs of every format have in common. */
export function hasCommonParts(value: Record<string, unknown>): boolean {
  const { gauge, sizes, yarns } = value;
  if (!isObject(gauge) || !Array.isArray(sizes) || sizes.length === 0 || !Array.isArray(yarns) || yarns.length === 0) return false;
  return (
    sizes.every((s) =>
      isObject(s) && isString(s.id) && isString(s.name) &&
      isPositive(s.widthCm) && isPositive(s.heightCm)) &&
    isPositive(gauge.stitchesPer10cm) && isPositive(gauge.rowsPer10cm) &&
    yarns.length <= MAX_YARN_COUNT &&
    yarns.every((y) =>
      isObject(y) && isString(y.id) && isString(y.name) && isString(y.symbol) &&
      isColor(y.color) && isOptionalAmount(y.ballLengthM) && isOptionalAmount(y.ballsOwned)) &&
    isCount(value.backgroundIndex) && value.backgroundIndex < yarns.length &&
    (value.technique === 'stranded' || value.technique === 'intarsia') &&
    isPositive(value.maxFloatCm) &&
    (value.stitchLengthCm === null || isPositive(value.stitchLengthCm)) &&
    (value.construction === 'flat' || value.construction === 'round') &&
    SYMBOL_SETS.some((set) => set === value.symbolSet) &&
    (value.blank === 'knit' || value.blank === 'purl') &&
    ['off', 'similar', 'picked'].includes(value.outline as string) &&
    isLayers(value.highlights, (v) => v === 1) &&
    isLayers(value.shapes, (v) => v === 1 || v === 0) &&
    (value.craft === undefined || value.craft === 'knit' || value.craft === 'crochet') &&
    isLayers(value.stitches, (v) => isString(v) && stitchById(v) !== undefined)
  );
}

const isProgress = (v: unknown) => isObject(v) && Object.values(v).every(isCount);

export const isProjectOf = (value: Record<string, unknown>, isDesign: (design: unknown) => boolean): boolean =>
  isString(value.id) && value.id !== '' && isString(value.name) && isString(value.updatedAt) &&
  isDesign(value.design) && (value.previousDesign === null || isDesign(value.previousDesign)) &&
  isProgress(value.progress) && isProgress(value.previousProgress);
