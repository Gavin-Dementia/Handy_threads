import type { ShapingGap } from '../core/shapingCheck';

const MOST = 3;
const change = (n: number) => (n === 0 ? '不變' : `${n < 0 ? '減' : '加'} ${Math.abs(n)} 針`);
const symbolChange = (n: number) => (n === 0 ? '加減相抵' : change(n));

/** Names the first few rows where symbols and shape disagree. */
export function shapingGapText(gaps: ShapingGap[]): string {
  const rows = gaps.slice(0, MOST).map(({ row, symbols, shape }) => `第 ${row} 行（符號${symbolChange(symbols)}，外形${change(shape)}）`);
  const more = gaps.length > MOST ? `等 ${gaps.length.toLocaleString('zh-TW')} 行` : '';
  return `加減針符號和外形對不上：${rows.join('、')}${more}。符號不會改變針數，請到「外形」去掉或恢復針；故意這樣畫就不用改。`;
}
