import type { Design, Project } from './types';
import { validateDesign } from './validate';

export type ParseResult =
  | { ok: true; project: Project }
  | { ok: false; reason: 'not-json' | 'unsupported-version' | 'invalid' };

export function serializeProject(project: Project): string {
  return JSON.stringify(project);
}

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isPositive = (v: unknown) => isNumber(v) && v > 0;
const isString = (v: unknown): v is string => typeof v === 'string';
const isOptionalAmount = (v: unknown) => v === null || (isNumber(v) && v >= 0);
const isCount = (v: unknown) => Number.isInteger(v) && (v as number) >= 0;
const isPosition = (key: string) => /^-?\d+$/.test(key);
const isProgress = (v: unknown) => isObject(v) && Object.values(v).every(isCount);
const isColor = (v: unknown) =>
  Array.isArray(v) && v.length === 3 && v.every((c) => isCount(c) && c <= 255);

function isDesign(value: unknown): value is Design {
  if (!isObject(value)) return false;
  const { gauge, sizes, motif, yarns, edits } = value;
  if (!isObject(gauge) || !isObject(motif) || !isObject(edits)) return false;
  if (!Array.isArray(sizes) || sizes.length === 0 || !Array.isArray(yarns) || yarns.length === 0) return false;
  const isYarnIndex = (v: unknown) => isCount(v) && (v as number) < yarns.length;

  return (
    isString(value.imageDataUrl) && value.imageDataUrl.startsWith('data:image/') &&
    isPositive(value.imageAspect) &&
    sizes.every((s) =>
      isObject(s) && isString(s.id) && isString(s.name) &&
      isPositive(s.widthCm) && isPositive(s.heightCm)) &&
    isPositive(gauge.stitchesPer10cm) && isPositive(gauge.rowsPer10cm) &&
    (value.mode === 'scale' || value.mode === 'fixed') &&
    sizes.some((s) => s.id === motif.baseSizeId) &&
    isPositive(motif.widthCm) && isNumber(motif.topCm) && isNumber(motif.offsetXCm) &&
    yarns.length <= 256 &&
    yarns.every((y) =>
      isObject(y) && isString(y.id) && isString(y.name) && isString(y.symbol) &&
      isColor(y.color) && (y.matchColor === null || isColor(y.matchColor)) &&
      isOptionalAmount(y.ballLengthM) && isOptionalAmount(y.ballsOwned)) &&
    isYarnIndex(value.backgroundIndex) &&
    typeof value.removeIsolated === 'boolean' &&
    (value.technique === 'stranded' || value.technique === 'intarsia') &&
    isPositive(value.maxFloatCm) &&
    (value.stitchLengthCm === null || isPositive(value.stitchLengthCm)) &&
    (value.construction === 'flat' || value.construction === 'round') &&
    Object.values(edits).every((layer) =>
      isObject(layer) && isCount(layer.motifCols) && isCount(layer.motifRows) && isObject(layer.rows) &&
      Object.entries(layer.rows).every(([r, row]) =>
        isPosition(r) && isObject(row) && Object.entries(row).every(([c, yarn]) => isPosition(c) && isYarnIndex(yarn)))) &&
    validateDesign(value as unknown as Design) === null
  );
}

/** Files can come from anywhere, so everything the app relies on is checked. */
export function parseProject(text: string): ParseResult {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return { ok: false, reason: 'not-json' };
  }
  if (!isObject(value)) return { ok: false, reason: 'invalid' };
  if (value.formatVersion !== 1) {
    return { ok: false, reason: isNumber(value.formatVersion) ? 'unsupported-version' : 'invalid' };
  }
  const valid =
    isString(value.id) && value.id !== '' && isString(value.name) && isString(value.updatedAt) &&
    isDesign(value.design) &&
    (value.previousDesign === null || isDesign(value.previousDesign)) &&
    isProgress(value.progress) && isProgress(value.previousProgress);
  return valid ? { ok: true, project: value as unknown as Project } : { ok: false, reason: 'invalid' };
}
