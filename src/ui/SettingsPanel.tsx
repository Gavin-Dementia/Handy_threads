import { resizeBlank, setBlankGauge } from '../core/blank';
import { gridSize, MAX_COLS, MAX_ROWS } from '../core/gauge';
import type { Design, Gauge, Size } from '../core/types';
import { validateDesign } from '../core/validate';
import { newId } from '../platform/id';
import { aboutCm, countError } from './BlankForm';
import { TextField } from './fields';
import { NumberField } from './NumberField';

interface Props {
  design: Design;
  onChange(design: Design): void;
  onReplaceImage(): void;
}

const round = (cm: number) => Math.round(cm * 10) / 10;

export function SettingsPanel({ design, onChange, onReplaceImage }: Props) {
  const { gauge, motif, sizes, mode } = design;
  const blank = design.source === 'blank';
  const withGauge = (next: Gauge): Design => (blank ? setBlankGauge(design, next) : { ...design, gauge: next });
  /** Shared by every field that affects the chart size. */
  const sized = (label: string, value: number, change: (v: number) => Design, extra = {}) => (
    <NumberField
      label={label}
      value={value}
      onCommit={(v) => onChange(change(v))}
      validate={(v) => (validateDesign(change(v)) ? '超過 500 × 800 格，請調整尺寸或密度' : null)}
      {...extra}
    />
  );
  const withSize = (id: string, patch: Partial<Size>): Design => ({
    ...design, sizes: sizes.map((s) => (s.id === id ? { ...s, ...patch } : s)),
  });

  function addSize() {
    let number = sizes.length + 1;
    while (sizes.some((s) => s.name === String(number))) number++;
    onChange({ ...design, sizes: [...sizes, { ...sizes.at(-1)!, id: newId(), name: String(number) }] });
  }

  function removeSize(id: string) {
    const left = sizes.filter((s) => s.id !== id);
    // Only pictures are measured by the base size, so a blank chart can move on to another one.
    onChange({ ...design, sizes: left, motif: id === motif.baseSizeId ? { ...motif, baseSizeId: left[0].id } : motif });
  }

  function chooseBase(size: Size) {
    // When scaling, convert the measurements so that no chart changes.
    const k = mode === 'scale' ? size.widthCm / sizes.find((s) => s.id === motif.baseSizeId)!.widthCm : 1;
    onChange({
      ...design,
      motif: { baseSizeId: size.id, widthCm: motif.widthCm * k, topCm: motif.topCm * k, offsetXCm: motif.offsetXCm * k },
    });
  }

  const base = sizes.find((s) => s.id === motif.baseSizeId)!;
  return (
    <>
      <section className="panel">
        <h2>密度</h2>
        <p className="hint">先織一塊樣片，量 10 公分有幾針、幾行。</p>
        <div className="fields">
          {sized('10 cm 針數', gauge.stitchesPer10cm, (v) => withGauge({ ...gauge, stitchesPer10cm: v }), { suffix: '針' })}
          {sized('10 cm 行數', gauge.rowsPer10cm, (v) => withGauge({ ...gauge, rowsPer10cm: v }), { suffix: '行' })}
        </div>
      </section>

      <section className="panel">
        <h2>尺寸</h2>
        {sizes.map((size) => {
          const g = gridSize(size, gauge);
          return (
            <fieldset key={size.id} aria-label={`尺寸 ${size.name}`} className="size">
              <div className="fields">
                <TextField label="名稱" value={size.name} onCommit={(name) => onChange(withSize(size.id, { name }))} />
                {blank ? (
                  <>
                    <NumberField label="針數" suffix="針" value={g.cols} validate={countError(MAX_COLS)} onCommit={(v) => onChange(resizeBlank(design, size.id, v, g.rows))} />
                    <NumberField label="行數" suffix="行" value={g.rows} validate={countError(MAX_ROWS)} onCommit={(v) => onChange(resizeBlank(design, size.id, g.cols, v))} />
                  </>
                ) : (
                  <>
                    {sized('寬', size.widthCm, (v) => withSize(size.id, { widthCm: v }), { suffix: 'cm' })}
                    {sized('高', size.heightCm, (v) => withSize(size.id, { heightCm: v }), { suffix: 'cm' })}
                  </>
                )}
              </div>
              <p>
                {blank
                  ? aboutCm(g.actualWidthCm, g.actualHeightCm)
                  : `${g.cols} 針 × ${g.rows} 行（實際 ${round(g.actualWidthCm)} × ${round(g.actualHeightCm)} cm）`}
              </p>
              <div className="size-actions">
                {!blank && (
                  <label className="check">
                    <input type="radio" name="base-size" checked={size.id === motif.baseSizeId} onChange={() => chooseBase(size)} />
                    基準尺寸
                  </label>
                )}
                <button
                  aria-label={`刪除尺寸 ${size.name}`}
                  disabled={sizes.length === 1 || (!blank && size.id === motif.baseSizeId)}
                  onClick={() => removeSize(size.id)}
                >
                  刪除
                </button>
              </div>
            </fieldset>
          );
        })}
        <button onClick={addSize}>
          新增尺寸
        </button>
        {blank && <p className="hint">加大時，新的行加在上方，新的針加在左邊；改小時也從那裡切掉。</p>}
      </section>

      {!blank && (
        <section className="panel">
          <h2>圖案</h2>
          <label className="check">
            <input type="radio" name="mode" checked={mode === 'scale'} onChange={() => onChange({ ...design, mode: 'scale' })} />
            A 圖案縮放：跟著尺寸變大變小
          </label>
          <label className="check">
            <input type="radio" name="mode" checked={mode === 'fixed'} onChange={() => onChange({ ...design, mode: 'fixed' })} />
            B 大小不變：只改周圍留白
          </label>
          {mode === 'scale' && <p className="hint">下面的數字是基準尺寸 {base.name} 的大小，其他尺寸按寬度比例換算。</p>}
          <div className="fields">
            {sized('圖案寬度', motif.widthCm, (v) => ({ ...design, motif: { ...motif, widthCm: v } }), { suffix: 'cm' })}
            {sized('距上緣', motif.topCm, (v) => ({ ...design, motif: { ...motif, topCm: v } }), { suffix: 'cm', rule: 'any' })}
            {sized('左右偏移', motif.offsetXCm, (v) => ({ ...design, motif: { ...motif, offsetXCm: v } }), { suffix: 'cm', rule: 'any' })}
          </div>
          <label className="check">
            <input type="checkbox" checked={design.removeIsolated} onChange={(e) => onChange({ ...design, removeIsolated: e.target.checked })} />
            清除孤立針
          </label>
          <button onClick={onReplaceImage}>更換圖片</button>
        </section>
      )}

      <section className="panel">
        <h2>織法</h2>
        <div role="group" aria-label="織法" className="segmented">
          <button aria-pressed={design.construction === 'flat'} onClick={() => onChange({ ...design, construction: 'flat' })}>片織</button>
          <button aria-pressed={design.construction === 'round'} onClick={() => onChange({ ...design, construction: 'round' })}>圈織</button>
        </div>
      </section>
    </>
  );
}
