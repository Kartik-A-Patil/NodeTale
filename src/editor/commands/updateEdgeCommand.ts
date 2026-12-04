import { Command, CommandContext } from './types';
import type { CanvasEdge } from '../../adapters/reactFlow';

// Generic patch command for edges, mirroring updateNodeCommand. Covers
// updateEdgeData, updateEdgeColor, and updateEdgeLabel.
export function updateEdgeCommand(
  ctx: CommandContext,
  edgeId: string,
  applyPatch: (edge: CanvasEdge) => CanvasEdge,
  mergeKey?: string
): Command {
  let before: CanvasEdge | undefined;

  return {
    mergeKey,
    execute() {
      ctx.setEdges(eds =>
        eds.map(e => {
          if (e.id !== edgeId) return e;
          before = e;
          return applyPatch(e);
        })
      );
    },
    undo() {
      if (!before) return;
      const restored = before;
      ctx.setEdges(eds => eds.map(e => (e.id === edgeId ? restored : e)));
    },
  };
}
