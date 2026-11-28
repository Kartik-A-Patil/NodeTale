import type { Edge } from 'reactflow';
import { CanvasNode } from '../adapters/reactFlow';

/** Class names only: drawn on the canvas, never stored. */
export function withPathHighlight(nodes: CanvasNode[], edges: Edge[], id: string, path: { before: Set<string>; after: Set<string> }) {
  const { before, after } = path;
  const mark = <T extends { className?: string }>(x: T, extra: string): T => ({ ...x, className: [x.className, extra].filter(Boolean).join(' ') });
  return {
    nodes: nodes.map((n) => (n.id === id ? n : mark(n, after.has(n.id) ? 'nt-after' : before.has(n.id) ? 'nt-before' : 'nt-dim'))),
    edges: edges.map((e) => mark(e,
      (e.source === id || after.has(e.source)) && after.has(e.target) ? 'nt-after'
        : before.has(e.source) && (e.target === id || before.has(e.target)) ? 'nt-before'
        : 'nt-dim')),
  };
}
