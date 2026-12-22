import { validateSize } from './gauge';
import type { Design } from './types';

/** Checks everything that decides how large the charts become. Blocks are limited where they are made. */
export function validateDesign(design: Design): 'invalid-number' | 'too-large' | null {
  for (const size of design.sizes) {
    const problem = validateSize(size, design.gauge);
    if (problem) return problem;
  }
  return null;
}
