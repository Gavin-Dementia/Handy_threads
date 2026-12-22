import type { Chart } from '../core/chart';
import type { Design, Gauge } from '../core/types';
import { cellSize, drawChart, MARGIN } from './drawChart';

const MAX_SIDE = 8000;
/** iOS refuses canvases above about 16.7 million pixels. */
const MAX_AREA = 16_000_000;
const PREFERRED_STITCH = 24;

/** Stitch width in pixels: comfortable to read, but never past what phones can decode. */
export function pngZoom({ cols, rows }: { cols: number; rows: number }, gauge: Gauge): number {
  const tallest = cellSize(gauge, 1).height * rows;
  const bySide = (MAX_SIDE - MARGIN) / Math.max(cols, tallest);
  // Solves (cols·z + m)(tallest·z + m) = MAX_AREA
  const a = cols * tallest;
  const b = MARGIN * (cols + tallest);
  const byArea = (-b + Math.sqrt(b * b - 4 * a * (MARGIN * MARGIN - MAX_AREA))) / (2 * a);
  return Math.min(PREFERRED_STITCH, Math.floor(Math.min(bySide, byArea) * 100) / 100);
}

export function chartToPng({ grid, stitches, highlight }: Chart, design: Design, symbols: boolean, view: 'grid' | 'symbol' = 'grid'): Promise<Blob> {
  const zoom = pngZoom(grid, design.gauge);
  const cell = cellSize(design.gauge, zoom);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(grid.cols * cell.width) + MARGIN;
  canvas.height = Math.round(grid.rows * cell.height) + MARGIN;
  drawChart(canvas.getContext('2d')!, grid, design, { zoom, view, symbols, stitches, highlight });
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('PNG export failed'))), 'image/png');
  });
}
