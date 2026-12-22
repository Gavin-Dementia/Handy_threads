// Symbols as printed in Russian knitting charts, drawn for this project from the common conventions:
// V joins stitches knitwise, Λ purlwise, < and > through the back loop; a digit says how many.
import type { Stitch, StitchPath } from './stitches';

export type SymbolSet = 'us' | 'ru';

const line = (d: string): StitchPath => ({ d, fill: false, stroke: true });
const solid = (d: string): StitchPath => ({ d, fill: true, stroke: false });
const dot = (x: number, y: number, r: number) =>
  solid(`M${x - r},${y}a${r},${r} 0 1 0 ${2 * r},0a${r},${r} 0 1 0 ${-2 * r},0Z`);
const two = (x: number, y: number) => line(`M${x - 7},${y - 8}q0,-8 7,-8q7,0 7,8q0,6 -14,24h15`);
const three = (x: number, y: number) =>
  line(`M${x - 7},${y - 12}q2,-4 7,-4q7,0 7,7q0,8 -8,8q9,0 9,9q0,9 -9,9q-6,0 -8,-5`);

const V = line('M8,14L50,94L92,14');
const TENT = line('M8,90L50,8L92,90');
const LEFT = line('M88,14L14,50L88,86');
const RIGHT = line('M12,14L86,50L12,86');
const YARN_OVER = 'M28,16V56a22,22 0 0 0 44,0V16';

/** A cable: the slanted line leans the way the front stitches travel, purls get a dash. */
function cable(front: number, back: number, leans: 'left' | 'right', purlBack: boolean): StitchPath[] {
  const end = (front + back) * 100;
  const turn = (leans === 'left' ? front : back) * 100;
  const slant = leans === 'left'
    ? `M0,8H${turn - 30}L${turn + 30},92H${end}`
    : `M0,92H${turn - 30}L${turn + 30},8H${end}`;
  const marks = Array.from({ length: front + back }, (_, i) => {
    const isFront = leans === 'left' ? i < front : i >= back;
    // Kept clear of the slanted line, towards the outside.
    const x = i * 100 + 50 + (i * 100 < turn ? -12 : 12);
    return purlBack && !isFront ? `M${x - 18},50h36` : `M${x},26V74`;
  });
  return [line(slant), line(marks.join(''))];
}

export const RUSSIAN: Record<string, { paths: StitchPath[]; abbr: string }> = {
  purl: { paths: [line('M18,50H82')], abbr: 'изн.' },
  k1tbl: { paths: [line('M80,24L20,50L80,76')], abbr: 'лиц. скрещ.' },
  p1tbl: { paths: [line('M20,24L80,50L20,76')], abbr: 'изн. скрещ.' },
  sl1wyb: { paths: [line('M20,18L80,84')], abbr: 'снять, нить за работой' },
  sl1wyf: { paths: [line('M20,18L80,84'), dot(24, 78, 7)], abbr: 'снять, нить перед работой' },
  // The American U would read as a yarn over here.
  caston: { paths: [line('M50,24V76M24,50H76M14,90H86')], abbr: 'набрать петлю，自訂' },
  bobble: { paths: [dot(50, 50, 25)], abbr: 'шишечка' },
  yo: { paths: [line(YARN_OVER)], abbr: 'накид' },
  k2tog: { paths: [V, two(50, 26)], abbr: '2 п. вместе лиц.' },
  ssk: { paths: [line('M50,10V88M22,48L50,88L78,48')], abbr: 'протяжка' },
  p2tog: { paths: [TENT, two(50, 72)], abbr: '2 п. вместе изн.' },
  ssp: { paths: [RIGHT, two(26, 50)], abbr: '2 п. вместе изн. скрещ.' },
  k3tog: { paths: [V, three(50, 26)], abbr: '3 п. вместе лиц.' },
  sk2p: { paths: [line('M50,90V12M22,52L50,12L78,52')], abbr: 'двойная протяжка' },
  s2kp2: { paths: [line('M12,86L50,14L88,86Z')], abbr: '3 п. вместе, средняя сверху' },
  p3tog: { paths: [TENT, three(50, 72)], abbr: '3 п. вместе изн.' },
  m1l: { paths: [line('M78,14L24,38L78,62'), line('M14,74Q50,100 86,74')], abbr: '1 лиц. скрещ. из протяжки' },
  m1p: { paths: [line('M22,14L76,38L22,62'), line('M14,74Q50,100 86,74')], abbr: '1 изн. скрещ. из протяжки' },
  ...Object.fromEntries([[1, 1], [2, 1], [2, 2]].flatMap(([front, back]) =>
    (['l', 'r', 'lp', 'rp'] as const).map((kind) => [
      `c${front}${back}${kind}`,
      {
        paths: cable(front, back, kind[0] === 'l' ? 'left' : 'right', kind.length === 2),
        abbr: `${front}×${back} ${kind[0] === 'l' ? 'влево' : 'вправо'}${kind.length === 2 ? ', изн.' : ''}`,
      },
    ]))),
};

/** Common in Russian charts and missing from the American list; both sets draw them alike. */
export const RUSSIAN_STITCHES: Stitch[] = [
  {
    id: 'garter', name: '起伏針', abbr: 'платочная', group: 'basic', width: 1,
    hint: '正面和反面都織下針', paths: [line('M24,18L76,82M76,18L24,82')],
  },
  {
    id: 'slyo', name: '滑針加掛線', abbr: 'снять с накидом', group: 'basic', width: 1,
    hint: '以上針方向滑 1 針，同時掛一條線在上面（元寶針用）',
    paths: [line('M14,14V48a18,18 0 0 0 36,0V14'), line('M56,90L92,54')],
  },
  {
    id: 'brk', name: '元寶下針', abbr: 'с накидом вместе лиц.', group: 'basic', width: 1,
    hint: '把針圈和掛在上面的線一起織下針', paths: [line('M10,38L50,92L90,38'), line('M34,8V40a16,16 0 0 0 32,0V8')],
  },
  {
    id: 'k2togtbl', name: '扭針右上二併針', abbr: '2 п. вместе лиц. скрещ.', group: 'decrease', width: 1,
    hint: '從後側入針，2 針一起織下針，向左傾，減 1 針', paths: [LEFT, two(74, 50)],
  },
  {
    id: 'yotw', name: '扭空針', abbr: 'накид скрещ.', group: 'increase', width: 1,
    hint: '掛 1 針，下一行從後側入針扭織，不留洞，加 1 針', paths: [line('M28,24V58a22,22 0 0 0 44,0V24M22,10H78')],
  },
];

export interface StitchSymbol {
  paths: StitchPath[];
  abbr: string;
  /** The Russian set has no symbol of its own, so the American one is shown. */
  borrowed: boolean;
}

const EXTRA = new Set(RUSSIAN_STITCHES.map((s) => s.id));

export function symbolFor(stitch: Stitch, set: SymbolSet): StitchSymbol {
  const russian = set === 'ru' ? RUSSIAN[stitch.id] : undefined;
  if (russian) return { ...russian, borrowed: false };
  return { paths: stitch.paths, abbr: stitch.abbr, borrowed: set === 'ru' && !EXTRA.has(stitch.id) };
}
