// Crochet stitches no taller than a single crochet, so that a cell of the chart is a stitch.
// Drawn for this project from the common international and Japanese (JIS) conventions. American names.
import type { Stitch, StitchPath } from './stitches';

const line = (d: string): StitchPath => ({ d, fill: false, stroke: true });
const solid = (d: string): StitchPath => ({ d, fill: true, stroke: false });
const PLUS = 'M50,18V82M18,50H82';
const CROSS = 'M24,24L76,76M76,24L24,76';
/** Two or three legs that meet above (stitches worked together) or below (stitches worked into one). */
const TOGETHER = 'M12,88L50,12L88,88';
const APART = 'M12,12L50,88L88,12';
const BELOW = 'M20,94H80';
const ABOVE = 'M20,6H80';

export const CROCHET: Stitch[] = [
  { id: 'sc', name: '短針', abbr: 'sc', group: 'basic', width: 1, hint: '入針鉤出線，再一次鉤過兩個線圈', paths: [line(PLUS)] },
  { id: 'ch', name: '鎖針', abbr: 'ch', group: 'basic', width: 1, hint: '鉤線穿過針上的線圈，跳過下面一針', paths: [line('M12,50a38,20 0 1 0 76,0a38,20 0 1 0 -76,0Z')] },
  { id: 'slst', name: '引拔針', abbr: 'sl st', group: 'basic', width: 1, hint: '入針後一次鉤過所有線圈，比短針矮', paths: [solid('M34,50a16,16 0 1 0 32,0a16,16 0 1 0 -32,0Z')] },
  { id: 'scblo', name: '短針（外側半針）', abbr: 'sc blo', group: 'basic', width: 1, hint: '只挑離自己較遠的半針鉤短針，表面會留下一條線', paths: [line(PLUS), line(BELOW)] },
  { id: 'scflo', name: '短針（內側半針）', abbr: 'sc flo', group: 'basic', width: 1, hint: '只挑離自己較近的半針鉤短針', paths: [line(PLUS), line(ABOVE)] },
  { id: 'sc2tog', name: '短針二併針', abbr: 'sc2tog', group: 'decrease', width: 1, hint: '2 針短針併成 1 針，減 1 針', paths: [line(TOGETHER), line('M36,66H64')] },
  { id: 'sc3tog', name: '短針三併針', abbr: 'sc3tog', group: 'decrease', width: 1, hint: '3 針短針併成 1 針，減 2 針', paths: [line(TOGETHER), line('M50,12V88')] },
  { id: 'scinc', name: '短針加針', abbr: 'sc inc', group: 'increase', width: 1, hint: '在同一針裡鉤 2 針短針，加 1 針', paths: [line(APART), line('M36,34H64')] },
  { id: 'scinc3', name: '一針放三短針', abbr: '3 sc in 1', group: 'increase', width: 1, hint: '在同一針裡鉤 3 針短針，加 2 針', paths: [line(APART), line('M50,12V88')] },
];

/** Where Japanese and Russian charts draw a stitch differently: × instead of +. */
export const CROCHET_CROSSED: Record<string, { paths: StitchPath[]; abbr: Record<'jp' | 'ru', string> }> = {
  sc: { paths: [line(CROSS)], abbr: { jp: '細編み', ru: 'сбн' } },
  ch: { paths: [line('M12,50a38,20 0 1 0 76,0a38,20 0 1 0 -76,0Z')], abbr: { jp: 'くさり編み', ru: 'вп' } },
  slst: { paths: [solid('M34,50a16,16 0 1 0 32,0a16,16 0 1 0 -32,0Z')], abbr: { jp: '引き抜き編み', ru: 'сс' } },
  scblo: { paths: [line(CROSS), line(BELOW)], abbr: { jp: '細編みのすじ編み', ru: 'сбн за заднюю стенку' } },
  scflo: { paths: [line(CROSS), line(ABOVE)], abbr: { jp: '細編み（手前半目）', ru: 'сбн за переднюю стенку' } },
  sc2tog: { paths: [line(TOGETHER), line('M36,66H64')], abbr: { jp: '細編み2目一度', ru: '2 сбн вместе' } },
  sc3tog: { paths: [line(TOGETHER), line('M50,12V88')], abbr: { jp: '細編み3目一度', ru: '3 сбн вместе' } },
  scinc: { paths: [line(APART), line('M36,34H64')], abbr: { jp: '細編み2目編み入れる', ru: '2 сбн в одну петлю' } },
  scinc3: { paths: [line(APART), line('M50,12V88')], abbr: { jp: '細編み3目編み入れる', ru: '3 сбн в одну петлю' } },
};
