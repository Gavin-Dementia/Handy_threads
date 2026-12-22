import { useState } from 'react';
import { rowInstruction } from '../core/rows';
import type { Project, RgbaImage } from '../core/types';
import { ChartCanvas } from './ChartCanvas';
import type { EditorAction } from './editorState';
import { toHex } from './fields';
import { NumberField } from './NumberField';
import { useChart } from './useChart';

interface Props {
  project: Project;
  dispatch(action: EditorAction): void;
  image: RgbaImage;
  sizeId: string;
  onSize(id: string): void;
}

export function KnitPage({ project, dispatch, image, sizeId, onSize }: Props) {
  const { design } = project;
  const { grid } = useChart(design, image, sizeId);
  const [zoom, setZoom] = useState(1);
  const [symbols, setSymbols] = useState(false);
  /** Earlier row counts of the size being knitted, so any tap or jump can be undone. */
  const [history, setHistory] = useState<number[]>([]);

  const completed = Math.min(project.progress[sizeId] ?? 0, grid.rows);
  const done = completed >= grid.rows;
  const current = completed + 1;
  const row = done ? null : rowInstruction(grid, current, design.construction);

  const set = (value: number) => dispatch({ type: 'setProgress', sizeId, completed: value });
  const go = (value: number) => {
    setHistory((h) => [...h, completed]);
    set(value);
  };
  const undo = () => {
    set(history.at(-1) ?? completed - 1);
    setHistory((h) => h.slice(0, -1));
  };
  const changeZoom = (z: number) => setZoom(Math.min(20, Math.max(1, z)));

  return (
    <main className="knit">
      <div className="toolbar">
        <div className="segmented" role="group" aria-label="尺寸">
          {design.sizes.map((s) => (
            <button
              key={s.id} aria-label={`尺寸 ${s.name}`} aria-pressed={s.id === sizeId}
              onClick={() => { setHistory([]); onSize(s.id); }}
            >
              {s.name}
            </button>
          ))}
        </div>
        <label className="check"><input type="checkbox" checked={symbols} onChange={(e) => setSymbols(e.target.checked)} />符號</label>
        <div className="zoom">
          <button aria-label="縮小" onClick={() => changeZoom(zoom / 1.4)}>−</button>
          <button aria-label="放大" onClick={() => changeZoom(zoom * 1.4)}>＋</button>
        </div>
      </div>

      <ChartCanvas
        grid={grid} design={design} view="grid" symbols={symbols} zoom={zoom} onZoom={changeZoom}
        fit="width" currentRow={done ? undefined : current}
      />

      <section className="row-now">
        <div className="row-head">
          <h2 aria-live="polite">{done ? `完成，共 ${grid.rows} 行` : `第 ${current} 行／共 ${grid.rows} 行`}</h2>
          {row && <span>{row.direction === 'rtl' ? '← 由右往左' : '→ 由左往右'}</span>}
        </div>
        {row && (
          <p className="runs" data-testid="runs">
            {row.runs.map((run, i) => (
              <span key={i}>
                <i style={{ background: toHex(design.yarns[run.yarnIndex].color) }} />
                {design.yarns[run.yarnIndex].name} <b>{run.count}</b>{i < row.runs.length - 1 && '、'}
              </span>
            ))}
          </p>
        )}
        <div className="row-actions">
          <NumberField
            label="跳到第幾行" value={done ? grid.rows : current}
            validate={(v) => (Number.isInteger(v) && v <= grid.rows ? null : `請輸入 1 到 ${grid.rows}`)}
            onCommit={(v) => go(v - 1)}
          />
          <button disabled={completed === 0 && history.length === 0} onClick={undo}>復原</button>
          <button className="primary next" disabled={done} onClick={() => go(completed + 1)}>+1 行</button>
        </div>
      </section>
    </main>
  );
}
