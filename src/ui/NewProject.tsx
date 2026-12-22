import { useState } from 'react';
import type { Project } from '../core/types';
import { BlankForm } from './BlankForm';
import { FIRST_GAUGE, FIRST_SIZE, newBlankProject, newProject, type Fabric } from './image';
import { ImageImport } from './ImageImport';

const NOTHING_YET = { yarns: [], backgroundIndex: 0, gauge: FIRST_GAUGE };

/** Choosing between a picture and an empty chart. */
export function NewProject({ onSave, onCancel }: { onSave(project: Project): Promise<void>; onCancel(): void }) {
  const [blank, setBlank] = useState(false);
  const [fabric, setFabric] = useState<Fabric>(FIRST_SIZE);
  const [visited, setVisited] = useState(false);
  return (
    <main className={`list-page${blank ? '' : ' wide'}`}>
      <div className="segmented" role="group" aria-label="開始方式">
        <button aria-pressed={!blank} onClick={() => setBlank(false)}>從圖片開始</button>
        <button aria-pressed={blank} onClick={() => { setBlank(true); setVisited(true); }}>空白織圖</button>
      </div>
      {/* Both stay mounted, so switching keeps what was filled in. */}
      <div hidden={blank}>
        <ImageImport
          title="新作品" nameLabel="作品名稱" size={{ name: FIRST_SIZE.name, ...fabric }} onSize={setFabric} severalSizes design={NOTHING_YET}
          onCancel={onCancel}
          onDone={(url, image, { given, fileName }, choice) => onSave(newProject(given || '未命名作品', fileName || '圖案', url, image, choice, fabric))}
        />
      </div>
      {visited && (
        <div hidden={!blank}>
          <BlankForm onCancel={onCancel} onDone={(name, cols, rows, gauge) => onSave(newBlankProject(name, cols, rows, gauge))} />
        </div>
      )}
    </main>
  );
}
