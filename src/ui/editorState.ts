import { cutsDrawing } from '../core/blank';
import { dropEdits, staleEditKeys } from '../core/chart';
import { gridSize } from '../core/gauge';
import { fitShapes } from '../core/layers';
import { clampProgress, setProgress } from '../core/rows';
import type { Design, Project } from '../core/types';
import { validateDesign } from '../core/validate';

const MAX_HISTORY = 100;

export interface Snapshot {
  design: Design;
  progress: Record<string, number>;
}
export interface EditorState {
  project: Project;
  past: Snapshot[];
  future: Snapshot[];
  /**
   * A change that would lose manual edits, waiting for an answer: either the picture
   * has to be converted again, or resizing a blank chart cuts off something drawn.
   */
  pending: { design: Design; staleKeys: string[]; reason: 'convert' | 'cut' } | null;
  /** The last change was turned down because a chart would be too large. */
  refused: boolean;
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
  return { project, past: [], future: [], pending: null, refused: false };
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

/** Applies a project whose design changed, as one undo step. */
function commit(state: EditorState, next: Project): EditorState {
  const { project } = state;
  return {
    project: { ...next, progress: fitProgress(next.progress, next.design) },
    past: [...state.past, snapshot(project)].slice(-MAX_HISTORY),
    future: [],
    pending: null,
    refused: false,
  };
}

const keepCurrent = (project: Project): Project => ({
  ...project, previousDesign: project.design, previousProgress: project.progress,
});

/**
 * Rows knitted since then are kept, unless the change itself altered that size's row count.
 * Rows of a blank chart keep their numbers, so there only finished rows that were cut off come back.
 */
function travel(project: Project, to: Snapshot): Project {
  const progress = { ...project.progress };
  for (const [id, done] of Object.entries(to.progress)) {
    const rows = rowsOf(project.design, id);
    if (rows === rowsOf(to.design, id)) continue;
    if (project.design.source === 'blank' && rows !== null && !(progress[id] === rows && done > rows)) continue;
    progress[id] = done;
  }
  return { ...project, design: to.design, progress: fitProgress(progress, to.design) };
}

export function editorReducer(state: EditorState, action: EditorAction): EditorState {
  const { project, past, future, pending } = state;
  switch (action.type) {
    case 'applyDesign': {
      if (validateDesign(action.design)) return { ...state, refused: true };
      if (action.design.source === 'blank' && cutsDrawing(project.design, action.design)) {
        return { ...state, refused: false, pending: { design: action.design, staleKeys: [], reason: 'cut' } };
      }
      const staleKeys = staleEditKeys(project.design, action.design);
      return staleKeys.length > 0
        ? { ...state, refused: false, pending: { design: action.design, staleKeys, reason: 'convert' } }
        : commit(state, { ...project, design: fitShapes(action.design) });
    }
    case 'confirmPending':
      return pending
        ? commit(state, { ...keepCurrent(project), design: fitShapes(dropEdits(pending.design, pending.staleKeys)) })
        : state;
    case 'cancelPending':
      return { ...state, pending: null };
    case 'undo': {
      const to = past.at(-1);
      if (!to) return state;
      return {
        project: travel(project, to), past: past.slice(0, -1), future: [snapshot(project), ...future],
        pending: null, refused: false,
      };
    }
    case 'redo': {
      const [to, ...rest] = future;
      if (!to) return state;
      return {
        project: travel(project, to), past: [...past, snapshot(project)], future: rest,
        pending: null, refused: false,
      };
    }
    case 'restorePrevious':
      if (!project.previousDesign) return state;
      return commit(state, {
        ...travel(project, { design: project.previousDesign, progress: project.previousProgress }),
        previousDesign: project.design,
        previousProgress: project.progress,
      });
    case 'setProgress': {
      const rows = rowsOf(project.design, action.sizeId);
      return rows === null ? state : { ...state, project: setProgress(project, action.sizeId, action.completed, rows) };
    }
    case 'rename':
      return { ...state, project: { ...project, name: action.name } };
  }
}
