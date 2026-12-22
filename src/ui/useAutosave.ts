import { useCallback, useEffect, useRef, useState } from 'react';
import type { Project } from '../core/types';
import type { ProjectStore } from '../platform/types';

export type SaveStatus = 'saved' | 'saving' | 'failed';
const DELAY_MS = 500;

export function useAutosave(project: Project, store: ProjectStore): { status: SaveStatus } {
  const [status, setStatus] = useState<SaveStatus>('saved');
  const opened = useRef(project);
  const unsaved = useRef<Project | null>(null);
  const lastProgress = useRef(project.progress);
  const lastDesign = useRef(project.design);

  const flush = useCallback(() => {
    const next = unsaved.current;
    if (!next) return;
    unsaved.current = null;
    store.save({ ...next, updatedAt: new Date().toISOString() }).then(
      () => { if (!unsaved.current) setStatus('saved'); },
      () => {
        unsaved.current ??= next; // try again with the next change or when leaving
        setStatus('failed');
      },
    );
  }, [store]);

  useEffect(() => {
    const rowOnly = project.design === lastDesign.current && project.progress !== lastProgress.current;
    lastDesign.current = project.design;
    lastProgress.current = project.progress;
    if (project === opened.current) return;
    unsaved.current = project;
    setStatus('saving');
    // Losing count of rows is worse than an extra write, so rows do not wait.
    if (rowOnly) return flush();
    const timer = setTimeout(flush, DELAY_MS);
    return () => clearTimeout(timer);
  }, [project, flush]);

  // Phones may close a hidden page without warning.
  useEffect(() => {
    const onHide = () => { if (document.visibilityState === 'hidden') flush(); };
    document.addEventListener('visibilitychange', onHide);
    addEventListener('pagehide', flush);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      removeEventListener('pagehide', flush);
      flush();
    };
  }, [flush]);

  return { status };
}
