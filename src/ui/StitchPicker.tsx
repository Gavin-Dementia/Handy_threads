import { STITCHES, type Stitch, type StitchGroup } from '../core/stitches';

const GROUPS: [StitchGroup, string][] = [['basic', '基本'], ['decrease', '減針'], ['increase', '加針'], ['cable', '麻花']];

export function StitchIcon({ stitch }: { stitch: Stitch }) {
  return (
    <svg className="stitch-icon" viewBox={`0 0 ${stitch.width * 100} 100`} style={{ aspectRatio: stitch.width }} aria-hidden="true">
      {stitch.paths.map((p, i) => (
        <path key={i} d={p.d} fill={p.fill ? 'currentColor' : 'none'} stroke={p.stroke ? 'currentColor' : 'none'} strokeWidth={7} />
      ))}
    </svg>
  );
}

interface Props {
  selected: string | null;
  onPick(id: string): void;
  onClear(): void;
}

export function StitchPicker({ selected, onPick, onClear }: Props) {
  return (
    <section className="panel" aria-label="針法符號表">
      <p className="hint">選一個符號，再到織圖上點或拖。沒有符號的格子就是一般的平針。</p>
      <button aria-pressed={selected === null} onClick={onClear}>清除符號</button>
      {GROUPS.map(([group, title]) => (
        <div key={group}>
          <h3>{title}</h3>
          <div className={`stitch-list ${group}`}>
            {STITCHES.filter((s) => s.group === group).map((s) => (
              <button
                key={s.id} title={s.hint} aria-label={`${s.name}（${s.abbr}）`} aria-pressed={selected === s.id}
                onClick={() => onPick(s.id)}
              >
                <StitchIcon stitch={s} />
                <span>{s.name}<small>{s.abbr}</small></span>
              </button>
            ))}
          </div>
        </div>
      ))}
      <p className="hint">
        符號來源：Craft Yarn Council，<a href="https://www.yarnstandards.com" target="_blank" rel="noreferrer">www.YarnStandards.com</a>；圖形取自 cyc-svgs（MIT）。
      </p>
    </section>
  );
}
