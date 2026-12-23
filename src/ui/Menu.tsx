import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';

interface Props {
  button: string;
  /** Name of what opens. */
  label: string;
  /** Set while a question is waiting for an answer, which must not be covered. */
  closed?: boolean;
  className?: string;
  children: ReactNode;
}

/** A button in a bar at the top that opens a panel under itself. */
export function Menu({ button, label, closed = false, className = '', children }: Props) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => { if (closed) setOpen(false); }, [closed]);
  // Under the button, but pushed left when it would stick out of the bar.
  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const at = root.current!.getBoundingClientRect();
      const bar = root.current!.parentElement!.closest('.toolbar, .top')!.getBoundingClientRect();
      const { style, offsetWidth } = panel.current!;
      style.left = `${Math.max(bar.left, Math.min(at.left, bar.right - offsetWidth)) - at.left}px`;
    };
    place();
    addEventListener('resize', place);
    return () => removeEventListener('resize', place);
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const press = (e: PointerEvent) => {
      if (root.current!.contains(e.target as Node)) return;
      // Fields take over what was typed when they are left, which they must be before they disappear.
      if (panel.current!.contains(document.activeElement)) (document.activeElement as HTMLElement).blur();
      // Tells the chart that this press only closes the menu. The other buttons still scroll it.
      if (e.button === 0 && (e.target as Element).closest('.chart-scroll')) e.preventDefault();
      setOpen(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      opener.current!.focus();
      setOpen(false);
    };
    addEventListener('pointerdown', press, true);
    // Before the page hears it, which would also let go of the selection
    addEventListener('keydown', key, true);
    return () => {
      removeEventListener('pointerdown', press, true);
      removeEventListener('keydown', key, true);
    };
  }, [open]);

  return (
    <div className={`menu ${className}`} ref={root}>
      <button ref={opener} aria-expanded={open} onClick={() => setOpen(!open)}>{button}</button>
      {open && <div className="panel menu-panel" ref={panel} role="group" aria-label={label}>{children}</div>}
    </div>
  );
}
