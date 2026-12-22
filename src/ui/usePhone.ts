import { useSyncExternalStore } from 'react';

/** Narrow windows, and phones held sideways. They only follow a chart; everything else needs a computer. */
const PHONE = '(max-width: 759px), (max-height: 500px) and (pointer: coarse)';

const subscribe = (change: () => void) => {
  const query = window.matchMedia?.(PHONE);
  query?.addEventListener('change', change);
  return () => query?.removeEventListener('change', change);
};
export const usePhone = () => useSyncExternalStore(subscribe, () => window.matchMedia?.(PHONE).matches ?? false);
