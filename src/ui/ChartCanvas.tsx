import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react';
import type { CellPosition, PlacedStitch } from '../core/chart';
import type { Design, Grid } from '../core/types';
import type { Float } from '../core/yarn';
import { cellAt, cellSize, drawChart, hidesSymbols, MARGIN, type View } from './drawChart';

export interface Brush {
  start(cell: CellPosition): void;
  move(cell: CellPosition): void;
  end(): void;
  cancel(): void;
}

interface Props {
  grid: Grid;
  design: Design;
  view: View;
  symbols: boolean;
  /** Multiplier on top of "fits the frame". */
  zoom: number;
  onZoom(zoom: number): void;
  fit?: 'all' | 'width';
  currentRow?: number;
  floats?: Float[];
  stitches?: PlacedStitch[];
  highlight?: Uint8Array | null;
  selection?: [CellPosition, CellPosition];
  /** When present, one finger paints and two fingers move and zoom. */
  brush?: Brush;
}

export const MAX_STITCH_PX = 48;

export function ChartCanvas({ grid, design, view, symbols, zoom, onZoom, fit = 'all', currentRow, floats, stitches, highlight, selection, brush }: Props) {
  const scroller = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [frame, setFrame] = useState({ width: 0, height: 0 });
  const [scroll, setScroll] = useState({ x: 0, y: 0 });
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const painting = useRef(false);

  const margin = view === 'actual' ? 0 : MARGIN;
  const ratio = design.gauge.stitchesPer10cm / design.gauge.rowsPer10cm;
  const fitWidth = (frame.width - margin) / grid.cols;
  const fitHeight = (frame.height - margin) / (grid.rows * ratio);
  const fitted = Math.max(0.2, fit === 'all' ? Math.min(fitWidth, fitHeight) : fitWidth);
  const stitch = Math.min(MAX_STITCH_PX, Math.floor(fitted * zoom * 100) / 100);
  const cell = cellSize(design.gauge, stitch);
  const total = { width: grid.cols * cell.width + margin, height: grid.rows * cell.height + margin };
  const shown = { width: Math.min(frame.width, total.width), height: Math.min(frame.height, total.height) };

  useLayoutEffect(() => {
    const el = scroller.current!;
    const measure = () => setFrame({ width: el.clientWidth, height: el.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Keep the middle of the view in place while zooming.
  const lastStitch = useRef(stitch);
  useLayoutEffect(() => {
    const el = scroller.current!;
    const k = stitch / lastStitch.current;
    lastStitch.current = stitch;
    if (!Number.isFinite(k) || k === 1) return;
    el.scrollLeft = (el.scrollLeft + el.clientWidth / 2) * k - el.clientWidth / 2;
    el.scrollTop = (el.scrollTop + el.clientHeight / 2) * k - el.clientHeight / 2;
  }, [stitch]);

  useEffect(() => {
    if (currentRow === undefined || frame.height === 0) return;
    const el = scroller.current!;
    el.scrollTop = (grid.rows - currentRow + 0.5) * cell.height - el.clientHeight / 2;
  }, [currentRow, grid.rows, cell.height, frame.height]);

  useLayoutEffect(() => {
    const el = canvas.current!;
    if (shown.width <= 0 || shown.height <= 0) return;
    const dpr = window.devicePixelRatio || 1;
    el.width = Math.round(shown.width * dpr);
    el.height = Math.round(shown.height * dpr);
    const ctx = el.getContext('2d')!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawChart(ctx, grid, design, {
      zoom: stitch, view, symbols, currentRow, floats, stitches, highlight, selection,
      viewport: { x: scroll.x, y: scroll.y, width: shown.width, height: shown.height },
    });
  });

  const locate = (e: PointerEvent) => {
    const box = canvas.current!.getBoundingClientRect();
    const el = scroller.current!;
    const x = e.clientX - box.left;
    const y = e.clientY - box.top;
    // The number strips cover the chart, so they do not paint.
    if (x > shown.width - margin || y > shown.height - margin) return null;
    return cellAt(x + el.scrollLeft, y + el.scrollTop, grid, cell);
  };

  function down(e: PointerEvent) {
    if (!brush || e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size > 1) {
      if (painting.current) brush.cancel();
      painting.current = false;
      return;
    }
    const at = locate(e);
    if (at) {
      painting.current = true;
      brush.start(at);
    }
  }

  function move(e: PointerEvent) {
    const old = pointers.current.get(e.pointerId);
    if (!brush || !old) return;
    const now = { x: e.clientX, y: e.clientY };
    pointers.current.set(e.pointerId, now);
    if (pointers.current.size === 2) {
      const other = [...pointers.current].find(([id]) => id !== e.pointerId)![1];
      const el = scroller.current!;
      el.scrollLeft -= (now.x - old.x) / 2;
      el.scrollTop -= (now.y - old.y) / 2;
      const spread = (p: typeof now) => Math.hypot(p.x - other.x, p.y - other.y);
      if (spread(old) > 10) onZoom(zoom * (spread(now) / spread(old)));
    } else if (painting.current) {
      const at = locate(e);
      if (at) brush.move(at);
    }
  }

  function up(e: PointerEvent) {
    pointers.current.delete(e.pointerId);
    if (!painting.current) return;
    painting.current = false;
    if (e.type === 'pointercancel') brush?.cancel();
    else brush?.end();
  }

  const tooSmall = frame.width > 0 && hidesSymbols(design, { zoom: stitch, view, symbols, stitches });

  return (
    <>
      <div
        ref={scroller}
        className="chart-scroll"
        data-testid="chart-scroll"
        tabIndex={0}
        aria-label="織圖"
        onScroll={(e) => setScroll({ x: e.currentTarget.scrollLeft, y: e.currentTarget.scrollTop })}
      >
        <div className="chart-space" style={{ width: total.width, height: total.height }}>
          <canvas
            ref={canvas}
            data-testid="chart"
            className={brush ? 'painting' : undefined}
            style={{ width: Math.max(0, shown.width), height: Math.max(0, shown.height) }}
            onPointerDown={down}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={up}
          />
        </div>
      </div>
      {tooSmall && <p className="hint" role="status">織圖太小，符號沒有畫出來。按「＋」放大就看得到。</p>}
    </>
  );
}
