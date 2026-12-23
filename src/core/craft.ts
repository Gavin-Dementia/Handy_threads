import { CROCHET } from './crochet';
import { STITCHES, type Stitch } from './stitches';
import type { Craft, Design, Gauge } from './types';

/** Everything that differs between the crafts. Other code asks this table instead of the name of the craft. */
export interface CraftTraits {
  name: string;
  stitches: Stitch[];
  /** What an empty cell can stand for, the usual one first. */
  blanks: string[];
  firstGauge: Gauge;
  /** Yarn in one stitch, in stitch widths, while nothing was measured. */
  yarnFactor: number;
  /** Yarn not in use hangs loose behind the fabric. */
  hasFloats: boolean;
  /** Rows worked from the back need the opposite stitch, because the chart shows the front. */
  reversed: boolean;
  /** Where the drawings come from, when it is not the credit of the symbol set. */
  credit: string | null;
}

export const CRAFTS: Record<Craft, CraftTraits> = {
  knit: {
    name: '棒針', stitches: STITCHES, blanks: ['knit', 'purl'], firstGauge: { stitchesPer10cm: 20, rowsPer10cm: 28 },
    yarnFactor: 3, hasFloats: true, reversed: true, credit: null,
  },
  crochet: {
    name: '鉤針', stitches: CROCHET, blanks: ['sc'], firstGauge: { stitchesPer10cm: 16, rowsPer10cm: 18 },
    yarnFactor: 4, hasFloats: false, reversed: false, credit: '鉤針符號依國際慣例和 JIS L 0201 的畫法自行繪製',
  },
};

/** Projects from before there was a choice are knitted. */
export const craftOf = (design: Pick<Design, 'craft'>): Craft => design.craft ?? 'knit';
export const traitsOf = (design: Pick<Design, 'craft'>): CraftTraits => CRAFTS[craftOf(design)];

/** The stitch that an empty cell stands for. */
export const blankStitch = (design: Pick<Design, 'craft' | 'blank'>): string => {
  const { blanks } = traitsOf(design);
  return blanks.includes(design.blank) ? design.blank : blanks[0];
};
