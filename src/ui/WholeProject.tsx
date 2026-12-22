import type { ReactNode } from 'react';
import type { Design } from '../core/types';
import type { Platform } from '../platform/types';
import { TextField } from './fields';
import { OtherProjects } from './OtherProjects';
import { SettingsPanel } from './SettingsPanel';

interface Props {
  id: string;
  name: string;
  design: Design;
  /** Size of the chart being shown, for the folded state. */
  cols: number;
  rows: number;
  platform: Platform;
  onRename(name: string): void;
  onChange(design: Design): void;
  /** Exporting, printing and going back to an older version. */
  children: ReactNode;
}

/** What belongs to the project rather than to one mode; always in the same place. */
export function WholeProject({ id, name, design, cols, rows, platform, onRename, onChange, children }: Props) {
  return (
    <details className="whole">
      <summary>整件作品　<span>{cols} 針 × {rows} 行</span></summary>
      <div className="actions">{children}</div>
      <section className="panel"><TextField label="作品名稱" value={name} onCommit={onRename} /></section>
      <SettingsPanel design={design} onChange={onChange} />
      <OtherProjects platform={platform} currentId={id} />
    </details>
  );
}
