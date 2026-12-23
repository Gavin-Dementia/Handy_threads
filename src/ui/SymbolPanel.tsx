import { SYMBOL_SETS, symbolFor } from '../core/symbolSets';
import { traitsOf } from '../core/craft';
import { stitchById, type Stitch } from '../core/stitches';
import type { Design } from '../core/types';
import { Section } from './Section';
import { blankName, StitchIcon } from './StitchPicker';

const LINKS = [
  ['https://www.craftyarncouncil.com/standards/knit-chart-symbols', '美式：Craft Yarn Council 官方符號表（英文）'],
  ['https://yarn21.ru/articles/osvaivaem-osnovnye-znaki-v-skhemakh-dlya-vyazaniya/', '俄式：yarn21 基本符號說明（俄文）'],
  ['https://tamica.ru/scheme/', '俄式：Tamica 織圖編輯器，建立格子後會顯示符號（俄文）'],
];

function Comparison({ stitches, onPick }: { stitches: Stitch[]; onPick(id: string): void }) {
  return (
    <table className="symbol-table">
      <thead><tr><th scope="col">針法</th><th scope="col">美式</th><th scope="col">俄式</th><th scope="col">日式</th></tr></thead>
      <tbody>
        {stitches.map((s) => (
          <tr key={s.id}>
            <th scope="row"><button aria-label={`選用 ${s.name}`} title={s.hint} onClick={() => onPick(s.id)}>{s.name}</button></th>
            {SYMBOL_SETS.map((set) => {
              const symbol = symbolFor(s, set);
              return <td key={set}>{symbol.borrowedFrom ? '—' : <><StitchIcon stitch={s} set={set} /><small>{symbol.abbr}</small></>}</td>;
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

interface Props {
  design: Design;
  /** Stitches on the chart being shown. */
  used: Stitch[];
  onChange(design: Design): void;
  onPick(id: string): void;
}

export function SymbolPanel({ design, used, onChange, onPick }: Props) {
  const { stitches, blanks, credit } = traitsOf(design);
  return (
    <Section id="symbols" label="符號對照" title="對照和空白格">
      {blanks.length > 1 ? (
        <div className="labelled">
          <span id="blank-label">空白格代表</span>
          <div className="segmented" role="group" aria-labelledby="blank-label">
            {(['knit', 'purl'] as const).map((id) => (
              <button key={id} aria-pressed={design.blank === id} onClick={() => onChange({ ...design, blank: id })}>{stitchById(id)!.name}</button>
            ))}
          </div>
        </div>
      ) : <p>空白格代表{blankName(design)}</p>}
      {used.length > 0
        ? <Comparison stitches={used} onPick={onPick} />
        : <p className="hint">這張圖還沒有針法符號。打開對照表，按針法名稱就能選來畫。</p>}
      <details>
        <summary>完整對照表</summary>
        <Comparison stitches={stitches} onPick={onPick} />
      </details>
      {!credit && <Section id="links" title="參考連結">
        <ul className="links">
          {LINKS.map(([href, label]) => <li key={href}><a href={href} target="_blank" rel="noreferrer">{label}</a></li>)}
        </ul>
      </Section>}
    </Section>
  );
}
