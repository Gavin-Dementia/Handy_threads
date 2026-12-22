import { useEffect, useId, useState } from 'react';

type Rule = 'positive' | 'nonNegative' | 'any';

const MESSAGES: Record<Rule, string> = {
  positive: '請輸入大於 0 的數字',
  nonNegative: '請輸入 0 以上的數字',
  any: '請輸入數字',
};

interface Props {
  label: string;
  value: number | null;
  onCommit(value: number): void;
  /** Makes the field optional. */
  onClear?(): void;
  rule?: Rule;
  validate?(value: number): string | null;
  suffix?: string;
}

const show = (value: number | null) => (value === null ? '' : String(Math.round(value * 1000) / 1000));

/** Commits on blur or Enter, so half-typed numbers never reach the chart. */
export function NumberField({ label, value, onCommit, onClear, rule = 'positive', validate, suffix }: Props) {
  const id = useId();
  const [text, setText] = useState(show(value));
  useEffect(() => setText(show(value)), [value]);

  const clean = text.normalize('NFKC').trim();
  const parsed = /^-?\d+(\.\d+)?$/.test(clean) ? Number(clean) : null;
  const cleared = clean === '' && onClear !== undefined;
  let error: string | null = null;
  if (!cleared && text !== show(value)) {
    const outOfRange =
      parsed === null || (rule === 'positive' && parsed <= 0) || (rule === 'nonNegative' && parsed < 0);
    error = outOfRange ? MESSAGES[rule] : (validate?.(parsed!) ?? null);
  }

  const commit = () => {
    if (error || text === show(value)) return;
    if (cleared) onClear!();
    else onCommit(parsed!);
    // If the parent keeps the old value (a cancelled question), show that value again.
    setText(show(value));
  };

  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <span className="field-input">
        <input
          id={id}
          type="text"
          inputMode={rule === 'any' ? 'text' : 'decimal'}
          autoComplete="off"
          value={text}
          aria-invalid={error !== null}
          aria-describedby={error ? `${id}-error` : undefined}
          onChange={(e) => setText(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing) commit();
          }}
        />
        {suffix && <span className="suffix">{suffix}</span>}
      </span>
      {error && <p id={`${id}-error`} role="alert" className="error">{error}</p>}
    </div>
  );
}
