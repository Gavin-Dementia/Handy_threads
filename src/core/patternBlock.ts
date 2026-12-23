import { encodeRuns } from './blocks';
import { blankStitch } from './craft';
import { NO_STITCH, TRANSPARENT } from './grid';
import { placeVersion, updatePlacement } from './placing';
import type { Pattern } from './readPattern';
import type { Design, SizeLayer, Version } from './types';

/** Puts a pattern on the fabric as a block, on the rows it was written for; null when it only has plain stitches. */
export function placePattern(
  design: Design, sizeId: string, { grid, stitches, firstRow }: Pattern, name: string, ids: { block: string; version: string; placement: string },
): Design | null {
  const { cols, rows, cells } = grid;
  const drawn: SizeLayer<string>['marks'] = {};
  const missing: SizeLayer<1>['marks'] = {};
  for (const s of stitches) if (s.id !== blankStitch(design)) (drawn[s.row] ??= {})[s.col] = s.id;
  cells.forEach((cell, i) => { if (cell === NO_STITCH) (missing[Math.floor(i / cols)] ??= {})[i % cols] = 1; });
  const [hasStitches, hasShape] = [drawn, missing].map((marks) => Object.keys(marks).length > 0);
  if (!hasStitches && !hasShape && cells.every((cell) => cell === TRANSPARENT)) return null;
  const version: Version = {
    id: ids.version, sizeId: null, cols, rows, edited: false, runs: encodeRuns(cells.map((cell) => (cell === NO_STITCH ? TRANSPARENT : cell)), cols),
  };
  const next: Design = {
    ...design,
    blocks: [...design.blocks, { id: ids.block, name, pictureId: null, versions: [version] }],
    stitches: hasStitches ? { ...design.stitches, [version.id]: { cols, rows, marks: drawn } } : design.stitches,
    shapes: hasShape ? { ...design.shapes, [version.id]: { cols, rows, marks: missing } } : design.shapes,
  };
  return updatePlacement(placeVersion(next, sizeId, version.id, ids.placement), sizeId, ids.placement, (p) => ({ ...p, bottom: firstRow - 1 }));
}
