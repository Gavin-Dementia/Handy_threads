import type { StoredProject } from '../core/oldProject';

export interface ProjectSummary {
  id: string;
  name: string;
  updatedAt: string;
}

export class ConflictError extends Error {}

export interface ProjectStore {
  list(): Promise<ProjectSummary[]>;
  load(id: string): Promise<StoredProject | null>;
  /**
   * With `knownVersions` (values of updatedAt), rejects with ConflictError unless the stored
   * copy is one of them, so a tab cannot overwrite or revive what another tab changed.
   */
  save(project: StoredProject, knownVersions?: ReadonlySet<string>): Promise<void>;
  remove(id: string): Promise<void>;
}

/** Replace the implementation in main.tsx to turn this into an offline build. */
export interface OfflineSupport {
  readonly available: boolean;
  prepare(): Promise<void>;
  requestPersistentStorage(): Promise<void>;
}

export interface Platform {
  store: ProjectStore;
  offline: OfflineSupport;
}
