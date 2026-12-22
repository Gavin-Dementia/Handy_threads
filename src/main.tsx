import { createRoot } from 'react-dom/client';
import { createIndexedDbStore } from './platform/indexedDbStore';
import type { Platform } from './platform/types';
import { VoidOfflineSupport } from './platform/voidOfflineSupport';
import { App } from './ui/App';

// The only place that chooses implementations. An offline build swaps them here.
const platform: Platform = {
  store: createIndexedDbStore(),
  offline: new VoidOfflineSupport(),
};
void platform.offline.prepare();

createRoot(document.getElementById('root')!).render(<App platform={platform} />);
