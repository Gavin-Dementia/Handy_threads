import { useEffect, useRef } from 'react';
import { versionGrid } from '../core/blocks';
import { TRANSPARENT } from '../core/grid';
import type { Design, Version } from '../core/types';

const SIDE = 40;

/** A small picture of a block, in the proportions it will be knitted in. */
export function BlockIcon({ version, design }: { version: Version; design: Design }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const { cols, rows } = version;
  const { gauge, yarns } = design;
  useEffect(() => {
    const ctx = canvas.current!.getContext('2d');
    if (!ctx) return;
    const pixels = ctx.createImageData(cols, rows);
    versionGrid(version).cells.forEach((cell, i) => {
      if (cell !== TRANSPARENT) pixels.data.set([...yarns[cell].color, 255], i * 4);
    });
    ctx.putImageData(pixels, 0, 0);
  }, [version, yarns, cols, rows]);
  const [width, height] = [cols / gauge.stitchesPer10cm, rows / gauge.rowsPer10cm];
  const k = SIDE / Math.max(width, height);
  return <canvas ref={canvas} className="block-icon" width={cols} height={rows} style={{ width: Math.max(2, width * k), height: Math.max(2, height * k) }} aria-hidden="true" />;
}
