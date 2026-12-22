import { describe, expect, test } from 'vitest';
import { contrast } from '../core/contrast';
import { makeDesign } from '../core/testing';
import type { Design, Rgb } from '../core/types';
import { cellAt, cellSize, drawChart, type DrawOptions } from './drawChart';

/** Records what is painted. */
function fakeContext() {
  const calls: { op: string; args: unknown[]; fill: unknown; stroke: unknown; width: number }[] = [];
  const state: Record<string, unknown> = { lineWidth: 1 };
  const ctx = new Proxy(state, {
    get: (t, key: string) =>
      key in t ? t[key] : (...args: unknown[]) => { calls.push({ op: key, args, fill: t.fillStyle, stroke: t.strokeStyle, width: t.lineWidth as number }); },
    set: (t, key: string, v) => { t[key] = v; return true; },
  });
  return { ctx: ctx as unknown as CanvasRenderingContext2D, calls };
}
const grid = { cols: 20, rows: 20, cells: new Uint8Array(400) };
const paint = (options: Partial<DrawOptions>, g = grid) => {
  const { ctx, calls } = fakeContext();
  drawChart(ctx, g, makeDesign(), { zoom: 14, view: 'grid', symbols: false, ...options });
  return calls;
};

test('stitches are wider than tall, following the gauge', () => {
  const { width, height } = cellSize({ stitchesPer10cm: 20, rowsPer10cm: 28 }, 14);
  expect(width / height).toBeCloseTo(1.4);
  expect(width).toBe(14);
});

test('cellAt finds stitches and rejects points outside', () => {
  const cell = { width: 14, height: 10 };
  expect(cellAt(0, 0, grid, cell)).toEqual({ col: 0, row: 0 });
  expect(cellAt(279.9, 199.9, grid, cell)).toEqual({ col: 19, row: 19 });
  expect(cellAt(280, 10, grid, cell)).toBeNull();
  expect(cellAt(10, 200, grid, cell)).toBeNull();
  expect(cellAt(-0.1, 10, grid, cell)).toBeNull();
});

describe('drawChart', () => {
  test('actual view has no lines or numbers', () => {
    const ops = paint({ view: 'actual' }).map((c) => c.op);
    expect(ops).not.toContain('stroke');
    expect(ops).not.toContain('fillText');
    expect(ops).toContain('fillRect');
  });
  test('grid view numbers every tenth stitch and row from the bottom right', () => {
    const texts = paint({}).filter((c) => c.op === 'fillText');
    const at = (label: string) => texts.filter((c) => c.args[0] === label).map((c) => c.args as [string, number, number]);
    expect(texts.map((c) => c.args[0]).sort()).toEqual(['10', '10', '20', '20']);
    // stitch 10 is counted from the right: column index 10, centred at 147
    expect(at('10').some(([, x]) => x === 147)).toBe(true);
    // row 10 is counted from the bottom: row index 10, centred at 105
    expect(at('10').some(([, , y]) => y === 105)).toBe(true);
  });
  test('grid view has thin and thick lines', () => {
    const widths = new Set(paint({}).filter((c) => c.op === 'stroke').map((c) => c.width));
    expect(widths.size).toBe(2);
  });
  test('paints only what the viewport shows', () => {
    const all = paint({ view: 'actual' }, { ...grid, cells: Uint8Array.from({ length: 400 }, (_, i) => i % 2) });
    const part = paint(
      { view: 'actual', viewport: { x: 0, y: 0, width: 28, height: 20 } },
      { ...grid, cells: Uint8Array.from({ length: 400 }, (_, i) => i % 2) },
    );
    expect(part.length).toBeLessThan(all.length / 10);
  });
});

test('missing stitches are never painted in a yarn colour', () => {
  const cells = new Uint8Array(400).fill(255);
  expect(paint({ view: 'actual' }, { ...grid, cells }).filter((c) => c.op === 'fillRect')).toEqual([]);
  const fills = paint({ view: 'grid', viewport: undefined }, { ...grid, cells }).filter((c) => c.op === 'fillRect').map((c) => c.fill);
  expect(fills).not.toContain('rgb(128,128,128)');
  expect(fills).not.toContain(undefined);
});

describe('contrast', () => {
  const RED: Rgb = [183, 38, 58];
  const DARK: Rgb = [150, 28, 45];
  const base = makeDesign();
  const design = { ...base, yarns: [{ ...base.yarns[0], color: RED }, { ...base.yarns[1], color: DARK }] };
  // Left half red, right half dark red
  const two = { ...grid, cells: Uint8Array.from({ length: 400 }, (_, i) => (i % 20 < 10 ? 0 : 1)) };
  const strokes = (options: Partial<DrawOptions>, d: Design = design) => {
    const { ctx, calls } = fakeContext();
    drawChart(ctx, two, d, { zoom: 14, view: 'grid', symbols: false, ...options });
    return calls;
  };
  const rgb = (s: unknown) => /^rgb\((\d+),(\d+),(\d+)\)$/.exec(String(s))!.slice(1).map(Number) as Rgb;

  test('grid lines can be seen on red', () => {
    const lines = strokes({}).filter((c) => c.op === 'stroke');
    expect(lines).toHaveLength(4);
    for (const l of lines) expect(Math.max(contrast(rgb(l.stroke), RED), contrast(rgb(l.stroke), DARK))).toBeGreaterThan(1.7);
  });
  test('similar colours are outlined only when asked', () => {
    const count = (d: Design, o = {}) => strokes(o, d).filter((c) => c.op === 'stroke').length;
    expect(count({ ...design, outline: 'similar' })).toBe(6);
    expect(count({ ...design, outline: 'picked' })).toBe(4);
    const highlight = new Uint8Array(400);
    highlight[9] = 1;
    expect(count({ ...design, outline: 'picked' }, { highlight })).toBe(6);
    expect(count({ ...design, outline: 'off' }, { highlight })).toBe(4);
  });
  test('the symbol view pales the yarn', () => {
    const fills = (view: DrawOptions['view']) => strokes({ view }).filter((c) => c.op === 'fillRect').map((c) => c.fill);
    expect(fills('grid')).toContain('rgb(183,38,58)');
    expect(fills('symbol')).not.toContain('rgb(183,38,58)');
    expect(fills('symbol')).toContain('rgb(223,157,166)');
  });
});

describe('symbol view colours', () => {
  const plain = makeDesign();
  const design = makeDesign({ yarns: plain.yarns.map((y) => ({ ...y, symbol: 'A' })), symbolStyle: { paper: [250, 250, 240], ink: [0, 0, 200], glow: [255, 200, 0] } });
  const run = (o: Partial<DrawOptions>, d: Design = design) => {
    const { ctx, calls } = fakeContext();
    drawChart(ctx, grid, d, { zoom: 14, view: 'symbol', symbols: true, ...o });
    return calls;
  };
  const fills = (calls: ReturnType<typeof run>) => calls.filter((c) => c.op === 'fillRect').map((c) => c.fill);
  test('use the chosen paper and ink, only in the symbol view', () => {
    expect(fills(run({}))).toContain('rgb(250,250,240)');
    expect(run({}).some((c) => c.op === 'fillText' && c.fill === 'rgb(0,0,200)')).toBe(true);
    expect(fills(run({ view: 'grid' }))).not.toContain('rgb(250,250,240)');
    expect(run({ view: 'grid' }).some((c) => c.fill === 'rgb(0,0,200)')).toBe(false);
  });
  test('picked parts are filled with the highlight colour, even within one yarn', () => {
    const highlight = new Uint8Array(400);
    highlight[45] = 1;
    expect(fills(run({ highlight }, { ...design, outline: 'picked' }))).toContain('rgb(255,200,0)');
    expect(fills(run({ highlight }, { ...design, outline: 'off' }))).not.toContain('rgb(255,200,0)');
    expect(fills(run({ highlight, view: 'grid' }, { ...design, outline: 'picked' }))).not.toContain('rgb(255,200,0)');
  });
});
