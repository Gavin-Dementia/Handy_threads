import type { ReactNode } from 'react';
import type { Tool } from './modes';

/** Line drawings on a 20 × 20 grid. They stand beside the name of a tool, never instead of it. */
const SHAPES: Record<Tool | 'undo' | 'redo', ReactNode> = {
  move: <path d="M10 2v16M2 10h16M7.5 4.5 10 2l2.5 2.5M7.5 15.5 10 18l2.5-2.5M4.5 7.5 2 10l2.5 2.5M15.5 7.5 18 10l-2.5 2.5" />,
  block: <path d="M5 2.5v13l3.4-3.2 2.3 5.2 2.3-1-2.3-5.1H15z" />,
  frame: <path d="M5.5 1.5v13h13M1.5 5.5h13v13" />,
  pen: <path d="M3 17l1-4L14 3l3 3L7 16zM12 5l3 3" />,
  line: <path d="M4.5 15.5l11-11M2 16.5h3v-3H2zM15 6.5h3v-3h-3z" />,
  rect: <rect x="2.5" y="4" width="15" height="12" />,
  ellipse: <ellipse cx="10" cy="10" rx="7.5" ry="6.5" />,
  fill: <path d="M8.5 3 15 9.5 8.5 16 2 9.5zM8.5 3 6.5 1M2.5 9.5h12M17 12c1 1.7 1.5 2.5 1.5 3.300a1.5 1.5 0 0 1-3 0c0-.8.5-1.6 1.5-3.300z" />,
  select: <rect x="2.5" y="4" width="15" height="12" strokeDasharray="3 2.4" />,
  pick: <path d="M3 17l1-3.5 7-7L13.5 9l-7 7zM10 5.5 14.5 10M12 7.500l2.5-3.700a1.7 1.7 0 0 1 2.5 2.400L13.5 9" />,
  glow: <path d="M6.5 6.500h7v7h-7zM10 1.500V4M10 16v2.500M1.5 10H4M16 10h2.500M4 4l1 1M15 15l1 1M16 4l-1 1M5 15l-1 1" />,
  undo: <path d="M7 4 3 8l4 4M3.5 8H12a4.5 4.5 0 0 1 0 9H7" />,
  redo: <path d="M13 4l4 4-4 4M16.5 8H8a4.5 4.5 0 0 0 0 9h5" />,
};

export const Icon = ({ name }: { name: keyof typeof SHAPES }) => (
  <svg className="icon" viewBox="0 0 20 20" aria-hidden="true">{SHAPES[name]}</svg>
);
