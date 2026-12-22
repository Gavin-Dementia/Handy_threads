import type { OfflineSupport } from './types';

/** Placeholder: this version has no offline support. */
export class VoidOfflineSupport implements OfflineSupport {
  readonly available = false;
  async prepare(): Promise<void> {}
  async requestPersistentStorage(): Promise<void> {}
}
