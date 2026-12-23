import { expect, test } from 'vitest';
import { CRAFTS } from './craft';
import { comparable, NOTATIONS, stitchNames, tooTall } from './notations';
import type { Craft } from './types';

test('every notation names every stitch, and no name stands for two', () => {
  for (const craft of Object.keys(CRAFTS) as Craft[]) {
    for (const [notation] of NOTATIONS) {
      const names = stitchNames(craft, notation);
      expect(names.size).toBe(CRAFTS[craft].stitches.length);
      const all = [...[...names.values()].flat(), ...(craft === 'crochet' ? tooTall(notation) : [])].map((n) => comparable(n, notation).toLowerCase().replaceAll(' ', ''));
      expect(all.filter((n, i) => all.indexOf(n) !== i), `${craft} ${notation}`).toEqual([]);
      expect(all.every((n) => n.length > 0)).toBe(true);
    }
  }
});
test('the same word is another crochet stitch in America and in Britain', () => {
  expect(stitchNames('crochet', 'us').get('sc')![0]).toBe('sc');
  expect(stitchNames('crochet', 'uk').get('sc')![0]).toBe('dc');
  expect(tooTall('us')).toContain('dc');
  expect(tooTall('uk')).not.toContain('dc');
});
