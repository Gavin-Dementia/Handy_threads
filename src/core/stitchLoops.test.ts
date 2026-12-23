import { expect, test } from 'vitest';
import { CROCHET } from './crochet';
import { loopsOf } from './stitchLoops';
import { STITCHES } from './stitches';
import { wrongSide } from './wrongSide';

test('every decrease and increase uses and makes as many stitches as its hint says', () => {
  for (const { id, group, hint, width } of [...STITCHES, ...CROCHET]) {
    const said = /(加|減) (\d) 針/.exec(hint);
    const { uses, makes } = loopsOf(id);
    if (group === 'decrease' || group === 'increase') expect([id, makes - uses]).toEqual([id, Number(said![2]) * (said![1] === '減' ? -1 : 1)]);
    else if (id !== 'caston' && id !== 'bindoff') expect([id, uses, makes]).toEqual([id, width, width]);
  }
});
test('working from the back and looking at the front again gives the same stitch', () => {
  for (const { id } of STITCHES) {
    const { id: worked, asSeen } = wrongSide(id);
    if (!asSeen) expect([id, wrongSide(worked).id, loopsOf(worked)]).toEqual([id, id, loopsOf(id)]);
    else expect(worked).toBe(id);
  }
  expect(wrongSide('knit')).toEqual({ id: 'purl', asSeen: false });
  expect(wrongSide('c22l')).toEqual({ id: 'c22l', asSeen: true });
  expect(wrongSide('yo')).toEqual({ id: 'yo', asSeen: false });
});
