import type { Layer } from './area';
import { copyParts, dropParts } from './blockParts';
import { encodeRuns, findVersion, shownSize, sidewaysSize, topLeft, turnPlacement } from './blocks';
import { buildChart, surfaceSize, type CellPosition } from './chart';
import { NO_STITCH, TRANSPARENT } from './grid';
import { stitchById } from './stitches';
import type { Block, Design, Placement, SizeLayer, Version } from './types';

const placementsOf = (design: Design, sizeId: string) => design.placements[sizeId] ?? [];
const withPlacements = (design: Design, sizeId: string, placements: Placement[]): Design =>
  ({ ...design, placements: { ...design.placements, [sizeId]: placements } });
const versionById = (design: Design, id: string) => findVersion(design.blocks, id)!.version;

export function updatePlacement(design: Design, sizeId: string, id: string, change: (p: Placement) => Placement): Design {
  return withPlacements(design, sizeId, placementsOf(design, sizeId).map((p) => (p.id === id ? change(p) : p)));
}

function centred(design: Design, sizeId: string, version: Version, placement: Placement) {
  const fabric = surfaceSize(design, sizeId);
  const shown = shownSize(placement, version);
  // An odd stitch goes to the right.
  return { right: Math.ceil((fabric.cols - shown.cols) / 2), bottom: Math.floor((fabric.rows - shown.rows) / 2) };
}

export function placeVersion(design: Design, sizeId: string, versionId: string, id: string): Design {
  const placement: Placement = { id, versionId, right: 0, bottom: 0, mirrored: false, turns: 0, turned: null };
  return withPlacements(design, sizeId, [
    ...placementsOf(design, sizeId), { ...placement, ...centred(design, sizeId, versionById(design, versionId), placement) },
  ]);
}

/** Keeps at least one row and one column on the fabric, so that it can always be taken hold of again. */
export function movePlacement(design: Design, sizeId: string, id: string, to: { right: number; bottom: number }): Design {
  const fabric = surfaceSize(design, sizeId);
  return updatePlacement(design, sizeId, id, (p) => {
    const shown = shownSize(p, versionById(design, p.versionId));
    return {
      ...p,
      right: Math.min(fabric.cols - 1, Math.max(1 - shown.cols, to.right)),
      bottom: Math.min(fabric.rows - 1, Math.max(1 - shown.rows, to.bottom)),
    };
  });
}

/** Sideways only; the height is left as it is. */
export const centrePlacement = (design: Design, sizeId: string, id: string): Design =>
  updatePlacement(design, sizeId, id, (p) => ({ ...p, right: centred(design, sizeId, versionById(design, p.versionId), p).right }));

export const turnShown = (design: Design, sizeId: string, id: string): Design =>
  updatePlacement(design, sizeId, id, (p) => turnPlacement(p, versionById(design, p.versionId), design.gauge));

/** The same version once more, a little up and to the left so that both can be seen. */
export function copyPlacement(design: Design, sizeId: string, id: string, newId: string): Design {
  const all = placementsOf(design, sizeId);
  const at = all.findIndex((p) => p.id === id);
  const copy = { ...all[at], id: newId };
  const next = withPlacements(design, sizeId, [...all.slice(0, at + 1), copy, ...all.slice(at + 1)]);
  return movePlacement(next, sizeId, newId, { right: copy.right + 2, bottom: copy.bottom + 2 });
}

/** Up (1) or down (-1) by one, among the blocks lying on each other. */
export function stackPlacement(design: Design, sizeId: string, id: string, step: 1 | -1): Design {
  const all = [...placementsOf(design, sizeId)];
  const at = all.findIndex((p) => p.id === id);
  const to = at + step;
  if (to < 0 || to >= all.length) return design;
  [all[at], all[to]] = [all[to], all[at]];
  return withPlacements(design, sizeId, all);
}

export const removePlacement = (design: Design, sizeId: string, id: string): Design =>
  withPlacements(design, sizeId, placementsOf(design, sizeId).filter((p) => p.id !== id));

function freeName(design: Design, base: string, from: number): string {
  let number = from;
  while (design.blocks.some((b) => b.name === `${base} ${number}`)) number++;
  return `${base} ${number}`;
}

/** Gives one placement its own copy of the block, so that it no longer changes with the others. */
export function detachPlacement(design: Design, sizeId: string, id: string, ids: { block: string; version: string }): Design {
  const { versionId } = placementsOf(design, sizeId).find((p) => p.id === id)!;
  const { block, version } = findVersion(design.blocks, versionId)!;
  const own: Block = { ...block, id: ids.block, name: freeName(design, block.name.replace(/ \d+$/, ''), 2), versions: [{ ...version, id: ids.version }] };
  return updatePlacement(copyParts({ ...design, blocks: [...design.blocks, own] }, version.id, ids.version), sizeId, id, (p) => ({ ...p, versionId: ids.version }));
}

export function deleteBlock(design: Design, blockId: string): Design {
  const gone = new Set(design.blocks.find((b) => b.id === blockId)!.versions.map((v) => v.id));
  const blocks = design.blocks.filter((b) => b.id !== blockId);
  return {
    ...dropParts(design, [...gone]),
    blocks,
    pictures: Object.fromEntries(Object.entries(design.pictures).filter(([id]) => blocks.some((b) => b.pictureId === id))),
    placements: Object.fromEntries(Object.entries(design.placements).map(([size, all]) => [size, all.filter((p) => !gone.has(p.versionId))])),
  };
}

/** Takes one size of a block out of the list and off the fabric. A block keeps at least one. */
export function deleteVersion(design: Design, versionId: string): Design {
  const { block } = findVersion(design.blocks, versionId)!;
  if (block.versions.length === 1) throw new Error('Cannot delete the last version');
  return {
    ...dropParts(design, [versionId]),
    blocks: design.blocks.map((b) => (b === block ? { ...b, versions: b.versions.filter((v) => v.id !== versionId) } : b)),
    placements: Object.fromEntries(Object.entries(design.placements).map(([size, all]) => [size, all.filter((p) => p.versionId !== versionId)])),
  };
}

/** On all sizes together. */
export const timesPlaced = (design: Design, versionId: string): number =>
  design.sizes.reduce((sum, { id }) => sum + placementsOf(design, id).filter((p) => p.versionId === versionId).length, 0);

export function sticksOut(design: Design, sizeId: string): boolean {
  const fabric = surfaceSize(design, sizeId);
  return placementsOf(design, sizeId).some((p) => {
    const { col, row } = topLeft(p, versionById(design, p.versionId), fabric);
    return p.right < 0 || p.bottom < 0 || col < 0 || row < 0;
  });
}

const EVERYTHING: Record<Layer, boolean> = { color: true, stitch: true, shape: true };

/** Makes a block of what is seen in an area; null when there is nothing but background. Stitches count when all of them is inside. */
export function saveArea(
  design: Design, sizeId: string, a: CellPosition, b: CellPosition, ids: { block: string; version: string }, wanted = EVERYTHING,
): Design | null {
  const { grid, stitches } = buildChart(design, sizeId);
  const [left, top] = [Math.min(a.col, b.col), Math.min(a.row, b.row)];
  const cols = Math.abs(a.col - b.col) + 1;
  const rows = Math.abs(a.row - b.row) + 1;
  const cells = Uint8Array.from({ length: cols * rows }, (_, i) => {
    const cell = grid.cells[(top + Math.floor(i / cols)) * grid.cols + left + (i % cols)];
    return !wanted.color || cell === NO_STITCH || cell === design.backgroundIndex ? TRANSPARENT : cell;
  });
  const drawn: SizeLayer<string>['marks'] = {};
  const missing: SizeLayer<1>['marks'] = {};
  for (const s of wanted.stitch ? stitches : []) {
    const [col, row] = [s.col - left, s.row - top];
    if (col >= 0 && col + (stitchById(s.id)?.width ?? 1) <= cols && row >= 0 && row < rows) (drawn[row] ??= {})[col] = s.id;
  }
  for (let i = 0; wanted.shape && i < cols * rows; i++) {
    const [col, row] = [i % cols, Math.floor(i / cols)];
    if (grid.cells[(top + row) * grid.cols + left + col] === NO_STITCH) (missing[row] ??= {})[col] = 1;
  }
  const [hasStitches, hasShape] = [drawn, missing].map((marks) => Object.keys(marks).length > 0);
  if (!hasStitches && !hasShape && cells.every((cell) => cell === TRANSPARENT)) return null;
  const block: Block = {
    id: ids.block, name: freeName(design, '圖塊', design.blocks.length + 1), pictureId: null,
    versions: [{ id: ids.version, sizeId: null, cols, rows, runs: encodeRuns(cells, cols), edited: false }],
  };
  return {
    ...design,
    blocks: [...design.blocks, block],
    stitches: hasStitches ? { ...design.stitches, [ids.version]: { cols, rows, marks: drawn } } : design.stitches,
    shapes: hasShape ? { ...design.shapes, [ids.version]: { cols, rows, marks: missing } } : design.shapes,
  };
}

/** Names of the other sizes that already have blocks. */
export const sizesWithBlocks = (design: Design, exceptId: string): string[] =>
  design.sizes.filter(({ id }) => id !== exceptId && placementsOf(design, id).length > 0).map(({ name }) => name);

/** Replaces the blocks of all other sizes by those of one size, in proportion to the fabric. */
export function copyLayout(design: Design, fromId: string, newId: () => string): Design {
  const from = surfaceSize(design, fromId);
  const placements = { ...design.placements };
  for (const { id: toId } of design.sizes) {
    if (toId === fromId) continue;
    const to = surfaceSize(design, toId);
    placements[toId] = placementsOf(design, fromId).map((p) => {
      const { block, version } = findVersion(design.blocks, p.versionId)!;
      // A size somebody chose has no counterpart; it stays as it is.
      const other = version.sizeId === null ? version : block.versions.find((v) => v.sizeId === toId) ?? version;
      const old = shownSize(p, version);
      const next: Placement = { ...p, id: newId(), versionId: other.id };
      if (p.turned && other !== version) next.turned = sidewaysSize(other, design.gauge);
      const now = shownSize(next, other);
      // `|| 0` turns -0 into 0
      next.right = Math.round(((p.right + old.cols / 2) / from.cols) * to.cols - now.cols / 2) || 0;
      next.bottom = Math.round(((p.bottom + old.rows / 2) / from.rows) * to.rows - now.rows / 2) || 0;
      return next;
    });
  }
  return { ...design, placements };
}
