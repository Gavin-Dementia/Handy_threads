import { describe, expect, test } from 'vitest';
import { contrast } from '../core/contrast';
import { makeDesign } from '../core/testing';
import type { Design, Rgb } from '../core/types';
import { screenCellSize, cellAt, cellSize, drawChart, hidesSymbols, type DrawOptions } from './drawChart';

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

describe('hatching of missing stitches', () => {
  // Missing: columns 5 to 7 of row 3
  const cells = new Uint8Array(400).fill(0);
  cells.fill(255, 65, 68);
  /** Slanted pieces of line, in chart coordinates. */
  const slanted = (options: Partial<DrawOptions> = {}, g = { ...grid, cells }) => {
    const calls = paint(options, g);
    const { x, y } = options.viewport ?? { x: 0, y: 0 };
    return calls.flatMap((c, i) => {
      if (c.op !== 'lineTo' || calls[i - 1].op !== 'moveTo') return [];
      const [[x1, y1], [x2, y2]] = [calls[i - 1].args, c.args] as [number, number][];
      return x1 !== x2 && y1 !== y2 ? [[x1 + x, y1 + y, x2 + x, y2 + y]] : [];
    });
  };
  test('covers them and nothing else', () => {
    const pieces = slanted();
    expect(pieces.length).toBeGreaterThan(3);
    for (const [x1, y1, x2, y2] of pieces) {
      for (const x of [x1, x2]) expect(x >= 5 * 14 && x <= 8 * 14).toBe(true);
      for (const y of [y1, y2]) expect(y >= 30 && y <= 40).toBe(true);
    }
    expect(slanted({}, grid)).toEqual([]);
  });
  test('is left out where missing stitches are blank', () => {
    expect(slanted({ view: 'symbol' })).toEqual([]);
    expect(slanted({ view: 'actual' })).toEqual([]);
  });
  test('stays in place on the chart while scrolling', () => {
    expect(slanted({ viewport: { x: 13, y: 7, width: 200, height: 150 } })).toEqual(slanted());
  });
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
  const design = makeDesign({ yarns: plain.yarns.map((y) => ({ ...y, symbol: 'A' })), symbolStyle: { yarns: 'edges', paper: [250, 250, 240], ink: [0, 0, 200], glow: [255, 200, 0] } });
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
  test('are irrelevant to the finished look, which has no symbols at all', () => {
    expect(run({ view: 'actual' }).some((c) => c.op === 'fillText')).toBe(false);
  });
  test('picked parts are filled with the highlight colour, even within one yarn', () => {
    const highlight = new Uint8Array(400);
    highlight[45] = 1;
    expect(fills(run({ highlight }, { ...design, outline: 'picked' }))).toContain('rgb(255,200,0)');
    expect(fills(run({ highlight }, { ...design, outline: 'off' }))).not.toContain('rgb(255,200,0)');
    expect(fills(run({ highlight, view: 'grid' }, { ...design, outline: 'picked' }))).not.toContain('rgb(255,200,0)');
  });
});

describe('yarn colours in the symbol view', () => {
  // One stitch of another yarn, and one missing stitch
  const cells = new Uint8Array(400);
  cells[45] = 1;
  cells[200] = 255;
  const run = (yarns: 'hide' | 'edges' | 'pale', o: Partial<DrawOptions> = {}) => {
    const base = makeDesign();
    const design = makeDesign({
      yarns: base.yarns.map((y, i) => ({ ...y, symbol: 'A', color: i === 1 ? [183, 38, 58] : y.color })), symbolStyle: { yarns, paper: [250, 250, 240], ink: null, glow: [255, 200, 0] },
    });
    const { ctx, calls } = fakeContext();
    drawChart(ctx, { ...grid, cells }, design, { zoom: 14, view: 'symbol', symbols: true, ...o });
    return calls;
  };
  const fills = (calls: ReturnType<typeof run>) => new Set(calls.filter((c) => c.op === 'fillRect').map((c) => c.fill));
  const letters = (calls: ReturnType<typeof run>) => calls.filter((c) => c.op === 'fillText' && c.args[0] === 'A').length;
  /** Line pieces around the one stitch, drawn in the edge colour. */
  const edges = (calls: ReturnType<typeof run>) => {
    const last = calls.findLastIndex((c) => c.op === 'beginPath');
    return calls.slice(last).filter((c) => c.op === 'moveTo').length;
  };
  test('hidden: paper and stitch symbols only', () => {
    const calls = run('hide');
    expect(fills(calls)).toContain('rgb(250,250,240)');
    expect(fills(calls)).not.toContain('rgb(223,157,166)');
    expect(letters(calls)).toBe(0);
    expect(edges(calls)).not.toBe(4);
  });
  test('edges: paper with lines where the yarn changes, not around gaps', () => {
    const calls = run('edges');
    expect(fills(calls)).not.toContain('rgb(223,157,166)');
    expect(letters(calls)).toBeGreaterThan(0);
    expect(edges(calls)).toBe(4);
  });
  test('pale: light yarn colours, whatever the paper is', () => {
    expect(fills(run('pale'))).toContain('rgb(223,157,166)');
    expect(fills(run('pale'))).not.toContain('rgb(250,250,240)');
    expect(edges(run('pale'))).not.toBe(4);
  });
  test('other views do not care', () => {
    expect(run('hide', { view: 'grid' })).toEqual(run('edges', { view: 'grid' }));
    expect(letters(run('hide', { view: 'grid' }))).toBeGreaterThan(0);
  });
  test('hidden yarn letters are not reported as too small', () => {
    const design = makeDesign({ yarns: makeDesign().yarns.map((y) => ({ ...y, symbol: 'A' })) });
    const small = { zoom: 3, view: 'symbol', symbols: true } as const;
    const style = design.symbolStyle;
    expect(hidesSymbols({ ...design, symbolStyle: { ...style, yarns: 'hide' } }, small)).toBe(false);
    expect(hidesSymbols({ ...design, symbolStyle: { ...style, yarns: 'pale' } }, small)).toBe(true);
  });
  test('clashes are marked where they are', () => {
    const at = run('hide', { clashes: [{ row: 5, col: 2, width: 4 }] }).filter((c) => c.op === 'strokeRect').map((c) => c.args);
    expect(at).toHaveLength(1);
    expect(at[0]).toEqual([28, 50, 56, 10]);
  });
});

describe('a highlighted area within one yarn, in the grid view', () => {
  const design = makeDesign({ outline: 'picked' });
  /** Pieces of outline, as [x1, y1, x2, y2]; outlines have square ends. */
  const outline = (picked: number[], g = grid) => {
    const highlight = new Uint8Array(400);
    for (const i of picked) highlight[i] = 1;
    const { ctx, calls } = fakeContext();
    drawChart(ctx, g, design, { zoom: 14, view: 'grid', symbols: false, highlight });
    const last = calls.findLastIndex((c) => c.op === 'beginPath');
    const path = calls.slice(last).filter((c) => c.op === 'moveTo' || c.op === 'lineTo').map((c) => c.args as number[]);
    const pieces = [];
    for (let i = 0; i < path.length; i += 2) pieces.push([...path[i], ...path[i + 1]]);
    return { pieces, strokes: calls.filter((c) => c.op === 'stroke').length };
  };

  test('is outlined around the area, not between its stitches', () => {
    // Row 5, columns 5 and 6; a stitch is 14 x 10
    const { pieces } = outline([105, 106]);
    expect(pieces).toHaveLength(6);
    expect(pieces).toContainEqual([70, 50, 70, 60]);
    expect(pieces).toContainEqual([98, 50, 98, 60]);
    expect(pieces).not.toContainEqual([84, 50, 84, 60]);
  });
  test('is closed along the edge of the chart', () => {
    expect(outline([0]).pieces).toHaveLength(4);
    expect(outline([399]).pieces).toHaveLength(4);
    expect(outline(Array.from({ length: 400 }, (_, i) => i)).pieces).toHaveLength(80);
  });
  test('ignores places without a stitch', () => {
    const missing = { ...grid, cells: new Uint8Array(400).fill(255) };
    expect(outline([105], missing).strokes).toBe(outline([], missing).strokes);
  });
});

describe('hidesSymbols', () => {
  const stitches = [{ id: 'purl', row: 0, col: 0 }];
  // A stitch is 1.4 times as wide as tall
  const at = (height: number, o: Partial<DrawOptions> = {}, d = makeDesign()) =>
    hidesSymbols(d, { zoom: height * 1.4, view: 'grid', symbols: false, ...o });
  test('tells when stitch symbols are too small to draw', () => {
    expect(at(4.9, { stitches })).toBe(true);
    expect(at(5.1, { stitches })).toBe(false);
    expect(at(4.9)).toBe(false);
  });
  test('leaves the actual view alone, which never shows symbols', () => {
    expect(at(4.9, { stitches, view: 'actual' })).toBe(false);
    const d = makeDesign({ yarns: makeDesign().yarns.map((y) => ({ ...y, symbol: 'A' })) });
    expect(at(4.9, { symbols: true, view: 'actual' }, d)).toBe(false);
  });
  test('tells when yarn symbols are switched on but too small to draw', () => {
    const d = makeDesign({ yarns: makeDesign().yarns.map((y) => ({ ...y, symbol: 'A' })) });
    expect(at(5.9, { symbols: true }, d)).toBe(true);
    expect(at(6.1, { symbols: true }, d)).toBe(false);
    expect(at(5.9, {}, d)).toBe(false);
    expect(at(5.9, { symbols: true })).toBe(false);
  });
});

describe('see-through cells of a block', () => {
  const cells = new Uint8Array(400).fill(254);
  cells[0] = 1;
  const see = { ...grid, cells };
  test('look like neither yarn nor missing stitches', () => {
    const fills = new Set(paint({}, see).filter((c) => c.op === 'fillRect').map((c) => c.fill));
    expect(fills).toContain('rgb(255,255,255)');
    expect(fills).not.toContain('rgb(128,128,128)');
    expect(fills).not.toContain('rgb(154,160,166)');
    // Two shades, as a checked pattern
    expect(paint({}, see).filter((c) => c.op === 'fillRect' && c.fill === 'rgb(205,205,205)').length).toBeGreaterThan(300);
  });
  test('cause no trouble with yarn symbols, outlines and highlights', () => {
    const design = makeDesign({ outline: 'similar', yarns: makeDesign().yarns.map((y) => ({ ...y, symbol: 'A' })) });
    for (const outline of ['similar', 'picked'] as const) {
      const { ctx, calls } = fakeContext();
      drawChart(ctx, see, { ...design, outline }, { zoom: 14, view: 'grid', symbols: true });
      expect(calls.filter((c) => c.op === 'fillText' && c.args[0] === 'A')).toHaveLength(1);
    }
  });
});

test('a chart squeezed into a low or narrow window keeps the proportions of its cells', () => {
  const gauge = { stitchesPer10cm: 20, rowsPer10cm: 28 };
  for (const room of [{ width: 9.4, height: 4.66 }, { width: 6.9, height: 99 }, { width: 99, height: 5.9 }]) {
    const zoom = Math.min(room.width, room.height * 1.4);
    const { width, height } = screenCellSize(gauge, zoom, 'grid', 1, room);
    expect(width).toBeLessThanOrEqual(room.width);
    expect(height).toBeLessThanOrEqual(room.height);
    // Within what half a pixel can do
    expect(Math.min(Math.abs(width - height * 1.4), Math.abs(height - width / 1.4))).toBeLessThanOrEqual(0.5);
  }
});
