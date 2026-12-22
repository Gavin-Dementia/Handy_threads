import { useReducer, useState } from 'react';
import type { Project, RgbaImage } from '../core/types';
import type { Platform } from '../platform/types';
import { DesignView } from './DesignView';
import { downloadProject } from './download';
import { editorReducer, initialState } from './editorState';
import { KnitPage } from './KnitPage';
import { useAutosave } from './useAutosave';
import { DEFAULT_VIEWS, modesFor, type Mode } from './modes';
import { useImage } from './useChart';

const STATUS = { saved: '已儲存', saving: '儲存中…', failed: '儲存失敗', conflict: '沒有儲存' };

/** Stands in for the picture of a blank chart, which never looks at it. */
const NO_PICTURE: RgbaImage = { width: 1, height: 1, data: new Uint8ClampedArray([255, 255, 255, 255]) };

/** A blank chart nobody has drawn on or knitted yet; there is nothing to follow, only to draw. */
const isUntouched = ({ design, progress }: Project) =>
  design.source === 'blank' && [design.edits, design.shapes, design.stitches, progress].every((x) => Object.keys(x).length === 0);

export function EditorPage({ initial, platform }: { initial: Project; platform: Platform }) {
  const [state, dispatch] = useReducer(editorReducer, initial, initialState);
  const { project } = state;
  const { status } = useAutosave(project, platform.store);
  const blank = project.design.source === 'blank';
  const { image: picture, failed } = useImage(blank ? null : project.design.imageDataUrl);
  const image = blank ? NO_PICTURE : picture;
  const [chosenSize, setSizeId] = useState(project.design.sizes[0].id);
  const modes = modesFor(project.design);
  const [page, setPage] = useState<Mode | 'knit'>(() => (matchMedia('(max-width: 759px)').matches && !isUntouched(initial) ? 'knit' : modes[0][0]));
  // Kept here, so that a look at the knitting view does not reset them.
  const [views, setViews] = useState(DEFAULT_VIEWS);
  // The chosen size may have been deleted or undone away.
  const sizeId = project.design.sizes.some((s) => s.id === chosenSize) ? chosenSize : project.design.sizes[0].id;

  return (
    <div className={`editor on-${page === 'knit' ? 'knit' : 'design'}`}>
      <header className="top">
        <a href="#">← 作品</a>
        <h1>{project.name}</h1>
        <span role="status">{STATUS[status]}</span>
        <button onClick={() => downloadProject({ ...project, updatedAt: new Date().toISOString() })}>
          {status === 'failed' ? '立即匯出作品檔' : '匯出作品檔'}
        </button>
      </header>
      <div className="segmented pages" role="group" aria-label="模式">
        {modes.map(([id, label]) => <button key={id} aria-pressed={page === id} onClick={() => setPage(id)}>{label}</button>)}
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
      {!image ? (
        !failed && <p className="banner">載入圖片中…</p>
      ) : page === 'knit' ? (
        <KnitPage project={project} dispatch={dispatch} image={image} sizeId={sizeId} onSize={setSizeId} />
      ) : (
        <DesignView
          state={state}
          dispatch={dispatch}
          image={image}
          platform={platform}
          sizeId={sizeId}
          onSize={setSizeId}
          mode={page}
          view={views[page]}
          onView={(view) => setViews({ ...views, [page]: view })}
        />
      )}
    </div>
  );
}
