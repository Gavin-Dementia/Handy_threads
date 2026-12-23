import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { craftOf } from '../core/craft';
import { gridSize } from '../core/gauge';
import type { Chart } from '../core/chart';
import { symbolFor } from '../core/symbolSets';
import { stitchById } from '../core/stitches';
import type { Project, Size } from '../core/types';
import { estimateYarn } from '../core/yarn';
import { chartToPng } from './exportChart';
import { toHex } from './fields';
import { blankName, creditOf, StitchIcon } from './StitchPicker';

interface Props {
  project: Project;
  size: Size;
  chart: Chart;
  view: 'grid' | 'symbol';
  onDone(failed: boolean): void;
}

/** Only visible on paper. Opens the print dialog as soon as the chart is ready. */
export function PrintView({ project, size, chart, view, onDone }: Props) {
  const { grid } = chart;
  const used = [...new Set(chart.stitches.map((s) => s.id))].map((id) => stitchById(id)!);
  const { design } = project;
  const [url, setUrl] = useState('');

  useEffect(() => {
    let made = '';
    let current = true;
    chartToPng(chart, design, true, view).then(
      (blob) => {
        if (!current) return;
        made = URL.createObjectURL(blob);
        setUrl(made);
      },
      () => current && onDone(true),
    );
    const finished = () => onDone(false);
    addEventListener('afterprint', finished);
    return () => {
      current = false;
      removeEventListener('afterprint', finished);
      URL.revokeObjectURL(made);
    };
    // Prints what was on screen when the button was pressed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const { actualWidthCm, actualHeightCm } = gridSize(size, design.gauge);
  const cm = (v: number) => Math.round(v * 10) / 10;
  return createPortal(
    <div className="print-view" data-testid="print-view">
      <h1>{project.name}（尺寸 {size.name}）</h1>
      <p>
        {grid.cols} 針 × {grid.rows} 行，{cm(actualWidthCm)} × {cm(actualHeightCm)} cm。
        密度 10 cm：{design.gauge.stitchesPer10cm} 針 × {design.gauge.rowsPer10cm} 行。
        {craftOf(design) === 'crochet' && '鉤針，'}{design.construction === 'flat' ? '來回織（片織）：第 1 行由右往左，之後逐行換方向。' : '圈織：每行都由右往左。'}
      </p>
      <ul>
        {estimateYarn(grid, design).map((e) => {
          const yarn = design.yarns[e.yarnIndex];
          return (
            <li key={yarn.id}>
              <i style={{ background: toHex(yarn.color) }} /> {yarn.symbol} <span>{yarn.name}</span>
              ：{e.stitches} 針，約 {Math.ceil(e.lengthM)} m{e.rough && '（粗估）'}
            </li>
          );
        })}
      </ul>
      {used.length > 0 && (
        <>
          <ul>
            {used.map((s) => <li key={s.id}><StitchIcon stitch={s} set={design.symbolSet} /> {s.name}（{symbolFor(s, design.symbolSet).abbr}）：{s.hint}</li>)}
          </ul>
          <p>空白格＝{blankName(design)}</p>
          <p>{creditOf(design)}</p>
        </>
      )}
      {url && <img src={url} alt="織圖" onLoad={() => window.print()} />}
    </div>,
    document.body,
  );
}
