import type { RowShaping } from '../core/rows';

/** Says how a row differs from the one below, by side of the chart. */
export function shapingText({ stitches, left, right, middle, pieces }: RowShaping): string {
  if (stitches === 0) return '這行沒有針';
  const change = (n: number, place: string, lose = '減') => (n === 0 ? [] : [`${place}${n < 0 ? lose : '加'} ${Math.abs(n)} 針`]);
  const parts = [...change(left, '圖左'), ...change(right, '圖右'), ...change(middle, '中間', '收')];
  const text = `這行 ${stitches} 針${parts.length > 0 ? `：${parts.join('、')}` : ''}`;
  return pieces > 1 ? `${text}，分成 ${pieces} 片` : text;
}
