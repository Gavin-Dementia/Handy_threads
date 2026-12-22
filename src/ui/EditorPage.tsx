import { layoutMotif } from '../core/layout';
import type { Project } from '../core/types';
import type { Platform } from '../platform/types';

export function EditorPage({ initial }: { initial: Project; platform: Platform }) {
  const { motifCols, motifRows } = layoutMotif(initial.design, initial.design.sizes[0].id);
  return <main data-testid="chart">圖案 {motifCols} 針 × {motifRows} 行</main>;
}
