import { symbolFor, type SymbolSet } from '../core/russian';
import { STITCHES, type Stitch, type StitchGroup } from '../core/stitches';

const GROUPS: [StitchGroup, string][] = [['basic', '基本'], ['decrease', '減針'], ['increase', '加針'], ['cable', '麻花']];
const SETS: [SymbolSet, string][] = [['us', '美式'], ['ru', '俄式']];

export function StitchIcon({ stitch, set }: { stitch: Stitch; set: SymbolSet }) {
  return (
    <svg className="stitch-icon" viewBox={`0 0 ${stitch.width * 100} 100`} style={{ aspectRatio: stitch.width }} aria-hidden="true">
      {symbolFor(stitch, set).paths.map((p, i) => (
        <path key={i} d={p.d} fill={p.fill ? 'currentColor' : 'none'} stroke={p.stroke ? 'currentColor' : 'none'} strokeWidth={7} />
      ))}
    </svg>
  );
}

export function SymbolSetSwitch({ set, onSet }: { set: SymbolSet; onSet(set: SymbolSet): void }) {
  return (
    <div className="segmented" role="group" aria-label="符號系統">
      {SETS.map(([id, label]) => <button key={id} aria-pressed={set === id} onClick={() => onSet(id)}>{label}</button>)}
    </div>
  );
}

export const SYMBOL_CREDIT: Record<SymbolSet, string> = {
  us: '符號來源：Craft Yarn Council，www.YarnStandards.com',
  ru: '俄式符號依俄文織圖慣例繪製；沿用美式的符號來源：Craft Yarn Council，www.YarnStandards.com',
};

interface Props {
  set: SymbolSet;
  selected: string | null;
  onSet(set: SymbolSet): void;
  onPick(id: string): void;
  onClear(): void;
}

export function StitchPicker({ set, selected, onSet, onPick, onClear }: Props) {
  return (
    <section className="panel" aria-label="針法符號表">
      <p className="hint">選一個符號，再到織圖上點或拖。沒有符號的格子就是一般的平針。</p>
      <div className="toolbar">
        <SymbolSetSwitch set={set} onSet={onSet} />
        <button aria-pressed={selected === null} onClick={onClear}>清除符號</button>
      </div>
      {set === 'ru' && (
        <p className="hint">俄式沒有統一標準，不同雜誌會有出入，請以那張圖附的說明為準。下針在俄文織圖常寫成直線「|」，這裡留空白。</p>
      )}
      {GROUPS.map(([group, title]) => (
        <div key={group}>
          <h3>{title}</h3>
          <div className={`stitch-list ${group}`}>
            {STITCHES.filter((s) => s.group === group).map((s) => {
              const symbol = symbolFor(s, set);
              const abbr = symbol.borrowed ? `${symbol.abbr}，沿用美式` : symbol.abbr;
              return (
                <button key={s.id} title={s.hint} aria-label={`${s.name}（${abbr}）`} aria-pressed={selected === s.id} onClick={() => onPick(s.id)}>
                  <StitchIcon stitch={s} set={set} />
                  <span>{s.name}<small>{abbr}</small></span>
                </button>
              );
            })}
          </div>
        </div>
      ))}
      <p className="hint">{SYMBOL_CREDIT[set]}。美式圖形取自 cyc-svgs（MIT）。</p>
    </section>
  );
}
