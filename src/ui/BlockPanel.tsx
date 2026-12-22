import { useState } from 'react';
import { findVersion, shownSize, topLeft } from '../core/blocks';
import { surfaceSize } from '../core/chart';
import { addVersion, canRecolor, isEmpty, reconvert, recolor, rowsForCols } from '../core/convert';
import { MAX_COLS, MAX_ROWS } from '../core/gauge';
import { centrePlacement, copyLayout, deleteBlock, movePlacement, placeVersion, sizesWithBlocks, timesPlaced } from '../core/placing';
import type { Block, Design, Placement, RgbaImage, Version } from '../core/types';
import { newId } from '../platform/id';
import { BlockIcon } from './BlockIcon';
import type { Question } from './editorState';
import { TextField } from './fields';
import { yarnsFromImage } from './image';
import { NumberField } from './NumberField';
import { MAX_YARNS } from './YarnPanel';

const sizeName = (design: Design, version: Version) => design.sizes.find((s) => s.id === version.sizeId)?.name ?? '自訂';
export const versionName = (design: Design, version: Version) => `${sizeName(design, version)}（${version.cols} × ${version.rows}）`;

interface Props {
  design: Design;
  sizeId: string;
  /** The block picked on the chart. */
  chosen: Placement | null;
  onChoose(placementId: string): void;
  onChange(design: Design, ask?: Question): void;
  onImport(): void;
  /** Reads a picture, then changes the design as it is by then. `ask` looks at that design, too. */
  withPicture(pictureId: string, change: (design: Design, image: RgbaImage) => Design, ask?: (design: Design) => Question | undefined): void;
  /** A picture is being read. */
  busy: boolean;
}

/** The blocks of a project, and what can be set for the one picked on the chart. */
export function BlockPanel({ design, sizeId, chosen, onChoose, onChange, onImport, withPicture, busy }: Props) {
  /** The version offered for each block; the one for this size unless another was picked. */
  const [picked, setPicked] = useState<Record<string, string>>({});
  const here = design.placements[sizeId] ?? [];
  const offered = (block: Block) =>
    block.versions.find((v) => v.id === picked[block.id]) ?? block.versions.find((v) => v.sizeId === sizeId) ?? block.versions[0];

  /** Picks the block on the chart; again for the next one of the same kind. */
  function pickNext(block: Block) {
    const mine = here.filter((p) => block.versions.some((v) => v.id === p.versionId)).reverse();
    onChoose(mine[(mine.findIndex((p) => p.id === chosen?.id) + 1) % mine.length].id);
  }
  function place(block: Block) {
    const id = newId();
    onChange(placeVersion(design, sizeId, offered(block).id, id));
    onChoose(id);
  }
  const count = (block: Block) => block.versions.reduce((sum, v) => sum + timesPlaced(design, v.id), 0);
  const found = chosen && findVersion(design.blocks, chosen.versionId);

  return (
    <>
      <section className="panel" aria-label="圖塊清單">
        <h2>圖塊</h2>
        <div className="actions"><button className="primary" onClick={onImport}>匯入圖片</button></div>
        {design.blocks.length === 0 && <p className="hint">還沒有圖塊。匯入一張圖片，或用「框選」把織圖的一部分存成圖塊。</p>}
        <ul className="blocks">
          {design.blocks.map((block) => {
            const version = offered(block);
            return (
              <li key={block.id} aria-label={`圖塊 ${block.name}`}>
                <button
                  className="block-pick" aria-label={`選取織圖上的 ${block.name}`} aria-pressed={found?.block === block}
                  disabled={!here.some((p) => block.versions.some((v) => v.id === p.versionId))} onClick={() => pickNext(block)}
                >
                  <BlockIcon version={version} design={design} />
                </button>
                <span className="block-name">{block.name}</span>
                <select aria-label={`${block.name} 的大小`} value={version.id} onChange={(e) => setPicked({ ...picked, [block.id]: e.target.value })}>
                  {block.versions.map((v) => <option key={v.id} value={v.id}>{versionName(design, v)}</option>)}
                </select>
                <button aria-label={`放上 ${block.name}`} onClick={() => place(block)}>放上</button>
                <button aria-label={`刪除圖塊 ${block.name}`} onClick={() => onChange(deleteBlock(design, block.id), count(block) > 0 ? 'deleteBlock' : undefined)}>刪除</button>
                {isEmpty(version) && <p className="warning">這個圖塊的顏色都和底色最接近，所以看不到。先到「上色」新增需要的線色，再重新轉換。</p>}
              </li>
            );
          })}
        </ul>
        {design.sizes.length > 1 && here.length > 0 && (
          <>
            <button onClick={() => onChange(copyLayout(design, sizeId, newId), sizesWithBlocks(design, sizeId).length > 0 ? 'layout' : undefined)}>
              套用排法到其他尺寸
            </button>
            <p className="hint">把這個尺寸的圖塊照比例放到其他尺寸。</p>
          </>
        )}
      </section>
      {chosen && found && (
        <Chosen
          key={`${chosen.id} ${chosen.versionId} ${found.version.cols}`} design={design} sizeId={sizeId} placement={chosen} block={found.block} version={found.version}
          onChange={onChange} withPicture={withPicture} busy={busy}
        />
      )}
      <Colors design={design} withPicture={withPicture} busy={busy} />
    </>
  );
}

interface ChosenProps extends Pick<Props, 'design' | 'sizeId' | 'onChange' | 'withPicture' | 'busy'> { placement: Placement; block: Block; version: Version }

function Chosen({ design, sizeId, placement, block, version, onChange, withPicture, busy }: ChosenProps) {
  const [cols, setCols] = useState(version.cols);
  const [clean, setClean] = useState(false);
  const fabric = surfaceSize(design, sizeId);
  const shown = shownSize(placement, version);
  const left = topLeft(placement, version, fabric).col;
  const move = (to: Partial<Placement>) =>
    onChange(movePlacement(design, sizeId, placement.id, { right: placement.right, bottom: placement.bottom, ...to }));
  const whole = (least: number, most: number) => (v: number) =>
    (Number.isInteger(v) && v >= least && v <= most ? null : `請輸入 ${least} 到 ${most} 的整數`);
  const picture = block.pictureId === null ? null : design.pictures[block.pictureId];
  const rows = picture && rowsForCols(cols, picture.aspect, design.gauge);
  const rename = (name: string) => onChange({ ...design, blocks: design.blocks.map((b) => (b === block ? { ...b, name } : b)) });

  return (
    <section className="panel" aria-label="選到的圖塊">
      <h2>選到的：{block.name}</h2>
      <TextField label="圖塊名稱" value={block.name} onCommit={rename} />
      <p>{sizeName(design, version)}，織片上 {shown.cols} 針 × {shown.rows} 行</p>
      <div className="fields">
        <NumberField label="距右" suffix="針" rule="any" value={placement.right} validate={whole(1 - shown.cols, fabric.cols - 1)} onCommit={(right) => move({ right })} />
        <NumberField label="距下" suffix="行" rule="any" value={placement.bottom} validate={whole(1 - shown.rows, fabric.rows - 1)} onCommit={(bottom) => move({ bottom })} />
      </div>
      <button onClick={() => onChange(centrePlacement(design, sizeId, placement.id))}>水平置中</button>
      {Math.abs(left - placement.right) === 1 && <p className="hint">左右留白相差 1 針。織片寬度加或減 1 針就能對稱。</p>}
      {picture && (
        <>
          <h3>重新轉換</h3>
          <p className="hint">用現在的線色和密度，從原圖重做。</p>
          <div className="fields">
            <NumberField label="寬度" suffix="針" value={cols} validate={(v) => (whole(1, MAX_COLS)(v) ?? (rowsForCols(v, picture.aspect, design.gauge) > MAX_ROWS ? `會超過 ${MAX_ROWS} 行` : null))} onCommit={setCols} />
          </div>
          <p>{cols} 針 × {rows} 行</p>
          <label className="check"><input type="checkbox" checked={clean} onChange={(e) => setClean(e.target.checked)} />清除孤立針</label>
          <div className="actions">
            <button disabled={busy || rows! > MAX_ROWS} onClick={() => withPicture(block.pictureId!, (d, image) => reconvert(d, version.id, image, cols, clean), (d) => (findVersion(d.blocks, version.id)?.version.edited ? 'reconvert' : undefined))}>重新轉換這個大小</button>
            <button disabled={busy || rows! > MAX_ROWS} onClick={() => withPicture(block.pictureId!, (d, image) => addVersion(d, block.id, image, cols, clean, newId()))}>另外轉成自訂大小</button>
          </div>
        </>
      )}
    </section>
  );
}

/** Choosing all yarns anew only makes sense while nothing but the first picture depends on them. */
function Colors({ design, withPicture, busy }: Pick<Props, 'design' | 'withPicture' | 'busy'>) {
  const [count, setCount] = useState(Math.max(4, design.yarns.length));
  if (!canRecolor(design)) return null;
  const [block] = design.blocks;
  return (
    <section className="panel" aria-label="重新選色">
      <h2>線色</h2>
      <p className="hint">從圖片重新挑選線色，會換掉現在的線。開始修改格子或加入別的圖塊後，就不能再用。</p>
      <div className="auto-colors">
        <NumberField label="色數（1–12）" value={count} validate={(v) => (Number.isInteger(v) && v <= MAX_YARNS ? null : '請輸入 1 到 12 的整數')} onCommit={setCount} />
        <button disabled={busy} onClick={() => withPicture(block.pictureId!, (d, image) => recolor(d, image, yarnsFromImage(image, count)))}>重新自動選色</button>
      </div>
    </section>
  );
}
