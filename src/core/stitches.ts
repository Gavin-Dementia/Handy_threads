// Symbol outlines: cyc-svgs by Leif Rogers (MIT), after the Craft Yarn Council chart symbols.
// Source: Craft Yarn Council of America's www.YarnStandards.com. See THIRD_PARTY_NOTICES.md.
// Chinese names and hints were written for this project.

import { CROCHET } from './crochet';
import { RUSSIAN_STITCHES } from './russian';

export type StitchGroup = 'basic' | 'decrease' | 'increase' | 'cable';
export interface StitchPath { d: string; fill: boolean; stroke: boolean }
export interface Stitch {
  id: string; name: string; abbr: string; hint: string; group: StitchGroup;
  /** Chart cells covered. */
  width: number;
  /** The stitch that leans the other way. */
  mirror?: string;
  /** Drawn in a box 100 × width wide and 100 high. */
  paths: StitchPath[];
}

/** For knitting. */
export const STITCHES: Stitch[] = [
  {
    id: 'knit', name: '下針', abbr: 'k', group: 'basic', width: 1,
    hint: '正面織下針，反面織上針',
    paths: [{ d: 'M50,18V82', fill: false, stroke: true }],
  },
  {
    id: 'purl', name: '上針', abbr: 'p', group: 'basic', width: 1,
    hint: '正面織上針，反面織下針',
    paths: [
      { d: 'M50 42.5a7.5 7.5 0 1 0 0 15 7.5 7.5 0 1 0 0-15', fill: true, stroke: false },
    ],
  },
  {
    id: 'k1tbl', name: '扭針', abbr: 'k1 tbl', group: 'basic', width: 1,
    hint: '從後側入針織下針',
    paths: [
      { d: 'M65 80.337c-5.053-6.241-10.207-14.212-14.53-21.864-4.618 7.863-10.171 15.96-15.47 21.864m15.47-21.864C45.096 48.96 41.008 39.938 40 35.337c-4.58-20.899 24.58-20.899 21 0-.783 4.572-4.981 13.686-10.53 23.136', fill: false, stroke: true },
    ],
  },
  {
    id: 'p1tbl', name: '上針扭針', abbr: 'p1 tbl', group: 'basic', width: 1,
    hint: '從後側入針織上針',
    paths: [
      { d: 'M40 86h20m5-5c-5.053-6.241-10.207-14.212-14.53-21.865C45.852 66.999 40.299 75.095 35 81m15.47-21.865C45.096 49.623 41.008 40.6 40 36c-4.58-20.899 24.58-20.899 21 0-.783 4.572-4.981 13.686-10.53 23.135', fill: false, stroke: true },
    ],
  },
  {
    id: 'sl1wyb', name: '滑針（線在後）', abbr: 'sl1 wyb', group: 'basic', width: 1,
    hint: '線放在織片後面，以上針方向滑 1 針',
    paths: [
      { d: 'm30 32 20 35 20-35M32 67h36', fill: false, stroke: true },
    ],
  },
  {
    id: 'sl1wyf', name: '滑針（線在前）', abbr: 'sl1 wyf', group: 'basic', width: 1,
    hint: '線放在織片前面，以上針方向滑 1 針',
    paths: [
      { d: 'm30 28 20 34 20-34M24 44h52M32 62h36', fill: false, stroke: true },
    ],
  },
  {
    id: 'wrap2', name: '繞線兩圈', abbr: 'k1 wrap 2', group: 'basic', width: 1,
    hint: '織下針時在針上繞線兩圈',
    paths: [
      { d: 'M89.764 17.036c-6.838 1.739-12.608 4.183-17.392 6.988-7.226-4.9-15.553-6.988-22.074-6.988-6.945 0-15.671 1.92-23.205 6.623-4.446-2.653-9.673-4.961-15.698-6.623m78.369 0c-6.838 1.739-12.608 4.183-17.392 6.988-7.226-4.9-15.553-6.988-22.074-6.988-6.945 0-15.671 1.92-23.205 6.623-4.446-2.653-9.673-4.961-15.698-6.623', fill: false, stroke: true },
      { d: 'M72.372 24.024c26.147-.023 30.217 62.743 7.573 69.219-34.691 9.921-38.603-69.191-7.573-69.219', fill: false, stroke: true },
      { d: 'M27.668 24.024c-26.147-.023-30.217 62.743-7.573 69.219 34.69 9.921 38.603-69.191 7.573-69.219', fill: false, stroke: true },
    ],
  },
  {
    id: 'bobble', name: '泡泡針', abbr: 'bobble', group: 'basic', width: 1,
    hint: '在同一針內織出一個小球',
    paths: [
      { d: 'M50 32a18 18 0 1 0 0 36 18 18 0 1 0 0-36', fill: true, stroke: false },
    ],
  },
  {
    id: 'caston', name: '起針', abbr: 'CO', group: 'basic', width: 1,
    hint: '起 1 針',
    paths: [
      { d: 'M30 27v28q0 18 20 18t20-18V27', fill: false, stroke: true },
    ],
  },
  {
    id: 'bindoff', name: '收針', abbr: 'BO', group: 'basic', width: 1,
    hint: '收 1 針',
    paths: [
      { d: 'M20 60c5.333-30 54.667-30 60 0', fill: false, stroke: true },
    ],
  },
  {
    id: 'k2tog', name: '左上二併針', abbr: 'k2tog', group: 'decrease', width: 1, mirror: 'ssk',
    hint: '2 針一起織下針，向右傾，減 1 針',
    paths: [
      { d: 'm20 84.5 60-69M50 50l30 34.5', fill: false, stroke: true },
    ],
  },
  {
    id: 'ssk', name: '右上二併針', abbr: 'ssk', group: 'decrease', width: 1, mirror: 'k2tog',
    hint: '滑 2 針後一起織下針，向左傾，減 1 針',
    paths: [
      { d: 'm80 84.5-60-69M50 50 20 84.5', fill: false, stroke: true },
    ],
  },
  {
    id: 'p2tog', name: '上針左上二併針', abbr: 'p2tog', group: 'decrease', width: 1, mirror: 'ssp',
    hint: '2 針一起織上針，減 1 針',
    paths: [
      { d: 'm20 80 60-69M50 45.5 80 80m-48 0h36', fill: false, stroke: true },
    ],
  },
  {
    id: 'ssp', name: '上針右上二併針', abbr: 'ssp', group: 'decrease', width: 1, mirror: 'p2tog',
    hint: '滑 2 針後一起織上針，減 1 針',
    paths: [
      { d: 'm80 82.5-60-69M50 48 20 82.5m10 4h40', fill: false, stroke: true },
    ],
  },
  {
    id: 'k3tog', name: '左上三併針', abbr: 'k3tog', group: 'decrease', width: 1, mirror: 'sk2p',
    hint: '3 針一起織下針，減 2 針',
    paths: [
      { d: 'M50 50v16.87M29.13 74l41.74-48M50 50l20.87 24', fill: false, stroke: true },
    ],
  },
  {
    id: 'sk2p', name: '右上三併針', abbr: 'sk2p', group: 'decrease', width: 1, mirror: 'k3tog',
    hint: '滑 1 針，左上二併針，把滑針套過，減 2 針',
    paths: [
      { d: 'M50 50v18.978M73.478 77 26.522 23M50 50 26.522 77', fill: false, stroke: true },
    ],
  },
  {
    id: 's2kp2', name: '中上三併針', abbr: 's2kp2', group: 'decrease', width: 1,
    hint: '一次滑 2 針，織 1 針，把滑針套過，減 2 針',
    paths: [
      { d: 'm30 84.25 20-34 20 34m-20 0v-68.5', fill: false, stroke: true },
    ],
  },
  {
    id: 'p3tog', name: '上針左上三併針', abbr: 'p3tog', group: 'decrease', width: 1, mirror: 'sssp',
    hint: '3 針一起織上針，減 2 針',
    paths: [
      { d: 'M27 87h47M50 47.5v24.25M20 82l60-69M50 47.5 80 82', fill: false, stroke: true },
    ],
  },
  {
    id: 'sssp', name: '上針右上三併針', abbr: 'sssp', group: 'decrease', width: 1, mirror: 'p3tog',
    hint: '滑 3 針後一起織上針，減 2 針',
    paths: [
      { d: 'm76.871 84.987-60-69m30 34.5-30 34.5m10 4h40M23.614 11.013l59.515 67.949', fill: false, stroke: true },
    ],
  },
  {
    id: 'dec4c', name: '中上四併針', abbr: '4-to-1', group: 'decrease', width: 1,
    hint: '4 針併成 1 針，減 3 針',
    paths: [
      { d: 'M52.23 68.472H35.927v-7.361l16.303-19.38h7.801v19.797h4.042v6.944h-4.042v6.02H52.23zm0-6.944V51.399l-8.613 10.129z', fill: true, stroke: false },
      { d: 'm5 51.758 45-26.25 45 26.25', fill: false, stroke: true },
    ],
  },
  {
    id: 'dec5', name: '五併針', abbr: '5-to-1', group: 'decrease', width: 1,
    hint: '5 針併成 1 針，減 4 針',
    paths: [
      { d: 'M40.607 49.665h21.247v7.141H47.462l-.769 4.834a15.4 15.4 0 0 1 2.955-1.055 12.4 12.4 0 0 1 2.89-.351q4.833 0 7.844 2.922 3.01 2.922 3.01 7.361 0 3.12-1.549 5.999-1.548 2.877-4.394 4.394-2.846 1.516-7.284 1.516-3.186 0-5.46-.604-2.275-.605-3.868-1.802t-2.581-2.713q-.99-1.516-1.648-3.78l9.052-.989q.33 2.176 1.538 3.307 1.21 1.132 2.879 1.132 1.867 0 3.087-1.417t1.22-4.23q0-2.878-1.231-4.219-1.23-1.34-3.274-1.34-1.296 0-2.505.637-.9.462-1.977 1.67l-7.625-1.099z', fill: true, stroke: false },
      { d: 'm5 43.824 45-26.25 45 26.25', fill: false, stroke: true },
    ],
  },
  {
    id: 'yo', name: '空針（掛針）', abbr: 'yo', group: 'increase', width: 1,
    hint: '線繞過針一圈，加 1 針並形成洞',
    paths: [
      { d: 'M50 37.5a12.5 12.5 0 1 0 0 25 12.5 12.5 0 1 0 0-25', fill: false, stroke: true },
    ],
  },
  {
    id: 'm1l', name: '左扭加針', abbr: 'M1L', group: 'increase', width: 1, mirror: 'm1r',
    hint: '挑起兩針間的橫線扭織，向左傾，加 1 針',
    paths: [
      { d: 'm20 15.5 60 69M50 50l30-34.5', fill: false, stroke: true },
    ],
  },
  {
    id: 'm1r', name: '右扭加針', abbr: 'M1R', group: 'increase', width: 1, mirror: 'm1l',
    hint: '挑起兩針間的橫線扭織，向右傾，加 1 針',
    paths: [
      { d: 'm80 15.5-60 69M50 50 20 15.5', fill: false, stroke: true },
    ],
  },
  {
    id: 'm1p', name: '上針加針', abbr: 'M1P', group: 'increase', width: 1,
    hint: '挑起兩針間的橫線織上針，加 1 針',
    paths: [
      { d: 'M27.819 23.861h26.852q8.773 0 13.141 4.172 4.37 4.173 4.369 11.875 0 7.917-4.761 12.374T52.888 56.74h-8.843v19.399H27.819zm16.226 22.288h3.958q4.671 0 6.562-1.623 1.89-1.623 1.89-4.154 0-2.46-1.641-4.173-1.64-1.711-6.169-1.711h-4.6z', fill: true, stroke: false },
    ],
  },
  {
    id: 'kfb', name: '前後加針', abbr: 'kfb', group: 'increase', width: 1,
    hint: '同一針的前側和後側各織 1 針下針，加 1 針',
    paths: [
      { d: 'M50 79.5v-28l-22-27m22 27v-31', fill: false, stroke: true },
    ],
  },
  {
    id: 'inc3', name: '一針放三針', abbr: '1-to-3', group: 'increase', width: 1,
    hint: '在同一針內織出 3 針，加 2 針',
    paths: [
      { d: 'm6 6 44 90L94 6M50 6v90', fill: false, stroke: true },
    ],
  },
  {
    id: 'inc5', name: '一針放五針', abbr: '1-to-5', group: 'increase', width: 1,
    hint: '在同一針內織出 5 針，加 4 針',
    paths: [
      { d: 'M35.564 6.154h31.871v10.711H45.847l-1.153 7.251a23 23 0 0 1 4.433-1.582 18.5 18.5 0 0 1 4.334-.527q7.251 0 11.766 4.383 4.515 4.384 4.515 11.042 0 4.68-2.323 8.997t-6.592 6.592q-4.267 2.274-10.926 2.274-4.779 0-8.19-.906t-5.801-2.703q-2.39-1.796-3.873-4.07-1.482-2.274-2.472-5.669l13.58-1.483q.494 3.263 2.307 4.96t4.317 1.698q2.802 0 4.631-2.126t1.829-6.345q0-4.318-1.845-6.328-1.846-2.01-4.911-2.011-1.945 0-3.758.956-1.351.693-2.966 2.505l-11.437-1.648z', fill: true, stroke: false },
      { d: 'm5 48.846 45 45 45-45', fill: false, stroke: true },
    ],
  },
  {
    id: 'c11l', name: '1/1 右上交叉針', abbr: '1/1 LC', group: 'cable', width: 2, mirror: 'c11r',
    hint: '1 針移到麻花針放前面，織 1 針下針，再織麻花針上的 1 針下針',
    paths: [
      { d: 'M48.419 50.968 95 100H0zm99.034.931L98.117.641 98.75 0H200zM97.5 0l96.25 100H95L0 0z', fill: false, stroke: true },
    ],
  },
  {
    id: 'c11r', name: '1/1 左上交叉針', abbr: '1/1 RC', group: 'cable', width: 2, mirror: 'c11l',
    hint: '1 針移到麻花針放後面，織 1 針下針，再織麻花針上的 1 針下針',
    paths: [
      { d: 'M48.419 50.968 0 0h97.5l.617.641zm99.034.931L193.75 100h-95zM98.75 0H200L98.75 100H0z', fill: false, stroke: true },
    ],
  },
  {
    id: 'c11lp', name: '1/1 右上交叉針（下層上針）', abbr: '1/1 LPC', group: 'cable', width: 2, mirror: 'c11rp',
    hint: '1 針移到麻花針放前面，織 1 針上針，再織麻花針上的 1 針下針',
    paths: [
      { d: 'M48.419 50.968 95 100H0zm99.034.931L98.117.641 98.75 0H200z', fill: true, stroke: false },
      { d: 'm97.5 0 96.25 100H95L0 0z', fill: false, stroke: true },
    ],
  },
  {
    id: 'c11rp', name: '1/1 左上交叉針（下層上針）', abbr: '1/1 RPC', group: 'cable', width: 2, mirror: 'c11lp',
    hint: '1 針移到麻花針放後面，織 1 針下針，再織麻花針上的 1 針上針',
    paths: [
      { d: 'M48.419 50.968 0 0h97.5l.617.641zm99.034.931L193.75 100h-95z', fill: true, stroke: false },
      { d: 'M98.75 0H200L98.75 100H0z', fill: false, stroke: true },
    ],
  },
  {
    id: 'c21l', name: '2/1 右上交叉針', abbr: '2/1 LC', group: 'cable', width: 3, mirror: 'c21r',
    hint: '2 針移到麻花針放前面，織 1 針下針，再織麻花針上的 2 針下針',
    paths: [
      { d: 'M40.156 49.883 80.5 100H0zm219.689.389L219.25 0H300z', fill: false, stroke: true },
      { d: 'M219.25 0 300 100H80.5L0 0z', fill: false, stroke: true },
    ],
  },
  {
    id: 'c21r', name: '2/1 左上交叉針', abbr: '2/1 RC', group: 'cable', width: 3, mirror: 'c21l',
    hint: '1 針移到麻花針放後面，織 2 針下針，再織麻花針上的 1 針下針',
    paths: [
      { d: 'M40.156 49.883 0 0h80.125zm219.689.389L300 100h-79.875z', fill: false, stroke: true },
      { d: 'M80.125 0H300l-79.875 100H0z', fill: false, stroke: true },
    ],
  },
  {
    id: 'c21lp', name: '2/1 右上交叉針（下層上針）', abbr: '2/1 LPC', group: 'cable', width: 3, mirror: 'c21rp',
    hint: '2 針移到麻花針放前面，織 1 針上針，再織麻花針上的 2 針下針',
    paths: [
      { d: 'M219.25 0 300 100H80.5L0 0z', fill: false, stroke: true },
      { d: 'M80.5 100H0l40.156-50.117zM219.25 0H300l-40.155 50.272z', fill: true, stroke: false },
    ],
  },
  {
    id: 'c21rp', name: '2/1 左上交叉針（下層上針）', abbr: '2/1 RPC', group: 'cable', width: 3, mirror: 'c21lp',
    hint: '1 針移到麻花針放後面，織 2 針下針，再織麻花針上的 1 針上針',
    paths: [
      { d: 'M40.156 49.883 0 0h80.125zm219.689.389L300 100h-79.875z', fill: true, stroke: false },
      { d: 'M80.125 0H300l-79.875 100H0z', fill: false, stroke: true },
    ],
  },
  {
    id: 'c22l', name: '2/2 右上交叉針', abbr: '2/2 LC', group: 'cable', width: 4, mirror: 'c22r',
    hint: '2 針移到麻花針放前面，織 2 針下針，再織麻花針上的 2 針下針',
    paths: [
      { d: 'm100 50 100 50H0zm200 0L200 0h200z', fill: false, stroke: true },
      { d: 'm200 0 200 100H200L0 0z', fill: false, stroke: true },
    ],
  },
  {
    id: 'c22r', name: '2/2 左上交叉針', abbr: '2/2 RC', group: 'cable', width: 4, mirror: 'c22l',
    hint: '2 針移到麻花針放後面，織 2 針下針，再織麻花針上的 2 針下針',
    paths: [
      { d: 'M100 50 0 0h200zm200 0 100 50H200z', fill: false, stroke: true },
      { d: 'M200 0h200L200 100H0z', fill: false, stroke: true },
    ],
  },
  {
    id: 'c22lp', name: '2/2 右上交叉針（下層上針）', abbr: '2/2 LPC', group: 'cable', width: 4, mirror: 'c22rp',
    hint: '2 針移到麻花針放前面，織 2 針上針，再織麻花針上的 2 針下針',
    paths: [
      { d: 'm100 50 100 50H0zm200 0L200 0h200z', fill: true, stroke: false },
      { d: 'm200 0 200 100H200L0 0z', fill: false, stroke: true },
    ],
  },
  {
    id: 'c22rp', name: '2/2 左上交叉針（下層上針）', abbr: '2/2 RPC', group: 'cable', width: 4, mirror: 'c22lp',
    hint: '2 針移到麻花針放後面，織 2 針下針，再織麻花針上的 2 針上針',
    paths: [
      { d: 'm300 50 100 50H200zm-200 0L0 0h200z', fill: true, stroke: false },
      { d: 'M200 0h200L200 100H0z', fill: false, stroke: true },
    ],
  },
  // Six-stitch cables, drawn here after the four-stitch ones.
  {
    id: 'c33l', name: '3/3 右上交叉針', abbr: '3/3 LC', group: 'cable', width: 6, mirror: 'c33r',
    hint: '3 針移到麻花針放前面，織 3 針下針，再織麻花針上的 3 針下針',
    paths: [
      { d: 'M150,50L300,100H0ZM450,50L300,0H600Z', fill: false, stroke: true },
      { d: 'M300,0L600,100H300L0,0Z', fill: false, stroke: true },
    ],
  },
  {
    id: 'c33r', name: '3/3 左上交叉針', abbr: '3/3 RC', group: 'cable', width: 6, mirror: 'c33l',
    hint: '3 針移到麻花針放後面，織 3 針下針，再織麻花針上的 3 針下針',
    paths: [
      { d: 'M150,50L0,0H300ZM450,50L600,100H300Z', fill: false, stroke: true },
      { d: 'M300,0H600L300,100H0Z', fill: false, stroke: true },
    ],
  },
  {
    id: 'c33lp', name: '3/3 右上交叉針（下層上針）', abbr: '3/3 LPC', group: 'cable', width: 6, mirror: 'c33rp',
    hint: '3 針移到麻花針放前面，織 3 針上針，再織麻花針上的 3 針下針',
    paths: [
      { d: 'M150,50L300,100H0ZM450,50L300,0H600Z', fill: true, stroke: false },
      { d: 'M300,0L600,100H300L0,0Z', fill: false, stroke: true },
    ],
  },
  {
    id: 'c33rp', name: '3/3 左上交叉針（下層上針）', abbr: '3/3 RPC', group: 'cable', width: 6, mirror: 'c33lp',
    hint: '3 針移到麻花針放後面，織 3 針下針，再織麻花針上的 3 針上針',
    paths: [
      { d: 'M150,50L0,0H300ZM450,50L600,100H300Z', fill: true, stroke: false },
      { d: 'M300,0H600L300,100H0Z', fill: false, stroke: true },
    ],
  },
  ...RUSSIAN_STITCHES,
];

/** Of every craft. */
const BY_ID = new Map([...STITCHES, ...CROCHET].map((s) => [s.id, s]));
export const stitchById = (id: string): Stitch | undefined => BY_ID.get(id);
export const WIDEST_STITCH = Math.max(...STITCHES.map((s) => s.width));
