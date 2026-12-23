// A chart shows the front of the fabric. In rows worked from the back, another stitch gives the same picture.

const PAIRS = [
  ['knit', 'purl'], ['k1tbl', 'p1tbl'], ['sl1wyb', 'sl1wyf'], ['k2tog', 'p2tog'], ['ssk', 'ssp'], ['k3tog', 'p3tog'], ['sk2p', 'sssp'],
];
const OTHER = new Map(PAIRS.flatMap(([a, b]) => [[a, b], [b, a]] as const));
/** Worked the same from both sides. */
const SAME = new Set(['yo', 'yotw', 'caston', 'bindoff', 'garter']);

/** What to work from the back for a stitch of the chart, and the other way round. `asSeen`: there is no name for it from the back. */
export function wrongSide(id: string): { id: string; asSeen: boolean } {
  const other = OTHER.get(id);
  return { id: other ?? id, asSeen: other === undefined && !SAME.has(id) };
}
