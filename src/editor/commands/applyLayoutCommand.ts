import { CanvasNode } from '../../adapters/reactFlow';
import { ArrowDirection, LayoutResult } from '../../core/layout/types';
import { Command, CommandContext } from './types';

type Arrowed = { arrowDirection?: ArrowDirection };

/** The nodes as a layout would leave them. Untouched nodes (and an untouched
 *  list) come back as the same objects. Used by the preview and by Apply. */
export function withLayout(nodes: CanvasNode[], result: LayoutResult): CanvasNode[] {
  let changed = false;
  const next = nodes.map((n) => {
    const position = result.positions.get(n.id);
    const size = result.sizes.get(n.id);
    let arrow = result.arrows.get(n.id);
    if (arrow === ((n.data as Arrowed).arrowDirection ?? 'top-left')) arrow = undefined;
    if (!position && !size && !arrow) return n;
    changed = true;
    return {
      ...n,
      ...(position ? { position } : {}),
      ...(size ? { ...size, style: { ...n.style, ...size } } : {}),
      ...(arrow ? { data: { ...n.data, arrowDirection: arrow } } : {}),
    };
  });
  return changed ? next : nodes;
}

/** One undo step. Undo puts back only what a layout changes, so later edits to
 *  the same nodes (typing, a live peer) survive it. */
export function applyLayoutCommand(ctx: CommandContext, result: LayoutResult): Command {
  let before = new Map<string, CanvasNode>();
  return {
    execute() {
      ctx.setNodes((nodes) => {
        const next = withLayout(nodes, result);
        before = new Map(nodes.filter((n, i) => next[i] !== n).map((n) => [n.id, n]));
        return next;
      });
    },
    undo() {
      ctx.setNodes((nodes) => nodes.map((n) => {
        const old = before.get(n.id);
        if (!old) return n;
        const restored = { ...n, position: old.position } as CanvasNode;
        if (result.sizes.has(n.id)) Object.assign(restored, { width: old.width, height: old.height, style: old.style });
        if (result.arrows.has(n.id)) {
          const data = { ...n.data } as CanvasNode['data'] & Arrowed;
          const arrow = (old.data as Arrowed).arrowDirection;
          if (arrow) data.arrowDirection = arrow;
          else delete data.arrowDirection;
          restored.data = data;
        }
        return restored;
      }));
    },
  };
}
