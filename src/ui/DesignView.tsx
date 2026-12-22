import { useEffect, useMemo, useRef, useState } from 'react';
import { constrain, ellipseCells, lineCells, rectCells } from '../core/cells';
import { buildChart, composeChart, floodCells, type CellPosition } from '../core/chart';
import { copyArea, eraseArea, flipClip, pasteClip } from '../core/clip';
import { NO_STITCH } from '../core/grid';
import { applyInk, clearHighlight, clearShape, copyShapeToAll, toggleHighlight, type Ink } from '../core/layers';
import { stitchById } from '../core/stitches';
import type { Design, Grid, RgbaImage } from '../core/types';
import { fitMotif } from '../core/validate';
import { estimateYarn, findLongFloats } from '../core/yarn';
import type { Platform } from '../platform/types';
import { ChartCanvas, type Brush } from './ChartCanvas';
import { downloadBlob, safeFilename } from './download';
import type { View } from './drawChart';
import type { EditorAction, EditorState } from './editorState';
import { chartToPng } from './exportChart';
import { TextField, toHex } from './fields';
import { ImageImport } from './ImageImport';
import { OtherProjects } from './OtherProjects';
import { PrintView } from './PrintView';
import { SettingsPanel } from './SettingsPanel';
import { StitchIcon, StitchPicker } from './StitchPicker';
import { SymbolPanel } from './SymbolPanel';
import { SymbolStyleBar } from './SymbolStyleBar';
import { useChart } from './useChart';
import { YarnPanel } from './YarnPanel';

const TOOLS = [
  ['move', '移動畫面'], ['pen', '畫筆'], ['line', '直線'], ['rect', '方形'],
  ['ellipse', '圓形'], ['fill', '填色'], ['select', '選取'], ['pick', '取色'], ['glow', '高亮'],
] as const;
type Tool = (typeof TOOLS)[number][0];
/** Like Ink, but yarns are remembered by id so that deleting another yarn changes nothing. */
type Choice = Exclude<Ink, { kind: 'yarn' }> | { kind: 'yarn'; id: string };
type Area = [CellPosition, CellPosition];
/** A copied area following the pointer. `from` is set when moving instead of copying. */
interface Floating { clip: Grid; from?: Area }

interface Props {
  state: EditorState;
  dispatch(action: EditorAction): void;
  image: RgbaImage;
  platform: Platform;
  sizeId: string;
  onSize(id: string): void;
}

const hasEdits = (design: Design, key: string) => Object.keys(design.edits[key]?.rows ?? {}).length > 0;

export function DesignView({ state, dispatch, image, platform, sizeId, onSize }: Props) {
  const { project, past, future, pending, refused } = state;
  const { design } = project;
  const chart = useChart(design, image, sizeId);
  const { grid, layout, motif } = chart;
  const size = design.sizes.find((s) => s.id === sizeId)!;

  const [view, setView] = useState<View>('grid');
  const [symbols, setSymbols] = useState(false);
  const [showFloats, setShowFloats] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [tool, setTool] = useState<Tool>('move');
  const [choice, setChoice] = useState<Choice>({ kind: 'yarn', id: design.yarns[0].id });
  const [mirror, setMirror] = useState(false);
  const [hollow, setHollow] = useState(false);
  const [square, setSquare] = useState(false);
  const [picking, setPicking] = useState(false);
  const [path, setPath] = useState<CellPosition[]>([]);
  const [area, setArea] = useState<Area | null>(null);
  const [floating, setFloating] = useState<Floating | null>(null);
  const [printing, setPrinting] = useState(false);
  const [exportFailed, setExportFailed] = useState(false);
  const [replacing, setReplacing] = useState(false);

  const yarnIndex = choice.kind === 'yarn' ? Math.max(0, design.yarns.findIndex((y) => y.id === choice.id)) : -1;
  const ink: Ink = choice.kind === 'yarn' ? { kind: 'yarn', index: yarnIndex } : choice;
  const apply = (next: Design) => dispatch({ type: 'applyDesign', design: next });
  const changeZoom = (z: number) => setZoom(Math.min(20, Math.max(1, z)));
  // Pictures are processed for a while; changes made meanwhile must not be lost.
  const latest = useRef(design);
  latest.current = design;

  function choose(next: Choice) {
    setChoice(next);
    if (tool === 'move' || tool === 'select' || tool === 'glow') chooseTool('pen');
    // Symbols read best on pale colours, colours are judged best at full strength.
    if (next.kind === 'stitch' && view === 'grid') setView('symbol');
    if (next.kind === 'yarn' && view === 'symbol') setView('grid');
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
  }, [grid.cols, grid.rows]);

  /** The design as it would be if the pointer were lifted now. */
  function drawn(points: CellPosition[]): Design {
    if (points.length === 0) return design;
    const from = points[0];
    const last = points.at(-1)!;
    if (floating) {
      const { clip } = floating;
      const at = { col: last.col - Math.floor(clip.cols / 2), row: last.row - Math.floor(clip.rows / 2) };
      const base = floating.from ? eraseArea(design, sizeId, ...floating.from) : design;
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

  // A ref, because the pointer can lift before the last move has been rendered.
  const points = useRef<CellPosition[]>([]);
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
      setChoice(under === NO_STITCH ? { kind: 'none' } : { kind: 'yarn', id: design.yarns[under].id });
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
      if (old.length === 0) track([at]);
      else if (tool === 'pen' && !floating) track([...old, ...lineCells(old.at(-1)!, at)]);
      else track([old[0], at]);
    },
    end: finish,
    cancel: () => track([]),
  };

  function flip(direction: 'horizontal' | 'vertical') {
    const [a, b] = area!;
    const corner = { col: Math.min(a.col, b.col), row: Math.min(a.row, b.row) };
    apply(pasteClip(design, sizeId, flipClip(copyArea(grid, a, b), direction), corner));
  }
  function lift(move: boolean) {
    setFloating({ clip: copyArea(grid, ...area!), from: move ? area! : undefined });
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
  const chosenStitch = choice.kind === 'stitch' ? stitchById(choice.id)! : null;
  const shaped = Object.keys(design.shapes[sizeId]?.marks ?? {}).length > 0;
  const hiddenMode = design.mode === 'scale'
    ? hasEdits(design, 'shared') && 'B'
    : design.sizes.some((s) => hasEdits(design, s.id)) && 'A';

  return (
    <div className="design">
      <aside className="works">
        <TextField label="作品名稱" value={project.name} onCommit={(name) => dispatch({ type: 'rename', name })} />
        <OtherProjects platform={platform} currentId={project.id} />
      </aside>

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
          <div className="segmented" role="group" aria-label="顯示方式">
            <button aria-pressed={view === 'grid'} onClick={() => setView('grid')}>格子</button>
            <button aria-pressed={view === 'symbol'} onClick={() => setView('symbol')}>符號</button>
            <button aria-pressed={view === 'actual'} onClick={() => setView('actual')}>成品預覽</button>
          </div>
          <label className="check"><input type="checkbox" disabled={view === 'actual'} checked={symbols} onChange={(e) => setSymbols(e.target.checked)} />線色符號</label>
          {floats.length > 0 && (
            <label className="check"><input type="checkbox" checked={showFloats} onChange={(e) => setShowFloats(e.target.checked)} />標出渡線</label>
          )}
          <div className="zoom">
            <button aria-label="縮小" onClick={() => changeZoom(zoom / 1.4)}>−</button>
            <button onClick={() => setZoom(1)}>符合畫面</button>
            <button aria-label="放大" onClick={() => changeZoom(zoom * 1.4)}>＋</button>
          </div>
        </div>

        <ChartCanvas
          grid={shown.grid} stitches={shown.stitches} highlight={shown.highlight} design={design} view={view} symbols={symbols} zoom={zoom} onZoom={changeZoom}
          floats={showFloats && path.length === 0 ? floats : undefined} brush={brush}
          selection={tool === 'select' && !floating ? (path.length > 0 ? [path[0], path.at(-1)!] : area ?? undefined) : undefined}
        />

        {design.outline === 'picked' && !chart.highlight && (
          <p className="hint">還沒有選要描邊的部分。用「高亮」點一個色塊，或用「選取」框一塊再按「高亮這塊」。</p>
        )}
        {area && (
          <div className="toolbar" role="group" aria-label="選取的範圍">
            <button onClick={() => flip('horizontal')}>左右翻轉</button>
            <button onClick={() => flip('vertical')}>上下翻轉</button>
            <button onClick={() => { apply(toggleHighlight(design, sizeId, rectCells(...area, true))); setArea(null); }}>高亮這塊</button>
            <button onClick={() => lift(false)}>複製</button>
            <button onClick={() => lift(true)}>移動選取</button>
            <button onClick={() => setArea(null)}>取消選取</button>
          </div>
        )}
        {floating && (
          <div className="toolbar" role="status">
            <span>{floating.from ? '點一下織圖，把選取的部分移到那裡。' : '點一下織圖就會貼上，可以貼很多次。'}</span>
            <button onClick={() => setFloating(null)}>{floating.from ? '取消移動' : '結束貼上'}</button>
          </div>
        )}

        <div className="segmented tools" role="group" aria-label="工具">
          {TOOLS.map(([id, label]) => (
            <button key={id} aria-pressed={tool === id} onClick={() => chooseTool(id)}>{label}</button>
          ))}
        </div>
        <div className="toolbar swatches" role="group" aria-label="要畫的東西">
          {design.yarns.map((y, i) => (
            <button
              key={y.id} className="swatch" aria-label={`用 ${y.name} 作畫`} title={y.name} aria-pressed={i === yarnIndex}
              style={{ background: toHex(y.color) }} onClick={() => choose({ kind: 'yarn', id: y.id })}
            />
          ))}
          <button aria-pressed={choice.kind === 'none'} onClick={() => choose({ kind: 'none' })}>沒有針</button>
          <button aria-pressed={choice.kind === 'restore'} onClick={() => choose({ kind: 'restore' })}>恢復針</button>
          <button
            aria-pressed={choice.kind === 'stitch' || choice.kind === 'clearStitch'} aria-expanded={picking}
            onClick={() => setPicking(!picking)}
          >
            針法符號{chosenStitch && <>：<StitchIcon stitch={chosenStitch} set={design.symbolSet} /></>}{choice.kind === 'clearStitch' && '：清除'} {picking ? '▲' : '▼'}
          </button>
        </div>
        {picking && (
          <StitchPicker
            set={design.symbolSet} blank={design.blank} onSet={(symbolSet) => apply({ ...design, symbolSet })}
            selected={choice.kind === 'stitch' ? choice.id : choice.kind === 'clearStitch' ? null : ''}
            onPick={(id) => { choose({ kind: 'stitch', id }); setPicking(false); }}
            onClear={() => { choose({ kind: 'clearStitch' }); setPicking(false); }}
          />
        )}
        <div className="toolbar">
          <label className="check"><input type="checkbox" checked={mirror} onChange={(e) => setMirror(e.target.checked)} />左右對稱</label>
          {(tool === 'rect' || tool === 'ellipse') && (
            <>
              <label className="check"><input type="checkbox" checked={hollow} onChange={(e) => setHollow(e.target.checked)} />空心</label>
              <label className="check"><input type="checkbox" checked={square} onChange={(e) => setSquare(e.target.checked)} />等比例</label>
            </>
          )}
          <button disabled={past.length === 0} onClick={() => dispatch({ type: 'undo' })}>復原</button>
          <button disabled={future.length === 0} onClick={() => dispatch({ type: 'redo' })}>重做</button>
          {project.previousDesign && <button onClick={() => dispatch({ type: 'restorePrevious' })}>還原上一版</button>}
          {shaped && design.sizes.length > 1 && <button onClick={() => apply(copyShapeToAll(design, sizeId))}>外形套用到其他尺寸</button>}
          {shaped && <button onClick={() => apply(clearShape(design, sizeId))}>清除外形</button>}
          <button onClick={() => void exportPng()}>匯出 PNG</button>
          <button onClick={() => { setExportFailed(false); setPrinting(true); }} disabled={printing}>列印</button>
        </div>

        <div className="toolbar">
          <div className="labelled">
            <span id="outline-label">描邊</span>
            <div className="segmented" role="group" aria-labelledby="outline-label">
              {([['off', '關'], ['similar', '相近顏色'], ['picked', '選的部分']] as const).map(([id, label]) => (
                <button key={id} aria-pressed={design.outline === id} onClick={() => apply({ ...design, outline: id })}>{label}</button>
              ))}
            </div>
          </div>
          {chart.highlight && <button onClick={() => apply(clearHighlight(design, sizeId))}>清除高亮</button>}
        </div>

        {view === 'symbol' && <SymbolStyleBar design={design} onChange={apply} />}

        {exportFailed && <p role="alert" className="error">無法產生圖片，裝置的記憶體可能不足。</p>}
        {printing && (
          <PrintView
            project={project} size={size} chart={chart} view={view === 'symbol' ? 'symbol' : 'grid'}
            onDone={(failure) => { setPrinting(false); setExportFailed(failure); }}
          />
        )}
        <p><span>織片 {layout.cols} 針 × {layout.rows} 行</span>{design.source === 'image' && <>　<span>圖案 {layout.motifCols} 針 × {layout.motifRows} 行</span></>}</p>
        {usedStitches.length > 0 && <p>用到的針法：{usedStitches.map((s) => s.name).join('、')}。空白格＝{design.blank === 'purl' ? '上針' : '下針'}</p>}
        {hiddenMode && <p className="hint">{`${hiddenMode} 模式的手動修改還留著，切回 ${hiddenMode} 就會出現。`}</p>}
        {layout.overflow && <p className="warning">圖案超出織片，超出的部分不會織到。請縮小圖案或調整位置。</p>}
        {layout.oddMargin && <p className="warning">左右留白相差 1 針，多的一針在右邊。織片寬度加或減 1 針就能對稱。</p>}
        {floats.length > 0 && (
          <p className="warning">有 {floats.length.toLocaleString('zh-TW')} 處渡線超過 {design.maxFloatCm} cm。勾選「標出渡線」可看位置；可以改用嵌花，或在中間補幾針。</p>
        )}
      </main>

      <aside className="settings">
        <SettingsPanel design={design} onChange={apply} onReplaceImage={() => setReplacing(true)} />
        <SymbolPanel design={design} used={usedStitches} onChange={apply} onPick={(id) => choose({ kind: 'stitch', id })} />
        <YarnPanel design={design} image={image} grid={grid} sizeName={size.name} otherShortages={otherShortages} onChange={apply} />
      </aside>
    </div>
  );
}
