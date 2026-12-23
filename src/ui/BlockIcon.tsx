import { useEffect, useRef } from 'react';
import { buildChart } from '../core/chart';
import { NO_STITCH, TRANSPARENT } from '../core/grid';
import { stitchById } from '../core/stitches';
import type { Design, Version } from '../core/types';

const SIDE = 40;
/** Stitches without a colour of their own. */
const STITCHED = [171, 171, 171, 255];

/** A small picture of a block, in the proportions it will be knitted in. */
export function BlockIcon({ version, design }: { version: Version; design: Design }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const { cols, rows } = version;
  const { gauge, yarns, stitches, shapes } = design;
  useEffect(() => {
    const ctx = canvas.current!.getContext('2d');
    if (!ctx) return;
    const pixels = ctx.createImageData(cols, rows);
    const chart = buildChart(design, version.id);
    chart.grid.cells.forEach((cell, i) => {
      if (cell !== TRANSPARENT && cell !== NO_STITCH) pixels.data.set([...yarns[cell].color, 255], i * 4);
    });
    // A block may consist of nothing but stitches.
    for (const s of chart.stitches) {
      for (let i = 0; i < (stitchById(s.id)?.width ?? 1); i++) {
        const at = (s.row * cols + s.col + i) * 4;
        if (pixels.data[at + 3] === 0) pixels.data.set(STITCHED, at);
      }
    }
    ctx.putImageData(pixels, 0, 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only what belongs to this block
  }, [version, yarns, stitches[version.id], shapes[version.id]]);
  const [width, height] = [cols / gauge.stitchesPer10cm, rows / gauge.rowsPer10cm];
  const k = SIDE / Math.max(width, height);
  return <canvas ref={canvas} className="block-icon" width={cols} height={rows} style={{ width: Math.max(2, width * k), height: Math.max(2, height * k) }} aria-hidden="true" />;
}
