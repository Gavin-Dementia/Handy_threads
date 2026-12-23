import { removeYarn } from '../core/chart';
import { traitsOf } from '../core/craft';
import type { Design, Grid, Yarn } from '../core/types';
import { estimateYarn } from '../core/yarn';
import { t } from './language';
import { Section } from './Section';
import { ColorField, TextField } from './fields';
import { newYarns, SYMBOLS } from './image';
import { NumberField } from './NumberField';

export const MAX_YARNS = 24;

interface Props {
  design: Design;
  /** The chart of the size being viewed. */
  grid: Grid;
  sizeName?: string;
  /** Yarn missing in sizes other than the one being viewed. */
  otherShortages?: string[];
  onChange(design: Design): void;
  /** Knits all stitches of one yarn with another. Both by index. */
  onMerge(from: number, into: number): void;
}

const metres = (m: number) => (m < 10 ? m.toFixed(1) : Math.ceil(m).toLocaleString('zh-TW'));

export function YarnPanel({ design, grid, sizeName, otherShortages = [], onChange, onMerge }: Props) {
  const { yarns } = design;
  const { hasFloats, yarnFactor } = traitsOf(design);
  const estimates = estimateYarn(grid, design);
  const patch = (index: number, change: Partial<Yarn>) =>
    onChange({ ...design, yarns: yarns.map((y, i) => (i === index ? { ...y, ...change } : y)) });

  return (
    <>
      <Section id="yarns" label="線色與用量" title={sizeName ? t('線色與用量（尺寸 {name}）', { name: sizeName }) : '線色與用量'}>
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
                {yarns.length > 1 && (
                  <select aria-label={`把 ${yarn.name} 合併到`} title="把這條線的格子全部改成另一條，再移除這條線" value="" onChange={(ev) => onMerge(i, Number(ev.target.value))}>
                    <option value="" disabled>合併到…</option>
                    {yarns.map((y, n) => (n === i ? null : <option key={y.id} value={n}>{y.name}</option>))}
                  </select>
                )}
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
            onClick={() => onChange({ ...design, yarns: [...yarns, ...newYarns([[200, 60, 60]], yarns)] })}
          >
            新增線
          </button>
        </div>
        <p className="hint">
          改線色只會換顏色，不會動到格子。新增的線可以用畫筆畫上去；想讓圖片也用到，到「圖片」模式點選圖塊，用「重新轉換」選擇。
        </p>
      </Section>

      <Section id="technique" label={hasFloats ? '配色方式設定' : '用線設定'} title={hasFloats ? '配色方式' : '每針用線'}>
        {hasFloats && <div role="group" aria-label="配色方式" className="segmented">
          <button aria-pressed={design.technique === 'stranded'} onClick={() => onChange({ ...design, technique: 'stranded' })}>渡線</button>
          <button aria-pressed={design.technique === 'intarsia'} onClick={() => onChange({ ...design, technique: 'intarsia' })}>嵌花</button>
        </div>}
        <div className="fields">
          {hasFloats && design.technique === 'stranded' && (
            <NumberField label="渡線上限" suffix="cm" value={design.maxFloatCm} onCommit={(v) => onChange({ ...design, maxFloatCm: v })} />
          )}
          <NumberField label="每針用線（實測）" suffix="cm" value={design.stitchLengthCm} onCommit={(v) => onChange({ ...design, stitchLengthCm: v })} onClear={() => onChange({ ...design, stitchLengthCm: null })} />
        </div>
        <p className="hint">拆下樣片的一行，量線長再除以針數，就是每針用線。沒填時以針寬的 {yarnFactor} 倍粗估。用量已含 10% 備用。</p>
      </Section>
    </>
  );
}
