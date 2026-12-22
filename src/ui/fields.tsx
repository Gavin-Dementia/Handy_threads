import { useEffect, useId, useRef, useState } from 'react';
import type { Rgb } from '../core/types';

/** A text field that commits when left, so one rename is one undo step. */
export function TextField({ label, value, onCommit }: { label: string; value: string; onCommit(v: string): void }) {
  const id = useId();
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  const commit = () => {
    const next = text.trim();
    if (next && next !== value) onCommit(next);
    else setText(value);
  };
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) commit(); }}
      />
    </div>
  );
}

export const toHex = (c: Rgb) => `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
const fromHex = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb;

/** Commits once the picker closes; React's onChange would fire for every shade dragged over. */
export function ColorField({ label, value, onCommit }: { label: string; value: Rgb; onCommit(v: Rgb): void }) {
  const ref = useRef<HTMLInputElement>(null);
  const latest = useRef(onCommit);
  latest.current = onCommit;
  const hex = toHex(value);
  useEffect(() => { ref.current!.value = hex; }, [hex]);
  useEffect(() => {
    const input = ref.current!;
    const commit = () => latest.current(fromHex(input.value));
    input.addEventListener('change', commit);
    return () => input.removeEventListener('change', commit);
  }, []);
  return <input ref={ref} type="color" aria-label={label} defaultValue={hex} />;
}
