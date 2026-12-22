import { useState } from 'react';
import type { Project } from '../core/types';
import { BlankForm } from './BlankForm';
import { newBlankProject, newProject } from './image';
import { ImageImport } from './ImageImport';

/** Choosing between a picture and an empty chart. */
export function NewProject({ onSave, onCancel }: { onSave(project: Project): Promise<void>; onCancel(): void }) {
  const [blank, setBlank] = useState(false);
  return (
    <main className="list-page">
      <div className="segmented" role="group" aria-label="開始方式">
        <button aria-pressed={!blank} onClick={() => setBlank(false)}>從圖片開始</button>
        <button aria-pressed={blank} onClick={() => setBlank(true)}>空白織圖</button>
      </div>
      {blank ? (
        <BlankForm onCancel={onCancel} onDone={(name, cols, rows, gauge) => onSave(newBlankProject(name, cols, rows, gauge))} />
      ) : (
        <ImageImport askName onCancel={onCancel} onDone={(url, image, name) => onSave(newProject(name, url, image))} />
      )}
    </main>
  );
}
