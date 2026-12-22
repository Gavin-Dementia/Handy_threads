import { RUSSIAN_STITCHES, symbolFor } from '../core/russian';
import { STITCHES, type Stitch } from '../core/stitches';
import type { Design } from '../core/types';
import { StitchIcon, SymbolSetSwitch } from './StitchPicker';

const LINKS = [
  ['https://www.craftyarncouncil.com/standards/knit-chart-symbols', '美式：Craft Yarn Council 官方符號表（英文）'],
  ['https://yarn21.ru/articles/osvaivaem-osnovnye-znaki-v-skhemakh-dlya-vyazaniya/', '俄式：yarn21 基本符號說明（俄文）'],
  ['https://tamica.ru/scheme/', '俄式：Tamica 織圖編輯器，建立格子後會顯示符號（俄文）'],
];
const ONLY_RUSSIAN = new Set(RUSSIAN_STITCHES.map((s) => s.id));

function Comparison({ stitches, onPick }: { stitches: Stitch[]; onPick(id: string): void }) {
  return (
    <table className="symbol-table">
      <thead><tr><th scope="col">針法</th><th scope="col">美式</th><th scope="col">俄式</th></tr></thead>
      <tbody>
        {stitches.map((s) => (
          <tr key={s.id}>
            <th scope="row"><button aria-label={`選用 ${s.name}`} title={s.hint} onClick={() => onPick(s.id)}>{s.name}</button></th>
            <td>{ONLY_RUSSIAN.has(s.id) ? '—' : <><StitchIcon stitch={s} set="us" /><small>{s.abbr}</small></>}</td>
            <td>{symbolFor(s, 'ru').borrowed ? '—' : <><StitchIcon stitch={s} set="ru" /><small>{symbolFor(s, 'ru').abbr}</small></>}</td>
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
  return (
    <section className="panel" aria-label="符號對照">
      <h2>針法符號</h2>
      <SymbolSetSwitch set={design.symbolSet} onSet={(symbolSet) => onChange({ ...design, symbolSet })} />
      {used.length > 0
        ? <Comparison stitches={used} onPick={onPick} />
        : <p className="hint">這張圖還沒有針法符號。打開對照表，按針法名稱就能選來畫。</p>}
      <details>
        <summary>完整對照表</summary>
        <Comparison stitches={STITCHES} onPick={onPick} />
      </details>
      <h3>參考連結</h3>
      <ul className="links">
        {LINKS.map(([href, label]) => <li key={href}><a href={href} target="_blank" rel="noreferrer">{label}</a></li>)}
      </ul>
    </section>
  );
}
