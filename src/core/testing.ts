import { encodeRuns } from './blocks';
import type { Block, Design, Placement, Project, Version, Yarn } from './types';

export function makeYarn(id: string, color: [number, number, number]): Yarn {
  return { id, name: id, color, symbol: '', ballLengthM: null, ballsOwned: null };
}

/** Test fixture: a version filled with one yarn, or with the given cells. */
export function makeVersion(id: string, cols: number, rows: number, fill: number | ArrayLike<number> = 1, sizeId: string | null = null): Version {
  const cells = typeof fill === 'number' ? new Uint8Array(cols * rows).fill(fill) : Uint8Array.from(fill);
  return { id, sizeId, cols, rows, runs: encodeRuns(cells, cols), edited: false };
}
export const makePlacement = (id: string, versionId: string, right: number, bottom: number, change: Partial<Placement> = {}): Placement =>
  ({ id, versionId, right, bottom, mirrored: false, turns: 0, turned: null, ...change });

/** A block of the white yarn with a version for every size of makeDesign. */
const picture: Block = {
  id: 'cat', name: '貓', pictureId: 'photo',
  versions: [makeVersion('v-s', 48, 67, 1, 's'), makeVersion('v-m', 60, 84, 1, 'm'), makeVersion('v-l', 72, 101, 1, 'l')],
};

/** Test fixture: a valid design with three sizes and two yarns. */
export function makeDesign(overrides: Partial<Design> = {}): Design {
  return {
    source: 'image',
    pictures: { photo: { dataUrl: 'data:image/png;base64,AAAA', aspect: 1 } },
    blocks: [picture],
    placements: {
      s: [makePlacement('p-s', 'v-s', 16, 23)], m: [makePlacement('p-m', 'v-m', 20, 28)], l: [makePlacement('p-l', 'v-l', 24, 33)],
    },
    gauge: { stitchesPer10cm: 20, rowsPer10cm: 28 },
    sizes: [
      { id: 's', name: 'S', widthCm: 40, heightCm: 40 },
      { id: 'm', name: 'M', widthCm: 50, heightCm: 50 },
      { id: 'l', name: 'L', widthCm: 60, heightCm: 60 },
    ],
    yarns: [makeYarn('灰', [128, 128, 128]), makeYarn('白', [255, 255, 255])],
    backgroundIndex: 0,
    technique: 'stranded',
    maxFloatCm: 2.5,
    stitchLengthCm: null,
    construction: 'flat',
    paint: {},
    shapes: {},
    stitches: {},
    symbolSet: 'us',
    outline: 'off',
    highlights: {},
    blank: 'knit',
    symbolStyle: { yarns: 'pale', paper: [255, 255, 255], ink: null, glow: [255, 221, 87] },
    ...overrides,
  };
}

/** Test fixture: a chart started without a picture, with one size 's'. */
export function makeBlankDesign(cols = 40, rows = 40, overrides: Partial<Design> = {}): Design {
  const { gauge } = makeDesign();
  return makeDesign({
    source: 'blank',
    pictures: {},
    blocks: [],
    placements: {},
    sizes: [{ id: 's', name: 'S', widthCm: (cols * 10) / gauge.stitchesPer10cm, heightCm: (rows * 10) / gauge.rowsPer10cm }],
    ...overrides,
  });
}

export function makeProject(overrides: Partial<Project> = {}): Project {
  return {
    formatVersion: 2,
    id: 'p1',
    name: '貓咪毛衣',
    updatedAt: '2026-12-22T00:00:00.000Z',
    design: makeDesign(),
    previousDesign: null,
    previousProgress: {},
    progress: {},
    ...overrides,
  };
}
