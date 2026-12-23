import { useDeferredValue, useMemo, useRef, useState } from 'react';
import { craftOf, traitsOf } from '../core/craft';
import { NOTATIONS, type Notation } from '../core/notations';
import { placePattern } from '../core/patternBlock';
import { readPattern } from '../core/readPattern';
import type { Design } from '../core/types';
import { writePattern } from '../core/writePattern';
import { newId } from '../platform/id';
import { patternProblemText } from './patternProblemText';
import { t } from './language';
import { useChart } from './useChart';

/** Kept while other modes are open. */
export interface TextDraft { shown: Notation; text: string; written: Notation; other: Notation }
export const EMPTY_DRAFT: TextDraft = { shown: 'zh', text: '', written: 'zh', other: 'us' };
/** Problems beyond these are only counted. */
const MOST = 12;

interface Props {
  design: Design;
  sizeId: string;
  onSize(id: string): void;
  draft: TextDraft;
  onDraft(draft: TextDraft): void;
  onChange(design: Design): void;
  /** Shows the fabric with its blocks. */
  onLook(): void;
}

function NotationSwitch({ label, value, onChange }: { label: string; value: Notation; onChange(notation: Notation): void }) {
  return (
    <div className="segmented" role="group" aria-label={label}>
      {NOTATIONS.map(([id, name]) => <button key={id} aria-pressed={value === id} onClick={() => onChange(id)}>{t(name)}</button>)}
    </div>
  );
}

/** Text to take along. The clipboard interface is missing without https, so the text is selected and copied the old way. */
function Written({ label, text }: { label: string; text: string }) {
  const field = useRef<HTMLTextAreaElement>(null);
  const [copied, setCopied] = useState<{ text: string; done: boolean } | null>(null);
  function copy() {
    field.current!.focus();
    field.current!.select();
    setCopied({ text, done: document.execCommand('copy') });
  }
  return (
    <>
      <textarea ref={field} aria-label={label} readOnly rows={14} value={text} spellCheck={false} />
      <div className="actions">
        <button onClick={copy}>複製全部</button>
        {copied?.text === text && <span role="status">{copied.done ? '已複製' : '瀏覽器不允許複製。文字已經選取，請自己複製'}</span>}
      </div>
    </>
  );
}

/** The chart as written instructions, and written instructions as a chart. */
export function TextPage({ design, sizeId, onSize, draft, onDraft, onChange, onLook }: Props) {
  const chart = useChart(design, sizeId);
  const craft = craftOf(design);
  const { yarns } = design;
  const round = design.construction === 'round';
  const own = useMemo(() => writePattern(chart, design, draft.shown), [chart, design, draft.shown]);

  const set = (change: Partial<TextDraft>) => onDraft({ ...draft, ...change });
  // Long patterns take a moment, so typing does not wait for them.
  const text = useDeferredValue(draft.text);
  const pattern = useMemo(() => readPattern(text, draft.written, { craft, yarns, round }), [text, draft.written, craft, yarns, round]);
  const readable = !pattern.problems.some((p) => p.blocking);
  /** Another notation in which everything makes sense. */
  const better = useMemo(() => (readable || text.trim() === '' ? undefined : NOTATIONS.find(([id]) =>
    id !== draft.written && !readPattern(text, id, { craft, yarns, round }).problems.some((p) => p.blocking))), [readable, text, draft.written, craft, yarns, round]);
  const converted = useMemo(
    () => (readable ? writePattern(pattern, { ...design, construction: pattern.round ? 'round' : 'flat' }, draft.other, pattern.firstRow) : ''),
    [readable, pattern, design, draft.other],
  );
  const [said, setSaid] = useState<{ text: string; placed: boolean; design: Design } | null>(null);

  function place() {
    let number = 1;
    while (design.blocks.some((b) => b.name === `文字織法 ${number}`)) number++;
    const name = `文字織法 ${number}`;
    const next = placePattern(design, sizeId, pattern, name, { block: newId(), version: newId(), placement: newId() });
    if (!next) return setSaid({ text: '這段文字全部是空白格代表的針，也沒有寫線色，所以沒有東西可以放。', placed: false, design });
    onChange(next);
    setSaid({ text: `已做成圖塊「${name}」，放在尺寸 ${design.sizes.find((s) => s.id === sizeId)!.name} 的織片上，原本畫的還在。`, placed: true, design: next });
  }

  return (
    <main className="text-page">
      <section className="panel" aria-label="這張織圖的文字">
        <h2>這張織圖的文字</h2>
        <div className="toolbar">
          <NotationSwitch label="寫法" value={draft.shown} onChange={(shown) => set({ shown })} />
          {design.sizes.length > 1 && (
            <div className="segmented" role="group" aria-label="尺寸">
              {design.sizes.map((s) => <button key={s.id} aria-label={`尺寸 ${s.name}`} aria-pressed={s.id === sizeId} onClick={() => onSize(s.id)}>{s.name}</button>)}
            </div>
          )}
        </div>
        <Written label="織法文字" text={own} />
        <p className="hint">
          {traitsOf(design).reversed && design.construction === 'flat' ? '反面行寫的是實際要織的針，和圖上看到的相反。' : '從右下角開始，照編織的方向寫。'}
          改了織圖，文字會跟著變。
        </p>
      </section>
      <section className="panel" aria-label="把文字變成織圖">
        <h2>把文字變成織圖</h2>
        <div className="toolbar"><NotationSwitch label="貼上的寫法" value={draft.written} onChange={(written) => set({ written })} /></div>
        <textarea
          aria-label="貼上織法文字" rows={14} value={draft.text} onChange={(e) => set({ text: e.target.value })} spellCheck={false}
          placeholder={'起針 8 針\n第 1 行：（下針 2、上針 2）×2\n第 2 行：＊下針 2、上針 2；從＊重複到最後'}
        />
        {draft.text.trim() === '' ? (
          <p className="hint">貼上一段織法，選它的寫法。每一行的開頭要有行號。看不懂的地方會標出來，不會用猜的。</p>
        ) : (
          <>
            {better && <p role="status">看起來是{better[1]}的寫法。<button onClick={() => set({ written: better[0] })}>改用{better[1]}</button></p>}
            {readable && <p role="status">讀到 {pattern.grid.rows} 行，最寬 {pattern.grid.cols} 針。</p>}
            <ul className="problems" aria-label="讀文字時的問題">
              {pattern.problems.slice(0, MOST).map((p, i) => <li key={i} className={p.blocking ? 'error' : 'hint'}>{patternProblemText(p)}</li>)}
              {pattern.problems.length > MOST && <li>還有 {pattern.problems.length - MOST} 個</li>}
            </ul>
            <div className="actions"><button className="primary" disabled={!readable || text !== draft.text} onClick={place}>做成圖塊，放到織片上</button></div>
            {said?.design === design && <p role="status">{said.text}{said.placed && <button onClick={onLook}>看織片</button>}</p>}
            {readable && (
              <>
                <h3>換成另一種寫法</h3>
                <div className="toolbar"><NotationSwitch label="換成的寫法" value={draft.other} onChange={(other) => set({ other })} /></div>
                <Written label="換寫後的文字" text={converted} />
              </>
            )}
          </>
        )}
      </section>
    </main>
  );
}
