import { dropEdits, staleEditKeys } from '../core/chart';
import { gridSize } from '../core/gauge';
import { clampProgress, setProgress } from '../core/rows';
import type { Design, Project } from '../core/types';

const MAX_HISTORY = 100;

export interface Snapshot {
  design: Design;
  progress: Record<string, number>;
}
export interface EditorState {
  project: Project;
  past: Snapshot[];
  future: Snapshot[];
  /** A change that would lose manual edits, waiting for an answer. */
  pending: { design: Design; staleKeys: string[] } | null;
}
export type EditorAction =
  | { type: 'applyDesign'; design: Design }
  | { type: 'confirmPending' }
  | { type: 'cancelPending' }
  | { type: 'undo' }
  | { type: 'redo' }
  | { type: 'restorePrevious' }
  | { type: 'setProgress'; sizeId: string; completed: number }
  | { type: 'rename'; name: string };

export function initialState(project: Project): EditorState {
  return { project, past: [], future: [], pending: null };
}

function rowsOf(design: Design, sizeId: string): number | null {
  const size = design.sizes.find((s) => s.id === sizeId);
  return size ? gridSize(size, design.gauge).rows : null;
}

function fitProgress(progress: Record<string, number>, design: Design) {
  return Object.fromEntries(
    Object.entries(progress).flatMap(([id, done]) => {
      const rows = rowsOf(design, id);
      return rows === null ? [] : [[id, clampProgress(done, rows)]];
    }),
  );
}

const snapshot = ({ design, progress }: Project): Snapshot => ({ design, progress });

function commit(state: EditorState, design: Design, previousDesign = state.project.previousDesign): EditorState {
  const { project } = state;
  return {
    project: { ...project, design, previousDesign, progress: fitProgress(project.progress, design) },
    past: [...state.past, snapshot(project)].slice(-MAX_HISTORY),
    future: [],
    pending: null,
  };
}

/** Rows knitted since then are kept, unless the change itself altered that size's row count. */
function travel(project: Project, to: Snapshot): Project {
  const progress = { ...project.progress };
  for (const [id, done] of Object.entries(to.progress)) {
    if (rowsOf(project.design, id) !== rowsOf(to.design, id)) progress[id] = done;
  }
  return { ...project, design: to.design, progress: fitProgress(progress, to.design) };
}

export function editorReducer(state: EditorState, action: EditorAction): EditorState {
  const { project, past, future, pending } = state;
  switch (action.type) {
    case 'applyDesign': {
      const staleKeys = staleEditKeys(project.design, action.design);
      return staleKeys.length > 0
        ? { ...state, pending: { design: action.design, staleKeys } }
        : commit(state, action.design);
    }
    case 'confirmPending':
      return pending ? commit(state, dropEdits(pending.design, pending.staleKeys), project.design) : state;
    case 'cancelPending':
      return { ...state, pending: null };
    case 'undo': {
      const to = past.at(-1);
      if (!to) return state;
      return { project: travel(project, to), past: past.slice(0, -1), future: [snapshot(project), ...future], pending: null };
    }
    case 'redo': {
      const [to, ...rest] = future;
      if (!to) return state;
      return { project: travel(project, to), past: [...past, snapshot(project)], future: rest, pending: null };
    }
    case 'restorePrevious':
      return project.previousDesign ? commit(state, project.previousDesign, project.design) : state;
    case 'setProgress': {
      const rows = rowsOf(project.design, action.sizeId);
      return rows === null ? state : { ...state, project: setProgress(project, action.sizeId, action.completed, rows) };
    }
    case 'rename':
      return { ...state, project: { ...project, name: action.name } };
  }
}
