import type { SymbolSet } from './symbolSets';

export type Craft = 'knit' | 'crochet';
export interface Gauge { stitchesPer10cm: number; rowsPer10cm: number }
export interface Size { id: string; name: string; widthCm: number; heightCm: number }
/** cells 以列為主，row 0 在最上方；值是 yarns 的索引 */
export interface Grid { cols: number; rows: number; cells: Uint8Array }
export interface RgbaImage { width: number; height: number; data: Uint8ClampedArray }
export type Rgb = [number, number, number];            // sRGB 0–255
export interface Yarn {
  id: string; name: string;
  color: Rgb;
  symbol: string; ballLengthM: number | null; ballsOwned: number | null;
}
/** 匯入的原圖；aspect 是高 ÷ 寬。只有重新轉換時會用到 */
export interface Picture { dataUrl: string; aspect: number }
/** 圖塊的一種大小。runs[row] = [數量, 線, 數量, 線…]，線為 -1 表示透明。分列存放，復原紀錄才能共用沒改的列 */
export interface Version {
  id: string;
  sizeId: string | null;                               // 替哪個尺寸轉的；null 是自訂大小
  cols: number; rows: number; runs: number[][];
  edited: boolean;                                     // 轉換後改過格子
}
/** 圖片裡的一種顏色，以及用哪條線織；null 是透明。線被刪掉後改用最接近的 */
export interface PictureColor { color: Rgb; yarnId: string | null }
export interface Block {
  id: string; name: string; pictureId: string | null; versions: Version[];
  colors?: PictureColor[];                             // 上次轉換時的選擇；沒有時每格用最接近的線
  clean?: boolean;                                     // 上次轉換時有沒有清除孤立針
}
/** 把一個版本放在一個尺寸的織片上。right、bottom 是距織片右緣、下緣幾格，可為負 */
export interface Placement {
  id: string; versionId: string; right: number; bottom: number;
  mirrored: boolean; turns: 0 | 1 | 2 | 3;             // 先左右鏡像，再順時針轉幾個 90°
  turned: { cols: number; rows: number } | null;       // 橫放時的針數和行數，旋轉當下決定
}
export interface BlockParts {
  pictures: Record<string, Picture>;
  blocks: Block[];
  placements: Record<string, Placement[]>;             // size.id → 由後到前
}
/** marks[row][col]，以整張織圖左上角為原點；cols、rows 是這張織圖的針數和行數 */
export interface SizeLayer<T> { cols: number; rows: number; marks: Record<string, Record<string, T>> }
/** 「符號」畫面。yarns：線色隱藏、只留換色的邊界、淡化；paper 用在前兩種；ink 為 null 表示自動 */
export interface SymbolStyle { yarns: 'hide' | 'edges' | 'pale'; paper: Rgb; ink: Rgb | null; glow: Rgb }
export interface Design extends BlockParts {
  craft?: Craft;                                       // 沒有時是棒針
  source: 'image' | 'blank';                           // blank：從空白開始，尺寸以針數和行數為準
  gauge: Gauge; sizes: Size[];
  yarns: Yarn[]; backgroundIndex: number;
  technique: 'stranded' | 'intarsia'; maxFloatCm: number;
  stitchLengthCm: number | null;                       // null 表示粗估
  construction: 'flat' | 'round';
  paint: Record<string, SizeLayer<number>>;            // size.id → 「上色」畫的線，蓋在所有圖塊上面
  shapes: Record<string, SizeLayer<0 | 1>>;            // size.id 或 version.id → 1 是沒有針，0 是蓋過圖塊的缺針
  stitches: Record<string, SizeLayer<string>>;         // size.id 或 version.id → 針法符號；麻花只記最左格
  symbolSet: SymbolSet;                                // 針法符號的畫法
  outline: 'off' | 'similar' | 'picked';               // 描邊：關、相近顏色、選的部分
  highlights: Record<string, SizeLayer<1>>;            // size.id → 要描邊的格子
  blank: 'knit' | 'purl';                              // 沒有符號的格子是什麼針
  symbolStyle: SymbolStyle;
}
export interface Project {
  formatVersion: 2; id: string; name: string; updatedAt: string;
  design: Design; previousDesign: Design | null;
  previousProgress: Record<string, number>;            // previousDesign 當時的進度
  progress: Record<string, number>;                    // size.id → 已完成行數
}
