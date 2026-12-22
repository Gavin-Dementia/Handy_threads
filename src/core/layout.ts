import { gridSize } from './gauge';
import type { Design } from './types';

export interface Layout {
  cols: number;
  rows: number;
  motifCols: number;
  motifRows: number;
  originCol: number;
  originRow: number;
  oddMargin: boolean;
  overflow: boolean;
}

function sizeById(design: Design, id: string) {
  const size = design.sizes.find((s) => s.id === id);
  if (!size) throw new Error(`Unknown size: ${id}`);
  return size;
}

export function layoutMotif(design: Design, sizeId: string): Layout {
  const { gauge, motif } = design;
  const size = sizeById(design, sizeId);
  const { cols, rows } = gridSize(size, gauge);
  if (design.source === 'blank') {
    return { cols, rows, motifCols: cols, motifRows: rows, originCol: 0, originRow: 0, oddMargin: false, overflow: false };
  }
  const k = design.mode === 'scale' ? size.widthCm / sizeById(design, motif.baseSizeId).widthCm : 1;
  const stitches = (cm: number) => Math.round((cm * k * gauge.stitchesPer10cm) / 10);
  const rowsOf = (cm: number) => Math.round((cm * k * gauge.rowsPer10cm) / 10);

  const motifCols = Math.max(1, stitches(motif.widthCm));
  const motifRows = Math.max(1, rowsOf(motif.widthCm * design.imageAspect));
  const originCol = Math.floor((cols - motifCols) / 2) + stitches(motif.offsetXCm);
  const originRow = rowsOf(motif.topCm);
  return {
    cols,
    rows,
    motifCols,
    motifRows,
    originCol,
    originRow,
    oddMargin: (cols - motifCols) % 2 !== 0 && stitches(motif.offsetXCm) === 0,
    overflow:
      originCol < 0 || originRow < 0 || originCol + motifCols > cols || originRow + motifRows > rows,
  };
}

/** Which edit layer a size uses: its own when scaling, one shared layer when the motif is fixed. */
export function editKey(design: Design, sizeId: string): string {
  return design.mode === 'scale' ? sizeId : 'shared';
}
