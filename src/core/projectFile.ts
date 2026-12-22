import { MAX_YARN_COUNT } from './grid';
import { SYMBOL_SETS } from './symbolSets';
import { stitchById } from './stitches';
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

const isLayers = (value: unknown, isMark: (v: unknown) => boolean) =>
  isObject(value) && Object.values(value).every((layer) =>
    isObject(layer) && isCount(layer.cols) && isCount(layer.rows) && isObject(layer.marks) &&
    Object.entries(layer.marks).every(([r, row]) =>
      /^\d+$/.test(r) && isObject(row) && Object.entries(row).every(([c, mark]) => /^\d+$/.test(c) && isMark(mark))));

/** Adds what older versions of the app did not store yet. */
export function upgradeProject(project: Project): Project {
  const upgrade = (design: Design): Design => ({ ...design, source: design.source ?? 'image', shapes: design.shapes ?? {}, stitches: design.stitches ?? {}, symbolSet: design.symbolSet ?? 'us',
    outline: design.outline ?? 'off', highlights: design.highlights ?? {},
    blank: design.blank ?? 'knit', symbolStyle: design.symbolStyle ?? { paper: null, ink: null, glow: [255, 221, 87] } });
  return {
    ...project,
    design: upgrade(project.design),
    previousDesign: project.previousDesign && upgrade(project.previousDesign),
  };
}

function isDesign(value: unknown): value is Design {
  if (!isObject(value)) return false;
  const { gauge, sizes, motif, yarns, edits } = value;
  if (!isObject(gauge) || !isObject(motif) || !isObject(edits)) return false;
  if (!Array.isArray(sizes) || sizes.length === 0 || !Array.isArray(yarns) || yarns.length === 0) return false;
  const isYarnIndex = (v: unknown) => isCount(v) && (v as number) < yarns.length;

  return (
    (value.source === 'blank'
      ? value.imageDataUrl === '' && value.mode === 'scale'
      : value.source === 'image' && isString(value.imageDataUrl) && value.imageDataUrl.startsWith('data:image/')) &&
    isPositive(value.imageAspect) &&
    sizes.every((s) =>
      isObject(s) && isString(s.id) && isString(s.name) &&
      isPositive(s.widthCm) && isPositive(s.heightCm)) &&
    isPositive(gauge.stitchesPer10cm) && isPositive(gauge.rowsPer10cm) &&
    (value.mode === 'scale' || value.mode === 'fixed') &&
    sizes.some((s) => s.id === motif.baseSizeId) &&
    isPositive(motif.widthCm) && isNumber(motif.topCm) && isNumber(motif.offsetXCm) &&
    yarns.length <= MAX_YARN_COUNT &&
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
    SYMBOL_SETS.some((set) => set === value.symbolSet) &&
    (value.blank === 'knit' || value.blank === 'purl') &&
    isObject(value.symbolStyle) && isColor(value.symbolStyle.glow) &&
    [value.symbolStyle.paper, value.symbolStyle.ink].every((c) => c === null || isColor(c)) &&
    ['off', 'similar', 'picked'].includes(value.outline as string) &&
    isLayers(value.highlights, (v) => v === 1) &&
    isLayers(value.shapes, (v) => v === 1) &&
    isLayers(value.stitches, (v) => isString(v) && stitchById(v) !== undefined) &&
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
  if (!isObject(value.design) || (value.previousDesign !== null && !isObject(value.previousDesign))) {
    return { ok: false, reason: 'invalid' };
  }
  value = upgradeProject(value as unknown as Project);
  if (!isObject(value)) return { ok: false, reason: 'invalid' };
  const valid =
    isString(value.id) && value.id !== '' && isString(value.name) && isString(value.updatedAt) &&
    isDesign(value.design) &&
    (value.previousDesign === null || isDesign(value.previousDesign)) &&
    isProgress(value.progress) && isProgress(value.previousProgress);
  return valid ? { ok: true, project: value as unknown as Project } : { ok: false, reason: 'invalid' };
}
