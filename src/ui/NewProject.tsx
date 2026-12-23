import { useMemo, useState } from 'react';
import { CRAFTS } from '../core/craft';
import type { Craft, Project } from '../core/types';
import { BlankForm } from './BlankForm';
import { FIRST_SIZE, newBlankProject, newProject, type Fabric } from './image';
import { ImageImport } from './ImageImport';

/** Choosing between a picture and an empty chart. */
export function NewProject({ onSave, onCancel }: { onSave(project: Project): Promise<void>; onCancel(): void }) {
  const [blank, setBlank] = useState(false);
  const [fabric, setFabric] = useState<Fabric>(FIRST_SIZE);
  const [craft, setCraft] = useState<Craft>('knit');
  const nothingYet = useMemo(() => ({ yarns: [], backgroundIndex: 0, gauge: CRAFTS[craft].firstGauge }), [craft]);
  const [visited, setVisited] = useState(false);
  return (
    <main className={`list-page${blank ? '' : ' wide'}`}>
      <div className="labelled">
        <span id="craft-label">織法</span>
        <div className="segmented" role="group" aria-labelledby="craft-label">
          {(Object.keys(CRAFTS) as Craft[]).map((id) => <button key={id} aria-pressed={craft === id} onClick={() => setCraft(id)}>{CRAFTS[id].name}</button>)}
        </div>
        {craft === 'crochet' && <span className="hint">一排排來回鉤，一格是一個短針。</span>}
      </div>
      <div className="segmented" role="group" aria-label="開始方式">
        <button aria-pressed={!blank} onClick={() => setBlank(false)}>從圖片開始</button>
        <button aria-pressed={blank} onClick={() => { setBlank(true); setVisited(true); }}>空白織圖</button>
      </div>
      {/* Both stay mounted, so switching keeps what was filled in. */}
      <div hidden={blank}>
        <ImageImport
          title="新作品" nameLabel="作品名稱" size={{ name: FIRST_SIZE.name, ...fabric }} onSize={setFabric} severalSizes design={nothingYet}
          onCancel={onCancel}
          onDone={(url, image, { given, fileName }, choice) => onSave(newProject(given || '未命名作品', fileName || '圖案', url, image, choice, fabric, craft))}
        />
      </div>
      {visited && (
        <div hidden={!blank}>
          <BlankForm firstGauge={CRAFTS[craft].firstGauge} onCancel={onCancel} onDone={(name, cols, rows, gauge) => onSave(newBlankProject(name, cols, rows, gauge, craft))} />
        </div>
      )}
    </main>
  );
}
