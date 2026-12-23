import { useEffect, useRef, useState } from 'react';
import { CRAFTS } from '../core/craft';
import { MAX_COLS, MAX_ROWS } from '../core/gauge';
import type { Gauge } from '../core/types';
import { NumberField } from './NumberField';

interface Props {
  /** Usual for the craft; choosing another craft sets it again. */
  firstGauge?: Gauge;
  onDone(name: string, cols: number, rows: number, gauge: Gauge): Promise<void>;
  onCancel(): void;
}

/** Checks a number of stitches or rows. */
export const countError = (max: number) => (v: number): string | null =>
  (Number.isInteger(v) && v >= 1 && v <= max ? null : `請輸入 1 到 ${max} 的整數`);

const roundCm = (cm: number) => Math.round(cm * 10) / 10;
export const aboutCm = (widthCm: number, heightCm: number) => `約 ${roundCm(widthCm)} × ${roundCm(heightCm)} cm`;

/** Starts a chart without a picture. */
export function BlankForm({ firstGauge = CRAFTS.knit.firstGauge, onDone, onCancel }: Props) {
  const [name, setName] = useState('');
  const [values, setValues] = useState({ cols: 40, rows: 40, ...firstGauge });
  // A field may commit while the button is being handled, before the next render.
  const latest = useRef(values);
  const set = (change: Partial<typeof values>) => {
    latest.current = { ...latest.current, ...change };
    setValues(latest.current);
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `set` always does the same
  useEffect(() => set(firstGauge), [firstGauge]);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const form = useRef<HTMLElement>(null);

  async function begin() {
    // Number fields keep invalid text to themselves, so the values here may be older than what is shown.
    const invalid = form.current!.querySelector<HTMLElement>('[aria-invalid="true"]');
    if (invalid) return invalid.focus();
    // Leaving the field commits its number, in case the button was pressed without moving there.
    const active = document.activeElement;
    if (active instanceof HTMLInputElement) active.blur();
    const { cols, rows, ...gauge } = latest.current;
    setBusy(true);
    setFailed(false);
    try {
      await onDone(name.trim() || '未命名作品', cols, rows, gauge);
    } catch {
      setFailed(true);
      setBusy(false);
    }
  }

  return (
    <section className="panel" ref={form}>
      <h2>新作品</h2>
      <label className="field">
        作品名稱
        <input value={name} placeholder="未命名作品" onChange={(e) => setName(e.target.value)} />
      </label>
      <div className="fields">
        <NumberField label="針數" suffix="針" value={values.cols} validate={countError(MAX_COLS)} onCommit={(cols) => set({ cols })} />
        <NumberField label="行數" suffix="行" value={values.rows} validate={countError(MAX_ROWS)} onCommit={(rows) => set({ rows })} />
        <NumberField label="10 cm 針數" suffix="針" value={values.stitchesPer10cm} onCommit={(stitchesPer10cm) => set({ stitchesPer10cm })} />
        <NumberField label="10 cm 行數" suffix="行" value={values.rowsPer10cm} onCommit={(rowsPer10cm) => set({ rowsPer10cm })} />
      </div>
      <p>{aboutCm((values.cols * 10) / values.stitchesPer10cm, (values.rows * 10) / values.rowsPer10cm)}</p>
      <p className="hint">針數、行數和密度之後都可以再改，已經畫的會保留。</p>
      {failed && <p role="alert" className="error">無法存取瀏覽器的儲存空間。請確認不是無痕模式，且裝置還有空間</p>}
      <div className="actions">
        <button onClick={onCancel}>取消</button>
        <button className="primary" disabled={busy} onClick={() => void begin()}>開始畫</button>
      </div>
    </section>
  );
}
