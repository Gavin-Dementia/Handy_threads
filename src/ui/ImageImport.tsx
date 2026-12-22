import { useEffect, useRef, useState, type PointerEvent } from 'react';
import type { RgbaImage } from '../core/types';
import { cropToDataUrl, decodeImage, toRgba, type Crop } from './image';
import { NumberField } from './NumberField';

interface Props {
  /** Shows a name field when creating a project; omitted when replacing a picture. */
  askName?: boolean;
  onDone(imageDataUrl: string, image: RgbaImage, name: string): void | Promise<void>;
  onCancel(): void;
}

type Corner = 'nw' | 'ne' | 'sw' | 'se';
type Drag = { kind: Corner | 'move'; startX: number; startY: number; crop: Crop };
const CORNERS: Corner[] = ['nw', 'ne', 'sw', 'se'];
const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

export function ImageImport({ askName = false, onDone, onCancel }: Props) {
  const [bitmap, setBitmap] = useState<ImageBitmap | null>(null);
  const [crop, setCrop] = useState<Crop>({ x: 0, y: 0, width: 1, height: 1 });
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const preview = useRef<HTMLCanvasElement>(null);
  const drag = useRef<Drag | null>(null);

  useEffect(() => {
    const canvas = preview.current;
    if (!bitmap || !canvas) return;
    const scale = Math.min(1, 1000 / Math.max(bitmap.width, bitmap.height));
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  }, [bitmap]);

  async function choose(file: File | undefined) {
    if (!file) return;
    setError('');
    try {
      const next = await decodeImage(file);
      setBitmap(next);
      setCrop({ x: 0, y: 0, width: next.width, height: next.height });
      setName(file.name.replace(/\.[^.]+$/, ''));
    } catch {
      setBitmap(null);
      setError('無法讀取圖片，請使用 JPG、PNG 或 WebP');
    }
  }

  /** Keeps the crop inside the picture and at least one pixel large. */
  function updateCrop(next: Crop) {
    const width = clamp(Math.round(next.width), 1, bitmap!.width);
    const height = clamp(Math.round(next.height), 1, bitmap!.height);
    setCrop({
      width,
      height,
      x: clamp(Math.round(next.x), 0, bitmap!.width - width),
      y: clamp(Math.round(next.y), 0, bitmap!.height - height),
    });
  }

  function startDrag(kind: Drag['kind'], e: PointerEvent) {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { kind, startX: e.clientX, startY: e.clientY, crop };
  }

  function moveDrag(e: PointerEvent) {
    if (!drag.current) return;
    const { kind, startX, startY, crop: from } = drag.current;
    const scale = bitmap!.width / preview.current!.getBoundingClientRect().width;
    const dx = (e.clientX - startX) * scale;
    const dy = (e.clientY - startY) * scale;
    if (kind === 'move') return updateCrop({ ...from, x: from.x + dx, y: from.y + dy });
    const right = from.x + from.width;
    const bottom = from.y + from.height;
    const x = kind.endsWith('w') ? clamp(from.x + dx, 0, right - 1) : from.x;
    const y = kind.startsWith('n') ? clamp(from.y + dy, 0, bottom - 1) : from.y;
    const x2 = kind.endsWith('e') ? clamp(right + dx, from.x + 1, bitmap!.width) : right;
    const y2 = kind.startsWith('s') ? clamp(bottom + dy, from.y + 1, bitmap!.height) : bottom;
    updateCrop({ x, y, width: x2 - x, height: y2 - y });
  }

  async function finish() {
    setBusy(true);
    try {
      const url = await cropToDataUrl(bitmap!, crop);
      await onDone(url, toRgba(await decodeImage(url)), name.trim() || '未命名作品');
    } catch {
      setError('處理圖片時發生問題，請換一張較小的圖片再試');
      setBusy(false);
    }
  }

  const percent = (value: number, total: number) => `${(value / total) * 100}%`;
  const dragProps = { onPointerMove: moveDrag, onPointerUp: () => (drag.current = null), onPointerCancel: () => (drag.current = null) };

  return (
    <section className="panel import">
      <h2>{askName ? '新作品' : '更換圖片'}</h2>
      <label className="file">
        選擇圖片
        <input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => void choose(e.target.files?.[0])} />
      </label>
      {error && <p role="alert" className="error">{error}</p>}
      {bitmap && (
        <>
          <p>拖曳方框或四角，只留下要織的部分。</p>
          <div className="crop" data-testid="crop-area">
            <canvas ref={preview} />
            <div
              className="crop-box"
              style={{
                left: percent(crop.x, bitmap.width), top: percent(crop.y, bitmap.height),
                width: percent(crop.width, bitmap.width), height: percent(crop.height, bitmap.height),
              }}
              onPointerDown={(e) => startDrag('move', e)}
              {...dragProps}
            >
              {CORNERS.map((c) => (
                <span key={c} className={`handle ${c}`} onPointerDown={(e) => startDrag(c, e)} {...dragProps} />
              ))}
            </div>
          </div>
          <div className="fields">
            <NumberField label="裁切左邊" rule="nonNegative" value={crop.x} onCommit={(x) => updateCrop({ ...crop, x })} suffix="px" />
            <NumberField label="裁切上邊" rule="nonNegative" value={crop.y} onCommit={(y) => updateCrop({ ...crop, y })} suffix="px" />
            <NumberField label="裁切寬度" value={crop.width} onCommit={(width) => updateCrop({ ...crop, width })} suffix="px" />
            <NumberField label="裁切高度" value={crop.height} onCommit={(height) => updateCrop({ ...crop, height })} suffix="px" />
          </div>
          {askName && (
            <label className="field">
              作品名稱
              <input value={name} onChange={(e) => setName(e.target.value)} />
            </label>
          )}
        </>
      )}
      <div className="actions">
        <button onClick={onCancel}>取消</button>
        {bitmap && <button className="primary" disabled={busy} onClick={() => void finish()}>使用這張圖</button>}
      </div>
    </section>
  );
}
