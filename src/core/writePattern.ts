import type { Chart, PlacedStitch } from './chart';
import { blankStitch, craftOf, traitsOf } from './craft';
import { NO_STITCH, TRANSPARENT } from './grid';
import { nameIn, WORDINGS, yarnLabels, type Notation } from './notations';
import { rowInstruction } from './rows';
import { loopsOf } from './stitchLoops';
import type { Design } from './types';
import { wrongSide } from './wrongSide';

interface Item { key: string; text: string; yarn: number | null; uses: number }
/** Longest sequence that is looked for when shortening repeats. */
const LONGEST = 40;

/** Puts sequences that follow each other in brackets: a b a b c → (a b) x2, c. */
function* shorten(items: Item[]): Generator<{ items: Item[]; times: number }> {
  for (let i = 0; i < items.length;) {
    let best = { size: 1, times: 1 };
    for (let size = 2; size <= Math.min(LONGEST, (items.length - i) / 2); size++) {
      let end = i + size;
      while (end < items.length && items[end].key === items[end - size].key) end++;
      const times = Math.floor((end - i) / size);
      if (times > 1 && times * size > best.times * best.size) best = { size, times };
    }
    yield { items: items.slice(i, i + best.size), times: best.times };
    i += best.size * best.times;
  }
}

/** A chart as a written pattern, row by row in working order. `firstRow` is the number of its lowest row. */
export function writePattern(
  { grid, stitches }: Pick<Chart, 'grid' | 'stitches'>, design: Pick<Design, 'craft' | 'blank' | 'yarns' | 'backgroundIndex' | 'construction'>, notation: Notation, firstRow = 1,
): string {
  const words = WORDINGS[notation];
  const craft = craftOf(design);
  const blank = blankStitch(design);
  const labels = yarnLabels(design.yarns);
  const coloured = grid.cells.some((c) => c < TRANSPARENT && c !== design.backgroundIndex);
  const names = new Map<string, string>();
  const nameOf = (id: string) => {
    if (!names.has(id)) names.set(id, nameIn(craft, notation, id));
    return names.get(id)!;
  };
  const [open, close] = words.brackets;
  const byRow = new Map<number, PlacedStitch[]>();
  for (const s of stitches) {
    if (!byRow.has(s.row)) byRow.set(s.row, []);
    byRow.get(s.row)!.push(s);
  }
  let marked = false;

  const lines: { number: number; side: 'front' | 'back' | null; empty: number | null; body: string }[] = [];
  let castOn = 0;
  for (let n = 1; n <= grid.rows; n++) {
    const number = n + firstRow - 1;
    const side = design.construction === 'round' ? null : number % 2 === 1 ? 'front' : 'back';
    const row = grid.rows - n;
    const { runs } = rowInstruction(grid, n, 'round', byRow.get(row));
    if (side === 'back') runs.reverse();
    const items = runs.map(({ yarnIndex, count, stitchId = blank }): Item => {
      if (yarnIndex === null) return { key: `- ${count}`, text: words.count(words.noStitch, count), yarn: null, uses: 0 };
      const worked = side === 'back' && traitsOf(design).reversed ? wrongSide(stitchId) : { id: stitchId, asSeen: false };
      if (worked.asSeen) marked = true;
      const name = nameOf(worked.id) + (worked.asSeen ? '†' : '');
      let text = words.count(name, count);
      // A stitch by itself would be read as a whole row of it.
      if (runs.length === 1 && count === 1 && text === name) text = `${name}${words.times}1`;
      const yarn = coloured && yarnIndex !== TRANSPARENT ? yarnIndex : null;
      return { key: `${yarn} ${text}`, text, yarn, uses: loopsOf(stitchId).uses * count };
    });
    if (n === 1) castOn = items.reduce((sum, i) => sum + i.uses, 0);
    let yarn: number | null = null;
    const write = (item: Item) => {
      if (item.yarn === null || item.yarn === yarn) return item.text;
      yarn = item.yarn;
      return `[${labels[yarn]}] ${item.text}`;
    };
    const body = [...shorten(items)].map(({ items: part, times }) => {
      if (times === 1) return part.map(write).join(words.separator);
      // Every round of the repeat starts with the same words.
      yarn = null;
      const text = part.map(write).join(words.separator);
      yarn = null;
      return `${open}${text}${close}${words.times}${times}`;
    }).join(words.separator);
    const cells = grid.cells.subarray(row * grid.cols, (row + 1) * grid.cols);
    const last = cells.findLastIndex((c) => c !== NO_STITCH);
    const whole = last === grid.cols - 1 && cells[0] !== NO_STITCH;
    lines.push({ number, side, empty: whole || last < 0 ? null : grid.cols - 1 - last, body: body || words.noStitch });
  }

  const text: string[] = castOn > 0 && firstRow === 1 ? [words.castOn(castOn, craft)] : [];
  for (let i = 0; i < lines.length;) {
    const { number, side, empty, body } = lines[i];
    let end = i + 1;
    while (end < lines.length && lines[end].body === body && lines[end].empty === empty) end++;
    const several = end - i > 1;
    text.push(words.row(several ? `${number}-${lines[end - 1].number}` : String(number), several, design.construction === 'round', several ? null : side, empty) + body);
    i = end;
  }
  if (marked) text.push(words.asSeen);
  return text.join('\n');
}
