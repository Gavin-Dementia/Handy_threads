import type { Project } from '../core/types';
import type { ProjectStore, ProjectSummary } from './types';

// Summaries live apart from projects so that listing never loads pictures.
const PROJECTS = 'projects';
const SUMMARIES = 'summaries';

export function createIndexedDbStore(dbName = 'handy-threads'): ProjectStore {
  let opening: Promise<IDBDatabase> | null = null;

  const open = () =>
    (opening ??= new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(dbName, 1);
      request.onupgradeneeded = () => {
        request.result.createObjectStore(PROJECTS, { keyPath: 'id' });
        request.result.createObjectStore(SUMMARIES, { keyPath: 'id' });
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    }).catch((error) => {
      opening = null;
      throw error;
    }));

  async function run<T>(mode: IDBTransactionMode, work: (tx: IDBTransaction) => IDBRequest<T> | void) {
    const db = await open();
    return new Promise<T | undefined>((resolve, reject) => {
      const tx = db.transaction([PROJECTS, SUMMARIES], mode);
      tx.onabort = () => reject(tx.error ?? new Error('Storage transaction aborted'));
      tx.onerror = () => reject(tx.error);
      try {
        const request = work(tx);
        tx.oncomplete = () => resolve(request?.result);
      } catch (error) {
        reject(error);
        tx.abort();
      }
    });
  }

  return {
    async list() {
      const all = await run<ProjectSummary[]>('readonly', (tx) => tx.objectStore(SUMMARIES).getAll());
      return all!.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    },
    async load(id) {
      return (await run<Project>('readonly', (tx) => tx.objectStore(PROJECTS).get(id))) ?? null;
    },
    async save(project) {
      const { id, name, updatedAt } = project;
      await run('readwrite', (tx) => {
        tx.objectStore(PROJECTS).put(project);
        tx.objectStore(SUMMARIES).put({ id, name, updatedAt });
      });
    },
    async remove(id) {
      await run('readwrite', (tx) => {
        tx.objectStore(PROJECTS).delete(id);
        tx.objectStore(SUMMARIES).delete(id);
      });
    },
  };
}
