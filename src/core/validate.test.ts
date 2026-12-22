import { expect, test } from 'vitest';
import { makeDesign } from './testing';
import { fitMotif, validateDesign } from './validate';

test('accepts a normal design', () => expect(validateDesign(makeDesign())).toBeNull());
test('checks every size', () => {
  const d = makeDesign();
  d.sizes[2] = { ...d.sizes[2], widthCm: 400 };
  expect(validateDesign(d)).toBe('too-large');
  d.sizes[2] = { ...d.sizes[2], widthCm: 0 };
  expect(validateDesign(d)).toBe('invalid-number');
});
test('limits the picture as well as the fabric', () => {
  const motif = { baseSizeId: 's', widthCm: 200, topCm: 0, offsetXCm: 0 };
  expect(validateDesign(makeDesign({ motif }))).toBe('too-large'); // 300 cm wide on L when scaling
  expect(validateDesign(makeDesign({ motif, mode: 'fixed' }))).toBeNull();
  expect(validateDesign(makeDesign({ motif, mode: 'fixed', imageAspect: 5 }))).toBe('too-large');
});

test('fitMotif shrinks an oversized picture and leaves others alone', () => {
  const tall = makeDesign({ imageAspect: 30 });
  expect(validateDesign(tall)).toBe('too-large');
  expect(validateDesign(fitMotif(tall))).toBeNull();
  const fine = makeDesign();
  expect(fitMotif(fine)).toBe(fine);
});
