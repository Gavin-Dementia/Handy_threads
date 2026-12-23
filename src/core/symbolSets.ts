import { CROCHET_CROSSED } from './crochet';
import { JAPANESE } from './japanese';
import { RUSSIAN, RUSSIAN_STITCHES } from './russian';
import type { Stitch, StitchPath } from './stitches';

export type SymbolSet = 'us' | 'ru' | 'jp';
export const SYMBOL_SETS: SymbolSet[] = ['us', 'ru', 'jp'];

export interface StitchSymbol {
  paths: StitchPath[];
  abbr: string;
  /** The set this drawing is taken from when the chosen one has none of its own. */
  borrowedFrom: SymbolSet | null;
}

const FROM_RUSSIAN = new Set(RUSSIAN_STITCHES.map((s) => s.id));

export function symbolFor(stitch: Stitch, set: SymbolSet): StitchSymbol {
  const crossed = CROCHET_CROSSED[stitch.id];
  if (crossed && set !== 'us') return { paths: crossed.paths, abbr: crossed.abbr[set], borrowedFrom: null };
  const own = set === 'ru' ? RUSSIAN[stitch.id] : set === 'jp' ? JAPANESE[stitch.id] : undefined;
  if (own) return { ...own, borrowedFrom: null };
  const home = FROM_RUSSIAN.has(stitch.id) ? 'ru' : 'us';
  return { paths: stitch.paths, abbr: stitch.abbr, borrowedFrom: home === set ? null : home };
}
