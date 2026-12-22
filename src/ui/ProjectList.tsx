import { useCallback, useEffect, useState } from 'react';
import type { StoredProject } from '../core/oldProject';
import { parseProject } from '../core/projectFile';
import { newId } from '../platform/id';
import type { ProjectStore, ProjectSummary } from '../platform/types';
import { downloadProject } from './download';

interface Props {
  store: ProjectStore;
  onOpen(id: string): void;
  /** Missing on phones, which only open projects. */
  onNew?(): void;
}

const REASONS = {
  'not-json': '這不是作品檔',
  'unsupported-version': '這個作品檔來自較新的版本，請先更新工具',
  invalid: '作品檔內容不完整或已損壞',
};

export function ProjectList({ store, onOpen, onNew }: Props) {
  const [projects, setProjects] = useState<ProjectSummary[] | null>(null);
  const [error, setError] = useState('');
  const [deleting, setDeleting] = useState<ProjectSummary | null>(null);
  const [duplicate, setDuplicate] = useState<StoredProject | null>(null);

  /** Runs a storage action, then refreshes the list; failures are always shown. */
  const run = useCallback(
    async (action: () => Promise<void>) => {
      try {
        await action();
        setProjects(await store.list());
      } catch {
        setError('無法存取瀏覽器的儲存空間。請確認不是無痕模式，且裝置還有空間');
      }
    },
    [store],
  );
  useEffect(() => void run(async () => {}), [run]);

  async function importFile(file: File | undefined) {
    if (!file) return;
    setError('');
    const result = parseProject(await file.text());
    if (!result.ok) return setError(REASONS[result.reason]);
    await run(async () => {
      if (await store.load(result.project.id)) setDuplicate(result.project);
      else await store.save(result.project);
    });
  }

  const resolveDuplicate = (project: StoredProject) => {
    setDuplicate(null);
    void run(() => store.save(project));
  };

  return (
    <main className="list-page">
      <header className="top"><h1>織圖工具</h1></header>
      <div className="actions">
        {onNew && <button className="primary" onClick={onNew}>新作品</button>}
        <label className="file">
          匯入作品檔
          <input
            type="file"
            accept=".json,application/json"
            onChange={(e) => {
              void importFile(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
        </label>
      </div>
      {error && <p role="alert" className="error">{error}</p>}
      {duplicate && (
        <section className="panel ask">
          <p>這台裝置已經有同一件作品。要用檔案裡的「{duplicate.name}」覆蓋，還是另存一份？</p>
          <div className="actions">
            <button onClick={() => resolveDuplicate({ ...duplicate, updatedAt: new Date().toISOString() })}>覆蓋</button>
            <button onClick={() => resolveDuplicate({ ...duplicate, id: newId(), name: `${duplicate.name}（副本）` })}>另存</button>
            <button onClick={() => setDuplicate(null)}>取消</button>
          </div>
        </section>
      )}
      {deleting && (
        <section className="panel ask">
          <p>要刪除「{deleting.name}」嗎？刪除後無法復原。</p>
          <div className="actions">
            <button
              className="danger"
              onClick={() => {
                setDeleting(null);
                void run(() => store.remove(deleting.id));
              }}
            >
              確定刪除
            </button>
            <button onClick={() => setDeleting(null)}>取消</button>
          </div>
        </section>
      )}
      {projects?.length === 0 && <p>{onNew ? '還沒有作品。按「新作品」，從圖片或空白織圖開始。' : '還沒有作品。在電腦按「匯出作品檔」，把檔案傳到手機，再按「匯入作品檔」。'}</p>}
      <ul className="projects">
        {projects?.map((p) => (
          <li key={p.id}>
            <button className="open" aria-label={`開啟 ${p.name}`} onClick={() => onOpen(p.id)}>
              <strong>{p.name}</strong>
              <small>{new Date(p.updatedAt).toLocaleString('zh-TW')}</small>
            </button>
            <button
              aria-label={`匯出 ${p.name}`}
              onClick={() => void run(async () => {
                const project = await store.load(p.id);
                if (project) downloadProject(project);
              })}
            >
              匯出
            </button>
            <button aria-label={`刪除 ${p.name}`} onClick={() => setDeleting(p)}>刪除</button>
          </li>
        ))}
      </ul>
      <p className="hint">作品只存在這個瀏覽器裡，清除瀏覽資料時會一起消失，請定期匯出備份。</p>
    </main>
  );
}
