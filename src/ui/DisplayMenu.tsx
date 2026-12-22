import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import type { Design, SymbolStyle } from '../core/types';
import type { View } from './drawChart';

const VIEWS: [View, string][] = [['grid', '格子'], ['symbol', '符號'], ['actual', '成品預覽']];
const YARNS = [['hide', '隱藏'], ['edges', '只留邊界'], ['pale', '淡化']] as const;
const OUTLINES = [['off', '關'], ['similar', '相近顏色'], ['picked', '選的部分']] as const;

interface Props {
  view: View;
  onView(view: View): void;
  /** How yarn colours look in the symbol view. */
  yarns: SymbolStyle['yarns'];
  onYarns(yarns: SymbolStyle['yarns']): void;
  outline: Design['outline'];
  onOutline(outline: Design['outline']): void;
  /** Further switches that depend on the chart. */
  children: ReactNode;
}

/** How the chart is shown. Nothing in here changes the knitting. */
export function DisplayMenu({ view, onView, yarns, onYarns, outline, onOutline, children }: Props) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  // Under the button, but pushed left when it would stick out of the toolbar.
  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const button = root.current!.getBoundingClientRect();
      const toolbar = root.current!.parentElement!.getBoundingClientRect();
      const { style, offsetWidth } = panel.current!;
      style.left = `${Math.max(toolbar.left, Math.min(button.left, toolbar.right - offsetWidth)) - button.left}px`;
    };
    place();
    addEventListener('resize', place);
    return () => removeEventListener('resize', place);
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const press = (e: PointerEvent) => { if (!root.current!.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); setOpen(false); } };
    addEventListener('pointerdown', press);
    // Before the page hears it, which would also let go of the selection
    addEventListener('keydown', key, true);
    return () => {
      removeEventListener('pointerdown', press);
      removeEventListener('keydown', key, true);
    };
  }, [open]);

  return (
    <div className="menu" ref={root}>
      <button aria-expanded={open} onClick={() => setOpen(!open)}>顯示：{VIEWS.find(([id]) => id === view)![1]} {open ? '▲' : '▼'}</button>
      {open && (
        <div className="panel menu-panel" ref={panel} role="group" aria-label="顯示設定">
          <div className="segmented" role="group" aria-label="顯示方式">
            {VIEWS.map(([id, label]) => <button key={id} aria-pressed={view === id} onClick={() => onView(id)}>{label}</button>)}
          </div>
          {view === 'symbol' && (
            <>
              <span id="yarns-label">線色</span>
              <div className="segmented" role="group" aria-labelledby="yarns-label">
                {YARNS.map(([id, label]) => <button key={id} aria-pressed={yarns === id} onClick={() => onYarns(id)}>{label}</button>)}
              </div>
            </>
          )}
          {children}
          <span id="outline-label">描邊</span>
          <div className="segmented" role="group" aria-labelledby="outline-label">
            {OUTLINES.map(([id, label]) => <button key={id} aria-pressed={outline === id} onClick={() => onOutline(id)}>{label}</button>)}
          </div>
        </div>
      )}
    </div>
  );
}
