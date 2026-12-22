import type { Design, Gauge, Grid } from '../core/types';
import { cellSize, drawChart, MARGIN } from './drawChart';

const MAX_SIDE = 8000;
const PREFERRED_STITCH = 24;

/** Stitch width in pixels: comfortable to read, but never past what phones can decode. */
export function pngZoom({ cols, rows }: { cols: number; rows: number }, gauge: Gauge): number {
  const room = MAX_SIDE - MARGIN;
  const tallest = cellSize(gauge, 1).height * rows;
  return Math.min(PREFERRED_STITCH, Math.floor((room / Math.max(cols, tallest)) * 100) / 100);
}

export function chartToPng(grid: Grid, design: Design, symbols: boolean): Promise<Blob> {
  const zoom = pngZoom(grid, design.gauge);
  const cell = cellSize(design.gauge, zoom);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(grid.cols * cell.width) + MARGIN;
  canvas.height = Math.round(grid.rows * cell.height) + MARGIN;
  drawChart(canvas.getContext('2d')!, grid, design, { zoom, view: 'grid', symbols });
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('PNG export failed'))), 'image/png');
  });
}
