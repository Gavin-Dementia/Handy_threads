import { useCallback, useEffect, useRef, useState } from 'react';
import type { Project } from '../core/types';
import { ConflictError, type ProjectStore } from '../platform/types';

export type SaveStatus = 'saved' | 'saving' | 'failed' | 'conflict';
const DELAY_MS = 500;

export function useAutosave(project: Project, store: ProjectStore): { status: SaveStatus } {
  const [status, setStatus] = useState<SaveStatus>('saved');
  const opened = useRef(project);
  const unsaved = useRef<Project | null>(null);
  /** Versions this tab opened or wrote; anything else in storage came from another tab. */
  const versions = useRef(new Set([project.updatedAt]));
  const attempts = useRef(0);
  const conflicted = useRef(false);
  const lastProgress = useRef(project.progress);
  const lastDesign = useRef(project.design);

  const flush = useCallback(() => {
    const next = unsaved.current;
    if (!next || conflicted.current) return;
    unsaved.current = null;
    const updatedAt = new Date().toISOString();
    versions.current.add(updatedAt);
    const attempt = ++attempts.current;
    store.save({ ...next, updatedAt }, versions.current).then(
      () => { if (!unsaved.current && attempt === attempts.current) setStatus('saved'); },
      (error) => {
        if (error instanceof ConflictError) {
          conflicted.current = true;
          setStatus('conflict');
        } else if (attempt === attempts.current) {
          unsaved.current ??= next; // try again with the next change or when leaving
          setStatus('failed');
        }
      },
    );
  }, [store]);

  useEffect(() => {
    const rowOnly = project.design === lastDesign.current && project.progress !== lastProgress.current;
    lastDesign.current = project.design;
    lastProgress.current = project.progress;
    if (project === opened.current || conflicted.current) return;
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
