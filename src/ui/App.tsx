import { useEffect, useState } from 'react';
import { convertProject, isOldProject, picturesOf, type OldProject } from '../core/oldProject';
import type { Project, RgbaImage } from '../core/types';
import type { Platform } from '../platform/types';
import { EditorPage } from './EditorPage';
import { loadImage } from './image';
import { NewProject } from './NewProject';
import { ProjectList } from './ProjectList';
import { usePhone } from './usePhone';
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
  const phone = usePhone();
  const id = hash.startsWith('#p/') ? hash.slice(3) : null;

  if (hash === '#new' && !phone) {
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
  return <ProjectList store={store} onOpen={(p) => go(`p/${p}`)} onNew={phone ? undefined : () => go('new')} />;
}

/** `withoutPrevious` can be opened, but the picture of its earlier version is broken. */
type Opened = Project | 'missing' | 'unreadable' | { withoutPrevious: Project };

/** Brings a project from an older release up to date. Nothing is stored until something is changed. */
async function openProject(id: string, platform: Platform): Promise<Opened> {
  const stored = await platform.store.load(id).catch(() => null);
  if (!stored) return 'missing';
  if (!isOldProject(stored)) return stored;
  const images = new Map<string, RgbaImage>();
  const convert = async (project: OldProject) => {
    for (const url of picturesOf(project)) if (!images.has(url)) images.set(url, await loadImage(url));
    return convertProject(project, images);
  };
  const latest: OldProject = { ...stored, previousDesign: null, previousProgress: {} };
  return convert(stored).catch(async () => (stored.previousDesign ? { withoutPrevious: await convert(latest) } : 'unreadable' as const)).catch(() => 'unreadable' as const);
}

const PROBLEMS = {
  missing: '找不到這件作品，它可能已被刪除。',
  unreadable: '這件作品的圖片無法讀取，所以沒有打開。原本的作品沒有改動。',
};

function OpenProject({ id, platform }: { id: string; platform: Platform }) {
  const [project, setProject] = useState<Opened | 'loading'>('loading');
  useEffect(() => {
    let current = true;
    void openProject(id, platform).then((p) => current && setProject(p));
    return () => { current = false; };
  }, [id, platform]);

  if (project === 'loading') return <p className="list-page">載入中…</p>;
  if (typeof project === 'string') {
    return (
      <main className="list-page">
        <p role="alert">{PROBLEMS[project]}</p>
        <a href="#">回作品列表</a>
      </main>
    );
  }
  if ('withoutPrevious' in project) {
    return (
      <main className="list-page">
        <p role="alert">這件作品可以打開，但上一版的圖片無法讀取。不要上一版直接打開後，就不能再「還原上一版」；開始修改時，存著的上一版也會被拿掉。想留著的話，先回作品列表匯出。</p>
        <div className="actions"><button className="primary" onClick={() => setProject(project.withoutPrevious)}>不要上一版，直接打開</button></div>
        <a href="#">回作品列表</a>
      </main>
    );
  }
  return <EditorPage initial={project} platform={platform} />;
}
