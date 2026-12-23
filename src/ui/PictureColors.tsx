import { useEffect, useMemo, useRef, useState } from 'react';
import { convertColors, matchColors, type ColorUse, type Counts } from '../core/convert';
import { extractPalette } from '../core/palette';
import type { Design, PictureColor, Rgb, RgbaImage } from '../core/types';
import { toHex } from './fields';
import { asLargeAsFits, MAX_PICTURE_COLORS, settleColors, type ColorPick } from './image';
import { NumberField } from './NumberField';
import { MAX_YARNS } from './YarnPanel';

type Yarns = Pick<Design, 'yarns' | 'backgroundIndex'>;
const NO_COLORS: ColorPick[] = [];

/**
 * The colours of a picture and the yarns for them. `known` is the choice of last time,
 * which holds until another number of colours is asked for.
 */
export function usePictureColors(image: RgbaImage | null, { yarns }: Yarns, known?: PictureColor[], start = 4) {
  const [asked, setAsked] = useState<number | null>(null);
  const [changed, setChanged] = useState<Record<string, ColorUse>>({});
  const count = asked ?? known?.length ?? Math.min(MAX_PICTURE_COLORS, Math.max(2, start));
  const found = useMemo(() => {
    if (asked === null && known) return known;
    return image && extractPalette(image, count).map((color): PictureColor => ({ color, yarnId: '' }));
  }, [image, known, asked, count]);
  const picks = useMemo((): ColorPick[] => {
    if (!found) return NO_COLORS;
    const suggested = matchColors(found.map((c) => c.color), yarns, MAX_YARNS - yarns.length);
    const exists = (id: string) => yarns.some((y) => y.id === id);
    return found.map(({ color, yarnId }, i) => {
      const own = changed[color.join()];
      if (own && (typeof own === 'string' || exists(own.yarnId))) return { color, use: own };
      if (yarnId === null) return { color, use: 'none' };
      return { color, use: exists(yarnId) ? { yarnId } : suggested[i] };
    });
  }, [found, yarns, changed]);
  return { count, setCount: setAsked, picks, setUse: (color: Rgb, use: ColorUse) => setChanged({ ...changed, [color.join()]: use }) };
}

interface Props { colors: ReturnType<typeof usePictureColors>; design: Yarns }

/** Lets every colour of a picture be given a yarn. */
export function PictureColors({ colors: { count, setCount, picks, setUse }, design }: Props) {
  const { yarns } = design;
  const added = picks.filter((p) => p.use === 'new').length;
  return (
    <>
      <NumberField
        label="從圖片挑幾種線色" suffix="種" value={count} onCommit={setCount}
        validate={(v) => (Number.isInteger(v) && v <= MAX_PICTURE_COLORS ? null : `請輸入 1 到 ${MAX_PICTURE_COLORS} 的整數`)}
      />
      {picks.length > 0 && picks.length < count && <p className="hint">圖片裡只找到 {picks.length} 種明顯不同的顏色。</p>}
      {yarns.length === 0 && picks.length > 0 && (
        <div className="found-colors" role="img" aria-label={`挑到 ${picks.length} 種顏色，第一種是底色`}>
          {picks.map(({ color }) => <i key={color.join()} style={{ background: toHex(color) }} />)}<span className="hint">第一種是底色</span>
        </div>
      )}
      {yarns.length > 0 && picks.length > 0 && (
        <>
          <ul className="picture-colors" aria-label="圖片的顏色">
            {picks.map(({ color, use }, i) => {
              const yarn = typeof use === 'string' ? null : yarns.findIndex((y) => y.id === use.yarnId);
              return (
                <li key={color.join()}>
                  <i style={{ background: toHex(color) }} />
                  <span aria-hidden="true">→</span>
                  {use === 'none' ? <i className="clear" /> : <i style={{ background: toHex(yarn === null ? color : yarns[yarn].color) }} />}
                  <select
                    aria-label={`第 ${i + 1} 種顏色用的線`} value={yarn ?? (use as string)}
                    onChange={(e) => {
                      const { value } = e.target;
                      setUse(color, value === 'new' || value === 'none' ? value : { yarnId: yarns[Number(value)].id });
                    }}
                  >
                    <option value="new" disabled={use !== 'new' && yarns.length + added >= MAX_YARNS}>新增一條線</option>
                    {yarns.map((y, n) => <option key={y.id} value={n}>{y.name}{n === design.backgroundIndex ? '（底色，透明）' : ''}</option>)}
                    <option value="none">不要（透明）</option>
                  </select>
                </li>
              );
            })}
          </ul>
          <p className="hint">左邊是圖片的顏色，右邊是會用的線。幾乎一樣的顏色會共用現有的線，其他的新增。背景不要時選「不要（透明）」。</p>
          {yarns.length + added >= MAX_YARNS && <p className="warning">一件作品最多 {MAX_YARNS} 條線，放不下的顏色用最接近的線。</p>}
        </>
      )}
    </>
  );
}

interface PreviewProps { image: RgbaImage; picks: ColorPick[]; design: Yarns & Pick<Design, 'gauge'>; counts: Counts; clean: boolean }

/** What a picture will look like as stitches, in the proportions of the knitting. */
export function PicturePreview({ image, picks, design, counts: { cols, rows }, clean }: PreviewProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const { yarns, backgroundIndex, gauge } = design;
  useEffect(() => {
    const settled = settleColors(yarns, picks);
    const runs = convertColors(image, { cols, rows }, settled.colors, { yarns: settled.yarns, backgroundIndex }, clean);
    const ctx = canvas.current!.getContext('2d')!;
    const pixels = ctx.createImageData(cols, rows);
    let i = 0;
    for (const row of runs) {
      for (let r = 0; r < row.length; r += 2) {
        const { color } = settled.yarns[row[r + 1] < 0 ? backgroundIndex : row[r + 1]];
        for (let n = 0; n < row[r]; n++, i += 4) pixels.data.set([...color, 255], i);
      }
    }
    ctx.putImageData(pixels, 0, 0);
  }, [image, picks, yarns, backgroundIndex, cols, rows, clean]);
  return (
    <figure className="picture-preview">
      <canvas ref={canvas} width={cols} height={rows} data-testid="picture-preview" style={asLargeAsFits((cols * gauge.rowsPer10cm) / (rows * gauge.stitchesPer10cm))} />
      <figcaption>預覽：{cols} 針 × {rows} 行，透明的地方顯示底色</figcaption>
    </figure>
  );
}
