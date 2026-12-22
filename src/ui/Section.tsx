import { useState, type ReactNode } from 'react';
import { t } from './language';

const KEY = 'folded';
const folded = (): string[] => {
  try {
    const kept = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(kept) ? kept : [];
  } catch {
    return [];
  }
};

interface Props {
  /** Under which this computer remembers whether it is folded; the title may change. */
  id: string;
  title: string;
  /** Name of the region, for a section of its own. Without it, this is a part of one. */
  label?: string;
  children: ReactNode;
}

/** A heading with an arrow that folds away what is under it. What was typed there is kept. */
export function Section({ id, title, label, children }: Props) {
  const [open, setOpen] = useState(() => !folded().includes(id));
  const toggle = () => {
    const others = folded().filter((x) => x !== id);
    // Without storage it is simply open again next time.
    try { localStorage.setItem(KEY, JSON.stringify(open ? [...others, id] : others)); } catch { /* nothing to do */ }
    setOpen(!open);
  };
  const Heading = label === undefined ? 'h3' : 'h2';
  const content = (
    <>
      <Heading className="fold"><button aria-expanded={open} onClick={toggle}><span>{t(title)}</span></button></Heading>
      <div hidden={!open}>{children}</div>
    </>
  );
  return label === undefined ? <div>{content}</div> : <section className="panel" aria-label={label}>{content}</section>;
}
