import { useDeferredValue, useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { countsFor } from '../core/convert';
import { gridSize, validateSize } from '../core/gauge';
import { isCutOut } from '../core/palette';
import type { Design, RgbaImage } from '../core/types';
import { asLargeAsFits, cropToDataUrl, decodeImage, firstSizes, groundFor, loadImage, roomyWidth, sampleOf, type Crop, type Fabric, type ImportChoice } from './image';
import { NumberField } from './NumberField';
import { PictureColors, PicturePreview, usePictureColors } from './PictureColors';

interface Props {
  title: string;
  nameLabel: string;
  /** The size that the width is meant for. */
  size: { name: string; widthCm: number; heightCm: number };
  /** Lets the size be set here; for a new project, whose larger sizes follow it. */
  onSize?(fabric: Fabric): void;
  /** Whether there are other sizes, whose blocks may follow their width. */
  severalSizes: boolean;
  /** Yarns and gauge to convert with; no yarns yet for a new project. */
  design: Pick<Design, 'yarns' | 'backgroundIndex' | 'gauge'>;
  /** `fileName` is the name of the picture without its ending. */
  onDone(imageDataUrl: string, image: RgbaImage, names: { given: string; fileName: string }, choice: ImportChoice): void | Promise<void>;
  onCancel(): void;
}

/** Sides first, so that the corners lie on top of them. */
const HANDLES = ['n', 'e', 's', 'w', 'nw', 'ne', 'sw', 'se'] as const;
type Handle = (typeof HANDLES)[number];
type Drag = { kind: Handle; startX: number; startY: number; crop: Crop };
const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

export function ImageImport({ title, nameLabel, size, onSize, severalSizes, design: given, onDone, onCancel }: Props) {
  const [bitmap, setBitmap] = useState<ImageBitmap | null>(null);
  const [crop, setCrop] = useState<Crop>({ x: 0, y: 0, width: 1, height: 1 });
  const [name, setName] = useState('');
  const [fileName, setFileName] = useState('');
  /** null follows the shape of the picture. */
  const [width, setWidth] = useState<number | null>(null);
  const [sameSize, setSameSize] = useState(false);
  const [clean, setClean] = useState(false);
  const widthCm = width ?? roomyWidth(size, crop.height / crop.width);
  // Looking for colours again takes a moment, so dragging the frame does not wait for it.
  const settledCrop = useDeferredValue(crop);
  const sample = useMemo(() => bitmap && sampleOf(bitmap, settledCrop), [bitmap, settledCrop]);
  const bare = given.yarns.length === 0 && sample !== null && isCutOut(sample);
  // Kept while cropping, so that the choices for its yarn stay valid.
  const design = useMemo(() => (bare ? { ...given, yarns: groundFor(sample!) } : given),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only whether the background is gone matters
    [given, bare]);
  const colors = usePictureColors(sample, design);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  /** False once the form was cancelled or left. */
  const open = useRef(false);
  useEffect(() => {
    open.current = true;
    return () => { open.current = false; };
  }, []);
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
      const base = file.name.replace(/\.[^.]+$/, '');
      setName(base);
      setFileName(base);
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

  function startDrag(kind: Handle, e: PointerEvent) {
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { kind, startX: e.clientX, startY: e.clientY, crop };
  }

  function moveDrag(e: PointerEvent) {
    if (!drag.current) return;
    const { kind, startX, startY, crop: from } = drag.current;
    const scale = bitmap!.width / preview.current!.getBoundingClientRect().width;
    const dx = (e.clientX - startX) * scale;
    const dy = (e.clientY - startY) * scale;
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
      const image = await loadImage(url);
      if (!open.current) return;
      await onDone(url, image, { given: name.trim(), fileName }, { widthCm, sameSize, clean, picks: colors.picks, ground: design.yarns });
    } catch {
      setError('處理圖片時發生問題，請換一張較小的圖片再試');
      setBusy(false);
    }
  }

  const counts = countsFor(widthCm, settledCrop.height / settledCrop.width, design.gauge);
  const fabric = gridSize({ ...size, id: '' }, design.gauge);
  const tooLarge = (next: Fabric) =>
    (firstSizes(next).some((s) => validateSize({ ...s, id: '' }, design.gauge)) ? '最大的尺寸會超過 500 × 800 格' : null);
  const percent = (value: number, total: number) => `${(value / total) * 100}%`;
  const dragProps = { onPointerMove: moveDrag, onPointerUp: () => (drag.current = null), onPointerCancel: () => (drag.current = null) };

  return (
    <section className="panel import">
      <h2>{title}</h2>
      <label className="file">
        選擇圖片
        <input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => void choose(e.target.files?.[0])} />
      </label>
      <p className="hint">
        建議用已經去背的圖案（透明背景的 PNG 或 WebP）：透明的地方不會變成格子，會直接露出織片，圖案的邊緣也比較乾淨。
        {given.yarns.length > 0 && '沒有去背時，可以在預覽下方把背景的顏色選成「不要（透明）」。'}
      </p>
      {error && <p role="alert" className="error">{error}</p>}
      {bitmap && (
        <>
          <div className="pictures">
            <div>
              <div className="crop" data-testid="crop-area" style={asLargeAsFits(bitmap.width / bitmap.height)}>
                <canvas ref={preview} />
                <div
                  className="crop-box"
                  style={{
                    left: percent(crop.x, bitmap.width), top: percent(crop.y, bitmap.height),
                    width: percent(crop.width, bitmap.width), height: percent(crop.height, bitmap.height),
                  }}
                >
                  {HANDLES.map((c) => (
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
              <h3>轉成格子</h3>
              {severalSizes && (
                <div role="group" aria-label="各尺寸的大小">
                  <label className="check">
                    <input type="radio" name="same-size" checked={!sameSize} onChange={() => setSameSize(false)} />
                    A 跟著尺寸變大變小
                  </label>
                  <label className="check">
                    <input type="radio" name="same-size" checked={sameSize} onChange={() => setSameSize(true)} />
                    B 每個尺寸都一樣大
                  </label>
                </div>
              )}
              <div className="fields">
                <NumberField label={`圖案寬度（尺寸 ${size.name}）`} value={widthCm} onCommit={setWidth} suffix="cm" />
              </div>
              <p className="hint">寬度和顏色之後都能再改。</p>
            </div>
            <div>
              {sample && colors.picks.length > 0 && <PicturePreview image={sample} picks={colors.picks} design={design} counts={counts} clean={clean} />}
              <label className="check"><input type="checkbox" checked={clean} onChange={(e) => setClean(e.target.checked)} />清除孤立針</label>
              <PictureColors colors={colors} design={design} />
            </div>
          </div>
          <label className="field">
            {nameLabel}
            <input value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          {onSize && (
            <>
              <h3>織片大小</h3>
              <div className="fields">
                <NumberField label={`織片寬（尺寸 ${size.name}）`} suffix="cm" value={size.widthCm} validate={(widthCm) => tooLarge({ ...size, widthCm })} onCommit={(widthCm) => onSize({ ...size, widthCm })} />
                <NumberField label={`織片高（尺寸 ${size.name}）`} suffix="cm" value={size.heightCm} validate={(heightCm) => tooLarge({ ...size, heightCm })} onCommit={(heightCm) => onSize({ ...size, heightCm })} />
              </div>
              <p>織片 {fabric.cols} 針 × {fabric.rows} 行</p>
              <p className="hint">{firstSizes(size).slice(1).map((s) => `${s.name} 是 ${s.name === 'M' ? 1.25 : 1.5} 倍`).join('，')}。之後每個尺寸都能分別改。</p>
            </>
          )}
        </>
      )}
      <div className="actions">
        <button onClick={onCancel}>取消</button>
        {bitmap && <button className="primary" disabled={busy || colors.picks.length === 0} onClick={() => void finish()}>使用這張圖</button>}
      </div>
    </section>
  );
}
