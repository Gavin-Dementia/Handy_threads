import { symbolFor, type SymbolSet } from '../core/symbolSets';
import { blankStitch, traitsOf } from '../core/craft';
import { stitchById, type Stitch, type StitchGroup } from '../core/stitches';
import type { Design } from '../core/types';
import { Section } from './Section';

const GROUPS: [StitchGroup, string][] = [['basic', '基本'], ['decrease', '減針'], ['increase', '加針'], ['cable', '麻花']];
const SETS: [SymbolSet, string][] = [['us', '美式'], ['ru', '俄式'], ['jp', '日式']];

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

const SYMBOL_CREDIT: Record<SymbolSet, string> = {
  us: '符號來源：Craft Yarn Council，www.YarnStandards.com',
  jp: '日式符號依 JIS L 0201 的畫法繪製；沿用美式的符號來源：Craft Yarn Council，www.YarnStandards.com',
  ru: '俄式符號依俄文織圖慣例繪製；沿用美式的符號來源：Craft Yarn Council，www.YarnStandards.com',
};

export const blankName = (design: Pick<Design, 'craft' | 'blank'>) => stitchById(blankStitch(design))!.name;
export const creditOf = (design: Pick<Design, 'craft' | 'symbolSet'>) => traitsOf(design).credit ?? SYMBOL_CREDIT[design.symbolSet];

interface Props {
  design: Pick<Design, 'craft' | 'blank' | 'symbolSet'>;
  selected: string | null;
  onSet(set: SymbolSet): void;
  onPick(id: string): void;
  onClear(): void;
}

export function StitchPicker({ design, selected, onSet, onPick, onClear }: Props) {
  const set = design.symbolSet;
  const { stitches, blanks, credit } = traitsOf(design);
  return (
    <Section id="stitches" label="針法符號表" title="針法符號">
      <p className="hint">選一個符號，再到織圖上點或拖。空白格{blanks.length > 1 ? '目前' : ''}代表{blankName(design)}{blanks.length > 1 && '，可在下面的「對照和空白格」更改'}。</p>
      <div className="toolbar">
        <SymbolSetSwitch set={set} onSet={onSet} />
        <button aria-pressed={selected === null} onClick={onClear}>清除符號</button>
      </div>
      {set === 'ru' && !credit && (
        <p className="hint">俄式沒有統一標準，不同雜誌會有出入，請以那張圖附的說明為準。</p>
      )}
      {GROUPS.filter(([group]) => stitches.some((s) => s.group === group)).map(([group, title]) => (
        <Section key={group} id={`stitches-${group}`} title={title}>
          <div className={`stitch-list ${group}`}>
            {stitches.filter((s) => s.group === group).map((s) => {
              const symbol = symbolFor(s, set);
              const abbr = symbol.borrowedFrom ? `${symbol.abbr}，沿用${symbol.borrowedFrom === 'us' ? '美式' : '俄式'}` : symbol.abbr;
              return (
                <button key={s.id} title={s.hint} aria-label={`${s.name}（${abbr}）`} aria-pressed={selected === s.id} onClick={() => onPick(s.id)}>
                  <StitchIcon stitch={s} set={set} />
                  <span>{s.name}<small>{abbr}</small></span>
                </button>
              );
            })}
          </div>
        </Section>
      ))}
      <p className="hint">{creditOf(design)}。{!credit && '美式圖形取自 cyc-svgs（MIT）。'}</p>
    </Section>
  );
}
