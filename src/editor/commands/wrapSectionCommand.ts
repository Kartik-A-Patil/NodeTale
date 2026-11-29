import { CanvasNode } from '../../adapters/reactFlow';
import { Positions } from '../../core/layout/types';
import { Command, CommandContext } from './types';

/** Adds `section` and makes the nodes in `members` (new positions, relative to it) its own, as one undo step. */
export function wrapSectionCommand(ctx: CommandContext, section: CanvasNode, members: Positions): Command {
  let before: CanvasNode[] = [];
  return {
    execute() {
      ctx.setNodes((nodes) => {
        before = nodes;
        const moved = nodes.filter((n) => members.has(n.id))
          .map((n) => ({ ...n, position: members.get(n.id)!, parentNode: section.id, extent: undefined }));
        const rest = nodes.filter((n) => !members.has(n.id));
        // Right after its own parent (else first), members after it: later means drawn on top.
        const at = rest.findIndex((n) => n.id === section.parentNode) + 1;
        return [...rest.slice(0, at), section, ...moved, ...rest.slice(at)];
      });
    },
    undo() {
      ctx.setNodes((nodes) => {
        const order = new Map(before.map((n, i) => [n.id, i]));
        return nodes.filter((n) => n.id !== section.id)
          .map((n) => {
            const old = members.has(n.id) ? before[order.get(n.id)!] : undefined;
            return old ? { ...n, position: old.position, parentNode: old.parentNode, extent: old.extent } : n;
          })
          .sort((a, b) => (order.get(a.id) ?? before.length) - (order.get(b.id) ?? before.length));
      });
    },
  };
}
