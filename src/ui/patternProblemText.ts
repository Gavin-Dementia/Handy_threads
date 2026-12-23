import type { Problem, ProblemKind } from '../core/readPattern';
import { t } from './language';

const TEXTS: Record<ProblemKind, string> = {
  nothing: '還沒有可以讀的內容。每一行的開頭要寫行號，例如「第 1 行：」或「Row 1:」。',
  noRow: '「{text}」沒有行號，不知道是哪一行。每一行的開頭要寫行號；不是織法的文字請刪掉。',
  unreadable: '看不懂「{text}」。',
  tooTall: '「{text}」比一格高，目前還不支援。現在只能用短針高度的針法。',
  unclearRepeat: '重複的次數不清楚：不知道有沒有把第一次算進去。請改成括號加總次數，例如 (…) x4。',
  unknownCount: '不知道上一行有幾針，所以算不出要織到哪裡。請在最前面加上起針數，例如「起針 40 針」。',
  uneven: '要重複的地方剩 {left} 針，不能剛好分成每次 {unit} 針。',
  tooMany: '上一行只有 {before} 針，不夠用。',
  wrongSide: '第 {row} 行寫的正反面和織圖不同。織圖的單數行是正面，雙數行是反面。',
  doubleRow: '第 {row} 行寫了兩次。',
  missingRows: '少了第 {rows} 行。',
  tooLarge: '超過 500 針或 800 行。',
  countDiffers: '上一行有 {before} 針，這一行用掉 {used} 針。',
  totalDiffers: '寫著織完有 {said} 針，算出來是 {made} 針。',
  centred: '有 {rows} 行比較窄，沒有寫位置，已經放在中間。',
  turningChain: '開頭的 1 針鎖針當成立針，沒有放進織圖。',
  noReverse: '「{name}」沒有反面行的寫法，已經照正面看到的樣子放上。',
};

export const patternProblemText = ({ line, kind, values }: Problem): string =>
  (line === undefined ? '' : t('文字第 {line} 行：', { line })) + t(TEXTS[kind], values);
