import { useMemo, useState } from 'react';
import { blankStitch, traitsOf } from '../core/craft';
import { rowInstruction, rowShaping } from '../core/rows';
import { symbolFor } from '../core/symbolSets';
import { stitchById } from '../core/stitches';
import type { Project } from '../core/types';
import { ChartCanvas } from './ChartCanvas';
import type { EditorAction } from './editorState';
import { toHex } from './fields';
import { NumberField } from './NumberField';
import { shapingText } from './shapingText';
import { StitchIcon } from './StitchPicker';
import { useChart } from './useChart';

interface Props {
  project: Project;
  dispatch(action: EditorAction): void;
  sizeId: string;
  onSize(id: string): void;
  /** Whether the current row always returns to the middle. */
  centred: boolean;
  onCentred(centred: boolean): void;
}

export function KnitPage({ project, dispatch, sizeId, onSize, centred, onCentred }: Props) {
  const { design } = project;
  const { grid, stitches, highlight } = useChart(design, sizeId);
  const [zoom, setZoom] = useState(1);
  const [symbols, setSymbols] = useState(false);
  const [pale, setPale] = useState(false);
  /** Earlier row counts of the size being knitted, so any tap or jump can be undone. */
  const [history, setHistory] = useState<number[]>([]);

  const completed = Math.min(project.progress[sizeId] ?? 0, grid.rows);
  const done = completed >= grid.rows;
  const current = completed + 1;
  const row = done ? null : rowInstruction(grid, current, design.construction, stitches);
  const shaped = design.shapes[sizeId] !== undefined && !done;
  const rowStitches = [...new Set(row?.runs.flatMap((r) => r.stitchId ?? []))].map((id) => stitchById(id)!);

  // Knitting always needs the colours, also when they are hidden while designing.
  const shown = useMemo<typeof design>(() => ({ ...design, symbolStyle: { ...design.symbolStyle, yarns: 'pale' } }), [design]);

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
        <label className="check"><input type="checkbox" checked={symbols} onChange={(e) => setSymbols(e.target.checked)} />線色符號</label>
        <label className="check"><input type="checkbox" checked={pale} onChange={(e) => setPale(e.target.checked)} />淡化線色</label>
        <label className="check"><input type="checkbox" checked={centred} onChange={(e) => onCentred(e.target.checked)} />自動置中</label>
        <div className="zoom">
          <button aria-label="縮小" onClick={() => changeZoom(zoom / 1.4)}>−</button>
          <button aria-label="放大" onClick={() => changeZoom(zoom * 1.4)}>＋</button>
        </div>
      </div>

      <ChartCanvas
        grid={grid} design={shown} view={pale ? 'symbol' : 'grid'} symbols={symbols} stitches={stitches} highlight={highlight} zoom={zoom} onZoom={changeZoom}
        fit="width" currentRow={done ? undefined : current} centred={centred}
      />

      <section className="row-now">
        <div className="row-head">
          <h2 aria-live="polite">{done ? `完成，共 ${grid.rows} 行` : `第 ${current} 行／共 ${grid.rows} 行`}</h2>
          {row && <span>{row.direction === 'rtl' ? '← 由右往左' : '→ 由左往右'}</span>}
        </div>
        {shaped && <p data-testid="shaping" className="shaping">{shapingText(rowShaping(grid, current))}</p>}
        {row && (
          <p className="runs" data-testid="runs">
            {row.runs.map((run, i) => (
              <span key={i}>
                {run.yarnIndex === null ? '空隙' : (
                  <>
                    <i style={{ background: toHex(design.yarns[run.yarnIndex].color) }} />
                    {design.yarns[run.yarnIndex].name}
                  </>
                )}{' '}
                {run.stitchId ? `${stitchById(run.stitchId)!.name} ` : run.yarnIndex !== null && blankStitch(design) === 'purl' && '上針 '}<b>{run.count}</b>{i < row.runs.length - 1 && '、'}
              </span>
            ))}
          </p>
        )}
        {rowStitches.length > 0 && (
          <ul className="stitch-help">
            {rowStitches.map((s) => <li key={s.id}><StitchIcon stitch={s} set={design.symbolSet} /> {s.name}（{symbolFor(s, design.symbolSet).abbr}）：{s.hint}</li>)}
          </ul>
        )}
        {row?.direction === 'ltr' && stitches.length > 0 && traitsOf(design).reversed && (
          <p className="hint">這是反面行：符號照織片正面畫，所以圖上的下針要織上針，上針要織下針。</p>
        )}
        <div className="row-actions">
          <NumberField
            label="跳到第幾行" value={done ? grid.rows : current}
            validate={(v) => (Number.isInteger(v) && v <= grid.rows ? null : `請輸入 1 到 ${grid.rows}`)}
            onCommit={(v) => go(v - 1)}
          />
          <button disabled={completed === 0 && history.length === 0} onClick={undo}>上一步</button>
          <button className="primary next" disabled={done} onClick={() => go(completed + 1)}>+1 行</button>
        </div>
      </section>
    </main>
  );
}
