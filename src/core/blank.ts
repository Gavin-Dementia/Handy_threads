import { gridSize } from './gauge';
import type { Design, Gauge, Size, SizeLayer } from './types';

/** Charts without a picture are defined by their stitch counts; centimetres follow from the gauge. */
const withCounts = (size: Size, cols: number, rows: number, gauge: Gauge): Size => ({
  ...size, widthCm: (cols * 10) / gauge.stitchesPer10cm, heightCm: (rows * 10) / gauge.rowsPer10cm,
});

type Marks<T> = Record<string, Record<string, T>>;

/** Moves marks right and down; those left of or above the chart, before or after, are dropped. */
function shift<T>(marks: Marks<T>, right: number, down: number): Marks<T> {
  const moved: Marks<T> = {};
  for (const [r, row] of Object.entries(marks)) {
    if (Number(r) < 0 || Number(r) + down < 0) continue;
    const kept = Object.entries(row).flatMap(([c, mark]) => (Number(c) < 0 || Number(c) + right < 0 ? [] : [[Number(c) + right, mark] as const]));
    if (kept.length > 0) moved[Number(r) + down] = Object.fromEntries(kept);
  }
  return moved;
}

/** Knitting starts at the bottom right, so rows are added on top and stitches on the left. */
export function resizeBlank(design: Design, sizeId: string, cols: number, rows: number): Design {
  const size = design.sizes.find((s) => s.id === sizeId);
  if (!size) throw new Error(`Unknown size: ${sizeId}`);
  const old = gridSize(size, design.gauge);
  const right = cols - old.cols;
  const down = rows - old.rows;
  const move = <T>(layers: Record<string, SizeLayer<T>>) => {
    const layer = layers[sizeId];
    return layer ? { ...layers, [sizeId]: { cols, rows, marks: shift(layer.marks, right, down) } } : layers;
  };
  const edits = design.edits[sizeId];
  return {
    ...design,
    sizes: design.sizes.map((s) => (s === size ? withCounts(s, cols, rows, design.gauge) : s)),
    edits: edits
      ? { ...design.edits, [sizeId]: { motifCols: cols, motifRows: rows, rows: shift(edits.rows, right, down) } }
      : design.edits,
    shapes: move(design.shapes),
    stitches: move(design.stitches),
    highlights: move(design.highlights),
  };
}

/** Another gauge changes the centimetres, never the stitch counts. */
export function setBlankGauge(design: Design, gauge: Gauge): Design {
  return {
    ...design,
    gauge,
    sizes: design.sizes.map((size) => {
      const { cols, rows } = gridSize(size, design.gauge);
      return withCounts(size, cols, rows, gauge);
    }),
  };
}

/** Whether resizing dropped something the user drew. Highlights are only a reading aid. */
export function cutsDrawing(before: Design, after: Design): boolean {
  return before.sizes.some((size) => {
    const next = after.sizes.find((s) => s.id === size.id);
    if (!next) return false;
    const old = gridSize(size, before.gauge);
    const now = gridSize(next, after.gauge);
    if (now.rows >= old.rows && now.cols >= old.cols) return false;
    const isCut = <T>(marks: Marks<T> = {}, counts: (mark: T) => boolean = () => true) =>
      Object.entries(marks).some(([r, row]) => Object.entries(row).some(([c, mark]) =>
        Number(r) >= 0 && Number(c) >= 0 && (Number(r) < old.rows - now.rows || Number(c) < old.cols - now.cols) && counts(mark)));
    return isCut(before.edits[size.id]?.rows, (yarn) => yarn !== before.backgroundIndex)
      || isCut(before.shapes[size.id]?.marks)
      || isCut(before.stitches[size.id]?.marks);
  });
}
