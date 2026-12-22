import { useState } from 'react';
import type { Design, Motif, RgbaImage } from '../core/types';
import { yarnsFromImage } from './image';
import { NumberField } from './NumberField';
import { ChartSizeField } from './SettingsPanel';
import { MAX_YARNS } from './YarnPanel';

interface Props {
  design: Design;
  image: RgbaImage;
  onChange(design: Design): void;
  onReplaceImage(): void;
}

/** How the picture is placed on the fabric and turned into yarn colours. */
export function PicturePanel({ design, image, onChange, onReplaceImage }: Props) {
  const { motif, mode, yarns } = design;
  const [autoCount, setAutoCount] = useState(Math.max(4, yarns.length));
  const base = design.sizes.find((s) => s.id === motif.baseSizeId)!;
  const withMotif = (change: Partial<Motif>): Design => ({ ...design, motif: { ...motif, ...change } });
  return (
    <>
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
          <ChartSizeField label="圖案寬度" suffix="cm" value={motif.widthCm} change={(widthCm) => withMotif({ widthCm })} onChange={onChange} />
          <ChartSizeField label="距上緣" suffix="cm" rule="any" value={motif.topCm} change={(topCm) => withMotif({ topCm })} onChange={onChange} />
          <ChartSizeField label="左右偏移" suffix="cm" rule="any" value={motif.offsetXCm} change={(offsetXCm) => withMotif({ offsetXCm })} onChange={onChange} />
        </div>
        <label className="check">
          <input type="checkbox" checked={design.removeIsolated} onChange={(e) => onChange({ ...design, removeIsolated: e.target.checked })} />
          清除孤立針
        </label>
        <button onClick={onReplaceImage}>更換圖片</button>
      </section>

      <section className="panel">
        <h2>對色</h2>
        <p className="hint">依「上色」裡目前的線色，重新決定圖片的每一格用哪條線。手動畫過的格子不變。</p>
        <button onClick={() => onChange({ ...design, yarns: yarns.map((y) => ({ ...y, matchColor: y.color })) })}>依線色重新對色</button>
        <p className="hint">或從圖片重新挑選線色，會換掉現在的線。</p>
        <div className="auto-colors">
          <NumberField label="色數（1–12）" value={autoCount} validate={(v) => (Number.isInteger(v) && v <= MAX_YARNS ? null : '請輸入 1 到 12 的整數')} onCommit={setAutoCount} />
          <button onClick={() => onChange({ ...design, yarns: yarnsFromImage(image, autoCount), backgroundIndex: 0 })}>重新自動選色</button>
        </div>
      </section>
    </>
  );
}
