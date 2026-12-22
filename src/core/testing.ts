import type { Design, Project, Yarn } from './types';

export function makeYarn(id: string, color: [number, number, number]): Yarn {
  return { id, name: id, color, matchColor: color, symbol: '', ballLengthM: null, ballsOwned: null };
}

/** Test fixture: a valid design with three sizes and two yarns. */
export function makeDesign(overrides: Partial<Design> = {}): Design {
  return {
    source: 'image',
    imageDataUrl: 'data:image/png;base64,AAAA',
    imageAspect: 1,
    gauge: { stitchesPer10cm: 20, rowsPer10cm: 28 },
    sizes: [
      { id: 's', name: 'S', widthCm: 40, heightCm: 40 },
      { id: 'm', name: 'M', widthCm: 50, heightCm: 50 },
      { id: 'l', name: 'L', widthCm: 60, heightCm: 60 },
    ],
    mode: 'scale',
    motif: { baseSizeId: 's', widthCm: 24, topCm: 8, offsetXCm: 0 },
    yarns: [makeYarn('灰', [128, 128, 128]), makeYarn('白', [255, 255, 255])],
    backgroundIndex: 0,
    removeIsolated: false,
    technique: 'stranded',
    maxFloatCm: 2.5,
    stitchLengthCm: null,
    construction: 'flat',
    edits: {},
    shapes: {},
    stitches: {},
    symbolSet: 'us',
    outline: 'off',
    highlights: {},
    blank: 'knit',
    symbolStyle: { paper: null, ink: null, glow: [255, 221, 87] },
    ...overrides,
  };
}

/** Test fixture: a chart started without a picture, with one size 's'. */
export function makeBlankDesign(cols = 40, rows = 40, overrides: Partial<Design> = {}): Design {
  const { gauge } = makeDesign();
  return makeDesign({
    source: 'blank',
    imageDataUrl: '',
    motif: { baseSizeId: 's', widthCm: 1, topCm: 0, offsetXCm: 0 },
    sizes: [{ id: 's', name: 'S', widthCm: (cols * 10) / gauge.stitchesPer10cm, heightCm: (rows * 10) / gauge.rowsPer10cm }],
    ...overrides,
  });
}

export function makeProject(overrides: Partial<Project> = {}): Project {
  return {
    formatVersion: 1,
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
