import type { Layer } from '../core/area';
import type { View } from './drawChart';

/** Each mode changes one kind of content and leaves the others alone. */
export type Mode = 'picture' | 'color' | 'stitch' | 'shape';
/** While a block is edited, the 'picture' mode shows that block alone. */
export type Workspace = Mode | 'edit';
export type Tool = 'move' | 'block' | 'frame' | 'pen' | 'line' | 'rect' | 'ellipse' | 'fill' | 'select' | 'pick' | 'glow';

const MOVE: [Tool, string] = ['move', '移動畫面'];
const DRAWING: [Tool, string][] = [
  MOVE, ['pen', '畫筆'], ['line', '直線'], ['rect', '方形'], ['ellipse', '圓形'], ['fill', '填滿'], ['select', '選取'],
];

export const TOOLS: Record<Workspace, [Tool, string][]> = {
  picture: [MOVE, ['block', '選圖塊'], ['frame', '框選']],
  edit: [...DRAWING, ['pick', '取色']],
  color: [...DRAWING, ['pick', '取色'], ['glow', '高亮']],
  stitch: [...DRAWING, ['glow', '高亮']],
  shape: DRAWING,
};
/** What selecting, copying and moving work on. */
export const LAYERS: Record<Workspace, Layer | null> = { picture: null, edit: 'color', color: 'color', stitch: 'stitch', shape: 'shape' };
export const DEFAULT_VIEWS: Record<Mode, View> = { picture: 'grid', color: 'grid', stitch: 'symbol', shape: 'grid' };

export const MODES: [Mode, string][] = [['picture', '圖片'], ['color', '上色'], ['stitch', '針法'], ['shape', '外形']];
