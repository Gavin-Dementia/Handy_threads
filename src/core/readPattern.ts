import type { PlacedStitch } from './chart';
import { CRAFTS } from './craft';
import { MAX_COLS, MAX_ROWS } from './gauge';
import { NO_STITCH, TRANSPARENT } from './grid';
import { comparable, PHRASES, stitchNames, tooTall, WORDINGS, yarnLabels, type Notation } from './notations';
import { loopsOf } from './stitchLoops';
import { stitchById } from './stitches';
import type { Craft, Grid, Yarn } from './types';
import { wrongSide } from './wrongSide';

export type ProblemKind =
  | 'nothing' | 'noRow' | 'unreadable' | 'tooTall' | 'unclearRepeat' | 'unknownCount' | 'uneven' | 'tooMany' | 'wrongSide' | 'doubleRow' | 'missingRows' | 'tooLarge'
  | 'countDiffers' | 'totalDiffers' | 'centred' | 'turningChain' | 'noReverse';
/** These leave no doubt about the chart, but the user should know. */
const NOTES = new Set<ProblemKind>(['countDiffers', 'totalDiffers', 'centred', 'turningChain', 'noReverse']);
export interface Problem {
  /** Counted from 1; missing when it concerns the whole text. */
  line?: number;
  kind: ProblemKind;
  blocking: boolean;
  values: Record<string, string | number>;
}
/** A pattern as a chart. Cells without a yarn are transparent; every stitch is listed, plain ones too. */
export interface Pattern { grid: Grid; stitches: PlacedStitch[]; firstRow: number; round: boolean; problems: Problem[] }

const NONE = 'none';
/** As often as it takes until `last` stitches are left. */
interface Rest { last: number }
interface StitchItem { id: string; yarn: number; asSeen: boolean; count: number | Rest; said: boolean; plainOne: boolean }
interface Group { items: Item[]; count: number | Rest }
type Item = StitchItem | Group;
interface Step { id: string; yarn: number; asSeen: boolean }
interface Row { body: string; line: number; side: 'front' | 'back' | null; empty: number | null }

const escaped = (s: string) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&').replaceAll(' ', '\\s*');
const numbersIn = (text: string): number[] | null => {
  const found: number[] = [];
  let range = false;
  for (const [part] of text.matchAll(/\d+|[-–—~〜到至]/gu)) {
    if (!/^\d/.test(part)) { range = true; continue; }
    const n = Number(part);
    if (n < 1 || n > MAX_ROWS) return null;
    if (range) for (let i = (found.at(-1) ?? n) + 1; i < n; i++) found.push(i);
    found.push(n);
    range = false;
  }
  return found;
};

/** `round` says what rows are when the text does not. */
export function readPattern(text: string, notation: Notation, { craft, yarns, round: inRound = false }: { craft: Craft; yarns: Yarn[]; round?: boolean }): Pattern {
  const problems: Problem[] = [];
  let line: number | undefined;
  const report = (kind: ProblemKind, values: Problem['values'] = {}) => {
    if (!problems.some((p) => p.line === line && p.kind === kind && JSON.stringify(p.values) === JSON.stringify(values))) {
      problems.push({ line, kind, blocking: !NOTES.has(kind), values });
    }
  };

  const byName = new Map<string, string>([[comparable(WORDINGS[notation].noStitch, notation), NONE]]);
  for (const [id, names] of stitchNames(craft, notation)) for (const name of names) byName.set(comparable(name, notation), id);
  const tall = craft === 'crochet' ? tooTall(notation).map((n) => comparable(n, notation)) : [];
  // Longest first. A name ends where the word does: k4tog is not k4 and something else.
  const names = [...byName.keys(), ...tall].toSorted((a, b) => b.length - a.length)
    .map((name) => ({ name, id: byName.get(name) ?? null, at: new RegExp(escaped(name) + (/[a-zа-я]$/i.test(name) ? '(?![a-zа-я]|\\d+(?:tog|tbl))' : ''), 'iuy') }));
  const labels = yarnLabels(yarns).map((l, i) => ({ label: `[${comparable(l, notation)}]`, yarn: i })).toSorted((a, b) => b.label.length - a.label.length);

  /** The items of one row; colours hold until the next one is named. */
  function parse(body: string): Item[] {
    let i = 0;
    let yarn = TRANSPARENT;
    const eat = (re: RegExp) => {
      re.lastIndex = i;
      const m = re.exec(body);
      if (m && m[0].length > 0) i += m[0].length;
      return m && m[0].length > 0 ? m : null;
    };
    const nameHere = () => names.find(({ at }) => { at.lastIndex = i; return at.test(body); });
    const spaces = () => eat(/\s+/uy);
    const unreadable = () => {
      const from = i;
      i++;
      while (i < body.length && !/[,、;。()[\]]/.test(body[i])) i++;
      report('unreadable', { text: body.slice(from, i).trim() });
    };
    const rest = (): Rest | null => {
      const m = eat(PHRASES.toLast);
      if (m) return { last: Number(m.slice(1).find(Boolean) ?? 1) };
      return eat(PHRASES.toEnd) ? { last: 0 } : null;
    };
    const times = () => {
      const m = eat(PHRASES.times);
      return m && (m[3] ? 2 : Number(m[1] ?? m[2]));
    };
    /** After a bracket: x3, 3 times, to end. A plain number is a count, too. */
    const groupCount = (): number | Rest | null => {
      spaces();
      const found = rest() ?? times() ?? (nameHere() ? null : Number(eat(PHRASES.number)?.[1]) || null);
      eat(PHRASES.afterRepeat);
      return found;
    };
    function items(until: ')' | ']' | '*' | null): Item[] {
      const list: Item[] = [];
      for (;;) {
        eat(PHRASES.joint);
        if (i >= body.length) return list;
        const label = labels.find((l) => body.startsWith(l.label, i));
        if (label) { i += label.label.length; yarn = label.yarn; continue; }
        if (until === '*') {
          const from = i;
          if (eat(PHRASES.repeat) || body[i] === '*') { i = from; return list; }
        } else if (until && body[i] === until) return list;
        if (body[i] === '(' || body[i] === '[') {
          const from = i;
          const end = body[i++] === '(' ? ')' : ']';
          const inside = items(end);
          if (body[i] !== end) { report('unreadable', { text: body.slice(from, from + 20) }); return list; }
          i++;
          list.push({ items: inside, count: groupCount() ?? 1 });
          continue;
        }
        if (body[i] === '*') { i++; list.push({ items: items('*'), count: starCount() }); continue; }
        if (eat(PHRASES.turn)) {
          const last = list.at(-1);
          if (last && 'id' in last && last.id === 'ch' && last.plainOne) list.pop();
          continue;
        }
        let lead: number | null = null;
        if (!nameHere()) {
          const from = i;
          lead = Number(eat(PHRASES.number)?.[1]) || null;
          if (lead !== null) { spaces(); if (!nameHere()) { i = from; lead = null; } }
        }
        const found = nameHere();
        if (!found) { unreadable(); continue; }
        eat(found.at);
        if (found.id === null) {
          report('tooTall', { text: found.name });
          while (i < body.length && !/[,、;。)\]]/.test(body[i])) i++;
          continue;
        }
        const seen = () => eat(/†/uy) !== null;
        let asSeen = seen();
        spaces();
        let count: number | Rest | null = lead;
        let plainOne = lead === 1;
        if (count === null) {
          const next = eat(PHRASES.nextStitches);
          count = next ? Number(next[1] || 1) : rest() ?? times();
          if (count === null && !nameHere()) {
            count = Number(eat(PHRASES.number)?.[1]) || null;
            plainOne = count === 1;
            if (count !== null) { spaces(); eat(PHRASES.nextStitches); }
          }
        }
        asSeen ||= seen();
        list.push({ id: found.id, yarn, asSeen, count: count ?? 1, said: count !== null, plainOne });
      }
    }
    /** After the stitches following a star. */
    function starCount(): number | Rest {
      const closed = body[i] === '*' && !/^\*\s*から/u.test(body.slice(i));
      if (closed) i++;
      eat(PHRASES.joint);
      const repeated = eat(PHRASES.repeat) !== null;
      spaces();
      const to = rest();
      if (to) { eat(PHRASES.afterRepeat); return to; }
      const n = times() ?? (Number(eat(PHRASES.number)?.[1]) || null);
      if (n !== null && (eat(PHRASES.more) || /more\s*times/iu.test(body.slice(i, i + 12)))) { eat(/\s*(?:more\s*)?times/iuy); return n + 1; }
      // "Repeat 3 times": some count the first time, others do not.
      if (n === null || (repeated && !closed) || repeated) { report('unclearRepeat'); return 1; }
      return n;
    }
    const all = items(null);
    if (i < body.length) unreadable();
    return all;
  }

  const isRest = (count: number | Rest): count is Rest => typeof count !== 'number';
  class TooLarge extends Error {}
  /** One round of these items, without anything that depends on the row. */
  function once(items: Item[]): Step[] {
    const steps: Step[] = [];
    for (const item of items) {
      if (isRest(item.count)) { report('unclearRepeat'); continue; }
      const part = 'id' in item ? [{ id: item.id, yarn: item.yarn, asSeen: item.asSeen }] : once(item.items);
      if (part.length * item.count + steps.length > MAX_COLS * 2) throw new TooLarge();
      for (let n = 0; n < item.count; n++) steps.push(...part);
    }
    return steps;
  }
  const usedBy = (steps: Step[]) => steps.reduce((sum, s) => sum + (s.id === NONE ? 0 : loopsOf(s.id).uses), 0);
  /** All stitches of a row; null when that cannot be told. `before` is how many there are to work into. */
  function expand(items: Item[], before: number | null): Step[] | null {
    const steps: Step[] = [];
    const [only] = items;
    const wholeRow = items.length === 1 && 'id' in only && !only.said && only.id !== NONE;
    for (const item of wholeRow ? [{ ...only, count: { last: 0 } }] : items) {
      if (!isRest(item.count)) { steps.push(...once([item])); if (steps.length > MAX_COLS * 2) throw new TooLarge(); continue; }
      if (before === null) { report('unknownCount'); return null; }
      const part = once([{ ...item, count: 1 }]);
      const left = before - usedBy(steps) - item.count.last;
      const unit = usedBy(part);
      if (left < 0) { report('tooMany', { before }); return null; }
      if (unit === 0 || left % unit !== 0) { report('uneven', { left, unit }); return null; }
      for (let n = 0; n < left / unit; n++) steps.push(...part);
    }
    return steps;
  }

  // First the rows as they are written, then their stitches from the bottom up
  const rows = new Map<number, Row>();
  const fillers: { from: number; row: Row }[] = [];
  let castOn: number | null = null;
  let round = false;
  let open: Row[] = [];
  let sized = true;
  for (const [index, raw] of text.split(/\r?\n/).entries()) {
    line = index + 1;
    const said = comparable(raw, notation);
    if (said === '') { open = []; continue; }
    if (said.startsWith('†')) continue;
    const start = rows.size === 0 && PHRASES.castOn.exec(said);
    if (start) { castOn = Number(start[1]); continue; }
    const head = PHRASES.row.exec(said);
    if (!head) {
      // A long row may go on in the next line.
      if (open.length > 0 && /[,、;([]$/.test(open[0].body)) for (const row of open) row.body += ` ${said}`;
      else report('noRow', { text: said.slice(0, 30) });
      continue;
    }
    const numbers = numbersIn(head[1] ?? head[2] ?? head[3]);
    if (!numbers) { report('tooLarge'); sized = false; continue; }
    if (PHRASES.round.test(said)) round = true;
    const about = `${head[4] ?? ''} ${head[5] ?? ''} ${head[6] ?? ''}`;
    const side = PHRASES.back.test(about) ? 'back' : PHRASES.front.test(about) ? 'front' : null;
    const empty = PHRASES.empty.exec(about);
    const row = (): Row => ({ body: said.slice(head[0].length), line: index + 1, side, empty: empty && Number(empty[1]) });
    const like = PHRASES.likeRows.exec(said.slice(head[0].length));
    const sources = like && numbersIn(like[1]);
    open = [];
    numbers.forEach((n, i) => {
      const source = sources && rows.get(sources[i % sources.length]);
      if (rows.has(n)) report('doubleRow', { row: n });
      else if (sources && !source) report('unreadable', { text: said.slice(head[0].length) });
      else {
        const added = source ? { ...source, line: index + 1 } : row();
        rows.set(n, added);
        open.push(added);
      }
    });
    if (head[4]) fillers.push({ from: numbers[0], row: row() });
  }
  if (inRound && ![...rows.values()].some((r) => r.side === 'back')) round = true;
  line = undefined;
  const nothing: Pattern = { grid: { cols: 0, rows: 0, cells: new Uint8Array() }, stitches: [], firstRow: 1, round, problems };
  if (rows.size === 0) {
    if (problems.length === 0) report('nothing');
    return nothing;
  }
  const firstRow = Math.min(...rows.keys());
  const lastRow = Math.max(...rows.keys());
  for (const { from, row } of fillers) for (let n = from; n <= lastRow; n += 2) if (!rows.has(n)) rows.set(n, { ...row });

  const worked: { steps: Step[]; empty: number | null; back: boolean }[] = [];
  const missing: number[] = [];
  let before = castOn;
  /** After a row that could not be read, its stitch count is unknown for a known reason. */
  let lost = false;
  for (let n = firstRow; n <= lastRow; n++) {
    const row = rows.get(n);
    if (!row) { missing.push(n); before = null; lost = true; continue; }
    line = row.line;
    const back = !round && n % 2 === 0;
    if (!round && row.side && (row.side === 'back') !== back) report('wrongSide', { row: n });
    const total = PHRASES.total.exec(row.body);
    const faults = problems.filter((p) => p.blocking).length;
    let steps: Step[] | null = null;
    try {
      const items = parse(total ? row.body.slice(0, total.index) : row.body);
      const [first] = items;
      if (craft === 'crochet' && items.length > 1 && 'id' in first && first.id === 'ch' && first.plainOne) {
        items.shift();
        report('turningChain');
      }
      const readable = problems.filter((p) => p.blocking).length === faults;
      const dependent = lost && before === null && (items.some((i) => isRest(i.count)) || (items.length === 1 && 'id' in items[0] && !items[0].said));
      if (readable && items.length === 0) report('unreadable', { text: row.body || '—' });
      else if (readable && !dependent) steps = expand(items, before);
    } catch (e) {
      if (!(e instanceof TooLarge)) throw e;
      report('tooLarge');
      sized = false;
    }
    if (!steps) { before = null; lost = true; continue; }
    const used = usedBy(steps);
    const makes = steps.reduce((sum, s) => sum + (s.id === NONE ? 0 : loopsOf(s.id).makes), 0);
    if (before && used !== before) report('countDiffers', { before, used });
    if (total && Number(total[1]) !== makes) report('totalDiffers', { said: Number(total[1]), made: makes });
    if (back && CRAFTS[craft].reversed) {
      steps = steps.map((s) => {
        if (s.id === NONE || s.asSeen) return s;
        const other = wrongSide(s.id);
        if (other.asSeen) report('noReverse', { name: stitchById(s.id)!.name });
        return { ...s, id: other.id };
      });
    }
    before = makes || null;
    lost = false;
    worked[n] = { steps: steps.length === 1 && steps[0].id === NONE ? [] : steps, empty: row.empty, back };
  }
  line = undefined;
  if (missing.length > 0) report('missingRows', { rows: missing.length > 5 ? `${missing.slice(0, 5).join('、')}…` : missing.join('、') });

  // What concerns the whole text comes last.
  problems.sort((a, b) => (a.line ?? Infinity) - (b.line ?? Infinity) || 0);

  const widthOf = (id: string) => (id === NONE ? 1 : stitchById(id)?.width ?? 1);
  const widths = worked.map(({ steps }) => steps.reduce((sum, s) => sum + widthOf(s.id), 0));
  const cols = worked.reduce((most, { empty }, n) => Math.max(most, widths[n] + (empty ?? 0)), 0);
  if (sized && cols > MAX_COLS) report('tooLarge');
  if (problems.some((p) => p.blocking)) return nothing;
  const count = lastRow - firstRow + 1;
  const cells = new Uint8Array(cols * count).fill(NO_STITCH);
  const stitches: PlacedStitch[] = [];
  let centred = 0;
  worked.forEach(({ steps, empty, back }, n) => {
    if (steps.length === 0) return;
    const row = lastRow - n;
    if (empty === null && widths[n] < cols) centred++;
    let col = cols - (empty ?? Math.floor((cols - widths[n]) / 2));
    // Worked from the right on the front and from the left on the back
    for (const { id, yarn } of back ? steps.toReversed() : steps) {
      const width = widthOf(id);
      col -= width;
      if (id === NONE) continue;
      cells.fill(yarn, row * cols + col, row * cols + col + width);
      stitches.push({ col, row, id });
    }
  });
  if (centred > 0) report('centred', { rows: centred });
  return { grid: { cols, rows: count, cells }, stitches, firstRow, round, problems };
}
