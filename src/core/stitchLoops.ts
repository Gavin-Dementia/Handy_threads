import { stitchById } from './stitches';

/** How many stitches of the row below a symbol uses, and how many it leaves for the row above. */
export interface Loops { uses: number; makes: number }

const LOOPS: Record<string, [uses: number, makes: number]> = {
  k2tog: [2, 1], ssk: [2, 1], p2tog: [2, 1], ssp: [2, 1], k2togtbl: [2, 1],
  k3tog: [3, 1], sk2p: [3, 1], s2kp2: [3, 1], p3tog: [3, 1], sssp: [3, 1], dec4c: [4, 1], dec5: [5, 1],
  yo: [0, 1], yotw: [0, 1], m1l: [0, 1], m1r: [0, 1], m1p: [0, 1], kfb: [1, 2], inc3: [1, 3], inc5: [1, 5],
  caston: [0, 1], bindoff: [1, 0],
  sc2tog: [2, 1], sc3tog: [3, 1], scinc: [1, 2], scinc3: [1, 3],
};

/** Everything not listed keeps as many stitches as it is wide. */
export function loopsOf(id: string): Loops {
  const width = stitchById(id)?.width ?? 1;
  const [uses, makes] = LOOPS[id] ?? [width, width];
  return { uses, makes };
}
