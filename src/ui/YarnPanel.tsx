import { useState } from 'react';
import { removeYarn } from '../core/chart';
import type { Design, Grid, RgbaImage, Yarn } from '../core/types';
import { estimateYarn } from '../core/yarn';
import { newId } from '../platform/id';
import { ColorField, TextField } from './fields';
import { SYMBOLS, yarnsFromImage } from './image';
import { NumberField } from './NumberField';

const MAX_YARNS = 12;

interface Props {
  design: Design;
  image: RgbaImage;
  /** The chart of the size being viewed. */
  grid: Grid;
  sizeName?: string;
  /** Yarn missing in sizes other than the one being viewed. */
  otherShortages?: string[];
  onChange(design: Design): void;
}

const metres = (m: number) => (m < 10 ? m.toFixed(1) : Math.ceil(m).toLocaleString('zh-TW'));

export function YarnPanel({ design, image, grid, sizeName, otherShortages = [], onChange }: Props) {
  const { yarns } = design;
  const blank = design.source === 'blank';
  const [autoCount, setAutoCount] = useState(Math.max(4, yarns.length));
  const estimates = estimateYarn(grid, design);
  const patch = (index: number, change: Partial<Yarn>) =>
    onChange({ ...design, yarns: yarns.map((y, i) => (i === index ? { ...y, ...change } : y)) });

  return (
    <>
      <section className="panel">
        <h2>線色與用量{sizeName && `（尺寸 ${sizeName}）`}</h2>
        {yarns.map((yarn, i) => {
          const e = estimates.find((x) => x.yarnIndex === i);
          return (
            <fieldset key={yarn.id} aria-label={`線 ${yarn.name}`} className="yarn">
              <div className="yarn-head">
                <ColorField label={`${yarn.name} 的顏色`} value={yarn.color} onCommit={(color) => patch(i, { color })} />
                <TextField label="名稱" value={yarn.name} onCommit={(name) => patch(i, { name })} />
                <div className="field">
                  <label htmlFor={`symbol-${yarn.id}`}>符號</label>
                  <select id={`symbol-${yarn.id}`} value={yarn.symbol} onChange={(ev) => patch(i, { symbol: ev.target.value })}>
                    {[...new Set([yarn.symbol, ...SYMBOLS])].map((s) => <option key={s} value={s}>{s || '無'}</option>)}
                  </select>
                </div>
              </div>
              <p>
                {e ? `${e.stitches.toLocaleString('zh-TW')} 針，約 ${metres(e.lengthM)} m${e.rough ? '（粗估）' : ''}` : '這個尺寸沒有用到'}
                {e && yarn.ballLengthM ? `，需 ${Math.ceil(e.lengthM / yarn.ballLengthM)} 球` : ''}
              </p>
              {e && e.shortageM > 0 && <p className="warning">不足 {metres(e.shortageM)} m</p>}
              <div className="fields">
                <NumberField label="每球長度" suffix="m" value={yarn.ballLengthM} onCommit={(v) => patch(i, { ballLengthM: v })} onClear={() => patch(i, { ballLengthM: null })} />
                <NumberField label="手上球數" suffix="球" rule="nonNegative" value={yarn.ballsOwned} onCommit={(v) => patch(i, { ballsOwned: v })} onClear={() => patch(i, { ballsOwned: null })} />
              </div>
              <div className="size-actions">
                <label className="check">
                  <input type="radio" name="background" checked={design.backgroundIndex === i} onChange={() => onChange({ ...design, backgroundIndex: i })} />
                  底色
                </label>
                <button aria-label={`刪除 ${yarn.name}`} disabled={yarns.length === 1 || design.backgroundIndex === i} onClick={() => onChange(removeYarn(design, i))}>
                  刪除
                </button>
              </div>
            </fieldset>
          );
        })}
        {otherShortages.map((text) => <p key={text} className="warning">{text}</p>)}
        <div className="actions">
          <button
            disabled={yarns.length >= MAX_YARNS}
            onClick={() => {
              const color: [number, number, number] = [200, 60, 60];
              const nextName = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map((l) => `線 ${l}`).find((n) => !yarns.some((y) => y.name === n))!;
              const symbol = SYMBOLS.find((s) => !yarns.some((y) => y.symbol === s)) ?? '';
              onChange({
                ...design,
                yarns: [...yarns, { id: newId(), name: nextName, color, matchColor: null, symbol, ballLengthM: null, ballsOwned: null }],
              });
            }}
          >
            新增線
          </button>
          {!blank && <button onClick={() => onChange({ ...design, yarns: yarns.map((y) => ({ ...y, matchColor: y.color })) })}>依線色重新對色</button>}
        </div>
        <p className="hint">
          {blank
            ? '改線色只會換顏色，不會動到格子。新增的線可以用畫筆畫上去。'
            : '改線色只會換顏色，不會動到格子。新增的線也不會自動用在圖案上，可以用畫筆畫上去。想照目前的線色重新分配格子時，再按「依線色重新對色」。'}
        </p>
        {!blank && (
          <div className="auto-colors">
            <NumberField label="色數（1–12）" value={autoCount} validate={(v) => (Number.isInteger(v) && v <= MAX_YARNS ? null : '請輸入 1 到 12 的整數')} onCommit={setAutoCount} />
            <button onClick={() => onChange({ ...design, yarns: yarnsFromImage(image, autoCount), backgroundIndex: 0 })}>重新自動選色</button>
          </div>
        )}
      </section>

      <section className="panel">
        <h2>配色方式</h2>
        <div role="group" aria-label="配色方式" className="segmented">
          <button aria-pressed={design.technique === 'stranded'} onClick={() => onChange({ ...design, technique: 'stranded' })}>渡線</button>
          <button aria-pressed={design.technique === 'intarsia'} onClick={() => onChange({ ...design, technique: 'intarsia' })}>嵌花</button>
        </div>
        <div className="fields">
          {design.technique === 'stranded' && (
            <NumberField label="渡線上限" suffix="cm" value={design.maxFloatCm} onCommit={(v) => onChange({ ...design, maxFloatCm: v })} />
          )}
          <NumberField label="每針用線（實測）" suffix="cm" value={design.stitchLengthCm} onCommit={(v) => onChange({ ...design, stitchLengthCm: v })} onClear={() => onChange({ ...design, stitchLengthCm: null })} />
        </div>
        <p className="hint">拆下樣片的一行，量線長再除以針數，就是每針用線。沒填時以針寬的 3 倍粗估。用量已含 10% 備用。</p>
      </section>
    </>
  );
}
