import { describe, expect, test } from 'vitest';
import { buildChart, type Chart } from './chart';
import { CRAFTS } from './craft';
import { NO_STITCH, TRANSPARENT } from './grid';
import { applyInk } from './layers';
import { NOTATIONS, type Notation } from './notations';
import { placePattern } from './patternBlock';
import { readPattern } from './readPattern';
import { makeBlankDesign, makeYarn } from './testing';
import type { Craft, Design } from './types';
import { writePattern } from './writePattern';

const yarns = [makeYarn('線 A', [255, 255, 255]), makeYarn('線 B', [0, 0, 0]), makeYarn('線 [B]', [9, 9, 9])];
const design = (cols: number, rows: number, change: Partial<Design> = {}) => makeBlankDesign(cols, rows, { yarns, ...change });
const read = (text: string, notation: Notation = 'us', craft: Craft = 'knit') => readPattern(text, notation, { craft, yarns });
/** Rows from the bottom, stitches as seen on the chart from left to right. */
const seen = ({ grid, stitches }: Pick<Chart, 'grid' | 'stitches'>) => Array.from({ length: grid.rows }, (_, i) => {
  const row = grid.rows - 1 - i;
  const marks = Array.from({ length: grid.cols }, (_, col): string => (grid.cells[row * grid.cols + col] === NO_STITCH ? '.' : '-'));
  for (const s of stitches) if (s.row === row) marks[s.col] = s.id;
  return marks.join(' ');
});
const kinds = (r: ReturnType<typeof read>) => r.problems.map((p) => p.kind);
const blocked = (r: ReturnType<typeof read>) => r.problems.some((p) => p.blocking);

describe('writing', () => {
  test('counts, repeats and turns stitches over on the way back', () => {
    let d = design(8, 2);
    d = applyInk(d, 's', [2, 3, 6, 7].flatMap((col) => [{ col, row: 1 }, { col, row: 0 }]), { kind: 'stitch', id: 'purl' });
    const lines = (notation: Notation) => writePattern(buildChart(d, 's'), d, notation).split('\n');
    expect(lines('us')).toEqual(['Cast on 8 sts.', 'Rows 1-2: (p2, k2) x2']);
    expect(lines('zh')).toEqual(['起針 8 針。', '第 1-2 行：（上針×2、下針×2）×2']);
    const plain = design(8, 2);
    expect(writePattern(buildChart(plain, 's'), plain, 'zh')).toBe('起針 8 針。\n第 1 行（正面）：下針×8\n第 2 行（反面）：上針×8');
  });
  test('puts rows that read the same together', () => {
    const d = design(5, 3, { construction: 'round' });
    expect(writePattern(buildChart(d, 's'), d, 'us')).toBe('Cast on 5 sts.\nRnds 1-3: k5');
  });
  test('names the yarns once there is more than the background', () => {
    const d = applyInk(design(3, 1), 's', [{ col: 0, row: 0 }], { kind: 'yarn', index: 1 });
    expect(writePattern(buildChart(d, 's'), d, 'us')).toContain('[線 A] k2, [線 B] k1');
  });
  test('marks what has no counterpart from the back', () => {
    const d = applyInk(design(4, 2), 's', [{ col: 0, row: 0 }], { kind: 'stitch', id: 'c22l' });
    expect(writePattern(buildChart(d, 's'), d, 'uk')).toMatch(/Row 2 \(WS\): C4F† x1\n† /);
  });
});

describe('writing and reading again gives the same chart', () => {
  const crafts: [Craft, 'flat' | 'round'][] = [['knit', 'flat'], ['knit', 'round'], ['crochet', 'flat']];
  test.each(crafts.flatMap(([craft, construction]) => NOTATIONS.map(([notation]) => [craft, construction, notation] as const)))('%s, %s, %s', (craft, construction, notation) => {
    // Every stitch by itself, next to itself and at both edges, in rows from the front and from the back
    const { stitches } = CRAFTS[craft];
    let d = design(20, stitches.length * 2, { craft, construction });
    stitches.forEach(({ id, width }, i) => {
      const cols = [0, 5, 5 + width, 5 + 3 * width > 19 - width ? 0 : 5 + 3 * width, 20 - width];
      for (const row of [2 * i, 2 * i + 1]) d = applyInk(d, 's', cols.map((col) => ({ col, row })), { kind: 'stitch', id });
    });
    d = applyInk(d, 's', [{ col: 1, row: 3 }, { col: 2, row: 3 }, { col: 8, row: 6 }], { kind: 'yarn', index: 1 });
    d = applyInk(d, 's', [{ col: 9, row: 6 }], { kind: 'yarn', index: 2 });
    d = applyInk(d, 's', [{ col: 0, row: 8 }, { col: 1, row: 8 }, { col: 19, row: 9 }, { col: 12, row: 8 }], { kind: 'none' });
    const chart = buildChart(d, 's');
    const result = readPattern(writePattern(chart, d, notation), notation, { craft, yarns });
    expect(result.problems.filter((p) => p.blocking || p.kind === 'noReverse' || p.kind === 'centred')).toEqual([]);
    expect(result.grid).toEqual(chart.grid);
    const blank = craft === 'knit' ? 'knit' : 'sc';
    const drawn = (c: Pick<Chart, 'stitches'>) => c.stitches.filter((s) => s.id !== blank).toSorted((a, b) => a.row - b.row || a.col - b.col);
    expect(drawn(result)).toEqual(drawn(chart));
  });
});

describe('reading', () => {
  test('repeats up to the end, up to the last stitches and a number of times', () => {
    const r = read('Cast on 9 sts\nRow 1 (RS): K1, *p1, k1; rep from * to end.\nRow 2: purl\nRow 3: [k1, p1] twice, k to last 2 sts, k2tog. (8 sts)');
    expect(r.problems.filter((p) => p.kind !== 'centred')).toEqual([]);
    expect(seen(r)).toEqual([
      'knit purl knit purl knit purl knit purl knit', Array(9).fill('knit').join(' '), '. k2tog knit knit knit purl knit purl knit',
    ]);
  });
  test('Chinese in either script, with rows in ranges and repeats of rows', () => {
    const r = read('起针 4 针\n第1、3行：＊下针2、上针2；从＊重复到最后\n第2、4行：下针到剩 2 针，上针2\n第 5-8 行：重复第 1-4 行', 'zh');
    expect(r.problems).toEqual([]);
    expect(seen(r)).toEqual(Array(4).fill(['purl purl knit knit', 'purl purl knit knit']).flat());
  });
  test('one line for all rows from the back', () => {
    const r = read('Cast on 3\nRow 1: k1, yo, k2tog\nRow 2 and all WS rows: purl\nRow 3: knit\nRow 5: knit');
    expect(r.problems).toEqual([]);
    expect(r.grid.rows).toBe(5);
    expect(seen(r)[3]).toBe('knit knit knit');
  });
  test('says where it cannot read instead of guessing', () => {
    const r = read('Cast on 4\nRow 1: k2, frob 2\nhello\nRow 3: k4tog');
    expect(r.problems.filter((p) => p.blocking)).toMatchObject([
      { line: 2, kind: 'unreadable', values: { text: 'frob 2' } }, { line: 3, kind: 'noRow' }, { line: 4, kind: 'unreadable', values: { text: 'k4tog' } }, { kind: 'missingRows' },
    ]);
    expect(kinds(read('Row 1: *k1, p1; rep from * 3 times'))).toEqual(['unclearRepeat']);
    expect(kinds(read('Row 1: *k1, p1; rep from * to end'))).toEqual(['unknownCount']);
    expect(kinds(read('Cast on 5\nRow 1: *k1, p1; rep from * to end'))).toEqual(['uneven']);
    expect(kinds(read('Cast on 5\nRow 1 (WS): k5'))).toEqual(['wrongSide']);
    expect(kinds(read('Row 1: k2\nRow 1: k2'))).toEqual(['doubleRow']);
    expect(kinds(read(''))).toEqual(['nothing']);
    expect(kinds(read('Row 1: k999999999'))).toEqual(['tooLarge']);
    expect(kinds(read('Row 1: (k99999, p99999) x99999999'))).toEqual(['tooLarge']);
    expect(kinds(read('Row 1: (k2, p2'))).toEqual(['unreadable']);
    expect(kinds(read('Rows 1-99999999: k2'))).toEqual(['tooLarge']);
  });
  test('tells when the stitch count does not work out, but goes on', () => {
    const r = read('Cast on 4\nRow 1: k3\nRow 2: k1, kfb, k1 (5 sts)\nRow 3: k4');
    expect(r.problems.map((p) => [p.line, p.kind])).toEqual([[2, 'countDiffers'], [3, 'totalDiffers'], [3, 'noReverse'], [undefined, 'centred']]);
    expect(blocked(r)).toBe(false);
  });
  test('crochet as Americans and Britons write it', () => {
    const us = read('Foundation: 5 sts\nRow 1: sc in each st across, ch 1, turn.\nRow 2: Ch 1, sc 2, sc2tog, 2 sc in next st, turn', 'us', 'crochet');
    expect(us.problems.filter((p) => p.blocking)).toEqual([]);
    expect(seen(us)).toEqual(['sc sc sc sc sc', '. sc sc sc2tog scinc']);
    expect(kinds(us)).toContain('turningChain');
    expect(read('Row 1: dc 3', 'uk', 'crochet').stitches.map((s) => s.id)).toEqual(['sc', 'sc', 'sc']);
    expect(read('Row 1: dc 3', 'us', 'crochet').problems).toMatchObject([{ kind: 'tooTall', values: { text: 'dc' } }]);
  });
  test('takes rows for rounds on something knitted in the round, unless they are said to be from the back', () => {
    const rows = (text: string) => seen(readPattern(text, 'us', { craft: 'knit', yarns, round: true }));
    expect(rows('Row 1: k2\nRow 2: k2')).toEqual(['knit knit', 'knit knit']);
    expect(rows('Row 1: k2\nRow 2 (WS): k2')).toEqual(['knit knit', 'purl purl']);
  });
  test('finds yarns by name', () => {
    const r = read('Row 1: [線 B] k1, [線 [B]] (k1, [線 A] p1) x1');
    expect(r.problems).toEqual([]);
    expect([...r.grid.cells]).toEqual([0, 2, 1]);
    expect(r.grid.cells.includes(TRANSPARENT)).toBe(false);
    expect([...read('Row 1: k2').grid.cells]).toEqual([TRANSPARENT, TRANSPARENT]);
  });
});

describe('a pattern as a block', () => {
  const ids = { block: 'b', version: 'v', placement: 'p' };
  test('lies on the rows it was written for', () => {
    const d = placePattern(design(6, 8), 's', read('Row 3: k2, p2\nRow 4: k2, p2'), '圖樣', ids)!;
    const chart = buildChart(d, 's');
    expect(chart.stitches.filter((s) => s.id === 'purl')).toEqual([{ col: 1, row: 4, id: 'purl' }, { col: 2, row: 4, id: 'purl' }, { col: 1, row: 5, id: 'purl' }, { col: 2, row: 5, id: 'purl' }]);
    expect(d.blocks[0]).toMatchObject({ name: '圖樣', pictureId: null });
  });
  test('is nothing when it only has plain stitches', () => {
    expect(placePattern(design(6, 8), 's', read('Row 1: k6'), 'x', ids)).toBeNull();
  });
});
