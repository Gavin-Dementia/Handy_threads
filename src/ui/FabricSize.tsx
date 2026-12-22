import { MAX_COLS, MAX_ROWS } from '../core/gauge';
import { resizeBlank } from '../core/resize';
import type { Design, Size } from '../core/types';
import { countError } from './BlankForm';
import { NumberField } from './NumberField';
import { ChartSizeField } from './SettingsPanel';

interface Props { design: Design; size: Size; cols: number; rows: number; onChange(design: Design): void }

/** Width and height of the size being looked at: in stitches for charts begun without a picture, otherwise in centimetres. */
export function FabricSize({ design, size, cols, rows, onChange }: Props) {
  const withSize = (patch: Partial<Size>): Design => ({ ...design, sizes: design.sizes.map((s) => (s.id === size.id ? { ...s, ...patch } : s)) });
  return (
    <div className="toolbar fabric-size" role="group" aria-label="織片大小">
      {design.source === 'blank' ? (
        <>
          <NumberField label="織片寬" suffix="針" value={cols} validate={countError(MAX_COLS)} onCommit={(v) => onChange(resizeBlank(design, size.id, v, rows))} />
          <NumberField label="織片高" suffix="行" value={rows} validate={countError(MAX_ROWS)} onCommit={(v) => onChange(resizeBlank(design, size.id, cols, v))} />
        </>
      ) : (
        <>
          <ChartSizeField label="織片寬" suffix="cm" value={size.widthCm} change={(widthCm) => withSize({ widthCm })} onChange={onChange} />
          <ChartSizeField label="織片高" suffix="cm" value={size.heightCm} change={(heightCm) => withSize({ heightCm })} onChange={onChange} />
        </>
      )}
      <span>織片 {cols} 針 × {rows} 行</span>
    </div>
  );
}
