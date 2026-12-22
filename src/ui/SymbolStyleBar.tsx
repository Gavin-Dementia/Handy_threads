import { contrast, mix } from '../core/contrast';
import type { Design, Rgb, SymbolStyle } from '../core/types';
import { PALE } from './drawChart';
import { ColorField } from './fields';
import { Section } from './Section';

const WHITE: Rgb = [255, 255, 255];
export const defaultStyle = (yarns: SymbolStyle['yarns']): SymbolStyle => ({ yarns, paper: WHITE, ink: null, glow: [255, 221, 87] });

/** Colours of the symbol view: paper, symbols and highlighted parts. */
export function SymbolStyleBar({ design, onChange }: { design: Design; onChange(design: Design): void }) {
  const style = design.symbolStyle;
  const { yarns, paper, ink, glow } = style;
  const set = (change: Partial<SymbolStyle>) => onChange({ ...design, symbolStyle: { ...style, ...change } });
  const papers = yarns !== 'pale' ? [paper] : design.yarns.map((y) => mix(y.color, WHITE, PALE));
  const faint = ink !== null && papers.some((p) => contrast(ink, p) < 3);
  return (
    <Section id="symbol-colours" label="符號畫面的顏色" title="符號畫面的顏色">
      <div className="toolbar">
        {yarns !== 'pale' && (
          <div className="labelled">
            <span>底色</span>
            <button aria-pressed={paper.join() === WHITE.join()} onClick={() => set({ paper: WHITE })}>白底</button>
            <ColorField label="自選底色" value={paper} onCommit={(c) => set({ paper: c })} />
          </div>
        )}
        <div className="labelled">
          <span>符號</span>
          <button aria-pressed={ink === null} onClick={() => set({ ink: null })}>自動</button>
          <ColorField label="符號顏色" value={ink ?? [0, 0, 0]} onCommit={(c) => set({ ink: c })} />
        </div>
        <div className="labelled">
          <span>高亮</span>
          <ColorField label="高亮顏色" value={glow} onCommit={(c) => set({ glow: c })} />
        </div>
      </div>
      {faint && <p className="warning">符號顏色和底色太接近，有些符號會看不清楚。</p>}
    </Section>
  );
}
