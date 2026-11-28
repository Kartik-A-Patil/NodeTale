import { CanvasNode } from '../../adapters/reactFlow';
import { withDefaultZIndex } from '../../core/nodes/nodeRegistry';
import { Board, Project } from '../../models/story';
import { Command, CommandContext } from './types';

export interface Transfer {
  /** The destination, with only what arrives on it. */
  arriving: Board;
  /** The destination doesn't exist yet. */
  isNew: boolean;
  /** Ids leaving the open board (empty when copying). */
  leavingNodes: Set<string>;
  leavingEdges: Set<string>;
}

/** Move or copy from the open board to another, as one undo step. */
export function transferNodesCommand(ctx: CommandContext, setProject: (update: (p: Project) => Project) => void, transfer: Transfer): Command {
  const { arriving, isNew, leavingNodes, leavingEdges } = transfer;
  const nodeIds = new Set(arriving.nodes.map((n) => n.id));
  const edgeIds = new Set(arriving.edges.map((e) => e.id));
  let nodes: CanvasNode[] = [];
  let edges: ReturnType<CommandContext['getEdges']> = [];
  return {
    execute() {
      nodes = ctx.getNodes().filter((n) => leavingNodes.has(n.id));
      edges = ctx.getEdges().filter((e) => leavingEdges.has(e.id));
      ctx.setNodes((all) => all.filter((n) => !leavingNodes.has(n.id)));
      ctx.setEdges((all) => all.filter((e) => !leavingEdges.has(e.id)));
      setProject((p) => ({
        ...p,
        boards: isNew && !p.boards.some((b) => b.id === arriving.id)
          ? [...p.boards, arriving]
          : p.boards.map((b) => (b.id === arriving.id ? { ...b, nodes: [...b.nodes, ...arriving.nodes], edges: [...b.edges, ...arriving.edges] } : b)),
      }));
    },
    undo() {
      ctx.setNodes((all) => [...all, ...nodes.filter((n) => !all.some((x) => x.id === n.id)).map((n) => withDefaultZIndex(n))]);
      ctx.setEdges((all) => [...all, ...edges.filter((e) => !all.some((x) => x.id === e.id))]);
      setProject((p) => ({
        ...p,
        // A board made for this goes again, unless something else has been put on it since.
        boards: p.boards
          .map((b) => (b.id === arriving.id ? { ...b, nodes: b.nodes.filter((n) => !nodeIds.has(n.id)), edges: b.edges.filter((e) => !edgeIds.has(e.id)) } : b))
          .filter((b) => !(isNew && b.id === arriving.id && !b.nodes.length)),
      }));
    },
  };
}

