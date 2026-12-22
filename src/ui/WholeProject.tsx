import type { ReactNode } from 'react';
import type { Design } from '../core/types';
import type { Platform } from '../platform/types';
import { TextField } from './fields';
import { t } from './language';
import { Menu } from './Menu';
import { OtherProjects } from './OtherProjects';
import { SettingsPanel } from './SettingsPanel';

interface Props {
  id: string;
  name: string;
  design: Design;
  platform: Platform;
  /** Set while a question is waiting for an answer. */
  closed: boolean;
  onRename(name: string): void;
  onChange(design: Design): void;
  /** Exporting, printing and going back to an older version. */
  children: ReactNode;
}

/** What belongs to the project rather than to one mode; always in the same place. */
export function WholeProject({ id, name, design, platform, closed, onRename, onChange, children }: Props) {
  return (
    <Menu button={t('整件作品')} label={t('整件作品設定')} closed={closed} className="whole">
      <div className="actions">{children}</div>
      <section className="panel"><TextField label="作品名稱" value={name} onCommit={onRename} /></section>
      <SettingsPanel design={design} onChange={onChange} />
      <OtherProjects platform={platform} currentId={id} />
    </Menu>
  );
}
