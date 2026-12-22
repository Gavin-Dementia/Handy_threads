import { MAX_COLS, MAX_ROWS, validateSize } from './gauge';
import { layoutMotif } from './layout';
import type { Design } from './types';

/** Checks everything that decides how large the charts become. */
export function validateDesign(design: Design): 'invalid-number' | 'too-large' | null {
  for (const size of design.sizes) {
    const problem = validateSize(size, design.gauge);
    if (problem) return problem;
  }
  for (const size of design.sizes) {
    const { motifCols, motifRows } = layoutMotif(design, size.id);
    if (motifCols > MAX_COLS || motifRows > MAX_ROWS) return 'too-large';
  }
  return null;
}
