import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react';
import { flushSync } from 'react-dom';
import type { CellPosition, PlacedStitch } from '../core/chart';
import type { Clash } from '../core/colorClash';
import type { Design, Grid } from '../core/types';
import type { Float } from '../core/yarn';
import { cellAt, drawChart, hidesSymbols, MARGIN, screenCellSize, type View } from './drawChart';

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
  /** Leaves room around the chart, so that every stitch can be brought to the middle of the window. */
  roam?: boolean;
  /** Brings a place to the middle whenever a new object is given; without a place, the whole chart. */
  goal?: { cell?: CellPosition } | null;
  currentRow?: number;
  /** Always brings the current row back to the middle. Otherwise it stays at the height the user moved it to. */
  centred?: boolean;
  floats?: Float[];
  clashes?: Clash[];
  stitches?: PlacedStitch[];
  highlight?: Uint8Array | null;
  selection?: [CellPosition, CellPosition];
  /** When present, one finger paints. Two fingers always move and zoom. */
  brush?: Brush;
}

interface Point { x: number; y: number }

export const MAX_STITCH_PX = 48;

export function ChartCanvas({ grid, design, view, symbols, zoom, onZoom, fit = 'all', roam = false, goal, currentRow, centred = false, floats, clashes, stitches, highlight, selection, brush }: Props) {
  const scroller = useRef<HTMLDivElement>(null);
  const space = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [frame, setFrame] = useState({ width: 0, height: 0 });
  /** Only makes the chart redraw; the position itself is read from the frame. */
  const [, setScroll] = useState({ x: 0, y: 0 });
  const pointers = useRef(new Set<number>());
  const painting = useRef(false);
  /** Where the mouse took hold of the chart while dragging it. */
  const held = useRef<{ x: number; y: number } | null>(null);
  const [dragging, setDragging] = useState(false);

  const margin = view === 'actual' ? 0 : MARGIN;
  const ratio = design.gauge.stitchesPer10cm / design.gauge.rowsPer10cm;
  const fitWidth = (frame.width - margin) / grid.cols;
  const fitHeight = (frame.height - margin) / (grid.rows * ratio);
  const fitted = Math.max(0.2, fit === 'all' ? Math.min(fitWidth, fitHeight) : fitWidth);
  const stitch = Math.min(MAX_STITCH_PX, Math.floor(fitted * zoom * 100) / 100);
  const dpr = window.devicePixelRatio || 1;
  const cell = screenCellSize(design.gauge, stitch, view, dpr, zoom > 1 ? undefined : {
    width: fitWidth, height: fit === 'all' ? fitHeight * ratio : Infinity,
  });
  const total = { width: grid.cols * cell.width + margin, height: grid.rows * cell.height + margin };
  // The canvas covers whole screen pixels; otherwise the browser stretches it and blurs every line.
  const whole = (v: number) => Math.floor(v * dpr + 0.001) / dpr;
  const pad = { x: roam ? Math.ceil(frame.width / 2) : 0, y: roam ? Math.ceil(frame.height / 2) : 0 };
  /** The part of the chart inside the window. Read when needed: after zooming, the scroll event only comes a frame later. */
  function visible() {
    const el = scroller.current!;
    // A position between two pixels would round some lines one way and some the other.
    const start = (scroll: number) => Math.max(0, Math.round(scroll * dpr) / dpr);
    const [left, top] = [el.scrollLeft - pad.x, el.scrollTop - pad.y];
    const [x, y] = [start(left), start(top)];
    return { x, y, width: whole(Math.min(total.width, left + frame.width) - x), height: whole(Math.min(total.height, top + frame.height) - y) };
  }

  useLayoutEffect(() => {
    const el = scroller.current!;
    const measure = () => setFrame({ width: el.clientWidth, height: el.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Presses beyond the largest stitch must not pile up, or zooming out would seem dead at first.
  const maxZoom = Math.max(1, MAX_STITCH_PX / fitted);
  useLayoutEffect(() => {
    if (frame.width > 0 && zoom > maxZoom + 0.001) onZoom(maxZoom);
  });

  // Keep the stitch under the pointer or between the fingers in place while zooming, otherwise the middle of the view.
  const lastCell = useRef(cell);
  const anchor = useRef<{ x: number; y: number; col: number; row: number } | null>(null);
  function holdAnchor() {
    const { x, y, col, row } = anchor.current!;
    const { width, height } = lastCell.current;
    const el = scroller.current!;
    const at = space.current!.getBoundingClientRect();
    el.scrollLeft += at.left + col * width - x;
    el.scrollTop += at.top + row * height - y;
  }
  /** Zooms so that the stitch at `from` ends up at `to`, both in the window. */
  const zoomAt = useRef<(factor: number, from: Point, to?: Point) => void>(() => {});
  zoomAt.current = (factor, from, to = from) => {
    // Everything fits again, so it goes back to the middle.
    if (roam && zoom > 1 && zoom * factor <= 1) return onZoom(1);
    const at = space.current!.getBoundingClientRect();
    anchor.current = { ...to, col: (from.x - at.left) / cell.width, row: (from.y - at.top) / cell.height };
    flushSync(() => onZoom(zoom * factor));
    // The fingers may also have moved without changing the size.
    holdAnchor();
    anchor.current = null;
  };
  useLayoutEffect(() => {
    const el = scroller.current!;
    const kx = cell.width / lastCell.current.width;
    const ky = cell.height / lastCell.current.height;
    lastCell.current = cell;
    if (!Number.isFinite(kx) || !Number.isFinite(ky) || (kx === 1 && ky === 1)) return;
    if (anchor.current) return holdAnchor();
    if (roam) {
      // With room for half a window on each side, the position is the place in the middle.
      el.scrollLeft = last.current.x * kx;
      el.scrollTop = last.current.y * ky;
      return;
    }
    el.scrollLeft = (el.scrollLeft + el.clientWidth / 2) * kx - el.clientWidth / 2;
    el.scrollTop = (el.scrollTop + el.clientHeight / 2) * ky - el.clientHeight / 2;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `cell` is a new object every time
  }, [cell.width, cell.height]);

  /** Whether the whole chart is in the middle, where it then stays when the window changes. */
  const home = useRef(true);
  /** The position before this change; the browser may already have cut it down to a smaller chart. */
  const last = useRef({ x: 0, y: 0 });
  function goTo(x: number, y: number) {
    const el = scroller.current!;
    el.scrollLeft = x;
    el.scrollTop = y;
    last.current = { x: el.scrollLeft, y: el.scrollTop };
  }
  function goHome() {
    goTo(pad.x + Math.floor((total.width - frame.width) / 2), pad.y + Math.floor((total.height - frame.height) / 2));
    home.current = true;
  }
  const before = useRef({ zoom, cols: 0, rows: 0 });
  useLayoutEffect(() => {
    if (!roam || frame.width === 0) return;
    const { zoom: old, cols, rows } = before.current;
    before.current = { zoom, cols: grid.cols, rows: grid.rows };
    if (zoom > 1) home.current = false;
    if (cols !== grid.cols || rows !== grid.rows || (zoom <= 1 && (old > 1 || home.current))) goHome();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only these move the chart
  }, [roam, zoom, grid.cols, grid.rows, frame.width, frame.height, total.width, total.height]);
  useLayoutEffect(() => {
    if (!goal || frame.width === 0) return;
    if (!goal.cell) return goHome();
    goTo(pad.x + (goal.cell.col + 0.5) * cell.width - frame.width / 2, pad.y + (goal.cell.row + 0.5) * cell.height - frame.height / 2);
    home.current = false;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- asked for once
  }, [goal]);

  // React listens to the wheel and to touches passively, which would let the browser zoom the whole page.
  useEffect(() => {
    const el = scroller.current!;
    const wheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const pixels = e.deltaMode === WheelEvent.DOM_DELTA_PIXEL ? e.deltaY : e.deltaY * 33;
      // One notch of a mouse wheel is 100: about 16 %.
      zoomAt.current(Math.exp(-Math.max(-200, Math.min(200, pixels)) * 0.0015), { x: e.clientX, y: e.clientY });
    };
    /** Middle and distance of two fingers. */
    let last: (Point & { spread: number }) | null = null;
    const touch = (e: TouchEvent) => {
      if (e.touches.length !== 2) {
        last = null;
        return;
      }
      if (e.cancelable) e.preventDefault();
      const [a, b] = e.touches;
      const now = {
        x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2,
        spread: Math.max(10, Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)),
      };
      if (last && e.type === 'touchmove') zoomAt.current(now.spread / last.spread, last, now);
      last = now;
    };
    const touches = ['touchstart', 'touchmove', 'touchend', 'touchcancel'] as const;
    el.addEventListener('wheel', wheel, { passive: false });
    for (const type of touches) el.addEventListener(type, touch, { passive: false });
    return () => {
      el.removeEventListener('wheel', wheel);
      for (const type of touches) el.removeEventListener(type, touch);
    };
  }, []);

  // The current row keeps its height on the screen from row to row. A little below the middle at first:
  // what is knitted lies below, what comes next above.
  // Measured from the top, since the window grows and shrinks at the bottom with the text below it.
  const place = useRef<number | null>(null);
  /** Where the chart was last put by itself; any other position is the user's choice. */
  const putAt = useRef<number | null>(null);
  const [away, setAway] = useState(false);
  const rowMiddle = () => (grid.rows - currentRow! + 0.5) * cell.height;
  function toCurrentRow() {
    const el = scroller.current!;
    const room = el.clientHeight - margin;
    const height = centred ? el.clientHeight / 2 : Math.max(cell.height / 2, Math.min(room - cell.height / 2, place.current ?? 0.6 * room));
    el.scrollTop = rowMiddle() - height;
    putAt.current = el.scrollTop;
    setAway(false);
  }
  const lastRow = useRef<string | null>(null);
  useLayoutEffect(() => {
    if (currentRow === undefined || frame.height === 0) return;
    const key = `${currentRow}/${grid.rows}/${centred}`;
    const sameRow = lastRow.current === key;
    lastRow.current = key;
    // While zooming with fingers or the wheel, the place under them counts.
    if (sameRow && (anchor.current || (away && !centred))) return;
    toCurrentRow();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- scrolling away must not bring it back
  }, [currentRow, grid.rows, cell.height, frame.height, centred]);

  function scrolled() {
    const el = scroller.current!;
    // Only the user gets here with a new position.
    if (Math.abs(el.scrollLeft - last.current.x) > 1 || Math.abs(el.scrollTop - last.current.y) > 1) home.current = false;
    setScroll({ x: el.scrollLeft, y: el.scrollTop });
    if (currentRow === undefined || (putAt.current !== null && Math.abs(el.scrollTop - putAt.current) < 1)) return;
    putAt.current = null;
    const at = rowMiddle() - el.scrollTop;
    const seen = at > 0 && at < el.clientHeight - margin;
    setAway(!seen);
    if (seen) place.current = at;
  }

  useLayoutEffect(() => {
    const el = canvas.current!;
    const shown = visible();
    seen.current = shown;
    last.current = { x: scroller.current!.scrollLeft, y: scroller.current!.scrollTop };
    if (shown.width <= 0 || shown.height <= 0) return;
    el.style.width = `${shown.width}px`;
    el.style.height = `${shown.height}px`;
    el.width = Math.round(shown.width * dpr);
    el.height = Math.round(shown.height * dpr);
    const ctx = el.getContext('2d')!;
    // Centring can leave the canvas between two screen pixels.
    el.style.translate = '';
    const at = el.getBoundingClientRect();
    const nudge = (v: number) => `${Math.round(v * dpr) / dpr - v}px`;
    el.style.translate = `${nudge(at.left)} ${nudge(at.top)}`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawChart(ctx, grid, design, {
      zoom: stitch, cell, view, symbols, currentRow, floats, clashes, stitches, highlight, selection,
      pixelRatio: dpr, dark: true, viewport: shown,
    });
  });

  const seen = useRef({ x: 0, y: 0, width: 0, height: 0 });
  const locate = (e: PointerEvent) => {
    const box = canvas.current!.getBoundingClientRect();
    const shown = seen.current;
    const x = e.clientX - box.left;
    const y = e.clientY - box.top;
    // The number strips cover the chart, so they do not paint. Neither does the room around it.
    if (x < 0 || y < 0 || x > shown.width - margin || y > shown.height - margin) return null;
    return cellAt(x + shown.x, y + shown.y, grid, cell);
  };

  const scrollable = roam || total.width > frame.width || total.height > frame.height;

  function down(e: PointerEvent) {
    // Fingers and pens already scroll by themselves.
    if (e.pointerType === 'mouse' && (e.button === 1 || (e.button === 0 && (!brush || e.altKey)))) {
      if (!scrollable) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      const el = scroller.current!;
      held.current = { x: e.clientX + el.scrollLeft, y: e.clientY + el.scrollTop };
      setDragging(true);
      return;
    }
    if (e.button !== 0 || !brush) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    pointers.current.add(e.pointerId);
    if (pointers.current.size > 1) {
      if (painting.current) brush.cancel();
      painting.current = false;
      return;
    }
    // The press closed a menu. It still counts as a finger above, so a second one does not paint either.
    if (e.defaultPrevented) return;
    const at = locate(e);
    if (at) {
      painting.current = true;
      brush.start(at);
    }
  }

  function move(e: PointerEvent) {
    if (held.current) {
      const el = scroller.current!;
      el.scrollLeft = held.current.x - e.clientX;
      el.scrollTop = held.current.y - e.clientY;
      return;
    }
    if (!painting.current) return;
    const at = locate(e);
    if (at) brush?.move(at);
  }

  function up(e: PointerEvent) {
    held.current = null;
    setDragging(false);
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
        onScroll={scrolled}
      >
        <div
          className={`chart-room ${roam ? 'roaming ' : ''}${dragging ? 'dragging' : brush ? 'painting' : scrollable ? 'draggable' : ''}`}
          style={roam ? { width: total.width + 2 * pad.x, height: total.height + 2 * pad.y, padding: `${pad.y}px ${pad.x}px` } : undefined}
          // The middle button would start the browser's own scrolling.
          onMouseDown={(e) => { if (e.button === 1) e.preventDefault(); }}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
        >
          <div ref={space} className="chart-space" style={{ width: total.width, height: total.height }}>
            {roam && (
              <div className="guides" aria-hidden="true">
                {[[0, 0], [100, 0], [0, 100], [100, 100]].map(([x, y]) => <i key={`${x} ${y}`} style={{ left: `${x}%`, top: `${y}%` }} />)}
              </div>
            )}
            <canvas ref={canvas} data-testid="chart" />
          </div>
        </div>
      </div>
      {away && currentRow !== undefined && (
        <div className="back-to-row"><button className="primary" onClick={toCurrentRow}>回到第 {currentRow} 行</button></div>
      )}
      {tooSmall && <p className="hint" role="status">織圖太小，符號沒有畫出來。按「＋」放大就看得到。</p>}
    </>
  );
}
