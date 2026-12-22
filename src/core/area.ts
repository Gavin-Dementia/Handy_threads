import { setCells, type CellPosition, type Chart } from './chart';
import { NO_STITCH, TRANSPARENT } from './grid';
import { applyInk } from './layers';
import { stitchById } from './stitches';
import type { Design } from './types';

/** What a chart consists of. Each can be selected, copied, moved and flipped without touching the others. */
export type Layer = 'color' | 'stitch' | 'shape';
export type Direction = 'horizontal' | 'vertical';
type ChartParts = Pick<Chart, 'grid' | 'stitches'>;
/** A yarn index, a stitch id, or 1 for a missing stitch. */
type Mark = number | string;
interface Item extends CellPosition { mark: Mark }
/** A copied area; positions count from its top left corner. */
export interface Clip { layer: Layer; cols: number; rows: number; items: Item[] }

/** Everything copying, moving and flipping need to know about one kind of content. */
interface Content {
  /** All of it that can be seen on the chart. */
  read(chart: ChartParts): Item[];
  write(design: Design, sizeId: string, cells: CellPosition[], mark: Mark): Design;
  remove(design: Design, sizeId: string, cells: CellPosition[]): Design;
  /** Columns covered by one mark. */
  width(mark: Mark): number;
  mirror(mark: Mark): Mark;
  flipsVertically: boolean;
}

const cellsWhere = ({ grid }: ChartParts, wanted: (cell: number) => boolean, markOf: (cell: number) => Mark) => {
  const items: Item[] = [];
  grid.cells.forEach((cell, i) => {
    if (wanted(cell)) items.push({ col: i % grid.cols, row: Math.floor(i / grid.cols), mark: markOf(cell) });
  });
  return items;
};
const same = (mark: Mark) => mark;

const CONTENTS: Record<Layer, Content> = {
  color: {
    read: (chart) => cellsWhere(chart, (cell) => cell !== NO_STITCH && cell !== TRANSPARENT, (cell) => cell),
    write: (design, sizeId, cells, mark) => setCells(design, sizeId, cells, mark as number),
    remove: (design, sizeId, cells) => setCells(design, sizeId, cells, design.sizes.some((s) => s.id === sizeId) ? design.backgroundIndex : TRANSPARENT),
    width: () => 1,
    mirror: same,
    flipsVertically: true,
  },
  stitch: {
    read: ({ stitches }) => stitches.map(({ col, row, id }) => ({ col, row, mark: id })),
    write: (design, sizeId, cells, mark) => applyInk(design, sizeId, cells, { kind: 'stitch', id: mark as string }),
    remove: (design, sizeId, cells) => applyInk(design, sizeId, cells, { kind: 'clearStitch' }),
    width: (mark) => stitchById(mark as string)?.width ?? 1,
    mirror: (mark) => stitchById(mark as string)?.mirror ?? mark,
    // Decreases and cables have no counterpart that is knitted upside down.
    flipsVertically: false,
  },
  shape: {
    read: (chart) => cellsWhere(chart, (cell) => cell === NO_STITCH, () => 1),
    write: (design, sizeId, cells) => applyInk(design, sizeId, cells, { kind: 'none' }),
    remove: (design, sizeId, cells) => applyInk(design, sizeId, cells, { kind: 'restore' }),
    width: () => 1,
    mirror: same,
    flipsVertically: true,
  },
};

export const canFlip = (layer: Layer, direction: Direction) => direction === 'horizontal' || CONTENTS[layer].flipsVertically;

/** Takes what lies completely inside the area; a cable sticking out is left alone. */
export function copyArea(layer: Layer, chart: ChartParts, a: CellPosition, b: CellPosition): Clip {
  const { read, width } = CONTENTS[layer];
  const left = Math.min(a.col, b.col);
  const top = Math.min(a.row, b.row);
  const cols = Math.abs(a.col - b.col) + 1;
  const rows = Math.abs(a.row - b.row) + 1;
  const items = read(chart)
    .map(({ col, row, mark }) => ({ col: col - left, row: row - top, mark }))
    .filter(({ col, row, mark }) => col >= 0 && col + width(mark) <= cols && row >= 0 && row < rows);
  return { layer, cols, rows, items };
}

export function flipClip(clip: Clip, direction: Direction): Clip {
  const { width, mirror } = CONTENTS[clip.layer];
  return {
    ...clip,
    items: clip.items.map(({ col, row, mark }) => (direction === 'horizontal'
      ? { col: clip.cols - col - width(mark), row, mark: mirror(mark) }
      : { col, row: clip.rows - 1 - row, mark })),
  };
}

const placed = ({ col, row }: CellPosition, at: CellPosition) => ({ col: at.col + col, row: at.row + row });

/** Puts a copied area down with its top left corner at `at`. */
export function pasteClip(design: Design, sizeId: string, clip: Clip, at: CellPosition): Design {
  const byMark = new Map<Mark, CellPosition[]>();
  for (const item of clip.items) {
    if (!byMark.has(item.mark)) byMark.set(item.mark, []);
    byMark.get(item.mark)!.push(placed(item, at));
  }
  let next = design;
  for (const [mark, cells] of byMark) next = CONTENTS[clip.layer].write(next, sizeId, cells, mark);
  return next;
}

/** Clears exactly what was copied from there, and nothing else. */
export const eraseClip = (design: Design, sizeId: string, clip: Clip, at: CellPosition): Design =>
  CONTENTS[clip.layer].remove(design, sizeId, clip.items.map((item) => placed(item, at)));

/** Flips an area in place, or returns null when that would overwrite something sticking out of the area. */
export function flipArea(
  layer: Layer, design: Design, sizeId: string, chart: ChartParts, a: CellPosition, b: CellPosition, direction: Direction,
): Design | null {
  const { read, width } = CONTENTS[layer];
  const at = { col: Math.min(a.col, b.col), row: Math.min(a.row, b.row) };
  const clip = copyArea(layer, chart, a, b);
  const flipped = flipClip(clip, direction);
  const right = at.col + clip.cols;
  // Only something wider than one stitch can stick out.
  const stickingOut = read(chart).filter(({ col, row, mark }) =>
    row >= at.row && row < at.row + clip.rows
    && col < right && col + width(mark) > at.col && (col < at.col || col + width(mark) > right));
  const covered = (item: Item) => stickingOut.some((other) =>
    other.row === item.row && other.col < item.col + width(item.mark) && other.col + width(other.mark) > item.col);
  if (stickingOut.length > 0 && flipped.items.some((item) => covered({ ...placed(item, at), mark: item.mark }))) return null;
  return pasteClip(eraseClip(design, sizeId, clip, at), sizeId, flipped, at);
}
