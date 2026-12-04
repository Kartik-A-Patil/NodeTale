import { addEdge } from 'reactflow';
import type { CanvasEdge } from '../../adapters/reactFlow';
import { Command, CommandContext } from './types';

// Covers onConnect. `edgeToRemove` is the existing branch edge a conditionNode's
// single-output-per-branch rule requires removing before adding the new one, if any.
export function connectEdgeCommand(ctx: CommandContext, edgeToAdd: CanvasEdge, edgeToRemove?: CanvasEdge): Command {
  return {
    execute() {
      ctx.setEdges(eds => {
        const base = edgeToRemove ? eds.filter(e => e.id !== edgeToRemove.id) : eds;
        return addEdge(edgeToAdd, base);
      });
    },
    undo() {
      ctx.setEdges(eds => {
        const withoutAdded = eds.filter(e => e.id !== edgeToAdd.id);
        return edgeToRemove ? [...withoutAdded, edgeToRemove] : withoutAdded;
      });
    },
  };
}

/** Would connecting these add nothing? A branch case and a Set values node have
 *  one way out each, so they replace theirs rather than count as a repeat. */
export function alreadyLinked(nodes: { id: string; type?: string }[], edges: CanvasEdge[], source: string, target: string, sourceHandle: string | null): boolean {
  const branch = nodes.find((n) => n.id === source)?.type === 'conditionNode';
  return edges.some((e) => (e.source === source && e.target === target && (!branch || e.sourceHandle === sourceHandle))
    || (!branch && e.source === target && e.target === source));
}
