import { useEffect, useMemo, useState } from 'react';
import { composeChart, rasterizeMotif } from '../core/chart';
import { layoutMotif } from '../core/layout';
import type { Design, RgbaImage } from '../core/types';
import { decodeImage, toRgba } from './image';

/** Decodes the stored picture; keeps showing the previous one until a new one is ready. Nothing happens without one. */
export function useImage(dataUrl: string | null): { image: RgbaImage | null; failed: boolean } {
  const [state, setState] = useState<{ image: RgbaImage | null; failed: boolean }>({ image: null, failed: false });
  useEffect(() => {
    if (dataUrl === null) return;
    let current = true;
    decodeImage(dataUrl).then(toRgba).then(
      (image) => current && setState({ image, failed: false }),
      () => current && setState((s) => ({ ...s, failed: true })),
    );
    return () => { current = false; };
  }, [dataUrl]);
  return state;
}

/** Converts the picture only when something that affects the conversion changes. */
export function useChart(design: Design, image: RgbaImage, sizeId: string) {
  const { motifCols, motifRows } = layoutMotif(design, sizeId);
  const key = JSON.stringify([
    motifCols, motifRows, design.yarns.map((y) => y.matchColor), design.backgroundIndex, design.removeIsolated,
  ]);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` covers every input
  const motif = useMemo(() => rasterizeMotif(design, image, sizeId), [image, key]);
  const chart = useMemo(() => composeChart(design, motif, sizeId), [design, motif, sizeId]);
  return { ...chart, motif };
}
