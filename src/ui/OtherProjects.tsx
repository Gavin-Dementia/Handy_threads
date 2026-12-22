import { useEffect, useState } from 'react';
import type { Platform, ProjectSummary } from '../platform/types';
import { Section } from './Section';

export function OtherProjects({ platform, currentId }: { platform: Platform; currentId: string }) {
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  useEffect(() => {
    platform.store.list().then(setProjects, () => setProjects([]));
  }, [platform]);
  const others = projects.filter((p) => p.id !== currentId);
  if (others.length === 0) return null;
  return (
    <nav aria-label="其他作品">
      <Section id="others" title="其他作品">
        {others.map((p) => <a key={p.id} href={`#p/${p.id}`}>{p.name}</a>)}
      </Section>
    </nav>
  );
}
