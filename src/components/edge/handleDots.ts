// Where a node's connection dots really are. Measured by the canvas, never
// guessed from row heights: a guess a pixel out per row drifts down the node.
import { internalsSymbol } from 'reactflow';
import type { CanvasNode } from '../../adapters/reactFlow';

export const hasDots = (type: string | undefined) => type === 'conditionNode' || type === 'setNode';

/** "id:x,y;…", each dot's middle relative to its node. A string, so it compares cheaply. */
export const measuredDots = (node: CanvasNode): string =>
  (node[internalsSymbol]?.handleBounds?.source ?? [])
    .map((h) => `${h.id ?? ''}:${Math.round((h.x + h.width / 2) * 10) / 10},${Math.round((h.y + h.height / 2) * 10) / 10}`)
    .join(';');

/** The dot for `handleId`; with `orFirst`, the node's first dot when there's no such one. */
export function dotCentre(dots: string | undefined, handleId: string | null | undefined, orFirst: boolean): { x: number; y: number } | undefined {
  const all = (dots || '').split(';').filter(Boolean).map((entry) => {
    const [id, at] = [entry.slice(0, entry.lastIndexOf(':')), entry.slice(entry.lastIndexOf(':') + 1)];
    const [x, y] = at.split(',').map(Number);
    return { id, x, y };
  });
  return all.find((d) => d.id === handleId) ?? (orFirst ? all[0] : undefined);
}
