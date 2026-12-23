import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { hasPart, isMarked } from '../core/blockParts';
import { findVersion, mirrorPlacement, placementAt, shownSize, topLeft } from '../core/blocks';
import { constrain, ellipseCells, lineCells, rectCells } from '../core/cells';
import { canFlip, copyArea, eraseClip, flipArea, pasteClip, type Clip, type Direction, type Layer } from '../core/area';
import { buildChart, floodCells, mergeYarn, surfaceSize, type CellPosition } from '../core/chart';
import { findClashes } from '../core/colorClash';
import { traitsOf } from '../core/craft';
import { NO_STITCH, TRANSPARENT } from '../core/grid';
import { applyInk, clearHighlight, clearLayer, copyShapeToAll, copyStitchesToAll, eraseArea, startOver, toggleHighlight, type Ink } from '../core/layers';
import {
  copyPlacement, detachPlacement, movePlacement, removePlacement, saveArea, stackPlacement, sticksOut, timesPlaced, turnShown, updatePlacement,
} from '../core/placing';
import { findShapingGaps } from '../core/shapingCheck';
import { stitchById } from '../core/stitches';
import type { Design, Placement, RgbaImage } from '../core/types';
import { estimateYarn, findLongFloats } from '../core/yarn';
import { newId } from '../platform/id';
import type { Platform } from '../platform/types';
import { BlockPanel, versionName } from './BlockPanel';
import { ChartCanvas, type Brush } from './ChartCanvas';
import { DisplayMenu } from './DisplayMenu';
import { downloadBlob, safeFilename } from './download';
import type { View } from './drawChart';
import type { EditorAction, EditorState, Question } from './editorState';
import { chartToPng } from './exportChart';
import { toHex } from './fields';
import { Icon } from './icons';
import { t } from './language';
import { Menu } from './Menu';
import { importPicture, loadImage } from './image';
import { FabricSize } from './FabricSize';
import { ImageImport } from './ImageImport';
import { LAYERS, TOOLS, type Mode, type Tool, type Workspace } from './modes';
import { PrintView } from './PrintView';
import { Section } from './Section';
import { shapingGapText } from './shapingGapText';
import type { Sidebars } from './sidebars';
import { blankName, StitchIcon, StitchPicker } from './StitchPicker';
import { SymbolPanel } from './SymbolPanel';
import { SymbolStyleBar } from './SymbolStyleBar';
import { useChart } from './useChart';
import { WholeProject } from './WholeProject';
import { YarnPanel } from './YarnPanel';

type Area = [CellPosition, CellPosition];
/** A copied area following the pointer. `from` is set when moving instead of copying: its top left corner. */
interface Floating {
  clip: Clip;
  from?: CellPosition;
  /** What it was copied from. */
  design: Design;
  chartId: string;
}
const NOTHING_THERE: Record<Layer, string> = {
  color: '這個範圍沒有線色。',
  stitch: '這個範圍沒有完整的針法符號。',
  shape: '這個範圍沒有去掉的針。',
};
const NOTHING_TO_DELETE: Record<Layer, string> = {
  color: '這個範圍沒有在「上色」畫過的顏色。圖塊的顏色要到「圖片」模式用「編輯圖塊」修改。',
  stitch: '這個範圍沒有可以刪除的針法符號。',
  shape: '這個範圍沒有去掉的針。',
};
/** Where keys belong to the text being typed. */
const TYPING = 'input:not([type=checkbox], [type=radio], [type=color], [type=file]), textarea';
const QUESTIONS: Record<Question, { title: string; text: string; yes: string }> = {
  cut: { title: '會切掉畫過的部分', text: '改小後，上方或左邊有畫過的部分會被切掉。目前的版本會保留，之後可以還原。', yes: '切掉' },
  reconvert: { title: '手動修改會被蓋掉', text: '這個圖塊修改過。重新轉換會照原圖重做，修改的格子會被蓋掉；針數或行數改變時，圖塊的針法和外形也會清掉。目前的版本會保留，之後可以還原。', yes: '重新轉換' },
  layout: { title: '其他尺寸的圖塊會被取代', text: '其他尺寸已經有圖塊。套用後會換成這個尺寸的排法，按「上一步」可以回到現在。', yes: '套用' },
  stitches: { title: '其他尺寸的針法會被取代', text: '其他尺寸已經有針法符號。套用後會換成這個尺寸的針法，按「上一步」可以回到現在。', yes: '套用' },
  deleteVersion: { title: '這個大小還放在織片上', text: '刪除後，每個尺寸上用這個大小的圖塊都會消失，其他大小不變。按「上一步」可以拿回來。', yes: '刪除這個大小' },
  deleteBlock: { title: '圖塊還放在織片上', text: '刪除後，每個尺寸上的這個圖塊都會消失，按「上一步」可以拿回來。', yes: '刪除圖塊' },
  restart: { title: '從頭開始', text: '每個尺寸的織片都會清空：放上的圖塊、畫的顏色、針法、外形和高亮。圖塊清單、線色、尺寸、密度和編織進度會留下。目前的版本會保留，之後可以還原。', yes: '全部清空' },
};
const PARTS: [Layer, string][] = [['color', '顏色'], ['stitch', '針法'], ['shape', '外形']];
const DRAWN_HERE: Record<Mode, string> = { picture: '圖塊擺放', color: '上色', stitch: '針法', shape: '外形' };
const UPSIDE_DOWN = '這個圖塊有針法。轉向或倒過來就不是同一種織法，所以不能轉';
const cornerOf = ([a, b]: Area): CellPosition => ({ col: Math.min(a.col, b.col), row: Math.min(a.row, b.row) });

interface Props {
  state: EditorState;
  dispatch(action: EditorAction): void;
  platform: Platform;
  sizeId: string;
  onSize(id: string): void;
  /** Shares its line with what belongs to the whole view. */
  tabs: ReactNode;
  /** The place beside the project's name. */
  menus: HTMLElement | null;
  bars: Sidebars;
  mode: Mode;
  view: View;
  onView(view: View): void;
}

export function DesignView({ state, dispatch, platform, sizeId, onSize, tabs, menus, bars, mode, view, onView }: Props) {
  const { project, past, future, pending, refused } = state;
  const { design } = project;
  const fabric = useChart(design, sizeId);
  /** The version being edited by itself instead of the fabric. */
  const [edited, setEdited] = useState<{ versionId: string; sizeId: string } | null>(null);
  // Leaving the mode or the size, or undoing the block itself, ends the editing.
  const editing = mode === 'picture' && edited?.sizeId === sizeId ? findVersion(design.blocks, edited.versionId) : null;
  useEffect(() => { if (edited && !editing) setEdited(null); }, [edited, editing]);
  const chartId = editing ? editing.version.id : sizeId;
  const workspace: Workspace = editing ? 'edit' : mode;
  /** What is changed about the block being edited. */
  const [part, setPart] = useState<Layer>('color');
  const layer = editing ? part : LAYERS[workspace];
  const traits = traitsOf(design);
  const chart = useMemo(() => (chartId === sizeId ? fabric : buildChart(design, chartId)), [chartId, sizeId, fabric, design]);
  const { grid } = chart;
  const size = design.sizes.find((s) => s.id === sizeId)!;

  const [symbols, setSymbols] = useState(false);
  const [showFloats, setShowFloats] = useState(false);
  const [zoom, setZoom] = useState(1);
  /** What the canvas was last asked to bring to the middle. */
  const [goal, setGoal] = useState<{ cell?: CellPosition } | null>(null);
  const [chosenTool, setTool] = useState<Tool>('move');
  // Only colours can be picked up from the chart.
  const tools = TOOLS[workspace].filter(([id]) => id !== 'pick' || layer === 'color');
  const tool = tools.some(([id]) => id === chosenTool) ? chosenTool : 'move';
  /** By id, so that deleting another yarn changes nothing. null takes colours away. */
  const [yarnId, setYarnId] = useState<string | null>(design.yarns[0].id);
  /** null clears symbols. */
  const [stitchId, setStitchId] = useState<string | null>(() => traits.stitches.find((s) => s.id !== traits.blanks[0])!.id);
  /** What a framed part takes along when it becomes a block. */
  const [wanted, setWanted] = useState<Record<Layer, boolean>>({ color: true, stitch: true, shape: true });
  const [cutting, setCutting] = useState(true);
  const [mirror, setMirror] = useState(false);
  const [hollow, setHollow] = useState(false);
  const [square, setSquare] = useState(false);
  const [path, setPath] = useState<CellPosition[]>([]);
  /** The same, because the pointer can lift before the last move has been rendered. */
  const points = useRef<CellPosition[]>([]);
  const [area, setArea] = useState<Area | null>(null);
  /** Why the last action on the selection did nothing. */
  const [note, setNote] = useState<string | null>(null);
  useEffect(() => setNote(null), [area]);
  const [lifted, setFloating] = useState<Floating | null>(null);
  // Moving needs the chart it was taken from. A copy can be pasted later on, as long as the yarns are the same.
  const floating = lifted && lifted.clip.layer === layer && lifted.chartId === chartId
    && (lifted.from ? lifted.design === design : lifted.design.yarns === design.yarns) ? lifted : null;
  useEffect(() => { if (lifted && !floating) setFloating(null); }, [lifted, floating]);
  const [printing, setPrinting] = useState(false);
  const [exportFailed, setExportFailed] = useState(false);
  const [importing, setImporting] = useState(false);
  const [unreadable, setUnreadable] = useState(false);
  const [chosenId, setChosenId] = useState<string | null>(null);
  const chosen = (workspace === 'picture' && design.placements[sizeId]?.find((p) => p.id === chosenId)) || null;
  /** Where the block being dragged was when it was taken hold of. */
  const grabbed = useRef<{ id: string; right: number; bottom: number } | null>(null);
  const blockAt = (list: Placement[], at: CellPosition) => placementAt(design.blocks, list, grid.cols, grid.rows, at, (id, cell) => isMarked(design, id, cell));
  /** Said until the design changes again. */
  const [done, setDone] = useState<{ text: string; design: Design } | null>(null);

  const yarnIndex = Math.max(0, design.yarns.findIndex((y) => y.id === yarnId));
  const inks: Record<Layer, Ink> = {
    color: yarnId === null ? { kind: 'erase' } : { kind: 'yarn', index: yarnIndex },
    stitch: stitchId === null ? { kind: 'clearStitch' } : { kind: 'stitch', id: stitchId },
    shape: { kind: cutting ? 'none' : 'restore' },
  };
  const ink = inks[layer ?? 'color'];
  const apply = (next: Design, ask?: Question) => dispatch({ type: 'applyDesign', design: next, ask });
  const changeZoom = (z: number) => setZoom(Math.min(20, Math.max(1, z)));
  // Pictures are processed for a while; changes made meanwhile must not be lost.
  const latest = useRef(design);
  latest.current = design;

  /** Pictures being read. Leaving this view drops their results, because the project may go on without it. */
  const [reading, setReading] = useState(false);
  const shownHere = useRef(false);
  useEffect(() => {
    shownHere.current = true;
    return () => { shownHere.current = false; };
  }, []);
  async function withPicture(pictureId: string, change: (design: Design, image: RgbaImage) => Design, ask?: (design: Design) => Question | undefined, said?: string) {
    setUnreadable(false);
    setReading(true);
    const image = await loadImage(design.pictures[pictureId].dataUrl).catch(() => null);
    if (!shownHere.current) return;
    setReading(false);
    const now = latest.current;
    if (!image) setUnreadable(true);
    // The block may have been deleted or undone in the meantime.
    else if (now.pictures[pictureId]) {
      const next = change(now, image);
      apply(next, ask?.(now));
      if (said) setDone({ text: said, design: next });
    }
  }
  /** The next touch should move the block that was just put there. */
  function chooseBlock(id: string) {
    chooseTool('block');
    setChosenId(id);
  }

  /** After choosing what to draw, the next touch should draw it. */
  function startDrawing() {
    if (tool === 'move' || tool === 'select' || tool === 'glow') chooseTool('pen');
  }
  function chooseStitch(id: string | null) {
    setStitchId(id);
    startDrawing();
  }
  function chooseTool(next: Tool) {
    setTool(next);
    setArea(null);
    setFloating(null);
  }

  // Cell positions mean something else once the stitch count changes.
  useEffect(() => {
    setArea(null);
    setFloating(null);
  }, [grid.cols, grid.rows, chartId]);
  // What was selected or copied belongs to the mode it was made in.
  useEffect(() => {
    setArea(null);
    setFloating(null);
    setTool(tool);
    points.current = [];
    setPath([]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workspace, layer]);

  /** The design as it would be if the pointer were lifted now. */
  function drawn(points: CellPosition[]): Design {
    if (points.length === 0) return design;
    const from = points[0];
    const last = points.at(-1)!;
    if (floating) {
      const { clip } = floating;
      const at = { col: last.col - Math.floor(clip.cols / 2), row: last.row - Math.floor(clip.rows / 2) };
      const base = floating.from ? eraseClip(design, chartId, clip, floating.from) : design;
      return pasteClip(base, chartId, clip, at);
    }
    const to = square && (tool === 'rect' || tool === 'ellipse') ? constrain(from, last, design.gauge) : last;
    switch (tool) {
      case 'block': {
        if (!grabbed.current) return design;
        const { id, right, bottom } = grabbed.current;
        return movePlacement(design, sizeId, id, { right: right - (last.col - from.col), bottom: bottom - (last.row - from.row) });
      }
      case 'pen': return applyInk(design, chartId, points, ink, { mirror });
      case 'line': return applyInk(design, chartId, lineCells(from, to), ink, { mirror });
      case 'rect': return applyInk(design, chartId, rectCells(from, to, !hollow), ink, { mirror, whole: true });
      case 'ellipse': return applyInk(design, chartId, ellipseCells(from, to, !hollow), ink, { mirror, whole: true });
      default: return design;
    }
  }

  // Everything is drawn on a copy and becomes one undo step when the pointer lifts.
  const current = path.length > 0 ? drawn(path) : design;
  const shown = current === design ? chart : buildChart(current, chartId);
  const floats = useMemo(() => (editing ? [] : findLongFloats(fabric.grid, design)), [editing, fabric, design]);
  const [remind, setRemind] = useState(false);
  const clashes = useMemo(() => (remind && !editing ? findClashes(fabric, design) : []), [remind, editing, fabric, design]);
  /** Corners of the block picked on the chart, also while it is being dragged. */
  function frameOf(placementId: string): Area | undefined {
    const placement = current.placements[sizeId]?.find((p) => p.id === placementId);
    const version = placement && findVersion(current.blocks, placement.versionId)?.version;
    if (!version) return undefined;
    const { cols, rows } = shownSize(placement, version);
    const at = topLeft(placement, version, grid);
    return [at, { col: at.col + cols - 1, row: at.row + rows - 1 }];
  }

  const track = (next: CellPosition[]) => {
    points.current = next;
    setPath(next);
  };
  function finish() {
    const done = points.current;
    track([]);
    if (done.length === 0) return;
    const at = done[0];
    const under = grid.cells[at.row * grid.cols + at.col];
    if (floating) {
      apply(drawn(done));
      if (floating.from) setFloating(null);
    } else if (tool === 'select' || tool === 'frame') {
      // Two things in hand would mix up what can be done with each.
      setChosenId(null);
      setArea([at, done.at(-1)!]);
    } else if (tool === 'block') {
      const { col, row } = done.at(-1)!;
      if (!grabbed.current || (col === at.col && row === at.row)) setChosenId(blockAt(design.placements[sizeId] ?? [], at)?.id ?? null);
      else apply(drawn(done));
      grabbed.current = null;
    } else if (tool === 'glow') {
      if (under !== NO_STITCH) apply(toggleHighlight(design, sizeId, floodCells(grid, at.col, at.row)));
    } else if (tool === 'pick') {
      if (under !== NO_STITCH) setYarnId(under === TRANSPARENT ? null : design.yarns[under].id);
    } else if (tool === 'fill') {
      const pointless = (ink.kind === 'yarn' && (under === ink.index || under === NO_STITCH)) || (ink.kind === 'erase' && under >= TRANSPARENT);
      if (!pointless) apply(applyInk(design, chartId, floodCells(grid, at.col, at.row), ink, { mirror, whole: true }));
    } else {
      apply(drawn(done));
    }
  }
  const brush: Brush | undefined = tool === 'move' && !floating ? undefined : {
    start(at) {
      if (tool === 'block') {
        // The chosen block can be dragged even where another one covers it; a plain click picks the upper one.
        const hit = (chosen && blockAt([chosen], at)) ?? blockAt(design.placements[sizeId] ?? [], at);
        grabbed.current = hit;
        setChosenId(hit?.id ?? null);
      }
      track([at]);
    },
    move(at) {
      const old = points.current;
      // The stroke was dropped, for example by changing the mode.
      if (old.length === 0) return;
      if (tool === 'pen' && !floating) track([...old, ...lineCells(old.at(-1)!, at)]);
      else track([old[0], at]);
    },
    end: finish,
    cancel() {
      grabbed.current = null;
      track([]);
    },
  };

  /** Copies the selection, or explains why there is nothing to copy. */
  function takeArea(): Clip | null {
    const clip = copyArea(layer!, chart, ...area!);
    if (clip.items.length > 0) return clip;
    setNote(NOTHING_THERE[layer!]);
    return null;
  }
  function flip(direction: Direction) {
    if (!takeArea()) return;
    const next = flipArea(layer!, design, chartId, chart, ...area!, direction);
    setNote(next ? null : '翻轉後會蓋到只框到一部分的麻花。請把整個麻花框進來。');
    if (next) apply(next);
  }
  function lift(move: boolean) {
    const clip = takeArea();
    if (!clip) return;
    setFloating({ clip, design, chartId, from: move ? cornerOf(area!) : undefined });
    setArea(null);
  }

  /** Lets go of everything in hand and goes back to moving the chart. */
  function release() {
    grabbed.current = null;
    track([]);
    setChosenId(null);
    chooseTool('move');
  }
  function deleteSelected() {
    if (chosen) return apply(removePlacement(design, sizeId, chosen.id));
    if (!area) return;
    if (!layer) return setNote('框選的範圍只能另存成圖塊。要刪除圖塊，先用「選圖塊」點選它。');
    const next = eraseArea(design, chartId, layer, rectCells(...area, true));
    setNote(next === design ? NOTHING_TO_DELETE[layer] : null);
    if (next !== design) apply(next);
  }
  const selection: Area | undefined = (tool === 'select' || tool === 'frame') && !floating
    ? (path.length > 0 ? [path[0], path.at(-1)!] : area ?? undefined) : chosen ? frameOf(chosen.id) : undefined;

  const onKey = useRef<(e: KeyboardEvent) => void>(() => {});
  onKey.current = (e) => {
    const target = e.target as HTMLElement;
    if (e.defaultPrevented || e.isComposing || target.matches(TYPING)) return;
    const key = e.key.toLowerCase();
    if (e.ctrlKey || e.metaKey) {
      if (key !== 'z' && key !== 'y') return;
      e.preventDefault();
      dispatch({ type: key === 'y' || e.shiftKey ? 'redo' : 'undo' });
    } else if (key === 'escape') {
      if (pending) dispatch({ type: 'cancelPending' });
      else release();
    } else if ((key === 'delete' || key === 'backspace') && !pending && !importing && path.length === 0 && !e.repeat) {
      deleteSelected();
    }
  };
  useEffect(() => {
    const listen = (e: KeyboardEvent) => onKey.current(e);
    addEventListener('keydown', listen);
    return () => removeEventListener('keydown', listen);
  }, []);

  const otherShortages = useMemo(() => {
    if (!design.yarns.some((y) => y.ballLengthM !== null && y.ballsOwned !== null)) return [];
    return design.sizes.filter((s) => s.id !== sizeId).flatMap((s) =>
      estimateYarn(buildChart(design, s.id).grid, design)
        .filter((e) => e.shortageM > 0)
        .map((e) => `尺寸 ${s.name}：${design.yarns[e.yarnIndex].name} 不足 ${Math.ceil(e.shortageM)} m`),
    );
  }, [design, sizeId]);

  async function exportPng() {
    setExportFailed(false);
    try {
      downloadBlob(await chartToPng(fabric, design, symbols, view === 'symbol' ? 'symbol' : 'grid'), `${safeFilename(`${project.name}-${size.name}`)}.png`);
    } catch {
      setExportFailed(true);
    }
  }

  function saveFrame() {
    const next = saveArea(design, sizeId, ...area!, { block: newId(), version: newId() }, wanted);
    if (!next) return setNote('勾選的部分在這個範圍裡沒有東西可以存。底色不算。');
    apply(next);
    setArea(null);
    setDone({ text: `已存成「${next.blocks.at(-1)!.name}」。在圖塊清單按「放上」就能使用。`, design: next });
  }
  function merge(from: number, into: number) {
    const next = mergeYarn(design, from, into);
    const [old, other] = [design.yarns[from], design.yarns[into]];
    if (yarnId === old.id) setYarnId(other.id);
    apply(next);
    setDone({ text: `已把「${old.name}」的格子全部改成「${other.name}」，包括其他尺寸和圖塊。按「上一步」可以拿回來。`, design: next });
  }
  const isStitched = (id: string) => Object.keys(design.stitches[id]?.marks ?? {}).length > 0;
  function copyStitches() {
    const { design: next, left } = copyStitchesToAll(design, sizeId);
    apply(next, design.sizes.some((s) => s.id !== sizeId && isStitched(s.id)) ? 'stitches' : undefined);
    setDone({ text: `已把針法套用到其他尺寸。${left > 0 ? `有 ${left.toLocaleString('zh-TW')} 個符號超出較小的織片，沒有放上去。` : ''}`, design: next });
  }
  function clearDrawn() {
    const next = clearLayer(design, sizeId, mode);
    setArea(null);
    setFloating(null);
    apply(next);
    setDone({ text: `已清除尺寸 ${size.name} 的${DRAWN_HERE[mode]}。按「上一步」可以拿回來。`, design: next });
  }
  const shapingGaps = useMemo(() => findShapingGaps(fabric), [fabric]);
  const stitchesOf = (list: typeof fabric.stitches) => [...new Set(list.map((s) => s.id))].map((id) => stitchById(id)!);
  const usedStitches = stitchesOf(fabric.stitches);
  const chosenStitch = stitchId === null ? null : stitchById(stitchId)!;
  const shaped = Object.keys(design.shapes[sizeId]?.marks ?? {}).length > 0;
  const placed = design.placements[sizeId] ?? [];
  const { cols, rows } = surfaceSize(design, sizeId);
  const stitched = chosen !== null && hasPart(design, chosen.versionId, 'stitches');
  /** One that was turned before it got stitches can still be turned back. */
  const fixed = stitched && chosen.turns === 0;
  const update = (change: Parameters<typeof updatePlacement>[3]) => apply(updatePlacement(design, sizeId, chosen!.id, change));

  return (
    <>
      {menus && createPortal(
        <>
          <WholeProject
            id={project.id} name={project.name} design={design} platform={platform} closed={pending !== null}
            onRename={(name) => dispatch({ type: 'rename', name })} onChange={apply}
          >
            <button onClick={() => void exportPng()}>匯出 PNG</button>
            <button onClick={() => { setExportFailed(false); setPrinting(true); }} disabled={printing}>列印</button>
            <button disabled={startOver(design) === design} onClick={() => apply(startOver(design), 'restart')}>從頭開始</button>
            {project.previousDesign && <button onClick={() => dispatch({ type: 'restorePrevious' })}>還原上一版</button>}
          </WholeProject>
          <Menu button={t('織片 {cols} 針 × {rows} 行', { cols, rows })} label={t('織片設定')} closed={pending !== null}>
            <FabricSize design={design} size={size} onChange={apply} cols={cols} rows={rows} />
          </Menu>
        </>,
        menus,
      )}
      <div className="toolbar mode-bar">
        {tabs}
        <div className="labelled">
          <button disabled={past.length === 0} onClick={() => dispatch({ type: 'undo' })}><Icon name="undo" />上一步</button>
          <button disabled={future.length === 0} onClick={() => dispatch({ type: 'redo' })}><Icon name="redo" />下一步</button>
          {!editing && (
            <button
              disabled={clearLayer(design, sizeId, mode) === design} title={`清掉尺寸 ${size.name} 的${DRAWN_HERE[mode]}，其他模式和尺寸不變`}
              onClick={clearDrawn}
            >
              清除編輯
            </button>
          )}
        </div>
        <DisplayMenu view={view} onView={onView} yarns={design.symbolStyle.yarns} onYarns={(yarns) => apply({ ...design, symbolStyle: { ...design.symbolStyle, yarns } })}
          outline={design.outline} onOutline={(outline) => apply({ ...design, outline })}>
          <label className="check"><input type="checkbox" disabled={view === 'actual' || (view === 'symbol' && design.symbolStyle.yarns === 'hide')} checked={symbols} onChange={(e) => setSymbols(e.target.checked)} />線色符號</label>
          {floats.length > 0 && (
            <label className="check"><input type="checkbox" checked={showFloats} onChange={(e) => setShowFloats(e.target.checked)} />標出渡線</label>
          )}
          {traits.reversed && <label className="check"><input type="checkbox" checked={remind} onChange={(e) => setRemind(e.target.checked)} />提醒針法和換色互相影響</label>}
        </DisplayMenu>
        <div className="zoom">
          <button aria-label="縮小" onClick={() => changeZoom(zoom / 1.4)}>−</button>
          <button
            disabled={!selection} title="把選到的圖塊或範圍移到畫面中間"
            onClick={() => { const [a, b] = selection!; setGoal({ cell: { col: (a.col + b.col) / 2, row: (a.row + b.row) / 2 } }); }}
          >
            置中所選
          </button>
          <button onClick={() => { setZoom(1); setGoal({}); }}>符合畫面</button>
          <button aria-label="放大" onClick={() => changeZoom(zoom * 1.4)}>＋</button>
        </div>
        <div className="segmented" role="group" aria-label="尺寸">
          {design.sizes.map((s) => (
            <button
              key={s.id} aria-label={`尺寸 ${s.name}`} aria-pressed={s.id === sizeId}
              onClick={() => { setArea(null); setFloating(null); onSize(s.id); }}
            >
              {s.name}
            </button>
          ))}
        </div>
      </div>
      <div className={`design${bars.left ? '' : ' no-left'}${bars.right ? '' : ' no-right'}`}>
        <div className="segmented tools" role="group" aria-label="工具">
          {tools.map(([id, label]) => (
            <button key={id} aria-pressed={tool === id} onClick={() => chooseTool(id)}><Icon name={id} />{t(label)}</button>
          ))}
        </div>
        {/* What can be done with the thing in hand. Always as wide, so that the chart never moves. */}
        <div className="options">
          {editing && (
            <div className="editing" role="status">
              <span>正在編輯：{editing.block.name}</span>
              <div className="segmented" role="group" aria-label="要改的部分">
                {PARTS.map(([id, label]) => <button key={id} aria-pressed={part === id} onClick={() => setPart(id)}>{t(label)}</button>)}
              </div>
              <button className="primary" onClick={() => setEdited(null)}>完成</button>
            </div>
          )}
          {area && layer && (
            <div className="toolbar" role="group" aria-label="選取的範圍">
              <button onClick={() => lift(false)}>複製</button>
              <button onClick={() => lift(true)}>移動選取</button>
              <button onClick={() => flip('horizontal')}>左右翻轉</button>
              {canFlip(layer, 'vertical') && <button onClick={() => flip('vertical')}>上下翻轉</button>}
              {layer !== 'shape' && !editing && (
                <button onClick={() => { apply(toggleHighlight(design, sizeId, rectCells(...area, true))); setArea(null); }}>高亮這塊</button>
              )}
              <button title="Delete" onClick={deleteSelected}>刪除內容</button>
              <button title="Esc" onClick={() => setArea(null)}>取消選取</button>
            </div>
          )}
          {area && workspace === 'picture' && (
            <div className="toolbar" role="group" aria-label="框選的範圍">
              <span>帶走</span>
              {PARTS.map(([id, label]) => (
                <label key={id} className="check"><input type="checkbox" checked={wanted[id]} onChange={(e) => setWanted({ ...wanted, [id]: e.target.checked })} />{t(label)}</label>
              ))}
              <button disabled={!PARTS.some(([id]) => wanted[id])} onClick={saveFrame}>另存成圖塊</button>
              <button onClick={() => setArea(null)}>取消選取</button>
            </div>
          )}
          {chosen && (
            <div className="toolbar" role="group" aria-label="圖塊操作">
              <button onClick={() => { setEdited({ versionId: chosen.versionId, sizeId }); setPart('color'); setTool('pen'); }}>編輯圖塊</button>
              <button onClick={() => { const id = newId(); apply(copyPlacement(design, sizeId, chosen.id, id)); setChosenId(id); }}>複製</button>
              <button onClick={() => update((p) => mirrorPlacement(p, 'horizontal'))}>左右鏡像</button>
              <button disabled={fixed} title={fixed ? UPSIDE_DOWN : undefined} onClick={() => update((p) => mirrorPlacement(p, 'vertical'))}>上下鏡像</button>
              <button disabled={fixed} title={fixed ? UPSIDE_DOWN : undefined} onClick={() => apply(turnShown(design, sizeId, chosen.id))}>轉 90°</button>
              <button disabled={placed.at(-1) === chosen} onClick={() => apply(stackPlacement(design, sizeId, chosen.id, 1))}>上移一層</button>
              <button disabled={placed[0] === chosen} onClick={() => apply(stackPlacement(design, sizeId, chosen.id, -1))}>下移一層</button>
              <button disabled={timesPlaced(design, chosen.versionId) < 2} onClick={() => apply(detachPlacement(design, sizeId, chosen.id, { block: newId(), version: newId() }))}>變成獨立圖塊</button>
              <button title="Delete" onClick={deleteSelected}>移除</button>
            </div>
          )}
          {workspace === 'picture' && !chosen && !area && (
            <span className="hint">用「選圖塊」點一下圖塊來選取，按住可以拖曳。用「框選」可以把一部分存成新的圖塊。</span>
          )}
          {floating && (
            <div className="toolbar" role="status">
              <span>{floating.from ? '點一下織圖，把選取的部分移到那裡。' : '點一下織圖就會貼上，可以貼很多次。'}</span>
              <button onClick={() => setFloating(null)}>{floating.from ? '取消移動' : '結束貼上'}</button>
            </div>
          )}
          {layer && !area && !floating && (
            <div className="toolbar" role="group" aria-label="要畫的東西">
              {layer === 'color' && design.yarns.map((y, i) => (
                <button
                  key={y.id} className="swatch" aria-label={`用 ${y.name} 作畫`} title={y.name} aria-pressed={yarnId !== null && i === yarnIndex}
                  style={{ background: toHex(y.color) }} onClick={() => { setYarnId(y.id); startDrawing(); }}
                />
              ))}
              {layer === 'color' && (
                <button
                  aria-pressed={yarnId === null} title={editing ? '看得到下面的圖塊或底色' : '去掉在「上色」畫的顏色，露出圖塊或底色'}
                  onClick={() => { setYarnId(null); startDrawing(); }}
                >
                  {editing ? '透明' : '擦掉'}
                </button>
              )}
              {layer === 'stitch' && (
                <span className="labelled">
                  正在畫：{chosenStitch ? <><StitchIcon stitch={chosenStitch} set={design.symbolSet} />{chosenStitch.name}</> : '清除符號'}
                </span>
              )}
              {layer === 'shape' && (
                <>
                  <button aria-pressed={cutting} onClick={() => { setCutting(true); startDrawing(); }}>去掉針</button>
                  <button aria-pressed={!cutting} onClick={() => { setCutting(false); startDrawing(); }}>恢復針</button>
                </>
              )}
              <label className="check"><input type="checkbox" checked={mirror} onChange={(e) => setMirror(e.target.checked)} />左右對稱</label>
              {(tool === 'rect' || tool === 'ellipse') && (
                <>
                  <label className="check"><input type="checkbox" checked={hollow} onChange={(e) => setHollow(e.target.checked)} />空心</label>
                  <label className="check"><input type="checkbox" checked={square} onChange={(e) => setSquare(e.target.checked)} />等比例</label>
                </>
              )}
            </div>
          )}
        </div>
        <main className="stage">
          {pending && (
            <section className="panel ask" role="alertdialog" aria-label={QUESTIONS[pending.reason].title}>
              <p>{QUESTIONS[pending.reason].text}</p>
              <div className="actions">
                <button className="primary" onClick={() => dispatch({ type: 'confirmPending' })}>{QUESTIONS[pending.reason].yes}</button>
                <button onClick={() => dispatch({ type: 'cancelPending' })}>取消</button>
              </div>
            </section>
          )}
          {refused && <p role="alert" className="error">沒有套用：織片會超過 500 × 800 格。請調整尺寸或密度。</p>}
          {unreadable && <p role="alert" className="error">這個圖塊的原圖無法讀取，所以沒有轉換。</p>}
          {exportFailed && <p role="alert" className="error">無法產生圖片，裝置的記憶體可能不足。</p>}
          {importing && (
            <ImageImport
              title="匯入圖片" nameLabel="圖塊名稱" size={size} severalSizes={design.sizes.length > 1}
              design={design}
              onCancel={() => setImporting(false)}
              onDone={(url, image, { given, fileName }, choice) => {
                const next = importPicture(latest.current, sizeId, given || fileName || '圖案', url, image, choice);
                setImporting(false);
                apply(next.design);
                chooseBlock(next.placementId);
              }}
            />
          )}
          {printing && (
            <PrintView
              project={project} size={size} chart={fabric} view={view === 'symbol' ? 'symbol' : 'grid'}
              onDone={(failure) => { setPrinting(false); setExportFailed(failure); }}
            />
          )}
          <div className="canvas-area">
            <ChartCanvas
              grid={shown.grid} stitches={shown.stitches} highlight={shown.highlight} design={design} view={view} symbols={symbols} zoom={zoom} onZoom={changeZoom}
              roam goal={goal} floats={showFloats && path.length === 0 ? floats : undefined} clashes={path.length === 0 ? clashes : undefined} brush={brush}
              selection={selection}
            />
            <div className="canvas-notes">
              {done?.design === design && <p role="status">{done.text}</p>}
              {area && note && <p className="warning" role="status">{note}</p>}
            </div>
          </div>
        </main>

        <aside className="settings">
          <div className="mode-settings">
            {workspace === 'picture' && (
              <BlockPanel
                design={design} sizeId={sizeId} chosen={chosen} onChoose={chooseBlock} onChange={apply}
                onImport={() => setImporting(true)} withPicture={withPicture} busy={reading}
              />
            )}
            {editing && (
              <Section id="editing" label="編輯說明" title="編輯中的圖塊">
                <p>圖塊 {grid.cols} 針 × {grid.rows} 行</p>
                <p>{editing.block.name} {versionName(design, editing.version)}，會影響 {timesPlaced(design, editing.version.id)} 個</p>
                <p className="hint">這裡只有這個圖塊。改完後，每個尺寸上同一個大小的「{editing.block.name}」都會一起變，鏡像和旋轉過的也一樣。</p>
                {part === 'color' && <p className="hint">灰白格是透明的，看得到下面的圖塊或底色。用「透明」可以把格子擦掉。只想改織片上的一處時，按「完成」，再到「上色」畫。</p>}
                {part === 'stitch' && <p className="hint">左右鏡像的圖塊會換成對稱的針法。上下鏡像或轉過的圖塊不會顯示針法。</p>}
                {part === 'shape' && <p className="hint">去掉的針放到織片上就是沒有針的格子。</p>}
              </Section>
            )}
            {mode === 'color' && <YarnPanel design={design} grid={fabric.grid} sizeName={size.name} otherShortages={otherShortages} onChange={apply} onMerge={merge} />}
            {layer === 'stitch' && (
              <>
                <StitchPicker
                  design={design} onSet={(symbolSet) => apply({ ...design, symbolSet })}
                  selected={stitchId} onPick={chooseStitch} onClear={() => chooseStitch(null)}
                />
                {!editing && design.sizes.length > 1 && (
                  <Section id="copy-stitches" label="其他尺寸的針法" title="其他尺寸">
                    <div className="actions"><button disabled={!isStitched(sizeId)} onClick={copyStitches}>針法套用到其他尺寸</button></div>
                    <p className="hint">針數和行數不縮放，左右對齊織片中間，上下從第 1 行算起。</p>
                  </Section>
                )}
                <SymbolPanel design={design} used={editing ? stitchesOf(chart.stitches) : usedStitches} onChange={apply} onPick={chooseStitch} />
                <SymbolStyleBar design={design} onChange={apply} />
              </>
            )}
            {mode === 'shape' && (
              <Section id="shape" label="外形設定" title="外形">
                <p className="hint">用「去掉針」畫出領口、袖襱或斜邊。針數、用線量和每行說明會跟著變。外形屬於目前的尺寸 {size.name}。</p>
                <div className="actions">
                  {design.sizes.length > 1 && <button disabled={!shaped} onClick={() => apply(copyShapeToAll(design, sizeId))}>外形套用到其他尺寸</button>}
                </div>
              </Section>
            )}
          </div>
          <div className="notes">
            {!editing && sticksOut(design, sizeId) && <p className="warning">有圖塊超出織片，超出的部分不會織到。到「圖片」模式可以移動它。</p>}
            {stitched && chosen.turns !== 0 && <p className="warning">這個圖塊上下顛倒或轉過，所以沒有顯示它的針法。轉回來就會出現。</p>}
            {mode === 'color' && floats.length > 0 && (
              <p className="warning">有 {floats.length.toLocaleString('zh-TW')} 處渡線超過 {design.maxFloatCm} cm。在「顯示」勾選「標出渡線」可看位置；可以改用嵌花，或在中間補幾針。</p>
            )}
            {(mode === 'stitch' || mode === 'shape') && shapingGaps.length > 0 && <p className="warning">{shapingGapText(shapingGaps)}</p>}
            {design.outline === 'picked' && !editing && !fabric.highlight && (
              <p className="hint">還沒有選要描邊的部分。在「上色」或「針法」用「高亮」點一個色塊，或用「選取」框一塊再按「高亮這塊」。</p>
            )}
            {fabric.highlight && !editing && <div className="toolbar"><button onClick={() => apply(clearHighlight(design, sizeId))}>清除高亮</button></div>}
            {usedStitches.length > 0 && !editing && <p>用到的針法：{usedStitches.map((s) => s.name).join('、')}。空白格＝{blankName(design)}</p>}
            {remind && !editing && (
              <p className="hint">
                {clashes.length === 0 ? '沒有找到針法和換色互相影響的地方。' : `橘色標出 ${clashes.length.toLocaleString('zh-TW')} 處：上針的正面會露出下面一行的顏色，麻花跨到兩種顏色時顏色會跟著交叉。想要這種效果就不用改。`}
              </p>
            )}
          </div>
        </aside>
      </div>
    </>
  );
}
