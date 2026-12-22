import { nearestLab, srgbToOklab } from './color';
import type { Rgb, RgbaImage } from './types';

const MAX_SAMPLES = 10_000;
const MAX_COLORS = 12;
/** Closer than this, two colours look the same, as at the soft edge of a cut-out picture. */
const VISIBLE = 0.02;
const distance = (a: Rgb, b: Rgb) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;

/** Finds representative colours, most common first. Deterministic: no random seeding. */
export function extractPalette(image: RgbaImage, count: number): Rgb[] {
  const wanted = Math.min(MAX_COLORS, Math.max(1, Math.floor(count)));
  const total = image.width * image.height;
  const step = Math.max(1, total / MAX_SAMPLES);
  const rgbs: Rgb[] = [];
  for (let s = 0; s < total; s += step) {
    const p = Math.floor(s) * 4;
    if (image.data[p + 3] >= 128) rgbs.push([image.data[p], image.data[p + 1], image.data[p + 2]]);
  }
  if (rgbs.length === 0) return [[255, 255, 255]];

  const labs = rgbs.map(srgbToOklab);
  const mean = (members: Rgb[]) =>
    [0, 1, 2].map((c) => members.reduce((sum, m) => sum + m[c], 0) / members.length) as Rgb;

  // Farthest-point seeding
  const overall = mean(labs);
  const closest = labs.reduce((a, b) => (distance(b, overall) < distance(a, overall) ? b : a));
  const centers: Rgb[] = [closest];
  while (centers.length < wanted) {
    let far = -1;
    let farDistance = VISIBLE ** 2;
    labs.forEach((lab, i) => {
      const d = Math.min(...centers.map((c) => distance(lab, c)));
      if (d > farDistance) {
        farDistance = d;
        far = i;
      }
    });
    if (far < 0) break;
    centers.push(labs[far]);
  }

  let groups: number[][] = [];
  for (let round = 0; round < 20; round++) {
    groups = centers.map(() => []);
    labs.forEach((lab, i) => groups[nearestLab(lab, centers)].push(i));
    let moved = 0;
    groups.forEach((g, i) => {
      if (g.length === 0) return;
      const next = mean(g.map((m) => labs[m]));
      moved += distance(next, centers[i]);
      centers[i] = next;
    });
    if (moved < 1e-10) break;
  }

  return groups
    .filter((g) => g.length > 0)
    .sort((a, b) => b.length - a.length)
    .map((g) => mean(g.map((m) => rgbs[m])).map(Math.round) as Rgb);
}

/** Whether a picture had its background removed. A few clear pixels at a soft edge do not count. */
export function isCutOut({ width, height, data }: RgbaImage): boolean {
  let clear = 0;
  for (let i = 3; i < data.length; i += 4) if (data[i] < 128) clear++;
  return clear > width * height * 0.02;
}
