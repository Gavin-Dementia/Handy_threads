import { findVersion, sourceMaps, topLeft } from './blocks';
import type { PlacedStitch } from './chart';
import { stitchById } from './stitches';
import type { Design, SizeLayer } from './types';

// The stitches and the shape of a block are layers like those of the fabric, kept under the id of its version.

type LayerName = 'stitches' | 'shapes';

const layerOf = <T>(layer: SizeLayer<T> | undefined, { cols, rows }: { cols: number; rows: number }) =>
  (layer && layer.cols === cols && layer.rows === rows && Object.keys(layer.marks).length > 0 ? layer : null);

/** Whether a version of a block brings stitches or a shape along. */
export function hasPart(design: Design, versionId: string, part: LayerName): boolean {
  const version = findVersion(design.blocks, versionId)?.version;
  return !!version && layerOf<unknown>(design[part][versionId], version) !== null;
}

/** Whether a cell of a version, counted from its top left corner, has a stitch symbol or no stitch at all. */
export function isMarked(design: Design, versionId: string, cell: number): boolean {
  const version = findVersion(design.blocks, versionId)?.version;
  if (!version) return false;
  const [col, row] = [cell % version.cols, Math.floor(cell / version.cols)];
  if (layerOf(design.shapes[versionId], version)?.marks[row]?.[col]) return true;
  const stitches = layerOf(design.stitches[versionId], version)?.marks[row] ?? {};
  return Object.entries(stitches).some(([c, id]) => Number(c) <= col && col < Number(c) + (stitchById(id)?.width ?? 1));
}

export interface BlockMarks {
  /** From the lowest block to the topmost; they may overlap. */
  stitches: PlacedStitch[];
  /** 1 where a block has no stitch; null when none does. */
  holes: Uint8Array | null;
}

/** What the blocks on one size bring along besides colours, in cells of the fabric. */
export function blockMarks(design: Design, sizeId: string, cols: number, rows: number): BlockMarks {
  const found: BlockMarks = { stitches: [], holes: null };
  for (const placement of design.placements[sizeId] ?? []) {
    const version = findVersion(design.blocks, placement.versionId)?.version;
    if (!version) continue;
    const at = topLeft(placement, version, { cols, rows });
    const shape = layerOf(design.shapes[version.id], version);
    if (shape) {
      found.holes ??= new Uint8Array(cols * rows);
      const { byCol, byRow } = sourceMaps(placement, version);
      for (let r = Math.max(0, -at.row); r < Math.min(byRow.length, rows - at.row); r++) {
        for (let c = Math.max(0, -at.col); c < Math.min(byCol.length, cols - at.col); c++) {
          const source = byCol[c] + byRow[r];
          if (shape.marks[Math.floor(source / version.cols)]?.[source % version.cols]) found.holes[(at.row + r) * cols + at.col + c] = 1;
        }
      }
    }
    const stitches = layerOf(design.stitches[version.id], version);
    // Upside down or lying on their side, stitches would be knitted differently.
    if (!stitches || placement.turns !== 0) continue;
    for (const [r, marks] of Object.entries(stitches.marks)) {
      for (const [c, id] of Object.entries(marks)) {
        const stitch = stitchById(id);
        const width = stitch?.width ?? 1;
        const row = at.row + Number(r);
        const col = at.col + (placement.mirrored ? version.cols - Number(c) - width : Number(c));
        if (row < 0 || row >= rows || col < 0 || col + width > cols) continue;
        found.stitches.push({ col, row, id: (placement.mirrored && stitch?.mirror) || id });
      }
    }
  }
  return found;
}

const withoutIds = <T>(layers: Record<string, T>, ids: Set<string>) =>
  (Object.keys(layers).some((id) => ids.has(id)) ? Object.fromEntries(Object.entries(layers).filter(([id]) => !ids.has(id))) : layers);

/** Forgets the stitches and shapes of versions that are gone or were made anew. */
export function dropParts(design: Design, versionIds: string[]): Design {
  const ids = new Set(versionIds);
  const [stitches, shapes] = [withoutIds(design.stitches, ids), withoutIds(design.shapes, ids)];
  return stitches === design.stitches && shapes === design.shapes ? design : { ...design, stitches, shapes };
}

/** Gives a copy of a version the same stitches and shape. */
export function copyParts(design: Design, fromId: string, toId: string): Design {
  const copy = <T>(layers: Record<string, T>) => (layers[fromId] ? { ...layers, [toId]: layers[fromId] } : layers);
  return { ...design, stitches: copy(design.stitches), shapes: copy(design.shapes) };
}
