import { nearestLab, srgbToOklab } from './color';
import type { Rgb, RgbaImage } from './types';

const MAX_SAMPLES = 10_000;
const MAX_COLORS = 12;
/** Closer than this, two colours look the same, as at the soft edge of a cut-out picture. */
const VISIBLE = 0.02;
/** Pictures smaller than this may have been drawn pixel by pixel, where every one counts. */
const PIXEL_ART = 64;
/** Difference between two sides that makes an edge, out of 441 between black and white. */
const EDGE = 48;
const distance = (a: Rgb, b: Rgb) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;

/**
 * Whether a pixel only mixes what lies left and right of it, or above and below: the soft edge between two colours.
 * Strips of a colour of their own are wider than the few pixels looked at, unless they are too thin to be knitted.
 */
function isMixed({ width, height, data }: RgbaImage, x: number, y: number, reach: number): boolean {
  const at = (px: number, py: number): Rgb | null => {
    const p = (py * width + px) * 4;
    return px < 0 || px >= width || py < 0 || py >= height || data[p + 3] < 128 ? null : [data[p], data[p + 1], data[p + 2]];
  };
  const own = at(x, y)!;
  const between = (a: Rgb | null, b: Rgb | null) => {
    if (!a || !b) return false;
    const length = Math.sqrt(distance(a, b));
    if (length < EDGE) return false;
    const along = own.reduce((sum, v, i) => sum + (v - a[i]) * (b[i] - a[i]), 0) / length;
    const aside = Math.sqrt(Math.max(0, distance(own, a) - along ** 2));
    return along > 4 && along < length - 4 && aside < Math.max(4, length * 0.08);
  };
  return between(at(x - reach, y), at(x + reach, y)) || between(at(x, y - reach), at(x, y + reach));
}

/** Finds representative colours, most common first. Deterministic: no random seeding. */
export function extractPalette(image: RgbaImage, count: number): Rgb[] {
  const wanted = Math.min(MAX_COLORS, Math.max(1, Math.floor(count)));
  const total = image.width * image.height;
  const step = Math.max(1, total / MAX_SAMPLES);
  const [all, pure]: Rgb[][] = [[], []];
  const reach = Math.max(2, Math.round(Math.max(image.width, image.height) / 200));
  const tiny = Math.min(image.width, image.height) < PIXEL_ART;
  for (let s = 0; s < total; s += step) {
    const i = Math.floor(s);
    const p = i * 4;
    if (image.data[p + 3] < 128) continue;
    const color: Rgb = [image.data[p], image.data[p + 1], image.data[p + 2]];
    all.push(color);
    if (!tiny && !isMixed(image, i % image.width, Math.floor(i / image.width), reach)) pure.push(color);
  }
  // A picture that is all edges has no other colours to offer.
  const rgbs = pure.length > all.length / 10 ? pure : all;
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
