import { useEffect, useState } from 'react';
import { upgradeProject } from '../core/projectFile';
import type { Project } from '../core/types';
import type { Platform } from '../platform/types';
import { EditorPage } from './EditorPage';
import { NewProject } from './NewProject';
import { ProjectList } from './ProjectList';
import './styles.css';

/** The address after # decides the page, so reloading and the Back button work. */
function useHash() {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    const update = () => setHash(location.hash);
    addEventListener('hashchange', update);
    return () => removeEventListener('hashchange', update);
  }, []);
  return hash;
}
const go = (hash: string) => { location.hash = hash; };

export function App({ platform }: { platform: Platform }) {
  const { store } = platform;
  const hash = useHash();
  const id = hash.startsWith('#p/') ? hash.slice(3) : null;

  if (hash === '#new') {
    return (
      <NewProject
        onCancel={() => go('')}
        onSave={async (project) => {
          await store.save(project);
          go(`p/${project.id}`);
        }}
      />
    );
  }
  if (id) return <OpenProject key={id} id={id} platform={platform} />;
  return <ProjectList store={store} onOpen={(p) => go(`p/${p}`)} onNew={() => go('new')} />;
}

function OpenProject({ id, platform }: { id: string; platform: Platform }) {
  const [project, setProject] = useState<Project | null | 'loading'>('loading');
  useEffect(() => {
    let current = true;
    platform.store.load(id).then(
      (p) => current && setProject(p && upgradeProject(p)),
      () => current && setProject(null),
    );
    return () => { current = false; };
  }, [id, platform]);

  if (project === 'loading') return <p className="list-page">載入中…</p>;
  if (!project) {
    return (
      <main className="list-page">
        <p role="alert">找不到這件作品，它可能已被刪除。</p>
        <a href="#">回作品列表</a>
      </main>
    );
  }
  return <EditorPage initial={project} platform={platform} />;
}
