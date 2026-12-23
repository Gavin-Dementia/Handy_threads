import { traitsOf } from './craft';
import { NO_STITCH } from './grid';
import type { Design, Grid } from './types';

const SPARE = 1.1;

export interface YarnEstimate {
  yarnIndex: number;
  stitches: number;
  lengthM: number;
  shortageM: number;
  rough: boolean;
}
export interface Float {
  row: number;
  startCol: number;
  endCol: number;
  yarnIndex: number;
}

const stitchWidthCm = (design: Design) => 10 / design.gauge.stitchesPer10cm;

/** Every stretch where a colour is carried behind others, within one row. */
function* floats(grid: Grid): Generator<Float> {
  for (let row = 0; row < grid.rows; row++) {
    const lastUse = new Map<number, number>();
    for (let col = 0; col < grid.cols; col++) {
      const yarnIndex = grid.cells[row * grid.cols + col];
      if (yarnIndex === NO_STITCH) {
        lastUse.clear(); // separate pieces are knitted with separate yarn
        continue;
      }
      const last = lastUse.get(yarnIndex);
      if (last !== undefined && col - last > 1) yield { row, startCol: last + 1, endCol: col - 1, yarnIndex };
      lastUse.set(yarnIndex, col);
    }
  }
}

/** Crocheted over, or left hanging in intarsia, yarn does not float behind the fabric. */
const carriesYarn = (design: Design) => design.technique === 'stranded' && traitsOf(design).hasFloats;
const floatCm = (f: Float, design: Design) => (f.endCol - f.startCol + 1) * stitchWidthCm(design);

export function findLongFloats(grid: Grid, design: Design): Float[] {
  if (!carriesYarn(design)) return [];
  return [...floats(grid)].filter((f) => floatCm(f, design) > design.maxFloatCm + 1e-9);
}

export function estimateYarn(grid: Grid, design: Design): YarnEstimate[] {
  const perStitch = design.stitchLengthCm ?? stitchWidthCm(design) * traitsOf(design).yarnFactor;
  const stitches = design.yarns.map(() => 0);
  const carriedCm = design.yarns.map(() => 0);
  for (const c of grid.cells) if (c !== NO_STITCH) stitches[c]++;
  if (carriesYarn(design)) {
    for (const f of floats(grid)) carriedCm[f.yarnIndex] += floatCm(f, design);
  }
  return design.yarns
    .map((yarn, yarnIndex) => {
      const lengthM = ((stitches[yarnIndex] * perStitch + carriedCm[yarnIndex]) * SPARE) / 100;
      const known = yarn.ballLengthM !== null && yarn.ballsOwned !== null;
      return {
        yarnIndex,
        stitches: stitches[yarnIndex],
        lengthM,
        shortageM: known ? Math.max(0, lengthM - yarn.ballLengthM! * yarn.ballsOwned!) : 0,
        rough: design.stitchLengthCm === null,
      };
    })
    .filter((e) => e.stitches > 0);
}
