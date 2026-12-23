import { traitsOf } from './craft';
import { stitchById, type Stitch } from './stitches';
import { symbolFor } from './symbolSets';
import type { Craft, Yarn } from './types';

/** The ways of writing a pattern. Everything that differs between them is in this file. */
export type Notation = 'zh' | 'us' | 'uk' | 'jp' | 'ru';
export const NOTATIONS: [Notation, string][] = [['zh', '中文'], ['us', '美式'], ['uk', '英式'], ['jp', '日式'], ['ru', '俄式']];

type Names = Record<string, string[]>;
/** The first name is written, the others are only read. */
const ENGLISH: Names = {
  knit: ['k', 'knit'], purl: ['p', 'purl'], k1tbl: ['k1 tbl', 'ktbl'], p1tbl: ['p1 tbl', 'ptbl'],
  sl1wyb: ['sl1 wyb', 'sl 1 wyib', 'sl 1 with yarn in back', 'sl 1'], sl1wyf: ['sl1 wyf', 'sl 1 wyif', 'sl 1 with yarn in front'],
  bobble: ['MB', 'bobble', 'make bobble'], caston: ['CO', 'cast on'], bindoff: ['BO', 'bind off', 'cast off'],
  yo: ['yo', 'yarn over', 'yfwd', 'yrn'], yotw: ['twisted yo'], garter: ['garter st'], slyo: ['sl1yo'], brk: ['brk'], k2togtbl: ['k2tog tbl'],
  ssk: ['ssk', 'skpo', 'skp', 'sl 1, k1, psso'], sk2p: ['sk2p', 'sk2po', 'sl 1, k2tog, psso'], s2kp2: ['s2kp2', 's2kp', 'cdd', 'sl 2, k1, p2sso'],
  m1l: ['M1L', 'm1'], kfb: ['kfb', 'k1fb', 'k1f&b'],
};
/** 2 over 2 stitches is a cable of 4; F and B say where the cable needle is held, T that the lower stitches are purled. */
const BRITISH_CABLES: Names = Object.fromEntries([[1, 1], [2, 1], [2, 2], [3, 3]].flatMap(([front, back]) =>
  ([['l', 'C', 'F'], ['r', 'C', 'B'], ['lp', 'T', 'F'], ['rp', 'T', 'B']] as const).map(([kind, letter, side]) =>
    [`c${front}${back}${kind}`, [`${letter}${front + back}${side}`]])));

const KNITTING: Record<Notation, Names> = {
  zh: {
    knit: ['下針', '下', '正針', '平針'], purl: ['上針', '上', '反針'], k1tbl: ['扭針', '下針扭針'], sl1wyb: ['滑針(線在後)', '滑針'],
    yo: ['空針', '空針(掛針)', '掛針', '加空針', '空加針'], bindoff: ['收針', '套收'],
    k2tog: ['左上二併針', '左上2併針', '左上二併一', '左上2併1'], ssk: ['右上二併針', '右上2併針', '右上二併一', '右上2併1'],
    k3tog: ['左上三併針', '左上3併針', '左上三併一', '左上3併1'], sk2p: ['右上三併針', '右上3併針', '右上三併一', '右上3併1'],
    s2kp2: ['中上三併針', '中上3併針', '中上三併一', '中上3併1'],
  },
  us: ENGLISH,
  uk: { ...ENGLISH, ...BRITISH_CABLES, caston: ['cast on'], bindoff: ['cast off'] },
  jp: { caston: ['作り目'], garter: ['ガーター編み'], yotw: ['ねじりかけ目'], m1l: ['左ねじり増し目'], m1r: ['右ねじり増し目'], knit: ['表目', '表編み'], purl: ['裏目', '裏編み'] },
  ru: { caston: ['набрать петлю'], bindoff: ['закрыть петлю'], knit: ['лиц.', 'лицевая', 'лиц'], purl: ['изн.', 'изнаночная', 'изн'] },
};
const CROCHET_US: Names = {
  sc: ['sc', 'single crochet'], ch: ['ch', 'chain'], slst: ['sl st', 'ss', 'slip stitch'], scblo: ['sc blo'], scflo: ['sc flo'],
  scinc: ['sc inc', 'inc', '2 sc in next st', '2 sc in same st'], scinc3: ['3 sc in next st', '3 sc in same st'], sc2tog: ['sc2tog', 'dec', 'sc dec'],
};
const CROCHETING: Record<Notation, Names> = {
  zh: {
    sc2tog: ['短針二併針', '短針2併針', '短針2併1'], sc3tog: ['短針三併針', '短針3併針', '短針3併1'], ch: ['鎖針', '辮子針'], slst: ['引拔針', '引拔'],
    scinc: ['短針加針', '一針放二短針', '1針放2短針'], scinc3: ['一針放三短針', '1針放3短針'], scblo: ['短針(外側半針)'], scflo: ['短針(內側半針)'],
  },
  us: CROCHET_US,
  uk: {
    sc: ['dc', 'double crochet'], ch: ['ch', 'chain'], slst: ['ss', 'sl st', 'slip stitch'], scblo: ['dc blo'], scflo: ['dc flo'],
    scinc: ['dc inc', 'inc', '2 dc in next st', '2 dc in same st'], scinc3: ['3 dc in next st', '3 dc in same st'], sc2tog: ['dc2tog', 'dec', 'dc dec'], sc3tog: ['dc3tog'],
  },
  jp: { sc: ['細編み', 'こま編み'], ch: ['くさり編み', '鎖編み', 'くさり'] },
  ru: {},
};

/** Crochet stitches taller than a cell, so there is no symbol for them yet. */
const TOO_TALL: Record<Notation, string[]> = {
  zh: ['中長針', '長針', '長長針', '三捲長針'], us: ['hdc', 'dc', 'tr', 'dtr'], uk: ['htr', 'tr', 'dtr', 'ttr'],
  jp: ['中長編み', '長編み', '長々編み'], ru: ['ссн', 'пссн', 'полустолбик с накидом', 'столбик с накидом'],
};
export const tooTall = (notation: Notation) => TOO_TALL[notation];

/** What the symbol charts of that country call it; their borrowed names are in other languages, so American ones step in. */
function usualName(stitch: Stitch, notation: Notation): string {
  if (notation === 'zh') return stitch.name;
  const symbol = notation === 'jp' || notation === 'ru' ? symbolFor(stitch, notation) : null;
  if (symbol && symbol.borrowedFrom === null) return symbol.abbr;
  return ENGLISH[stitch.id]?.[0] ?? stitch.abbr;
}

/** All names of all stitches of a craft; the first one is for writing. */
export function stitchNames(craft: Craft, notation: Notation): Map<string, string[]> {
  const own = (craft === 'knit' ? KNITTING : CROCHETING)[notation];
  return new Map(traitsOf({ craft }).stitches.map((s) => [s.id, own[s.id] ?? [usualName(s, notation)]]));
}
export const nameIn = (craft: Craft, notation: Notation, id: string): string =>
  stitchNames(craft, notation).get(id)?.[0] ?? stitchById(id)?.name ?? id;

const SIMPLIFIED = '针线钩锁并后复从长锁里层侧织环圆终结剩扭';
const TRADITIONAL = '針線鉤鎖併後複從長鎖裡層側織環圓終結剩扭';
/** Full-width letters and digits, and simplified Chinese, are read like the usual ones. */
export function comparable(text: string, notation: Notation): string {
  const plain = text.normalize('NFKC').replace(/＊|∗/g, '*').replace(/\s+/g, ' ').trim();
  return notation === 'zh' ? plain.replace(/./gu, (c) => TRADITIONAL[SIMPLIFIED.indexOf(c)] ?? c) : plain;
}

/** Names for the yarns that can be told apart, also when two have the same name. */
export function yarnLabels(yarns: Yarn[]): string[] {
  const labels: string[] = [];
  for (const { name } of yarns) {
    let label = name.replace(/\s+/g, ' ').trim() || '?';
    for (let n = 2; labels.includes(label); n++) label = `${name} (${n})`;
    labels.push(label);
  }
  return labels;
}

/** The fixed parts of a written pattern. */
export interface Wording {
  castOn(count: number, craft: Craft): string;
  /** `side` is missing where rows from both sides read the same; `empty` counts the cells right of the row. */
  row(numbers: string, plural: boolean, round: boolean, side: 'front' | 'back' | null, empty: number | null): string;
  count(name: string, count: number): string;
  /** Put after something that is repeated. */
  times: string;
  noStitch: string;
  separator: string;
  brackets: [string, string];
  asSeen: string;
}
const brackets = (parts: (string | null)[], [open, close]: [string, string], comma: string) => {
  const said = parts.filter((p) => p !== null);
  return said.length > 0 ? `${open}${said.join(comma)}${close}` : '';
};
const english: Wording = {
  castOn: (n, craft) => (craft === 'crochet' ? `Foundation: ${n} sts (add your turning chain).` : `Cast on ${n} sts.`),
  row: (numbers, plural, round, side, empty) =>
    `${round ? 'Rnd' : 'Row'}${plural ? 's' : ''} ${numbers}${brackets([side && (side === 'front' ? 'RS' : 'WS'), empty === null ? null : `right: ${empty} empty`], [' (', ')'], ', ')}: `,
  count: (name, n) => (/^[kp]$/.test(name) ? `${name}${n}` : /^(sc|dc)$/.test(name) && n > 1 ? `${name} ${n}` : n === 1 ? name : `${name} x${n}`),
  times: ' x', noStitch: 'no stitch', separator: ', ', brackets: ['(', ')'], asSeen: '† work it so that it looks like this from the right side.',
};
const times = (name: string, n: number) => (n === 1 ? name : `${name}×${n}`);
export const WORDINGS: Record<Notation, Wording> = {
  zh: {
    castOn: (n, craft) => (craft === 'crochet' ? `起針 ${n} 針（立針另外加）。` : `起針 ${n} 針。`),
    row: (numbers, _, round, side, empty) =>
      `第 ${numbers} ${round ? '圈' : '行'}${brackets([side && (side === 'front' ? '正面' : '反面'), empty === null ? null : `右邊空 ${empty}`], ['（', '）'], '，')}：`,
    count: (name, n) => (name === '下針' || name === '上針' || n > 1 ? `${name}×${n}` : name),
    times: '×', noStitch: '沒有針', separator: '、', brackets: ['（', '）'], asSeen: '† 反面行沒有對應的寫法，請織成正面看起來是這個針法。',
  },
  us: english,
  uk: english,
  jp: {
    castOn: (n, craft) => (craft === 'crochet' ? `作り目 ${n} 目（立ち上がりは別）。` : `作り目 ${n} 目。`),
    row: (numbers, _, round, side, empty) => `${numbers} ${round ? '周' : '段'}め${brackets([side && (side === 'front' ? '表' : '裏'), empty === null ? null : `右に ${empty} 目あき`], ['（', '）'], '、')}：`,
    count: times, times: '×', noStitch: '目なし', separator: '、', brackets: ['（', '）'], asSeen: '† 表から見てこの編み目になるように編む。',
  },
  ru: {
    castOn: (n) => `Набрать ${n} п.`,
    row: (numbers, plural, round, side, empty) =>
      `${round ? (plural ? 'Круговые ряды' : 'Круговой ряд') : plural ? 'Ряды' : 'Ряд'} ${numbers}${brackets([side && (side === 'front' ? 'лиц. сторона' : 'изн. сторона'), empty === null ? null : `справа пусто ${empty}`], [' (', ')'], ', ')}: `,
    count: times, times: '×', noStitch: 'нет петли', separator: ', ', brackets: ['(', ')'], asSeen: '† вязать так, чтобы с лицевой стороны получилась эта петля.',
  },
};

const NUMBERS = String.raw`\d+(?:\s*(?:[-–—~〜,、]|and|到|至|和|と|и)\s*\d+)*`;
/**
 * The words around the stitches, in all languages at once: they do not contradict each other.
 * Sticky, so that they only match where the reader has come to.
 */
export const PHRASES = {
  castOn: /^(?:cast on|co|foundation|起針|作り目|набрать)\D{0,20}?(\d+)/iu,
  /** 1: numbers, 2: all rows of that side, 3 and 4: what is said about the row. */
  row: new RegExp(String.raw`^(?:(?:第\s*)?(${NUMBERS})\s*(?:行|圈|[段周](?:め|目)?)|(?:rows?|rnds?|rounds?|(?:кругов[а-я]+ )?ряды?)\s*(${NUMBERS})|(${NUMBERS})(?=\s*[:.]))`
    + String.raw`(\s*(?:and|及|和|與)\s*(?:all|every|所有|每個)?\s*(?:following|other)?\s*(?:ws|rs|even|odd|反面|正面|偶數|奇數)\s*(?:rows?|行))?`
    + String.raw`\s*(?:\(([^)]*)\)|\b(rs|ws|right side|wrong side)\b)?\s*[:.]?\s*`, 'iu'),
  round: /^(?:第\s*)?[\d\s,、~-]*[圈周]|^r(?:ou)?nds?\b|^круг/iu,
  front: /正面|\brs\b|right side|表|лиц/iu,
  back: /反面|背面|\bws\b|wrong side|裏|изн/iu,
  empty: /(?:右邊空|right:|右に|справа пусто)\s*(\d+)/iu,
  likeRows: new RegExp(String.raw`^(?:rep(?:eat)?|work as|same as|重複|同|повторить)\s*第?\s*(?:rows?|rnds?|rounds?|ряды?)?\s*(${NUMBERS})\s*(?:行|圈|段)?\.?$`, 'iu'),
  total: /(?:[(\[]|\s[-–—=]\s?|共|總共|合計)\s*(\d+)\s*(?:stitches|sts|st|sc|dc|針|目|п)\.?\s*[)\]]?\.?\s*$/iu,
  repeat: /rep(?:eat)?\.?\s*(?:from\s*\*)?|(?:從|自)?\s*\*?\s*(?:起|開始)?\s*重複(?:\s*\*)?|\*\s*から|повт(?:орять|орить|\.)?\s*(?:от)?\s*\*?/iuy,
  toLast: /(?:to|until)\s*(?:the\s*)?last\s*(\d*)\s*(?:stitches|sts|st)\b|(?:織|鉤)?到(?:剩下?|最後)\s*(\d+)\s*針|残り\s*(\d+)\s*目まで|до последних\s*(\d+)\s*п(?:етель|\.)?/iuy,
  toEnd: /(?:to|until)\s*(?:the\s*)?end(?:\s*of\s*(?:the\s*)?(?:row|rnd|round))?|(?:in\s*)?(?:each|every)\s*(?:st|stitch)\b(?:\s*(?:across|around|to end))?|across|around|all sts|(?:織|鉤)?到(?:最後|底|完|行尾|結尾)|(?:を)?(?:最後|端)まで|до конца(?:\s*ряда)?/iuy,
  /** Said a certain number of times. */
  times: /[x×х]\s*(\d+)|(\d+)\s*(?:times|次|回|раза?)|(twice)/iuy,
  nextStitches: /in\s*(?:each\s*of\s*)?(?:the\s*)?next\s*(\d*)\s*(?:stitches|sts|st)\b/iuy,
  number: /(\d+)(?!\s*\/)\s*(?:(?:sts?|stitches)\b|針|目|п\.)?/iuy,
  more: /\s*more\b|\s*times more\b/iuy,
  afterRepeat: /\s*(?:を)?(?:繰り返す|くり返す)|\s*(?:rep(?:eat)?|重複)\b/iuy,
  turn: /(?:and\s*)?turn\b|翻面|編み地を返す|повернуть/iuy,
  joint: /(?:[\s,、;.。·]|and\b|then\b|然後|再|を)+/iuy,
};
