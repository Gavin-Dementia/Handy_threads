import { useEffect, useReducer, useState } from 'react';
import type { Project } from '../core/types';
import type { Platform } from '../platform/types';
import { DesignView } from './DesignView';
import { downloadProject } from './download';
import { editorReducer, initialState } from './editorState';
import { Icon } from './icons';
import { KnitPage } from './KnitPage';
import { t } from './language';
import { EMPTY_DRAFT, TextPage } from './TextPage';
import { usePhone } from './usePhone';
import { useSidebars } from './sidebars';
import { useAutosave } from './useAutosave';
import { DEFAULT_VIEWS, MODES, type Mode } from './modes';

const STATUS = { saved: '已儲存', saving: '儲存中…', failed: '儲存失敗', conflict: '沒有儲存' };

/** A window with one side marked, filled while that side is open. */
const BarIcon = ({ side, open }: { side: 'left' | 'right'; open: boolean }) => (
  <svg viewBox="0 0 20 20" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
    <rect x="2" y="3" width="16" height="14" rx="1.5" />
    <rect x={side === 'left' ? 2 : 12} y="3" width="6" height="14" fill={open ? 'currentColor' : 'none'} />
  </svg>
);

export function EditorPage({ initial, platform }: { initial: Project; platform: Platform }) {
  const [state, dispatch] = useReducer(editorReducer, initial, initialState);
  const { project } = state;
  const { status } = useAutosave(project, platform.store);
  const [chosenSize, setSizeId] = useState(project.design.sizes[0].id);
  const [chosenPage, setPage] = useState<Mode | 'text' | 'knit'>(initial.design.source === 'blank' ? 'stitch' : 'picture');
  const phone = usePhone();
  const page = phone ? 'knit' : chosenPage;
  // Kept here, so that a look at the knitting view does not reset them.
  const [centred, setCentred] = useState(false);
  const [views, setViews] = useState(DEFAULT_VIEWS);
  const [bars, toggleBar] = useSidebars();
  /** Where the menus of the design view go. */
  const [menus, setMenus] = useState<HTMLElement | null>(null);
  const [draft, setDraft] = useState(EMPTY_DRAFT);
  const designing = page !== 'knit' && page !== 'text';
  useEffect(() => {
    if (!designing) return;
    // The same keys as in VS Code
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.code !== 'KeyB') return;
      e.preventDefault();
      toggleBar(e.altKey ? 'right' : 'left');
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `toggleBar` always does the same
  }, [designing]);
  // The chosen size may have been deleted or undone away.
  const sizeId = project.design.sizes.some((s) => s.id === chosenSize) ? chosenSize : project.design.sizes[0].id;

  const tabs = (
    <div className="segmented pages" role="group" aria-label="模式">
      {MODES.map(([id, label]) => <button key={id} aria-pressed={page === id} onClick={() => setPage(id)}>{t(label)}</button>)}
      <button aria-pressed={page === 'text'} onClick={() => setPage('text')}>{t('文字織法')}</button>
      <button aria-pressed={page === 'knit'} onClick={() => setPage('knit')}>{t('照著織')}</button>
    </div>
  );

  return (
    <div className={`editor on-${designing ? 'design' : page}`}>
      <header className="top">
        <a href="#">← 作品</a>
        <h1>{project.name}</h1>
        <div className="top-menus" ref={setMenus} />
        <span role="status">{STATUS[status]}</span>
        {designing && (
          <div className="bar-switches">
            <button aria-label="左側工具欄" title="顯示或隱藏左側工具欄（Ctrl+B）" aria-pressed={bars.left} onClick={() => toggleBar('left')}><BarIcon side="left" open={bars.left} /></button>
            <button aria-label="右側設定欄" title="顯示或隱藏右側設定欄（Ctrl+Alt+B）" aria-pressed={bars.right} onClick={() => toggleBar('right')}><BarIcon side="right" open={bars.right} /></button>
          </div>
        )}
        <button onClick={() => downloadProject({ ...project, updatedAt: new Date().toISOString() })}>
          {status === 'failed' ? '立即匯出作品檔' : '匯出作品檔'}
        </button>
      </header>
      {status === 'failed' && (
        <p role="alert" className="error banner">瀏覽器沒有存下最新的修改，可能是空間不足。請立即匯出作品檔，以免遺失。</p>
      )}
      {status === 'conflict' && (
        <div role="alert" className="error banner">
          這件作品在別的分頁被修改或刪除了，所以這一頁的修改不再儲存。需要保留的話，先匯出作品檔，再
          <button onClick={() => location.reload()}>載入最新版本</button>
        </div>
      )}
      {page === 'knit' ? (
        <>
          {!phone && <div className="toolbar mode-bar">{tabs}</div>}
          <KnitPage project={project} dispatch={dispatch} sizeId={sizeId} onSize={setSizeId} centred={centred} onCentred={setCentred} />
        </>
      ) : page === 'text' ? (
        <>
          <div className="toolbar mode-bar">
            {tabs}
            <div className="labelled">
              <button disabled={state.past.length === 0} onClick={() => dispatch({ type: 'undo' })}><Icon name="undo" />上一步</button>
              <button disabled={state.future.length === 0} onClick={() => dispatch({ type: 'redo' })}><Icon name="redo" />下一步</button>
            </div>
          </div>
          <TextPage
            design={project.design} sizeId={sizeId} onSize={setSizeId} draft={draft} onDraft={setDraft}
            onChange={(design) => dispatch({ type: 'applyDesign', design })} onLook={() => setPage('picture')}
          />
        </>
      ) : (
        <DesignView
          state={state}
          dispatch={dispatch}
          platform={platform}
          sizeId={sizeId}
          onSize={setSizeId}
          tabs={tabs}
          menus={menus}
          bars={bars}
          mode={page}
          view={views[page]}
          onView={(view) => setViews({ ...views, [page]: view })}
        />
      )}
    </div>
  );
}
