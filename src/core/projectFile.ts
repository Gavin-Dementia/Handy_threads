import { hasCommonParts, isColor, isCount, isLayers, isObject, isPictureUrl, isPositive, isProjectOf, isString } from './checks';
import { MAX_COLS, MAX_ROWS } from './gauge';
import { MAX_YARN_COUNT } from './grid';
import { readOldProject, type StoredProject } from './oldProject';
import type { Design } from './types';
import { validateDesign } from './validate';

export type ParseResult =
  | { ok: true; project: StoredProject }
  | { ok: false; reason: 'not-json' | 'unsupported-version' | 'invalid' };

export function serializeProject(project: StoredProject): string {
  return JSON.stringify(project);
}

const isUnique = (ids: unknown[]) => ids.every(isString) && new Set(ids).size === ids.length;
/** Far more than a block can measure lying on its side; keeps a broken file from filling the memory. */
const MAX_LYING = 100_000;
const isMeasure = (v: unknown, most: number) => isCount(v) && v >= 1 && v <= most;

function isVersion(value: unknown, yarnCount: number): boolean {
  if (!isObject(value)) return false;
  const { cols, rows, runs, sizeId, edited } = value;
  return isMeasure(cols, MAX_COLS) && isMeasure(rows, MAX_ROWS)
    && (sizeId === null || isString(sizeId)) && typeof edited === 'boolean'
    && Array.isArray(runs) && runs.length === rows
    && runs.every((row) => {
      if (!Array.isArray(row) || row.length % 2 !== 0) return false;
      let total = 0;
      for (let i = 0; i < row.length; i += 2) {
        if (!isMeasure(row[i], MAX_COLS) || !(row[i + 1] === -1 || (isCount(row[i + 1]) && row[i + 1] < yarnCount))) return false;
        total += row[i];
      }
      return total === cols;
    });
}

function isPlacement(value: unknown, versionIds: Set<unknown>): boolean {
  if (!isObject(value)) return false;
  const { versionId, right, bottom, mirrored, turns, turned } = value;
  return versionIds.has(versionId) && Number.isSafeInteger(right) && Number.isSafeInteger(bottom)
    && typeof mirrored === 'boolean' && isCount(turns) && turns <= 3
    && (turns % 2 === 0 ? turned === null : isObject(turned) && isMeasure(turned.cols, MAX_LYING) && isMeasure(turned.rows, MAX_LYING));
}

function hasBlockParts({ pictures, blocks, placements, yarns, sizes }: Record<string, unknown>): boolean {
  if (!isObject(pictures) || !Array.isArray(blocks) || !isObject(placements)) return false;
  if (!Object.values(pictures).every((p) => isObject(p) && isPictureUrl(p.dataUrl) && isPositive(p.aspect))) return false;
  const yarnCount = (yarns as unknown[]).length;
  if (!blocks.every((b) => isObject(b) && isString(b.name)
    && (b.pictureId === null || (isString(b.pictureId) && Object.hasOwn(pictures, b.pictureId)))
    && (b.colors === undefined || (Array.isArray(b.colors) && b.colors.length > 0 && b.colors.length <= MAX_YARN_COUNT
      && b.colors.every((c) => isObject(c) && isColor(c.color) && (c.yarnId === null || isString(c.yarnId)))))
    && (b.clean === undefined || typeof b.clean === 'boolean')
    && Array.isArray(b.versions) && b.versions.length > 0 && b.versions.every((v) => isVersion(v, yarnCount)))) return false;
  const versionIds = blocks.flatMap((b) => b.versions.map((v: { id: unknown }) => v.id));
  // Charts of sizes and of versions are asked for by id in the same way.
  if (!isUnique(blocks.map((b) => b.id)) || !isUnique([...versionIds, ...(sizes as { id: unknown }[]).map((s) => s.id)])) return false;
  const known = new Set(versionIds);
  const placed = Object.values(placements);
  return placed.every((list) => Array.isArray(list) && list.every((p) => isPlacement(p, known)))
    && isUnique(placed.flatMap((list) => (list as { id: unknown }[]).map((p) => p.id)));
}

function isDesign(value: unknown): value is Design {
  if (!isObject(value) || !hasCommonParts(value)) return false;
  const yarnCount = (value.yarns as unknown[]).length;
  return (
    (value.source === 'blank' || value.source === 'image') &&
    hasBlockParts(value) &&
    isLayers(value.paint, (v) => isCount(v) && v < yarnCount) &&
    isObject(value.symbolStyle) && ['hide', 'edges', 'pale'].includes(value.symbolStyle.yarns as string) &&
    isColor(value.symbolStyle.paper) && isColor(value.symbolStyle.glow) && (value.symbolStyle.ink === null || isColor(value.symbolStyle.ink)) &&
    validateDesign(value as unknown as Design) === null
  );
}

/** Files can come from anywhere, so everything the app relies on is checked. Older files stay as they are until they are opened. */
export function parseProject(text: string): ParseResult {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return { ok: false, reason: 'not-json' };
  }
  if (!isObject(value)) return { ok: false, reason: 'invalid' };
  if (value.formatVersion === 1) {
    const project = readOldProject(value);
    return project ? { ok: true, project } : { ok: false, reason: 'invalid' };
  }
  if (value.formatVersion !== 2) {
    return { ok: false, reason: typeof value.formatVersion === 'number' ? 'unsupported-version' : 'invalid' };
  }
  return isProjectOf(value, isDesign)
    ? { ok: true, project: value as unknown as StoredProject }
    : { ok: false, reason: 'invalid' };
}
