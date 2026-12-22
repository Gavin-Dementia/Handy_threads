import type { SymbolSet } from './symbolSets';

export interface Gauge { stitchesPer10cm: number; rowsPer10cm: number }
export interface Size { id: string; name: string; widthCm: number; heightCm: number }
/** cells 以列為主，row 0 在最上方；值是 yarns 的索引 */
export interface Grid { cols: number; rows: number; cells: Uint8Array }
export interface RgbaImage { width: number; height: number; data: Uint8ClampedArray }
export type Rgb = [number, number, number];            // sRGB 0–255
export interface Yarn {
  id: string; name: string;
  color: Rgb;        // 顯示的線色
  /** 圖片對色時用；改 color 不會打亂格子。null 表示不參與對色（剛新增的線） */
  matchColor: Rgb | null;
  symbol: string; ballLengthM: number | null; ballsOwned: number | null;
}
export type MotifMode = 'scale' | 'fixed';             // A | B
export interface Motif { baseSizeId: string; widthCm: number; topCm: number; offsetXCm: number }
/** rows[row][col] = 線的索引；以圖案左上角為原點，可為負。分列存放，復原紀錄才能共用沒改的列 */
export interface EditLayer { motifCols: number; motifRows: number; rows: Record<string, Record<string, number>> }
/** marks[row][col]，以整張織圖左上角為原點；cols、rows 是畫的當時的針數和行數 */
export interface SizeLayer<T> { cols: number; rows: number; marks: Record<string, Record<string, T>> }
/** 「符號」畫面的顏色；paper、ink 為 null 表示淡化線色、自動 */
export interface SymbolStyle { paper: Rgb | null; ink: Rgb | null; glow: Rgb }
export interface Design {
  source: 'image' | 'blank';                           // blank：沒有圖片，以針數和行數為準
  imageDataUrl: string; imageAspect: number;           // 裁切後的高 ÷ 寬
  gauge: Gauge; sizes: Size[]; mode: MotifMode; motif: Motif;
  yarns: Yarn[]; backgroundIndex: number; removeIsolated: boolean;
  technique: 'stranded' | 'intarsia'; maxFloatCm: number;
  stitchLengthCm: number | null;                       // null 表示粗估
  construction: 'flat' | 'round';
  edits: Record<string, EditLayer>;                    // key：A 用 size.id，B 用 "shared"
  shapes: Record<string, SizeLayer<1>>;                // size.id → 沒有針的格子
  stitches: Record<string, SizeLayer<string>>;         // size.id → 針法符號；麻花只記最左格
  symbolSet: SymbolSet;                                // 針法符號的畫法
  outline: 'off' | 'similar' | 'picked';               // 描邊：關、相近顏色、選的部分
  highlights: Record<string, SizeLayer<1>>;            // size.id → 要描邊的格子
  blank: 'knit' | 'purl';                              // 沒有符號的格子是什麼針
  symbolStyle: SymbolStyle;
}
export interface Project {
  formatVersion: 1; id: string; name: string; updatedAt: string;
  design: Design; previousDesign: Design | null;
  previousProgress: Record<string, number>;            // previousDesign 當時的進度
  progress: Record<string, number>;                    // size.id → 已完成行數
}
