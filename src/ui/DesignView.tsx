import { useEffect, useMemo, useRef, useState } from 'react';
import { constrain, ellipseCells, lineCells, rectCells } from '../core/cells';
import { canFlip, copyArea, eraseClip, flipArea, pasteClip, type Clip, type Direction, type Layer } from '../core/area';
import { buildChart, composeChart, floodCells, type CellPosition } from '../core/chart';
import { NO_STITCH } from '../core/grid';
import { applyInk, clearHighlight, clearShape, copyShapeToAll, toggleHighlight, type Ink } from '../core/layers';
import { stitchById } from '../core/stitches';
import type { Design, RgbaImage } from '../core/types';
import { fitMotif } from '../core/validate';
import { estimateYarn, findLongFloats } from '../core/yarn';
import type { Platform } from '../platform/types';
import { ChartCanvas, type Brush } from './ChartCanvas';
import { DisplayMenu } from './DisplayMenu';
import { downloadBlob, safeFilename } from './download';
import type { View } from './drawChart';
import type { EditorAction, EditorState } from './editorState';
import { chartToPng } from './exportChart';
import { toHex } from './fields';
import { ImageImport } from './ImageImport';
import { LAYERS, TOOLS, type Mode, type Tool } from './modes';
import { PicturePanel } from './PicturePanel';
import { PrintView } from './PrintView';
import { StitchIcon, StitchPicker } from './StitchPicker';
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
  sizeId: string;
}
const NOTHING_THERE: Record<Layer, string> = {
  color: '這個範圍沒有線色。',
  stitch: '這個範圍沒有完整的針法符號。',
  shape: '這個範圍沒有去掉的針。',
};
const cornerOf = ([a, b]: Area): CellPosition => ({ col: Math.min(a.col, b.col), row: Math.min(a.row, b.row) });

interface Props {
  state: EditorState;
  dispatch(action: EditorAction): void;
  image: RgbaImage;
  platform: Platform;
  sizeId: string;
  onSize(id: string): void;
  mode: Mode;
  view: View;
  onView(view: View): void;
}

const hasEdits = (design: Design, key: string) => Object.keys(design.edits[key]?.rows ?? {}).length > 0;

export function DesignView({ state, dispatch, image, platform, sizeId, onSize, mode, view, onView }: Props) {
  const { project, past, future, pending, refused } = state;
  const { design } = project;
  const chart = useChart(design, image, sizeId);
  const { grid, layout, motif } = chart;
  const size = design.sizes.find((s) => s.id === sizeId)!;

  const [symbols, setSymbols] = useState(false);
  const [showFloats, setShowFloats] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [chosenTool, setTool] = useState<Tool>('move');
  const tool = TOOLS[mode].some(([id]) => id === chosenTool) ? chosenTool : 'move';
  const layer = LAYERS[mode];
  /** By id, so that deleting another yarn changes nothing. */
  const [yarnId, setYarnId] = useState(design.yarns[0].id);
  /** null clears symbols. */
  const [stitchId, setStitchId] = useState<string | null>('purl');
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
  const floating = lifted && lifted.clip.layer === layer && lifted.sizeId === sizeId
    && (lifted.from ? lifted.design === design : lifted.design.yarns === design.yarns) ? lifted : null;
  useEffect(() => { if (lifted && !floating) setFloating(null); }, [lifted, floating]);
  const [printing, setPrinting] = useState(false);
  const [exportFailed, setExportFailed] = useState(false);
  const [replacing, setReplacing] = useState(false);

  const yarnIndex = Math.max(0, design.yarns.findIndex((y) => y.id === yarnId));
  const inks: Record<Layer, Ink> = {
    color: { kind: 'yarn', index: yarnIndex },
    stitch: stitchId === null ? { kind: 'clearStitch' } : { kind: 'stitch', id: stitchId },
    shape: { kind: cutting ? 'none' : 'restore' },
  };
  const ink = inks[layer ?? 'color'];
  const apply = (next: Design) => dispatch({ type: 'applyDesign', design: next });
  const changeZoom = (z: number) => setZoom(Math.min(20, Math.max(1, z)));
  // Pictures are processed for a while; changes made meanwhile must not be lost.
  const latest = useRef(design);
  latest.current = design;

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
  }, [grid.cols, grid.rows, sizeId]);
  // What was selected or copied belongs to the mode it was made in.
  useEffect(() => {
    setArea(null);
    setFloating(null);
    setTool(tool);
    points.current = [];
    setPath([]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  /** The design as it would be if the pointer were lifted now. */
  function drawn(points: CellPosition[]): Design {
    if (points.length === 0) return design;
    const from = points[0];
    const last = points.at(-1)!;
    if (floating) {
      const { clip } = floating;
      const at = { col: last.col - Math.floor(clip.cols / 2), row: last.row - Math.floor(clip.rows / 2) };
      const base = floating.from ? eraseClip(design, sizeId, clip, floating.from) : design;
      return pasteClip(base, sizeId, clip, at);
    }
    const to = square && (tool === 'rect' || tool === 'ellipse') ? constrain(from, last, design.gauge) : last;
    switch (tool) {
      case 'pen': return applyInk(design, sizeId, points, ink, { mirror });
      case 'line': return applyInk(design, sizeId, lineCells(from, to), ink, { mirror });
      case 'rect': return applyInk(design, sizeId, rectCells(from, to, !hollow), ink, { mirror, whole: true });
      case 'ellipse': return applyInk(design, sizeId, ellipseCells(from, to, !hollow), ink, { mirror, whole: true });
      default: return design;
    }
  }

  // Everything is drawn on a copy and becomes one undo step when the pointer lifts.
  const shown = path.length > 0 ? composeChart(drawn(path), motif, sizeId) : chart;
  const floats = useMemo(() => findLongFloats(grid, design), [grid, design]);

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
    } else if (tool === 'select') {
      setArea([at, done.at(-1)!]);
    } else if (tool === 'glow') {
      if (under !== NO_STITCH) apply(toggleHighlight(design, sizeId, floodCells(grid, at.col, at.row)));
    } else if (tool === 'pick') {
      if (under !== NO_STITCH) setYarnId(design.yarns[under].id);
    } else if (tool === 'fill') {
      const pointless = ink.kind === 'yarn' && (under === ink.index || under === NO_STITCH);
      if (!pointless) apply(applyInk(design, sizeId, floodCells(grid, at.col, at.row), ink, { mirror, whole: true }));
    } else {
      apply(drawn(done));
    }
  }
  const brush: Brush | undefined = tool === 'move' && !floating ? undefined : {
    start: (at) => track([at]),
    move(at) {
      const old = points.current;
      // The stroke was dropped, for example by changing the mode.
      if (old.length === 0) return;
      if (tool === 'pen' && !floating) track([...old, ...lineCells(old.at(-1)!, at)]);
      else track([old[0], at]);
    },
    end: finish,
    cancel: () => track([]),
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
    const next = flipArea(layer!, design, sizeId, chart, ...area!, direction);
    setNote(next ? null : '翻轉後會蓋到只框到一部分的麻花。請把整個麻花框進來。');
    if (next) apply(next);
  }
  function lift(move: boolean) {
    const clip = takeArea();
    if (!clip) return;
    setFloating({ clip, design, sizeId, from: move ? cornerOf(area!) : undefined });
    setArea(null);
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || (e.target as HTMLElement).matches('input, select')) return;
      const key = e.key.toLowerCase();
      if (key !== 'z' && key !== 'y') return;
      e.preventDefault();
      dispatch({ type: key === 'y' || e.shiftKey ? 'redo' : 'undo' });
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [dispatch]);

  const otherShortages = useMemo(() => {
    if (!design.yarns.some((y) => y.ballLengthM !== null && y.ballsOwned !== null)) return [];
    return design.sizes.filter((s) => s.id !== sizeId).flatMap((s) =>
      estimateYarn(buildChart(design, image, s.id).grid, design)
        .filter((e) => e.shortageM > 0)
        .map((e) => `尺寸 ${s.name}：${design.yarns[e.yarnIndex].name} 不足 ${Math.ceil(e.shortageM)} m`),
    );
  }, [design, image, sizeId]);

  async function exportPng() {
    setExportFailed(false);
    try {
      downloadBlob(await chartToPng(chart, design, symbols, view === 'symbol' ? 'symbol' : 'grid'), `${safeFilename(`${project.name}-${size.name}`)}.png`);
    } catch {
      setExportFailed(true);
    }
  }

  const usedStitches = [...new Set(chart.stitches.map((s) => s.id))].map((id) => stitchById(id)!);
  const chosenStitch = stitchId === null ? null : stitchById(stitchId)!;
  const shaped = Object.keys(design.shapes[sizeId]?.marks ?? {}).length > 0;
  const hiddenMode = design.mode === 'scale'
    ? hasEdits(design, 'shared') && 'B'
    : design.sizes.some((s) => hasEdits(design, s.id)) && 'A';

  return (
    <div className="design">
      <main className="stage">
        {pending && (
          <section className="panel ask" role="alertdialog" aria-label={pending.reason === 'cut' ? '會切掉畫過的部分' : '手動修改會失效'}>
            <p>
              {pending.reason === 'cut'
                ? '改小後，上方或左邊有畫過的部分會被切掉。目前的版本會保留，之後可以還原。'
                : '這個變更會讓針數或圖案改變，手動修過的格子或針法符號無法對上，需要重新轉換。目前的版本會保留，之後可以還原。'}
            </p>
            <div className="actions">
              <button className="primary" onClick={() => dispatch({ type: 'confirmPending' })}>{pending.reason === 'cut' ? '切掉' : '重新轉換'}</button>
              <button onClick={() => dispatch({ type: 'cancelPending' })}>取消</button>
            </div>
          </section>
        )}
        {refused && <p role="alert" className="error">沒有套用：圖案或織片會超過 500 × 800 格。請先縮小圖案寬度，或調整尺寸和密度。</p>}
        {replacing && (
          <ImageImport
            onCancel={() => setReplacing(false)}
            onDone={(url, next) => {
              setReplacing(false);
              apply(fitMotif({ ...latest.current, imageDataUrl: url, imageAspect: next.height / next.width }));
            }}
          />
        )}
        <div className="toolbar">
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
          <div className="labelled">
            <button disabled={past.length === 0} onClick={() => dispatch({ type: 'undo' })}>復原</button>
            <button disabled={future.length === 0} onClick={() => dispatch({ type: 'redo' })}>重做</button>
          </div>
          <DisplayMenu view={view} onView={onView} outline={design.outline} onOutline={(outline) => apply({ ...design, outline })}>
            <label className="check"><input type="checkbox" disabled={view === 'actual'} checked={symbols} onChange={(e) => setSymbols(e.target.checked)} />線色符號</label>
            {floats.length > 0 && (
              <label className="check"><input type="checkbox" checked={showFloats} onChange={(e) => setShowFloats(e.target.checked)} />標出渡線</label>
            )}
          </DisplayMenu>
          <div className="zoom">
            <button aria-label="縮小" onClick={() => changeZoom(zoom / 1.4)}>−</button>
            <button onClick={() => setZoom(1)}>符合畫面</button>
            <button aria-label="放大" onClick={() => changeZoom(zoom * 1.4)}>＋</button>
          </div>
        </div>

        <div className="workspace">
          <div className="segmented tools" role="group" aria-label="工具">
            {TOOLS[mode].map(([id, label]) => (
              <button key={id} aria-pressed={tool === id} onClick={() => chooseTool(id)}>{label}</button>
            ))}
          </div>
          <div>
            <ChartCanvas
              grid={shown.grid} stitches={shown.stitches} highlight={shown.highlight} design={design} view={view} symbols={symbols} zoom={zoom} onZoom={changeZoom}
              floats={showFloats && path.length === 0 ? floats : undefined} brush={brush}
              selection={tool === 'select' && !floating ? (path.length > 0 ? [path[0], path.at(-1)!] : area ?? undefined) : undefined}
            />
          </div>
        </div>

        {area && layer && (
          <div className="toolbar" role="group" aria-label="選取的範圍">
            <button onClick={() => lift(false)}>複製</button>
            <button onClick={() => lift(true)}>移動選取</button>
            <button onClick={() => flip('horizontal')}>左右翻轉</button>
            {canFlip(layer, 'vertical') && <button onClick={() => flip('vertical')}>上下翻轉</button>}
            {layer !== 'shape' && (
              <button onClick={() => { apply(toggleHighlight(design, sizeId, rectCells(...area, true))); setArea(null); }}>高亮這塊</button>
            )}
            <button onClick={() => setArea(null)}>取消選取</button>
          </div>
        )}
        {area && note && <p className="warning" role="status">{note}</p>}
        {floating && (
          <div className="toolbar" role="status">
            <span>{floating.from ? '點一下織圖，把選取的部分移到那裡。' : '點一下織圖就會貼上，可以貼很多次。'}</span>
            <button onClick={() => setFloating(null)}>{floating.from ? '取消移動' : '結束貼上'}</button>
          </div>
        )}
        {layer && !area && !floating && (
          <div className="toolbar" role="group" aria-label="要畫的東西">
            {mode === 'color' && design.yarns.map((y, i) => (
              <button
                key={y.id} className="swatch" aria-label={`用 ${y.name} 作畫`} title={y.name} aria-pressed={i === yarnIndex}
                style={{ background: toHex(y.color) }} onClick={() => { setYarnId(y.id); startDrawing(); }}
              />
            ))}
            {mode === 'stitch' && (
              <span className="labelled">
                正在畫：{chosenStitch ? <><StitchIcon stitch={chosenStitch} set={design.symbolSet} />{chosenStitch.name}</> : '清除符號'}
              </span>
            )}
            {mode === 'shape' && (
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
        {design.outline === 'picked' && !chart.highlight && (
          <p className="hint">還沒有選要描邊的部分。在「上色」或「針法」用「高亮」點一個色塊，或用「選取」框一塊再按「高亮這塊」。</p>
        )}
        {chart.highlight && <div className="toolbar"><button onClick={() => apply(clearHighlight(design, sizeId))}>清除高亮</button></div>}

        {exportFailed && <p role="alert" className="error">無法產生圖片，裝置的記憶體可能不足。</p>}
        {printing && (
          <PrintView
            project={project} size={size} chart={chart} view={view === 'symbol' ? 'symbol' : 'grid'}
            onDone={(failure) => { setPrinting(false); setExportFailed(failure); }}
          />
        )}
        <p><span>織片 {layout.cols} 針 × {layout.rows} 行</span>{mode === 'picture' && <>　<span>圖案 {layout.motifCols} 針 × {layout.motifRows} 行</span></>}</p>
        {usedStitches.length > 0 && <p>用到的針法：{usedStitches.map((s) => s.name).join('、')}。空白格＝{design.blank === 'purl' ? '上針' : '下針'}</p>}
        {hiddenMode && (mode === 'picture' || mode === 'color') && <p className="hint">{`${hiddenMode} 模式的手動修改還留著，到「圖片」切回 ${hiddenMode} 就會出現。`}</p>}
        {layout.overflow && <p className="warning">圖案超出織片，超出的部分不會織到。請縮小圖案或調整位置。</p>}
        {layout.oddMargin && <p className="warning">左右留白相差 1 針，多的一針在右邊。織片寬度加或減 1 針就能對稱。</p>}
        {mode === 'color' && floats.length > 0 && (
          <p className="warning">有 {floats.length.toLocaleString('zh-TW')} 處渡線超過 {design.maxFloatCm} cm。在「顯示」勾選「標出渡線」可看位置；可以改用嵌花，或在中間補幾針。</p>
        )}
      </main>

      <aside className="settings">
        <div className="mode-settings">
          {mode === 'picture' && <PicturePanel design={design} image={image} onChange={apply} onReplaceImage={() => setReplacing(true)} />}
          {mode === 'color' && <YarnPanel design={design} grid={grid} sizeName={size.name} otherShortages={otherShortages} onChange={apply} />}
          {mode === 'stitch' && (
            <>
              <StitchPicker
                set={design.symbolSet} blank={design.blank} onSet={(symbolSet) => apply({ ...design, symbolSet })}
                selected={stitchId} onPick={chooseStitch} onClear={() => chooseStitch(null)}
              />
              <SymbolPanel design={design} used={usedStitches} onChange={apply} onPick={chooseStitch} />
              <SymbolStyleBar design={design} onChange={apply} />
            </>
          )}
          {mode === 'shape' && (
            <section className="panel" aria-label="外形設定">
              <h2>外形</h2>
              <p className="hint">用「去掉針」畫出領口、袖襱或斜邊。針數、用線量和每行說明會跟著變。外形屬於目前的尺寸 {size.name}。</p>
              <div className="actions">
                {design.sizes.length > 1 && <button disabled={!shaped} onClick={() => apply(copyShapeToAll(design, sizeId))}>外形套用到其他尺寸</button>}
                <button disabled={!shaped} onClick={() => apply(clearShape(design, sizeId))}>清除外形</button>
              </div>
            </section>
          )}
        </div>
        <WholeProject
          id={project.id} name={project.name} design={design} cols={layout.cols} rows={layout.rows} platform={platform}
          onRename={(name) => dispatch({ type: 'rename', name })} onChange={apply}
        >
          <button onClick={() => void exportPng()}>匯出 PNG</button>
          <button onClick={() => { setExportFailed(false); setPrinting(true); }} disabled={printing}>列印</button>
          {project.previousDesign && <button onClick={() => dispatch({ type: 'restorePrevious' })}>還原上一版</button>}
        </WholeProject>
      </aside>
    </div>
  );
}
