import { blockMarks } from './blockParts';
import { findVersion, setVersionCells, stackBlocks, versionGrid } from './blocks';
import { nearestLab, srgbToOklab } from './color';
import { gridSize } from './gauge';
import { NO_STITCH, TRANSPARENT } from './grid';
import { stitchById } from './stitches';
import type { Design, Grid, SizeLayer, Version } from './types';

export interface CellPosition {
  col: number;
  row: number;
}

export interface PlacedStitch extends CellPosition {
  id: string;
}

export interface Chart {
  grid: Grid;
  /** Ordered by row, then column. */
  stitches: PlacedStitch[];
  /** 1 for every cell the user wants outlined; null when there are none. */
  highlight: Uint8Array | null;
}

// A chart is either one size of the fabric or one version of a block; both are asked for by id.

const versionOf = (design: Design, id: string) => findVersion(design.blocks, id)?.version;

export function surfaceSize(design: Design, id: string): { cols: number; rows: number } {
  const size = design.sizes.find((s) => s.id === id);
  if (size) return gridSize(size, design.gauge);
  const version = versionOf(design, id);
  if (!version) throw new Error(`Unknown chart: ${id}`);
  return version;
}

const blocksOn = (design: Design, sizeId: string, cols: number, rows: number) =>
  stackBlocks(design.blocks, design.placements[sizeId] ?? NOTHING, cols, rows);
/** One and the same array, because finished stacks are remembered by it. */
const NOTHING: [] = [];

/** Leaves out every stitch that a later one lies on. */
function topStitches(stitches: PlacedStitch[], cols: number): PlacedStitch[] {
  const taken = new Set<number>();
  return stitches.toReversed().filter(({ col, row, id }) => {
    const cells = Array.from({ length: stitchById(id)?.width ?? 1 }, (_, i) => row * cols + col + i);
    if (cells.some((c) => taken.has(c))) return false;
    for (const c of cells) taken.add(c);
    return true;
  }).sort((a, b) => a.row - b.row || a.col - b.col);
}

/** A size: background, blocks, painted cells, fabric shape, stitch symbols. A version: its cells, shape and stitches. */
export function buildChart(design: Design, id: string): Chart {
  const version = versionOf(design, id);
  const { cols, rows } = surfaceSize(design, id);
  const cells = version ? versionGrid(version).cells.slice()
    : blocksOn(design, id, cols, rows).map((c) => (c === TRANSPARENT ? design.backgroundIndex : c));
  const fromBlocks = version ? null : blockMarks(design, id, cols, rows);
  const current = <T>(layer: SizeLayer<T> | undefined) => (layer && layer.cols === cols && layer.rows === rows ? layer.marks : {});
  for (const [r, row] of Object.entries(current(design.paint[id]))) {
    for (const c in row) cells[Number(r) * cols + Number(c)] = row[c];
  }
  const shape = current(design.shapes[id]);
  fromBlocks?.holes?.forEach((hole, i) => {
    if (hole && shape[Math.floor(i / cols)]?.[i % cols] !== 0) cells[i] = NO_STITCH;
  });
  for (const [r, row] of Object.entries(shape)) {
    for (const c in row) if (row[c] === 1) cells[Number(r) * cols + Number(c)] = NO_STITCH;
  }
  const own: PlacedStitch[] = [];
  for (const [r, marks] of Object.entries(current(design.stitches[id]))) {
    for (const [c, stitch] of Object.entries(marks)) own.push({ col: Number(c), row: Number(r), id: stitch });
  }
  const stitches = (fromBlocks && fromBlocks.stitches.length > 0 ? topStitches([...fromBlocks.stitches, ...own], cols) : own).filter((s) => {
    const start = s.row * cols + s.col;
    return !cells.subarray(start, start + (stitchById(s.id)?.width ?? 1)).includes(NO_STITCH);
  });
  let highlight: Uint8Array | null = null;
  const lit = Object.entries(current(design.highlights[id]));
  if (lit.length > 0) {
    highlight = new Uint8Array(cols * rows);
    for (const [r, row] of lit) for (const c in row) highlight[Number(r) * cols + Number(c)] = 1;
  }
  return { grid: { cols, rows, cells }, stitches, highlight };
}

const withVersion = (design: Design, version: Version): Design => ({
  ...design,
  blocks: design.blocks.map((block) => (block.versions.some((v) => v.id === version.id)
    ? { ...block, versions: block.versions.map((v) => (v.id === version.id ? version : v)) }
    : block)),
});

/** Gives cells another yarn. TRANSPARENT takes away what was painted, or makes a hole in a block. */
export function setCells(design: Design, id: string, cells: CellPosition[], value: number): Design {
  const version = versionOf(design, id);
  if (version) return withVersion(design, setVersionCells(version, cells, value));
  const { cols, rows } = surfaceSize(design, id);
  const old = design.paint[id];
  const oldMarks = old && old.cols === cols && old.rows === rows ? old.marks : {};
  if (value === TRANSPARENT && !cells.some(({ col, row }) => oldMarks[row]?.[col] !== undefined)) return design;
  const below = value === design.backgroundIndex ? blocksOn(design, id, cols, rows) : null;
  const changed: SizeLayer<number>['marks'] = {};
  for (const { col, row } of cells) {
    if (col < 0 || col >= cols || row < 0 || row >= rows) continue;
    changed[row] ??= { ...oldMarks[row] };
    // Bare fabric has the background colour by itself, so a new background leaves no patches.
    if (value === TRANSPARENT || below?.[row * cols + col] === TRANSPARENT) delete changed[row][col];
    else changed[row][col] = value;
  }
  const marks = { ...oldMarks, ...changed };
  for (const r in changed) if (Object.keys(changed[r]).length === 0) delete marks[r];
  return { ...design, paint: { ...design.paint, [id]: { cols, rows, marks } } };
}

export function floodCells(grid: Grid, col: number, row: number): CellPosition[] {
  const { cols, rows, cells } = grid;
  const target = cells[row * cols + col];
  const seen = new Uint8Array(cells.length);
  const stack = [{ col, row }];
  const found: CellPosition[] = [];
  while (stack.length > 0) {
    const p = stack.pop()!;
    if (p.col < 0 || p.col >= cols || p.row < 0 || p.row >= rows) continue;
    const i = p.row * cols + p.col;
    if (seen[i] || cells[i] !== target) continue;
    seen[i] = 1;
    found.push(p);
    stack.push(
      { col: p.col - 1, row: p.row }, { col: p.col + 1, row: p.row },
      { col: p.col, row: p.row - 1 }, { col: p.col, row: p.row + 1 },
    );
  }
  return found;
}

/** Takes a yarn out of the list. `inBlock` and `inPaint` say what each yarn becomes, as an index in the new list. */
function replaceYarn(design: Design, index: number, backgroundIndex: number, inBlock: (yarn: number) => number, inPaint: (yarn: number) => number): Design {
  return {
    ...design,
    yarns: design.yarns.filter((_, i) => i !== index),
    backgroundIndex,
    blocks: design.blocks.map((block) => ({
      ...block,
      versions: block.versions.map((v) => ({ ...v, runs: v.runs.map((row) => row.map((n, i) => (i % 2 === 1 && n >= 0 ? inBlock(n) : n))) })),
    })),
    paint: Object.fromEntries(Object.entries(design.paint).map(([id, layer]) => {
      const size = design.sizes.find((s) => s.id === id);
      const below = size && blocksOn(design, id, layer.cols, layer.rows);
      const isBare = (r: string, c: string) => below?.[Number(r) * layer.cols + Number(c)] === TRANSPARENT;
      return [id, {
        ...layer,
        marks: Object.fromEntries(Object.entries(layer.marks).map(([r, row]) => [
          r, Object.fromEntries(Object.entries(row).flatMap(([c, yarn]) => {
            const next = inPaint(yarn);
            return next === backgroundIndex && isBare(r, c) ? [] : [[c, next]];
          })),
        ])),
      }];
    })),
  };
}

export function removeYarn(design: Design, index: number): Design {
  if (design.yarns.length <= 1) throw new Error('Cannot remove the last yarn');
  if (index === design.backgroundIndex) throw new Error('Cannot remove the background yarn');
  const shift = (i: number) => (i > index ? i - 1 : i);
  const backgroundIndex = shift(design.backgroundIndex);
  // In a picture the closest colour takes over; what was painted by hand becomes plain background.
  const rest = design.yarns.filter((_, i) => i !== index);
  const closest = nearestLab(srgbToOklab(design.yarns[index].color), rest.map((y) => srgbToOklab(y.color)));
  return replaceYarn(design, index, backgroundIndex,
    (i) => (i !== index ? shift(i) : closest === backgroundIndex ? -1 : closest),
    (i) => (i === index ? backgroundIndex : shift(i)));
}

/** Knits every stitch of one yarn with another one, on all sizes and in all blocks, and takes the first one out of the list. */
export function mergeYarn(design: Design, from: number, into: number): Design {
  if (from === into) return design;
  const next = (i: number) => {
    const kept = i === from ? into : i;
    return kept > from ? kept - 1 : kept;
  };
  const [old, other] = [design.yarns[from].id, design.yarns[into].id];
  const merged = replaceYarn(design, from, next(design.backgroundIndex), next, next);
  return {
    ...merged,
    blocks: merged.blocks.map((b) => (b.colors ? { ...b, colors: b.colors.map((c) => (c.yarnId === old ? { ...c, yarnId: other } : c)) } : b)),
  };
}
