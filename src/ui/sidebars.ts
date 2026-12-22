import { useEffect, useState } from 'react';

export interface Sidebars { left: boolean; right: boolean }
const KEY = 'sidebars';

/** Which side bars are open. A matter of this computer, so it is not part of a project. */
export function useSidebars() {
  const [bars, setBars] = useState<Sidebars>(() => {
    try {
      const kept = JSON.parse(localStorage.getItem(KEY) ?? '{}');
      return { left: kept?.left !== false, right: kept?.right !== false };
    } catch {
      return { left: true, right: true };
    }
  });
  useEffect(() => {
    // Without storage they are simply open again next time.
    try { localStorage.setItem(KEY, JSON.stringify(bars)); } catch { /* nothing to do */ }
  }, [bars]);
  const toggle = (side: keyof Sidebars) => setBars((b) => ({ ...b, [side]: !b[side] }));
  return [bars, toggle] as const;
}
