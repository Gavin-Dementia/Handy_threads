// Symbols of Japanese charts (JIS L 0201 style), drawn for this project from the standard forms:
// the unbroken line is the stitch that lies on top, a dash below means purl.
import type { StitchPath } from './stitches';

const line = (d: string): StitchPath => ({ d, fill: false, stroke: true });
const DASH = line('M32,95H68');
/** k2tog and its relatives lean right; the others are the same turned over. */
const LEANS_RIGHT = 'M78,10L22,80M50,45L78,80';
const LEANS_LEFT = 'M22,10L78,80M50,45L22,80';
const LOOP = 'M22,84Q62,84 64,44Q64,14 48,14Q34,14 34,40Q36,84 78,84';

/** Front stitches run corner to corner, back stitches are hidden where they pass below. */
function cable(front: number, back: number, leans: 'left' | 'right', purlBack: boolean): StitchPath[] {
  const width = front + back;
  const x = (stitch: number) => Math.round((leans === 'left' ? stitch : width - stitch) * 100);
  const y = (height: number) => Math.round(84 - 74 * height);
  const strand = (bottom: number, top: number, from: number, to: number) => {
    const at = (t: number) => `${x(bottom + (top - bottom) * t)},${y(t)}`;
    return `M${at(from)}L${at(to)}`;
  };
  const over = Array.from({ length: front }, (_, i) => strand(back + i + 0.5, i + 0.5, 0, 1));
  const under = Array.from({ length: back }, (_, j) => {
    const first = (back - j) / width - 0.1;
    const last = (back + front - 1 - j) / width + 0.1;
    return (first > 0.05 ? strand(j + 0.5, front + j + 0.5, 0, first) : '') + (last < 0.95 ? strand(j + 0.5, front + j + 0.5, last, 1) : '');
  });
  const paths = [line(over.join('')), line(under.join(''))];
  if (purlBack) paths.push(line(Array.from({ length: back }, (_, j) => `M${x(j + 0.3)},96L${x(j + 0.7)},96`).join('')));
  return paths;
}

export const JAPANESE: Record<string, { paths: StitchPath[]; abbr: string }> = {
  knit: { paths: [line('M50,14V86')], abbr: '表目' },
  purl: { paths: [line('M18,50H82')], abbr: '裏目' },
  k1tbl: { paths: [line(LOOP)], abbr: 'ねじり目' },
  p1tbl: { paths: [line(LOOP), DASH], abbr: '裏目のねじり目' },
  sl1wyb: { paths: [line('M16,12L50,88L84,12')], abbr: 'すべり目' },
  sl1wyf: { paths: [line('M16,12L50,88L84,12M14,46H86')], abbr: '浮き目' },
  bobble: { paths: [line('M50,10C96,10 96,90 50,90C4,90 4,10 50,10ZM50,10V90M32,16V84M68,16V84')], abbr: '玉編み' },
  bindoff: { paths: [{ d: 'M12,50a38,24 0 1 0 76,0a38,24 0 1 0 -76,0Z', fill: true, stroke: false }], abbr: '伏せ目' },
  yo: { paths: [line('M18,50a32,36 0 1 0 64,0a32,36 0 1 0 -64,0Z')], abbr: 'かけ目' },
  k2tog: { paths: [line(LEANS_RIGHT)], abbr: '左上2目一度' },
  ssk: { paths: [line(LEANS_LEFT)], abbr: '右上2目一度' },
  p2tog: { paths: [line(LEANS_RIGHT), DASH], abbr: '裏目の左上2目一度' },
  ssp: { paths: [line(LEANS_LEFT), DASH], abbr: '裏目の右上2目一度' },
  k3tog: { paths: [line(`${LEANS_RIGHT}M50,45V80`)], abbr: '左上3目一度' },
  sk2p: { paths: [line(`${LEANS_LEFT}M50,45V80`)], abbr: '右上3目一度' },
  s2kp2: { paths: [line('M50,10V80M50,45L22,80M50,45L78,80')], abbr: '中上3目一度' },
  p3tog: { paths: [line(`${LEANS_RIGHT}M50,45V80`), DASH], abbr: '裏目の左上3目一度' },
  sssp: { paths: [line(`${LEANS_LEFT}M50,45V80`), DASH], abbr: '裏目の右上3目一度' },
  dec5: { paths: [line('M50,10V86M50,42L18,80M50,42L34,86M50,42L66,86M50,42L82,80')], abbr: '中上5目一度' },
  ...Object.fromEntries([[1, 1], [2, 1], [2, 2], [3, 3]].flatMap(([front, back]) =>
    (['l', 'r', 'lp', 'rp'] as const).map((kind) => {
      const left = kind[0] === 'l';
      const purl = kind.length === 2;
      const count = front === back ? `${front}目` : `${front}目と${back}目の`;
      return [`c${front}${back}${kind}`, {
        paths: cable(front, back, left ? 'left' : 'right', purl),
        abbr: `${left ? '右上' : '左上'}${count}交差${purl ? '（下は裏目）' : ''}`,
      }];
    }))),
};
