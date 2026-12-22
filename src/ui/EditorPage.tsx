import { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { buildChart, floodCells, setCells, type CellPosition } from '../core/chart';
import type { Project, RgbaImage } from '../core/types';
import { fitMotif } from '../core/validate';
import { estimateYarn, findLongFloats } from '../core/yarn';
import type { Platform, ProjectSummary } from '../platform/types';
import { ChartCanvas, type Brush } from './ChartCanvas';
import { downloadBlob, downloadProject, safeFilename } from './download';
import { editorReducer, initialState, type EditorAction, type EditorState } from './editorState';
import { chartToPng } from './exportChart';
import { TextField, toHex } from './fields';
import { ImageImport } from './ImageImport';
import { KnitPage } from './KnitPage';
import { PrintView } from './PrintView';
import { SettingsPanel } from './SettingsPanel';
import { useAutosave } from './useAutosave';
import { useChart, useImage } from './useChart';
import { YarnPanel } from './YarnPanel';

const STATUS = { saved: '已儲存', saving: '儲存中…', failed: '儲存失敗', conflict: '沒有儲存' };
type Tool = 'move' | 'pen' | 'fill' | 'pick';
const TOOLS: [Tool, string][] = [['move', '移動'], ['pen', '畫筆'], ['fill', '填色'], ['pick', '取色']];

export function EditorPage({ initial, platform }: { initial: Project; platform: Platform }) {
  const [state, dispatch] = useReducer(editorReducer, initial, initialState);
  const { project } = state;
  const { status } = useAutosave(project, platform.store);
  const { image, failed } = useImage(project.design.imageDataUrl);
  const [chosenSize, setSizeId] = useState(project.design.sizes[0].id);
  const [page, setPage] = useState<'design' | 'knit'>(() => (matchMedia('(max-width: 759px)').matches ? 'knit' : 'design'));
  // The chosen size may have been deleted or undone away.
  const sizeId = project.design.sizes.some((s) => s.id === chosenSize) ? chosenSize : project.design.sizes[0].id;

  return (
    <div className={`editor on-${page}`}>
      <header className="top">
        <a href="#">← 作品</a>
        <h1>{project.name}</h1>
        <span role="status">{STATUS[status]}</span>
        <button onClick={() => downloadProject({ ...project, updatedAt: new Date().toISOString() })}>
          {status === 'failed' ? '立即匯出作品檔' : '匯出作品檔'}
        </button>
      </header>
      <div className="segmented pages" role="group" aria-label="頁面">
        <button aria-pressed={page === 'design'} onClick={() => setPage('design')}>設計</button>
        <button aria-pressed={page === 'knit'} onClick={() => setPage('knit')}>照著織</button>
      </div>
      {status === 'failed' && (
        <p role="alert" className="error banner">瀏覽器沒有存下最新的修改，可能是空間不足。請立即匯出作品檔，以免遺失。</p>
      )}
      {status === 'conflict' && (
        <div role="alert" className="error banner">
          這件作品在別的分頁被修改或刪除了，所以這一頁的修改不再儲存。需要保留的話，先匯出作品檔，再
          <button onClick={() => location.reload()}>載入最新版本</button>
        </div>
      )}
      {failed && <p role="alert" className="error banner">這件作品的圖片無法讀取。</p>}
      {image && page === 'knit' ? (
        <KnitPage project={project} dispatch={dispatch} image={image} sizeId={sizeId} onSize={setSizeId} />
      ) : image ? (
        <DesignView
          state={state}
          dispatch={dispatch}
          image={image}
          platform={platform}
          sizeId={sizeId}
          onSize={setSizeId}
        />
      ) : (
        !failed && <p className="banner">載入圖片中…</p>
      )}
    </div>
  );
}

interface ViewProps {
  state: EditorState;
  dispatch(action: EditorAction): void;
  image: RgbaImage;
  platform: Platform;
  sizeId: string;
  onSize(id: string): void;
}

/** Stitches between two pointer positions, so fast strokes have no gaps. */
function line(a: CellPosition, b: CellPosition): CellPosition[] {
  const steps = Math.max(Math.abs(b.col - a.col), Math.abs(b.row - a.row), 1);
  return Array.from({ length: steps + 1 }, (_, i) => ({
    col: Math.round(a.col + ((b.col - a.col) * i) / steps),
    row: Math.round(a.row + ((b.row - a.row) * i) / steps),
  }));
}

function DesignView({ state, dispatch, image, platform, sizeId, onSize }: ViewProps) {
  const { project, past, future, pending, refused } = state;
  const { design } = project;
  const { grid, layout } = useChart(design, image, sizeId);
  const [view, setView] = useState<'grid' | 'actual'>('grid');
  const [symbols, setSymbols] = useState(false);
  const [showFloats, setShowFloats] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [tool, setTool] = useState<Tool>('move');
  const [chosenYarn, setYarn] = useState(0);
  const [stroke, setStroke] = useState<CellPosition[]>([]);
  const [printing, setPrinting] = useState(false);
  const [exportFailed, setExportFailed] = useState(false);
  const [replacing, setReplacing] = useState(false);
  const yarn = Math.min(chosenYarn, design.yarns.length - 1);
  const size = design.sizes.find((s) => s.id === sizeId)!;
  const apply = (next: typeof design) => dispatch({ type: 'applyDesign', design: next });
  const changeZoom = (z: number) => setZoom(Math.min(20, Math.max(1, z)));

  // A stroke is painted on a copy and becomes one undo step when the pointer lifts.
  const preview = useMemo(() => {
    if (stroke.length === 0) return grid;
    const cells = grid.cells.slice();
    for (const { col, row } of stroke) cells[row * grid.cols + col] = yarn;
    return { ...grid, cells };
  }, [grid, stroke, yarn]);
  const floats = useMemo(() => findLongFloats(preview, design), [preview, design]);

  // Refs, because the pointer can lift before the last move has been rendered.
  const drawn = useRef<CellPosition[]>([]);
  const pressed = useRef<CellPosition | null>(null);
  const draw = (cells: CellPosition[]) => {
    drawn.current = cells;
    setStroke(cells);
  };
  const brush: Brush | undefined = tool === 'move' ? undefined : {
    start(at) {
      pressed.current = at;
      if (tool === 'pen') draw([at]);
    },
    move(at) {
      if (tool === 'pen') draw([...drawn.current, ...line(drawn.current.at(-1) ?? at, at)]);
    },
    end() {
      // Fill and pick wait for the finger to lift, so that a pinch never triggers them.
      const at = pressed.current;
      if (tool === 'pen' && drawn.current.length > 0) apply(setCells(design, sizeId, drawn.current, yarn));
      if (at && tool !== 'pen') {
        const under = grid.cells[at.row * grid.cols + at.col];
        if (tool === 'pick') setYarn(under);
        else if (under !== yarn) apply(setCells(design, sizeId, floodCells(grid, at.col, at.row), yarn));
      }
      pressed.current = null;
      draw([]);
    },
    cancel() {
      pressed.current = null;
      draw([]);
    },
  };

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
      downloadBlob(await chartToPng(grid, design, symbols), `${safeFilename(`${project.name}-${size.name}`)}.png`);
    } catch {
      setExportFailed(true);
    }
  }

  return (
    <div className="design">
      <aside className="works">
        <TextField label="作品名稱" value={project.name} onCommit={(name) => dispatch({ type: 'rename', name })} />
        <OtherProjects platform={platform} currentId={project.id} />
      </aside>

      <main className="stage">
        {pending && (
          <section className="panel ask" role="alertdialog" aria-label="手動修改會失效">
            <p>這個變更會讓針數或圖案改變，手動修過的格子無法對上，需要從圖片重新轉換。目前的版本會保留，之後可以還原。</p>
            <div className="actions">
              <button className="primary" onClick={() => dispatch({ type: 'confirmPending' })}>重新轉換</button>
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
              apply(fitMotif({ ...design, imageDataUrl: url, imageAspect: next.height / next.width }));
            }}
          />
        )}
        <div className="toolbar">
          <div className="segmented" role="group" aria-label="尺寸">
            {design.sizes.map((s) => (
              <button key={s.id} aria-label={`尺寸 ${s.name}`} aria-pressed={s.id === sizeId} onClick={() => onSize(s.id)}>{s.name}</button>
            ))}
          </div>
          <div className="segmented" role="group" aria-label="顯示方式">
            <button aria-pressed={view === 'grid'} onClick={() => setView('grid')}>格子</button>
            <button aria-pressed={view === 'actual'} onClick={() => setView('actual')}>實際比例</button>
          </div>
          <label className="check"><input type="checkbox" checked={symbols} onChange={(e) => setSymbols(e.target.checked)} />符號</label>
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
          grid={preview} design={design} view={view} symbols={symbols} zoom={zoom} onZoom={changeZoom}
          floats={showFloats ? floats : undefined} brush={brush}
        />

        <div className="toolbar">
          <div className="segmented" role="group" aria-label="工具">
            {TOOLS.map(([id, label]) => (
              <button key={id} aria-pressed={tool === id} onClick={() => setTool(id)}>{label}</button>
            ))}
          </div>
          <div className="swatches" role="group" aria-label="作畫的線">
            {design.yarns.map((y, i) => (
              <button
                key={y.id} aria-label={`用 ${y.name} 作畫`} title={y.name} aria-pressed={i === yarn}
                style={{ background: toHex(y.color) }} onClick={() => setYarn(i)}
              />
            ))}
          </div>
          <button disabled={past.length === 0} onClick={() => dispatch({ type: 'undo' })}>復原</button>
          <button disabled={future.length === 0} onClick={() => dispatch({ type: 'redo' })}>重做</button>
          {project.previousDesign && <button onClick={() => dispatch({ type: 'restorePrevious' })}>還原上一版</button>}
          <button onClick={() => void exportPng()}>匯出 PNG</button>
          <button onClick={() => { setExportFailed(false); setPrinting(true); }} disabled={printing}>列印</button>
        </div>

        {exportFailed && <p role="alert" className="error">無法產生圖片，裝置的記憶體可能不足。</p>}
        {printing && (
          <PrintView
            project={project} size={size} grid={grid}
            onDone={(failure) => { setPrinting(false); setExportFailed(failure); }}
          />
        )}
        <p><span>織片 {layout.cols} 針 × {layout.rows} 行</span>　<span>圖案 {layout.motifCols} 針 × {layout.motifRows} 行</span></p>
        {layout.overflow && <p className="warning">圖案超出織片，超出的部分不會織到。請縮小圖案或調整位置。</p>}
        {layout.oddMargin && <p className="warning">左右留白相差 1 針，多的一針在右邊。織片寬度加或減 1 針就能對稱。</p>}
        {floats.length > 0 && (
          <p className="warning">有 {floats.length.toLocaleString('zh-TW')} 處渡線超過 {design.maxFloatCm} cm。勾選「標出渡線」可看位置；可以改用嵌花，或在中間補幾針。</p>
        )}
      </main>

      <aside className="settings">
        <SettingsPanel design={design} onChange={apply} onReplaceImage={() => setReplacing(true)} />
        <YarnPanel design={design} image={image} grid={grid} sizeName={size.name} otherShortages={otherShortages} onChange={apply} />
      </aside>
    </div>
  );
}

function OtherProjects({ platform, currentId }: { platform: Platform; currentId: string }) {
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  useEffect(() => {
    platform.store.list().then(setProjects, () => setProjects([]));
  }, [platform]);
  const others = projects.filter((p) => p.id !== currentId);
  if (others.length === 0) return null;
  return (
    <nav aria-label="其他作品">
      <h2>其他作品</h2>
      {others.map((p) => <a key={p.id} href={`#p/${p.id}`}>{p.name}</a>)}
    </nav>
  );
}
