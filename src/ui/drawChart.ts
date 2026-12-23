import type { CellPosition, PlacedStitch } from '../core/chart';
import type { Clash } from '../core/colorClash';
import { areSimilar, lineColor, mix, strongestInk } from '../core/contrast';
import { NO_STITCH, TRANSPARENT } from '../core/grid';
import { symbolFor } from '../core/symbolSets';
import { stitchById } from '../core/stitches';
import type { Design, Gauge, Grid, Rgb } from '../core/types';
import type { Float } from '../core/yarn';

/** Room for stitch and row numbers, at the right and bottom of the grid view. */
export const MARGIN = 28;

export interface CellSize { width: number; height: number }
export interface Viewport { x: number; y: number; width: number; height: number }
/** 'symbol' hides or pales the yarn colours so that symbols stand out; 'actual' is the finished look, without lines or symbols. */
export type View = 'grid' | 'symbol' | 'actual';
export interface DrawOptions {
  /** Stitch width in pixels. */
  zoom: number;
  /** Size of a stitch when it differs from `zoom` and the gauge. */
  cell?: CellSize;
  view: View;
  symbols: boolean;
  /** Counted from 1 at the bottom. */
  currentRow?: number;
  floats?: Float[];
  /** Places where symbols and yarn colours affect each other. */
  clashes?: Clash[];
  stitches?: PlacedStitch[];
  /** 1 for cells to outline when the design outlines picked parts. */
  highlight?: Uint8Array | null;
  /** Two opposite corners. */
  selection?: [CellPosition, CellPosition];
  /** Light numbers on a dark strip, for the screen. Printed and exported charts stay white. */
  dark?: boolean;
  /** Visible part of the chart; everything when omitted. */
  viewport?: Viewport;
  /** Screen pixels per CSS pixel; edges and lines are placed on whole screen pixels. */
  pixelRatio?: number;
}

export function cellSize(gauge: Gauge, zoom: number): CellSize {
  return { width: zoom, height: (zoom * gauge.stitchesPer10cm) / gauge.rowsPer10cm };
}

/** Smallest stitch height, in pixels, at which every stitch gets a line. */
const MIN_THIN_LINES = 4;

/**
 * Cell size for the screen. With a line around every stitch, cells cover whole screen pixels: otherwise the
 * lines fall 5, 6, 5, 6 pixels apart, which looks like a second, shifted grid.
 */
export function screenCellSize(gauge: Gauge, zoom: number, view: View, pixelRatio: number, room?: { width: number; height: number }): CellSize {
  const exact = cellSize(gauge, zoom);
  if (view === 'actual' || exact.height < MIN_THIN_LINES) return exact;
  const nearest = (v: number) => Math.round(v * pixelRatio) / pixelRatio;
  const below = (v: number) => Math.floor(v * pixelRatio + 0.001) / pixelRatio;
  // `room` is what a cell may take up at most while the whole chart has to fit.
  const side = (v: number, most = Infinity) => (nearest(v) > most ? below(most) : nearest(v));
  const width = side(exact.width, room?.width);
  const height = side(exact.height, room?.height);
  if (!room) return { width, height };
  // When one side had to give way, the other follows; otherwise circles turn into ovals.
  return {
    width: Math.min(width, nearest((height * exact.width) / exact.height)),
    height: Math.min(height, nearest((width * exact.height) / exact.width)),
  };
}

export function cellAt(x: number, y: number, grid: Grid, cell: CellSize): { col: number; row: number } | null {
  const col = Math.floor(x / cell.width);
  const row = Math.floor(y / cell.height);
  return col >= 0 && col < grid.cols && row >= 0 && row < grid.rows ? { col, row } : null;
}

/** Marks places without a stitch. */
const MISSING: Rgb = [154, 160, 166];
/** Distance between the slanted lines that tell them from grey yarn, along the edge of a stitch. */
const HATCH = 8;
/** Contrast of these lines. */
const HATCH_LINE = 1.7;
const WHITE: Rgb = [255, 255, 255];
/** The two shades of see-through cells. */
const CLEAR: [Rgb, Rgb] = [[238, 238, 238], [205, 205, 205]];
export const PALE = 0.55;
/** Contrast of the lines around every stitch and every tenth stitch. */
const THIN_LINE = 1.7;
const THICK_LINE = 3.5;
/** Contrast of the lines between hidden yarn colours. */
const EDGE = 7;
const css = (c: Rgb) => `rgb(${c.join()})`;
/** Smallest stitch height, in pixels, at which symbols are drawn. */
const MIN_STITCH_SYMBOL = 5;
const MIN_YARN_SYMBOL = 6;

/** Whether there are symbols to show that drawChart leaves out because the stitches are too small. */
export function hidesSymbols(design: Design, { zoom, view, symbols, stitches = [] }: Pick<DrawOptions, 'zoom' | 'view' | 'symbols' | 'stitches'>): boolean {
  const { height } = cellSize(design.gauge, zoom);
  if (view === 'actual') return false;
  return (stitches.length > 0 && height < MIN_STITCH_SYMBOL)
    || (symbols && !(view === 'symbol' && design.symbolStyle.yarns === 'hide') && design.yarns.some((y) => y.symbol) && height < MIN_YARN_SYMBOL);
}

/** Smallest of 10, 20, 50, 100 whose labels do not collide. */
const labelStep = (cell: number, needed: number) => [10, 20, 50].find((n) => n * cell >= needed) ?? 100;

export function drawChart(ctx: CanvasRenderingContext2D, grid: Grid, design: Design, options: DrawOptions): void {
  const { view, symbols, currentRow, floats = [], clashes = [], stitches = [], highlight, selection, zoom, pixelRatio = 1 } = options;
  const { cols, rows, cells } = grid;
  const { width: w, height: h } = options.cell ?? cellSize(design.gauge, zoom);
  const lined = view !== 'actual';
  const margin = lined ? MARGIN : 0;
  const vp = options.viewport ?? { x: 0, y: 0, width: cols * w + margin, height: rows * h + margin };
  // Whole screen pixels, so neighbouring stitches leave no seams and lines are not smeared over two.
  const snap = (v: number) => Math.round(v * pixelRatio) / pixelRatio;
  const X = (col: number) => snap(col * w - vp.x);
  const Y = (row: number) => snap(row * h - vp.y);
  const thin = Math.max(1, Math.round(pixelRatio)) / pixelRatio;
  const thick = thin + 1 / pixelRatio;
  const c0 = Math.max(0, Math.floor(vp.x / w));
  const c1 = Math.min(cols, Math.ceil((vp.x + vp.width) / w));
  const r0 = Math.max(0, Math.floor(vp.y / h));
  const r1 = Math.min(rows, Math.ceil((vp.y + vp.height) / h));
  // The symbol view leaves missing stitches as blank paper; the grid view shows them grey and hatched.
  const style = view === 'symbol' ? design.symbolStyle : null;
  const glowing = style && design.outline === 'picked' ? highlight : null;
  const GLOW = 256;
  /** Cells with the same key look the same. */
  const keyAt = (i: number) => (glowing?.[i] && cells[i] !== NO_STITCH ? GLOW : cells[i]);
  const shadeOf = (key: number): Rgb => {
    if (key === GLOW) return style!.glow;
    if (key === NO_STITCH) return style ? WHITE : MISSING;
    if (key === TRANSPARENT) return CLEAR[0];
    const { color } = design.yarns[key];
    if (!style) return color;
    return style.yarns === 'pale' ? mix(color, WHITE, PALE) : style.paper;
  };
  const looks = new Map<number, { fill: string; ink: string }>();
  const lookAt = (i: number) => {
    const key = keyAt(i);
    let look = looks.get(key);
    if (!look) {
      const shade = shadeOf(key);
      look = { fill: css(shade), ink: css(style?.ink ?? strongestInk(shade)) };
      looks.set(key, look);
    }
    return look;
  };

  /** Pieces of the slanted lines over missing stitches. */
  const hatch: [number, number, number, number][] = [];
  const addHatch = (left: number, top: number, right: number, bottom: number) => {
    // Counted from the corner of the chart, so the lines go on from row to row and move along when scrolling.
    const origin = vp.x + vp.y;
    for (let n = Math.floor((left + top + origin) / HATCH) + 1; n * HATCH - origin < right + bottom; n++) {
      const sum = n * HATCH - origin;
      const [x1, x2] = [Math.max(left, sum - bottom), Math.min(right, sum - top)];
      hatch.push([x1, sum - x1, x2, sum - x2]);
    }
  };

  ctx.clearRect(0, 0, vp.width, vp.height);
  for (let r = r0; r < r1; r++) {
    for (let c = c0; c < c1; ) {
      const i = r * cols + c;
      const key = keyAt(i);
      let end = c + 1;
      while (end < c1 && keyAt(r * cols + end) === key) end++;
      if (key < TRANSPARENT || key === GLOW || lined) {
        ctx.fillStyle = lookAt(i).fill;
        ctx.fillRect(X(c), Y(r), X(end) - X(c), Y(r + 1) - Y(r));
      }
      if (key === TRANSPARENT && lined) {
        // The upper right and lower left quarter of every cell.
        ctx.fillStyle = css(CLEAR[1]);
        const middle = snap((r + 0.5) * h - vp.y);
        for (let i = c; i < end; i++) {
          const centre = snap((i + 0.5) * w - vp.x);
          ctx.fillRect(centre, Y(r), X(i + 1) - centre, middle - Y(r));
          ctx.fillRect(X(i), middle, centre - X(i), Y(r + 1) - middle);
        }
      }
      if (key === NO_STITCH && view === 'grid') addHatch(X(c), Y(r), X(end), Y(r + 1));
      c = end;
    }
  }
  if (hatch.length > 0) {
    ctx.strokeStyle = css(lineColor(MISSING, HATCH_LINE));
    ctx.lineWidth = thin;
    ctx.beginPath();
    for (const [x1, y1, x2, y2] of hatch) { ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); }
    ctx.stroke();
  }

  const covered = new Set<number>();
  if (lined && h >= MIN_STITCH_SYMBOL) {
    for (const s of stitches) {
      const width = stitchById(s.id)?.width ?? 1;
      for (let i = 0; i < width; i++) covered.add(s.row * cols + s.col + i);
    }
  }

  if (lined && symbols && style?.yarns !== 'hide' && h >= MIN_YARN_SYMBOL) {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `${Math.floor(h * 0.75)}px sans-serif`;
    for (let r = r0; r < r1; r++) {
      for (let c = c0; c < c1; c++) {
        const yarn = cells[r * cols + c];
        if (yarn >= TRANSPARENT || covered.has(r * cols + c) || !design.yarns[yarn].symbol) continue;
        ctx.fillStyle = lookAt(r * cols + c).ink;
        ctx.fillText(design.yarns[yarn].symbol, (c + 0.5) * w - vp.x, (r + 0.5) * h - vp.y);
      }
    }
  }

  if (lined) {
    // Each piece of line takes its shade from the stitch below or right of it.
    const lines = (every: number, wanted: number, lineWidth: number) => {
      const pieces = new Map<number, [number, number, number, number][]>();
      const add = (value: number, ...piece: [number, number, number, number]) => {
        const list = pieces.get(value);
        if (list) list.push(piece);
        else pieces.set(value, [piece]);
      };
      // Counted from the bottom right, where knitting starts.
      for (let r = r0; r <= r1; r++) {
        if ((rows - r) % every !== 0) continue;
        const from = Math.min(r, rows - 1) * cols;
        for (let c = c0; c < c1; ) {
          let end = c + 1;
          while (end < c1 && keyAt(from + end) === keyAt(from + c)) end++;
          add(keyAt(from + c), X(c), Y(r) + lineWidth / 2, X(end), Y(r) + lineWidth / 2);
          c = end;
        }
      }
      for (let c = c0; c <= c1; c++) {
        if ((cols - c) % every !== 0) continue;
        const at = Math.min(c, cols - 1);
        for (let r = r0; r < r1; ) {
          let end = r + 1;
          while (end < r1 && keyAt(end * cols + at) === keyAt(r * cols + at)) end++;
          add(keyAt(r * cols + at), X(c) + lineWidth / 2, Y(r), X(c) + lineWidth / 2, Y(end));
          r = end;
        }
      }
      ctx.lineWidth = lineWidth;
      for (const [value, list] of pieces) {
        if (value === NO_STITCH && view === 'symbol') continue;
        ctx.strokeStyle = css(lineColor(shadeOf(value), wanted));
        ctx.beginPath();
        for (const [x1, y1, x2, y2] of list) { ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); }
        ctx.stroke();
      }
    };
    if (h >= MIN_THIN_LINES) lines(1, THIN_LINE, thin);
    lines(10, THICK_LINE, thick);
  }

  if (style?.yarns === 'edges') {
    const change = (i: number, j: number) => cells[i] !== cells[j] && cells[i] < TRANSPARENT && cells[j] < TRANSPARENT;
    ctx.strokeStyle = css(lineColor(style.paper, EDGE));
    ctx.lineWidth = thick + 1 / pixelRatio;
    ctx.beginPath();
    for (let r = r0; r < r1; r++) {
      for (let c = c0; c < c1; c++) {
        const i = r * cols + c;
        if (c + 1 < cols && change(i, i + 1)) { ctx.moveTo(X(c + 1), Y(r)); ctx.lineTo(X(c + 1), Y(r + 1)); }
        if (r + 1 < rows && change(i, i + cols)) { ctx.moveTo(X(c), Y(r + 1)); ctx.lineTo(X(c + 1), Y(r + 1)); }
      }
    }
    ctx.stroke();
  }

  if (covered.size > 0) {
    for (const s of stitches) {
      const stitch = stitchById(s.id);
      if (!stitch || s.row < r0 || s.row >= r1 || s.col >= c1 || s.col + stitch.width <= c0) continue;
      const { ink } = lookAt(s.row * cols + s.col);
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

  if (lined && design.outline !== 'off') {
    const similar = design.yarns.map((a) => design.yarns.map((b) => areSimilar(a.color, b.color)));
    // The symbol view fills picked parts instead, so there only colour changes need a line.
    const picked = design.outline === 'picked' && !style ? highlight : null;
    const isPicked = (i: number) => picked?.[i] === 1 && cells[i] !== NO_STITCH;
    const wanted = (i: number, j: number) => {
      const [a, b] = [cells[i], cells[j]];
      if (a === b) return isPicked(i) !== isPicked(j);
      if (design.outline === 'picked') return !!highlight && (highlight[i] === 1 || highlight[j] === 1);
      return a < TRANSPARENT && b < TRANSPARENT && similar[a][b];
    };
    const byInk = new Map<string, [number, number, number, number][]>();
    const add = (i: number, j: number, ...piece: [number, number, number, number]) => {
      const ink = strongestInk(shadeOf(keyAt(i)), shadeOf(keyAt(j)))[0] === 0 ? '#000' : '#fff';
      byInk.set(ink, byInk.get(ink) ?? []);
      byInk.get(ink)!.push(piece);
    };
    for (let r = r0; r < r1; r++) {
      for (let c = c0; c < c1; c++) {
        const i = r * cols + c;
        if (c + 1 < cols && wanted(i, i + 1)) add(i, i + 1, X(c + 1), Y(r), X(c + 1), Y(r + 1));
        if (r + 1 < rows && wanted(i, i + cols)) add(i, i + cols, X(c), Y(r + 1), X(c + 1), Y(r + 1));
        if (!isPicked(i)) continue;
        if (c === 0) add(i, i, X(0), Y(r), X(0), Y(r + 1));
        if (c === cols - 1) add(i, i, X(cols), Y(r), X(cols), Y(r + 1));
        if (r === 0) add(i, i, X(c), Y(0), X(c + 1), Y(0));
        if (r === rows - 1) add(i, i, X(c), Y(rows), X(c + 1), Y(rows));
      }
    }
    const width = Math.max(1.5, Math.min(4, h * 0.16));
    ctx.lineCap = 'square';
    for (const [ink, list] of byInk) {
      // A rim of the opposite colour keeps the outline apart from grid lines.
      for (const [style, w] of [[ink === '#000' ? '#fff' : '#000', width + 1.5], [ink, width]] as const) {
        ctx.strokeStyle = style;
        ctx.lineWidth = w;
        ctx.beginPath();
        for (const [x1, y1, x2, y2] of list) { ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); }
        ctx.stroke();
      }
    }
    ctx.lineCap = 'butt';
  }

  if (clashes.length > 0) {
    ctx.fillStyle = 'rgba(255,109,0,.3)';
    ctx.strokeStyle = '#d84300';
    ctx.lineWidth = 2;
    for (const { row, col, width } of clashes) {
      if (row < r0 || row >= r1 || col >= c1 || col + width <= c0) continue;
      const box = [X(col), Y(row), X(col + width) - X(col), Y(row + 1) - Y(row)] as const;
      ctx.fillRect(...box);
      ctx.strokeRect(...box);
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

  if (lined) {
    // Numbers stay at the edge of the visible part while scrolling.
    const right = Math.min(cols * w - vp.x, vp.width - margin);
    const bottom = Math.min(rows * h - vp.y, vp.height - margin);
    ctx.fillStyle = options.dark ? '#242424' : '#fff';
    ctx.fillRect(right + 1, 0, margin, bottom + margin);
    ctx.fillRect(0, bottom + 1, right + margin, margin);
    ctx.fillStyle = options.dark ? '#cccccc' : '#222';
    ctx.font = '14px "Times New Roman", serif';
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
