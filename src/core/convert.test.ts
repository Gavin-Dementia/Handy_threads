import { describe, expect, test } from 'vitest';
import { versionGrid } from './blocks';
import { setCells } from './chart';
import { addPicture, addVersion, convert, countsFor, isEmpty, matchColors, reconvert, recolor, rowsForCols } from './convert';
import { TRANSPARENT } from './grid';
import { turnShown } from './placing';
import { makeDesign, makeYarn } from './testing';
import type { Block, Design, PictureColor, Rgb, RgbaImage } from './types';

const gauge = { stitchesPer10cm: 20, rowsPer10cm: 28 };
const [GREY, WHITE, RED]: Rgb[] = [[128, 128, 128], [255, 255, 255], [200, 0, 0]];
/** One pixel per letter: g grey, w white, r red, . nothing. */
const image = (...lines: string[]): RgbaImage => ({
  width: lines[0].length,
  height: lines.length,
  data: Uint8ClampedArray.from(lines.join('').split('').flatMap((c) => (c === '.' ? [0, 0, 0, 0] : [...{ g: GREY, w: WHITE, r: RED }[c]!, 255]))),
});

describe('countsFor', () => {
  test('follows the gauge', () => {
    expect(countsFor(24, 1, gauge)).toEqual({ cols: 48, rows: 67 });
    expect(countsFor(24, 0.5, gauge)).toEqual({ cols: 48, rows: 34 });
    expect(countsFor(0.01, 1, gauge)).toEqual({ cols: 1, rows: 1 });
  });
  test('shrinks what is over the limit without distorting it', () => {
    const tall = countsFor(24, 30, gauge);
    expect(tall.rows).toBeLessThanOrEqual(800);
    expect(tall.rows).toBeGreaterThan(700);
    expect(tall.rows / tall.cols / 1.4).toBeCloseTo(30, -1);
    const wide = countsFor(9999, 0.01, gauge);
    expect(wide.cols).toBeLessThanOrEqual(500);
  });
});
test('rowsForCols keeps the proportions of the picture', () => {
  expect(rowsForCols(48, 1, gauge)).toBe(67);
  expect(rowsForCols(1, 0.01, gauge)).toBe(1);
});

describe('convert', () => {
  test('picks the closest yarn; background and see-through parts become transparent', () => {
    expect(convert(image('gwr', '.rr'), { cols: 3, rows: 2 }, [GREY, WHITE, RED], 0, false)).toEqual([[1, -1, 1, 1, 1, 2], [1, -1, 2, 2]]);
    expect(convert(image('gwr'), { cols: 3, rows: 1 }, [GREY, WHITE, RED], 2, false)).toEqual([[1, 0, 1, 1, 1, -1]]);
  });
  test('can remove single stitches', () => {
    const dotted = image('www', 'wrw', 'www');
    const counts = { cols: 3, rows: 3 };
    expect(convert(dotted, counts, [GREY, WHITE, RED], 0, false)[1]).toEqual([1, 1, 1, 2, 1, 1]);
    expect(convert(dotted, counts, [GREY, WHITE, RED], 0, true)[1]).toEqual([3, 1]);
  });
});

describe('pictures in a project', () => {
  const picture = { dataUrl: 'data:image/png;base64,CCCC', aspect: 1 };
  const photo = image('rw', 'gr');
  const options = { widthCm: 24, sameSize: false, clean: false };
  const counter = () => { let n = 0; return () => `n${++n}`; };
  const add = (o = {}, d = makeDesign(), base = 's') => addPicture(d, photo, picture, '花', base, { ...options, ...o }, counter());
  const sizes = (block: Block) => block.versions.map((v) => [v.sizeId, v.cols, v.rows]);

  test('get a version for every size, in proportion to its width or all the same', () => {
    expect(sizes(add().block)).toEqual([['s', 48, 67], ['m', 60, 84], ['l', 72, 101]]);
    expect(sizes(add({ sameSize: true }).block)).toEqual([['s', 48, 67], ['m', 48, 67], ['l', 48, 67]]);
    expect(sizes(add({ widthCm: 36 }, makeDesign(), 'l').block)).toEqual([['s', 48, 67], ['m', 60, 84], ['l', 72, 101]]);
  });
  test('use the yarns that are there and leave everything else alone', () => {
    const before = makeDesign();
    const { design, block } = add();
    expect(design.blocks).toEqual([...before.blocks, block]);
    expect(design.pictures[block.pictureId!]).toBe(picture);
    expect({ ...design, blocks: before.blocks, pictures: before.pictures }).toEqual(before);
    expect(new Set(versionGrid(block.versions[0]).cells)).toEqual(new Set([1, TRANSPARENT]));
  });
  test('may turn out completely transparent', () => {
    expect(isEmpty(add({}, makeDesign({ yarns: [makeYarn('線', [1, 1, 1])] })).block.versions[0])).toBe(true);
    expect(isEmpty(add().block.versions[0])).toBe(false);
  });
  test('converting again redoes one version with the current gauge and yarns', () => {
    let d = setCells(makeDesign(), 'v-s', [{ col: 0, row: 0 }], 0);
    d = turnShown(d, 's', 'p-s');
    d = { ...d, gauge: { stitchesPer10cm: 20, rowsPer10cm: 20 } };
    const after = reconvert(d, 'v-s', photo, 30, false);
    const [s, m] = after.blocks[0].versions;
    expect(s).toMatchObject({ id: 'v-s', sizeId: 's', cols: 30, rows: 30, edited: false });
    expect(versionGrid(s).cells[0]).toBe(TRANSPARENT);
    expect(m).toBe(d.blocks[0].versions[1]);
    // It lies on its side, so it has to be measured again
    expect(after.placements.s[0]).toMatchObject({ turns: 1, turned: { cols: 30, rows: 30 } });
  });
  test('another size can be made as well', () => {
    const d = addVersion(makeDesign(), 'cat', photo, 20, false, 'own');
    expect(d.blocks[0].versions).toHaveLength(4);
    expect(d.blocks[0].versions[3]).toMatchObject({ id: 'own', sizeId: null, cols: 20, rows: 28, edited: false });
  });
});
test('new yarns for the first picture convert every version again at its own size', () => {
  const d = recolor(makeDesign({ backgroundIndex: 1 }), image('rw', 'gr'), [makeYarn('a', RED), makeYarn('b', WHITE), makeYarn('c', GREY)]);
  expect([d.yarns.length, d.backgroundIndex]).toEqual([3, 0]);
  expect(d.blocks[0].versions.map((v) => [v.cols, v.rows])).toEqual([[48, 67], [60, 84], [72, 101]]);
  expect(new Set(versionGrid(d.blocks[0].versions[2]).cells)).toEqual(new Set([TRANSPARENT, 1, 2]));
});

test('new yarns are refused once anything else depends on the old ones', () => {
  const again = (d: Design) => recolor(d, image('rw', 'gr'), [makeYarn('a', RED)]);
  const base = makeDesign();
  const [block] = base.blocks;
  for (const d of [
    setCells(base, 's', [{ col: 1, row: 1 }], 1),
    { ...base, blocks: [block, { ...block, id: 'other' }] },
    { ...base, blocks: [{ ...block, versions: block.versions.map((v) => ({ ...v, edited: true })) }] },
    { ...base, blocks: [{ ...block, pictureId: null }] },
  ]) expect(again(d)).toBe(d);
  expect(again(base).yarns).toHaveLength(1);
});

describe('the colours of a picture', () => {
  const PINK: Rgb = [230, 120, 150];
  const yarn = (yarnId: string) => ({ yarnId });
  test('share a yarn that looks the same, and otherwise ask for a new one', () => {
    const { yarns } = makeDesign();
    expect(matchColors([[252, 253, 255], RED, [130, 127, 128], PINK], yarns, 20)).toEqual([yarn('白'), 'new', yarn('灰'), 'new']);
  });
  test('take the closest yarn once there is no room for new ones', () => {
    const { yarns } = makeDesign();
    expect(matchColors([RED, [250, 230, 235]], yarns, 1)).toEqual(['new', yarn('白')]);
    expect(matchColors([RED], [], 5)).toEqual(['new']);
  });

  const options = { widthCm: 1.5, sameSize: true, clean: false };
  const add = (colors: PictureColor[], d = makeDesign({ yarns: [makeYarn('灰', GREY), makeYarn('白', WHITE), makeYarn('紅', RED)] })) => {
    let n = 0;
    return addPicture(d, image('gwr', 'gwr', 'gwr'), { dataUrl: 'x', aspect: 1 }, '花', 's', { ...options, colors }, () => `n${n++}`);
  };
  const used = (block: Block) => new Set(versionGrid(block.versions[0]).cells);
  test('go to the chosen yarns, even when another yarn is closer', () => {
    const { block } = add([{ color: GREY, yarnId: '白' }, { color: WHITE, yarnId: '紅' }, { color: RED, yarnId: '紅' }]);
    expect(used(block)).toEqual(new Set([1, 2]));
    expect(block.colors).toHaveLength(3);
  });
  test('are see-through when left out or given to the background yarn', () => {
    const { block } = add([{ color: GREY, yarnId: '灰' }, { color: WHITE, yarnId: null }, { color: RED, yarnId: '紅' }]);
    expect(used(block)).toEqual(new Set([TRANSPARENT, 2]));
  });
  test('fall back to the closest yarn when theirs is gone', () => {
    expect(used(add([{ color: RED, yarnId: 'gone' }]).block)).toEqual(new Set([2]));
  });
  test('are remembered for converting again, and can be changed then', () => {
    const colors = [{ color: GREY, yarnId: '白' }, { color: WHITE, yarnId: '白' }, { color: RED, yarnId: '紅' }];
    const { design, block } = add(colors);
    const photo = image('gwr', 'gwr', 'gwr');
    const id = block.versions[0].id;
    const again = reconvert(design, id, photo, 6, false).blocks.at(-1)!;
    expect(used(again)).toEqual(new Set([1, 2]));
    const changed = colors.map((c) => ({ ...c, yarnId: '紅' }));
    const other = reconvert(design, id, photo, 6, false, changed).blocks.at(-1)!;
    expect(used(other)).toEqual(new Set([2]));
    expect(other.colors).toEqual(changed);
    expect(used({ ...block, versions: [addVersion(design, block.id, photo, 6, false, 'own').blocks.at(-1)!.versions.at(-1)!] })).toEqual(new Set([1, 2]));
  });
});

describe('removing single stitches', () => {
  const picture = { dataUrl: 'data:image/png;base64,CCCC', aspect: 1 };
  // A red speck on white
  const speck = image('wwww', 'wrww', 'wwww', 'wwww');
  const small = makeDesign({ gauge: { stitchesPer10cm: 10, rowsPer10cm: 10 }, sizes: [{ id: 's', name: 'S', widthCm: 4, heightCm: 4 }], blocks: [], placements: {}, pictures: {} });
  const add = (clean: boolean) => { let n = 0; return addPicture(small, speck, picture, '花', 's', { widthCm: 4, sameSize: false, clean }, () => `n${++n}`).design; };
  const yarns = [makeYarn('w', WHITE), makeYarn('r', RED)];
  const reds = (d: Design) => [...versionGrid(d.blocks[0].versions[0]).cells].filter((c) => c === 1).length;
  test('is remembered when yarns are chosen anew', () => {
    expect(reds(recolor(add(false), speck, yarns))).toBe(1);
    expect(reds(recolor(add(true), speck, yarns))).toBe(0);
  });
  test('follows the latest conversion', () => {
    const again = (from: boolean, to: boolean) => { const d = add(from); return reconvert(d, d.blocks[0].versions[0].id, speck, 4, to); };
    expect(reds(recolor(again(true, false), speck, yarns))).toBe(1);
    expect(reds(recolor(again(false, true), speck, yarns))).toBe(0);
    expect(addVersion(add(false), add(false).blocks[0].id, speck, 4, true, 'own').blocks[0].clean).toBe(true);
  });
});
