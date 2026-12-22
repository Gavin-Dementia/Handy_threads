import type { Project } from '../core/types';

export interface ProjectSummary {
  id: string;
  name: string;
  updatedAt: string;
}

export interface ProjectStore {
  list(): Promise<ProjectSummary[]>;
  load(id: string): Promise<Project | null>;
  save(project: Project): Promise<void>;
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
