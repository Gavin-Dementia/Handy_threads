import { expect, test } from 'vitest';
import { stitchById, STITCHES } from './stitches';

test('ids are unique and every symbol can be drawn', () => {
  expect(new Set(STITCHES.map((s) => s.id)).size).toBe(STITCHES.length);
  for (const s of STITCHES) expect(s.paths.length, s.id).toBeGreaterThan(0);
});
test('mirrored stitches point back at each other and have the same width', () => {
  for (const s of STITCHES.filter((x) => x.mirror)) {
    expect(stitchById(s.mirror!)?.mirror, s.id).toBe(s.id);
    expect(stitchById(s.mirror!)?.width, s.id).toBe(s.width);
  }
});
test('no two stitches look the same on the chart', () => {
  const looks = new Map<string, string[]>();
  for (const s of STITCHES) {
    const look = JSON.stringify([s.width, s.paths]);
    looks.set(look, [...(looks.get(look) ?? []), s.id]);
  }
  expect([...looks.values()].filter((ids) => ids.length > 1)).toEqual([]);
});
