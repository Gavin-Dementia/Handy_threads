import type { CellPosition, PlacedStitch } from '../core/chart';
import { NO_STITCH } from '../core/grid';
import { symbolFor } from '../core/russian';
import { stitchById } from '../core/stitches';
import type { Design, Gauge, Grid, Rgb } from '../core/types';
import type { Float } from '../core/yarn';

/** Room for stitch and row numbers, at the right and bottom of the grid view. */
export const MARGIN = 28;

export interface CellSize { width: number; height: number }
export interface Viewport { x: number; y: number; width: number; height: number }
export interface DrawOptions {
  /** Stitch width in pixels. */
  zoom: number;
  view: 'grid' | 'actual';
  symbols: boolean;
  /** Counted from 1 at the bottom. */
  currentRow?: number;
  floats?: Float[];
  stitches?: PlacedStitch[];
  /** Two opposite corners. */
  selection?: [CellPosition, CellPosition];
  /** Visible part of the chart; everything when omitted. */
  viewport?: Viewport;
}

export function cellSize(gauge: Gauge, zoom: number): CellSize {
  return { width: zoom, height: (zoom * gauge.stitchesPer10cm) / gauge.rowsPer10cm };
}

export function cellAt(x: number, y: number, grid: Grid, cell: CellSize): { col: number; row: number } | null {
  const col = Math.floor(x / cell.width);
  const row = Math.floor(y / cell.height);
  return col >= 0 && col < grid.cols && row >= 0 && row < grid.rows ? { col, row } : null;
}

/** Marks places without a stitch. */
const MISSING = '#9aa0a6';
const css = (c: Rgb) => `rgb(${c.join()})`;
const isLight = ([r, g, b]: Rgb) => 0.299 * r + 0.587 * g + 0.114 * b > 140;
/** Smallest of 10, 20, 50, 100 whose labels do not collide. */
const labelStep = (cell: number, needed: number) => [10, 20, 50].find((n) => n * cell >= needed) ?? 100;

export function drawChart(ctx: CanvasRenderingContext2D, grid: Grid, design: Design, options: DrawOptions): void {
  const { view, symbols, currentRow, floats = [], stitches = [], selection, zoom } = options;
  const { cols, rows, cells } = grid;
  const { width: w, height: h } = cellSize(design.gauge, zoom);
  const margin = view === 'grid' ? MARGIN : 0;
  const vp = options.viewport ?? { x: 0, y: 0, width: cols * w + margin, height: rows * h + margin };
  // Whole pixels, so neighbouring stitches leave no seams.
  const X = (col: number) => Math.round(col * w - vp.x);
  const Y = (row: number) => Math.round(row * h - vp.y);
  const c0 = Math.max(0, Math.floor(vp.x / w));
  const c1 = Math.min(cols, Math.ceil((vp.x + vp.width) / w));
  const r0 = Math.max(0, Math.floor(vp.y / h));
  const r1 = Math.min(rows, Math.ceil((vp.y + vp.height) / h));
  const colors = design.yarns.map((y) => css(y.color));
  const inks = design.yarns.map((y) => (isLight(y.color) ? '#000' : '#fff'));

  ctx.clearRect(0, 0, vp.width, vp.height);
  for (let r = r0; r < r1; r++) {
    for (let c = c0; c < c1; ) {
      const yarn = cells[r * cols + c];
      let end = c + 1;
      while (end < c1 && cells[r * cols + end] === yarn) end++;
      if (yarn !== NO_STITCH) {
        ctx.fillStyle = colors[yarn];
        ctx.fillRect(X(c), Y(r), X(end) - X(c), Y(r + 1) - Y(r));
      } else if (view === 'grid') {
        ctx.fillStyle = MISSING;
        ctx.fillRect(X(c), Y(r), X(end) - X(c), Y(r + 1) - Y(r));
      }
      c = end;
    }
  }

  const covered = new Set<number>();
  if (view === 'grid' && h >= 5) {
    for (const s of stitches) {
      const width = stitchById(s.id)?.width ?? 1;
      for (let i = 0; i < width; i++) covered.add(s.row * cols + s.col + i);
    }
  }

  if (symbols && h >= 6) {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `${Math.floor(h * 0.75)}px sans-serif`;
    for (let r = r0; r < r1; r++) {
      for (let c = c0; c < c1; c++) {
        const yarn = cells[r * cols + c];
        if (yarn === NO_STITCH || covered.has(r * cols + c) || !design.yarns[yarn].symbol) continue;
        ctx.fillStyle = inks[yarn];
        ctx.fillText(design.yarns[yarn].symbol, (c + 0.5) * w - vp.x, (r + 0.5) * h - vp.y);
      }
    }
  }

  if (view === 'grid') {
    const lines = (every: number, style: string, lineWidth: number) => {
      ctx.strokeStyle = style;
      ctx.lineWidth = lineWidth;
      ctx.beginPath();
      // Counted from the bottom right, where knitting starts.
      for (let c = c0; c <= c1; c++) {
        if ((cols - c) % every === 0) { ctx.moveTo(X(c) + 0.5, Y(r0)); ctx.lineTo(X(c) + 0.5, Y(r1)); }
      }
      for (let r = r0; r <= r1; r++) {
        if ((rows - r) % every === 0) { ctx.moveTo(X(c0), Y(r) + 0.5); ctx.lineTo(X(c1), Y(r) + 0.5); }
      }
      ctx.stroke();
    };
    if (h >= 4) lines(1, 'rgba(110,110,110,.45)', 1);
    lines(10, 'rgba(60,60,60,.9)', 1.5);
  }

  if (covered.size > 0) {
    for (const s of stitches) {
      const stitch = stitchById(s.id);
      if (!stitch || s.row < r0 || s.row >= r1 || s.col >= c1 || s.col + stitch.width <= c0) continue;
      const ink = inks[cells[s.row * cols + s.col]];
      ctx.fillStyle = ink;
      ctx.strokeStyle = ink;
      ctx.lineWidth = Math.max(1, h * 0.09);
      // The outline is stretched to the stitch; the pen is not, so lines stay even.
      const place = new DOMMatrix([w / 100, 0, 0, h / 100, s.col * w - vp.x, s.row * h - vp.y]);
      for (const p of symbolFor(stitch, design.symbolSet).paths) {
        const path = new Path2D();
        path.addPath(new Path2D(p.d), place);
        if (p.fill) ctx.fill(path);
        if (p.stroke) ctx.stroke(path);
      }
    }
  }

  if (selection) {
    const [a, b] = selection;
    const x = X(Math.min(a.col, b.col));
    const y = Y(Math.min(a.row, b.row));
    const right = X(Math.max(a.col, b.col) + 1);
    const bottom = Y(Math.max(a.row, b.row) + 1);
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#000';
    ctx.strokeRect(x, y, right - x, bottom - y);
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#ffd400';
    ctx.strokeRect(x, y, right - x, bottom - y);
  }

  if (floats.length > 0) {
    ctx.strokeStyle = '#ff1744';
    ctx.lineWidth = Math.max(2, h * 0.25);
    ctx.beginPath();
    for (const f of floats) {
      if (f.row < r0 || f.row >= r1) continue;
      ctx.moveTo(X(f.startCol), (f.row + 0.5) * h - vp.y);
      ctx.lineTo(X(f.endCol + 1), (f.row + 0.5) * h - vp.y);
    }
    ctx.stroke();
  }

  if (currentRow !== undefined) {
    const r = rows - currentRow;
    ctx.fillStyle = 'rgba(0,0,0,.45)'; // rows already knitted
    ctx.fillRect(X(0), Y(r + 1), X(cols) - X(0), Y(rows) - Y(r + 1));
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#000';
    ctx.strokeRect(X(0), Y(r) - 2, X(cols) - X(0), Y(r + 1) - Y(r) + 4);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#ffd400';
    ctx.strokeRect(X(0), Y(r) - 2, X(cols) - X(0), Y(r + 1) - Y(r) + 4);
  }

  if (view === 'grid') {
    // Numbers stay at the edge of the visible part while scrolling.
    const right = Math.min(cols * w - vp.x, vp.width - margin);
    const bottom = Math.min(rows * h - vp.y, vp.height - margin);
    ctx.fillStyle = '#fff';
    ctx.fillRect(right + 1, 0, margin, bottom + margin);
    ctx.fillRect(0, bottom + 1, right + margin, margin);
    ctx.fillStyle = '#222';
    ctx.font = '12px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const everyCol = labelStep(w, 26);
    const everyRow = labelStep(h, 16);
    for (let n = everyCol; n <= cols; n += everyCol) {
      const x = (cols - n + 0.5) * w - vp.x;
      if (x >= 0 && x <= right) ctx.fillText(String(n), Math.max(x, 10), bottom + margin / 2);
    }
    for (let n = everyRow; n <= rows; n += everyRow) {
      const y = (rows - n + 0.5) * h - vp.y;
      if (y >= 0 && y <= bottom) ctx.fillText(String(n), right + margin / 2, y);
    }
  }
}
