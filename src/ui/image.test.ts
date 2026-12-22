import { expect, test } from 'vitest';
import { gridSize } from '../core/gauge';
import { newProject } from './image';

const picture = (width: number, height: number) => {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < data.length; i += 4) data.set([200, 100, 40, 255], i);
  return { width, height, data };
};
const ground = [{ id: 'a', name: '線 A', color: [245, 240, 230] as [number, number, number], symbol: '', ballLengthM: null, ballsOwned: null }];

test.each([[60, 65, 30], [40, 40, 24], [60, 80, 30]])('a picture of %i by %i that fits is placed whole on every size', (width, height, widthCm) => {
  const { design } = newProject('x', 'x', '', picture(width, height), { picks: [], ground, widthCm, sameSize: false, clean: false });
  for (const size of design.sizes) {
    const [placed] = design.placements[size.id];
    const version = design.blocks[0].versions.find((v) => v.id === placed.versionId)!;
    const { rows } = gridSize(size, design.gauge);
    expect(version.rows).toBeLessThanOrEqual(rows);
    expect(placed.bottom).toBeGreaterThanOrEqual(0);
    expect(rows - placed.bottom - version.rows).toBeGreaterThanOrEqual(0);
  }
});
