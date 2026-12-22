import type { Layer } from '../core/area';
import type { Design } from '../core/types';
import type { View } from './drawChart';

/** Each mode changes one kind of content and leaves the others alone. */
export type Mode = 'picture' | 'color' | 'stitch' | 'shape';
export type Tool = 'move' | 'pen' | 'line' | 'rect' | 'ellipse' | 'fill' | 'select' | 'pick' | 'glow';

const MOVE: [Tool, string] = ['move', '移動畫面'];
const DRAWING: [Tool, string][] = [
  MOVE, ['pen', '畫筆'], ['line', '直線'], ['rect', '方形'], ['ellipse', '圓形'], ['fill', '填滿'], ['select', '選取'],
];

export const TOOLS: Record<Mode, [Tool, string][]> = {
  picture: [MOVE],
  color: [...DRAWING, ['pick', '取色'], ['glow', '高亮']],
  stitch: [...DRAWING, ['glow', '高亮']],
  shape: DRAWING,
};
/** What selecting, copying and moving work on. */
export const LAYERS: Record<Mode, Layer | null> = { picture: null, color: 'color', stitch: 'stitch', shape: 'shape' };
export const DEFAULT_VIEWS: Record<Mode, View> = { picture: 'grid', color: 'grid', stitch: 'symbol', shape: 'grid' };

const MODES: [Mode, string][] = [['picture', '圖片'], ['color', '上色'], ['stitch', '針法'], ['shape', '外形']];
export const modesFor = (design: Design) => MODES.filter(([id]) => id !== 'picture' || design.source === 'image');
