import { gridSize } from './gauge';
import type { Design, Gauge, Size, SizeLayer } from './types';

/** Charts without a picture are defined by their stitch counts; centimetres follow from the gauge. */
const withCounts = (size: Size, cols: number, rows: number, gauge: Gauge): Size => ({
  ...size, widthCm: (cols * 10) / gauge.stitchesPer10cm, heightCm: (rows * 10) / gauge.rowsPer10cm,
});

/** Knitting starts at the bottom right, so rows are added or cut on top and stitches on the left. */
function shift<T>(layer: SizeLayer<T>, cols: number, rows: number): SizeLayer<T> {
  const right = cols - layer.cols;
  const down = rows - layer.rows;
  const marks: SizeLayer<T>['marks'] = {};
  for (const [r, row] of Object.entries(layer.marks)) {
    if (Number(r) + down < 0) continue;
    const kept = Object.entries(row).flatMap(([c, mark]) => (Number(c) + right < 0 ? [] : [[Number(c) + right, mark] as const]));
    if (kept.length > 0) marks[Number(r) + down] = Object.fromEntries(kept);
  }
  return { cols, rows, marks };
}

/** Brings everything drawn in line with the current stitch counts. Blocks count from the bottom right anyway. */
export function fitLayers(design: Design): Design {
  const fit = <T>(layers: Record<string, SizeLayer<T>>) => {
    let fitted = layers;
    for (const size of design.sizes) {
      const layer = layers[size.id];
      if (!layer) continue;
      const { cols, rows } = gridSize(size, design.gauge);
      if (layer.cols !== cols || layer.rows !== rows) fitted = { ...fitted, [size.id]: shift(layer, cols, rows) };
    }
    return fitted;
  };
  const [paint, shapes, stitches, highlights] = [fit(design.paint), fit(design.shapes), fit(design.stitches), fit(design.highlights)];
  const same = paint === design.paint && shapes === design.shapes && stitches === design.stitches && highlights === design.highlights;
  return same ? design : { ...design, paint, shapes, stitches, highlights };
}

export function resizeBlank(design: Design, sizeId: string, cols: number, rows: number): Design {
  return fitLayers({ ...design, sizes: design.sizes.map((s) => (s.id === sizeId ? withCounts(s, cols, rows, design.gauge) : s)) });
}

/** On a chart that started blank, another gauge changes the centimetres; otherwise it changes the stitch counts. */
export function changeGauge(design: Design, gauge: Gauge): Design {
  if (design.source !== 'blank') return { ...design, gauge };
  return {
    ...design,
    gauge,
    sizes: design.sizes.map((size) => {
      const { cols, rows } = gridSize(size, design.gauge);
      return withCounts(size, cols, rows, gauge);
    }),
  };
}

/** Whether resizing drops something the user drew. Highlights are only a reading aid, blocks merely stick out. */
export function cutsDrawing(before: Design, after: Design): boolean {
  return after.sizes.some((size) => {
    const now = gridSize(size, after.gauge);
    const isCut = <T>(layer: SizeLayer<T> | undefined, counts: (mark: T) => boolean = () => true) => {
      if (!layer || (now.cols >= layer.cols && now.rows >= layer.rows)) return false;
      const [left, top] = [layer.cols - now.cols, layer.rows - now.rows];
      return Object.entries(layer.marks).some(([r, row]) => Object.entries(row).some(([c, mark]) =>
        (Number(r) < top || Number(c) < left) && counts(mark)));
    };
    return isCut(before.paint[size.id], (yarn) => yarn !== before.backgroundIndex)
      || isCut(before.shapes[size.id])
      || isCut(before.stitches[size.id]);
  });
}
