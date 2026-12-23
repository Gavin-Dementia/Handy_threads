import { craftOf } from '../core/craft';
import { gridSize, MAX_COLS, MAX_ROWS } from '../core/gauge';
import { changeGauge, resizeBlank } from '../core/resize';
import type { Design, Gauge, Size } from '../core/types';
import { validateDesign } from '../core/validate';
import { newId } from '../platform/id';
import { aboutCm, countError } from './BlankForm';
import { TextField } from './fields';
import { NumberField } from './NumberField';
import { Section } from './Section';

interface Props {
  design: Design;
  onChange(design: Design): void;
}

/** A number that decides how large the charts become, refused when they would get too large. */
export function ChartSizeField({ change, onChange, ...field }: {
  label: string; value: number; suffix: string; rule?: 'any'; change(value: number): Design; onChange(design: Design): void;
}) {
  return (
    <NumberField
      {...field}
      onCommit={(v) => onChange(change(v))}
      validate={(v) => (validateDesign(change(v)) ? '超過 500 × 800 格，請調整尺寸或密度' : null)}
    />
  );
}

const round = (cm: number) => Math.round(cm * 10) / 10;

export function SettingsPanel({ design, onChange }: Props) {
  const { gauge, sizes } = design;
  const blank = design.source === 'blank';
  const withGauge = (next: Gauge): Design => changeGauge(design, next);
  /** Shared by every field that affects the chart size. */
  const sized = (label: string, value: number, change: (v: number) => Design, suffix: string) =>
    <ChartSizeField label={label} value={value} change={change} suffix={suffix} onChange={onChange} />;
  const withSize = (id: string, patch: Partial<Size>): Design => ({
    ...design, sizes: sizes.map((s) => (s.id === id ? { ...s, ...patch } : s)),
  });

  function addSize() {
    let number = sizes.length + 1;
    while (sizes.some((s) => s.name === String(number))) number++;
    const last = sizes.at(-1)!;
    const id = newId();
    const placed = (design.placements[last.id] ?? []).map((p) => ({ ...p, id: newId() }));
    onChange({
      ...design, sizes: [...sizes, { ...last, id, name: String(number) }],
      placements: placed.length > 0 ? { ...design.placements, [id]: placed } : design.placements,
    });
  }

  function removeSize(id: string) {
    const without = <T,>(layers: Record<string, T>) => Object.fromEntries(Object.entries(layers).filter(([key]) => key !== id));
    onChange({
      ...design, sizes: sizes.filter((s) => s.id !== id), placements: without(design.placements), paint: without(design.paint),
      shapes: without(design.shapes), stitches: without(design.stitches), highlights: without(design.highlights),
    });
  }

  return (
    <>
      <Section id="gauge" label="密度" title="密度">
        <p className="hint">先織一塊樣片，量 10 公分有幾針、幾行。</p>
        <div className="fields">
          {sized('10 cm 針數', gauge.stitchesPer10cm, (v) => withGauge({ ...gauge, stitchesPer10cm: v }), '針')}
          {sized('10 cm 行數', gauge.rowsPer10cm, (v) => withGauge({ ...gauge, rowsPer10cm: v }), '行')}
        </div>
      </Section>

      <Section id="sizes" label="尺寸設定" title="尺寸">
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
                    {sized('寬', size.widthCm, (v) => withSize(size.id, { widthCm: v }), 'cm')}
                    {sized('高', size.heightCm, (v) => withSize(size.id, { heightCm: v }), 'cm')}
                  </>
                )}
              </div>
              <p>
                {blank
                  ? aboutCm(g.actualWidthCm, g.actualHeightCm)
                  : `${g.cols} 針 × ${g.rows} 行（實際 ${round(g.actualWidthCm)} × ${round(g.actualHeightCm)} cm）`}
              </p>
              <div className="size-actions">
                <button
                  aria-label={`刪除尺寸 ${size.name}`}
                  disabled={sizes.length === 1}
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
        <p className="hint">加大時，新的行加在上方，新的針加在左邊；改小時也從那裡切掉。圖塊的針數不會變。</p>
      </Section>

      {craftOf(design) === 'knit' && <Section id="construction" label="織法設定" title="織法">
        <div role="group" aria-label="織法" className="segmented">
          <button aria-pressed={design.construction === 'flat'} onClick={() => onChange({ ...design, construction: 'flat' })}>片織</button>
          <button aria-pressed={design.construction === 'round'} onClick={() => onChange({ ...design, construction: 'round' })}>圈織</button>
        </div>
      </Section>}
    </>
  );
}
