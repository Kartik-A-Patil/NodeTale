// Jump nodes become portals: every connection into a jump goes straight to
// where the jump led. A connection to another board needs no marker; one on the
// same board is marked so the canvas can choose a line or a portal chip.
import { isJumpNode, isStartNode, Project, StoryEdge, StoryNode } from '../../models/story';

export interface Conversion {
  /** The same object when there was nothing to convert. */
  project: Project;
  converted: number;
  /** Jumps kept because they lead nowhere yet. */
  unfinished: number;
}

/** A connection sent straight to a new target. On the same board the canvas
 *  chooses a line or chips; back to its own start only chips can be seen. */
const redirect = (edge: StoryEdge, target: string, sameBoard: boolean): StoryEdge =>
  ({ ...edge, target, targetHandle: undefined, ...(sameBoard ? { data: { ...edge.data, portal: target === edge.source ? true : 'auto' } } : {}) });

export function convertJumps(project: Project): Conversion {
  const nodes = new Map<string, { node: StoryNode; boardId: string }>();
  for (const b of project.boards) for (const node of b.nodes) if (!nodes.has(node.id)) nodes.set(node.id, { node, boardId: b.id });

  /** Where a jump ends up, through any chain of jumps; undefined if nowhere. */
  const destination = (id: string): string | undefined => {
    const seen = new Set<string>();
    let node = nodes.get(id)?.node;
    while (node && isJumpNode(node)) {
      if (seen.has(node.id)) return undefined;
      seen.add(node.id);
      node = node.data.jumpTargetId ? nodes.get(node.data.jumpTargetId)?.node : undefined;
    }
    return node?.id;
  };

  // Led into by a connection, directly or through other jumps.
  const used = new Set(project.boards.flatMap((b) => b.edges.map((e) => e.target)));
  for (const id of used) {
    const node = nodes.get(id)?.node;
    // Adding while iterating a Set visits the new entry too.
    if (node && isJumpNode(node) && node.data.jumpTargetId) used.add(node.data.jumpTargetId);
  }
  // Only jumps something leads into, and that lead somewhere, can go. Others
  // stay as they are so nothing disappears unnoticed.
  const gone = new Map<string, string>();
  for (const { node } of nodes.values()) {
    if (!isJumpNode(node) || isStartNode(node) || !used.has(node.id)) continue;
    const to = destination(node.id);
    if (to) gone.set(node.id, to);
  }
  const unfinished = [...nodes.values()].filter(({ node }) => isJumpNode(node) && !destination(node.id)).length;
  if (!gone.size) return { project, converted: 0, unfinished };

  return {
    converted: gone.size,
    unfinished,
    project: {
      ...project,
      boards: project.boards.map((board) => ({
        ...board,
        nodes: board.nodes.filter((n) => !gone.has(n.id)).map((n) => {
          const to = isJumpNode(n) ? gone.get(n.data.jumpTargetId ?? '') : undefined;
          return to ? ({ ...n, data: { ...n.data, jumpTargetId: to } } as StoryNode) : n;
        }),
        edges: board.edges
          .filter((e) => !gone.has(e.source))
          .map((e) => {
            const to = gone.get(e.target);
            if (!to) return e;
            return redirect(e, to, nodes.get(to)!.boardId === board.id);
          }),
      })),
    },
  };
}

/**
 * An unfinished jump just got a target: the connections into it, so they can go
 * straight there now. Null if the jump has to stay (nothing leads in from its
 * board, or something on another board does).
 */
export function resolveJump(project: Project, jumpId: string, targetId: string): { edges: StoryEdge[] } | null {
  const home = project.boards.find((b) => b.nodes.some((n) => n.id === jumpId));
  if (!home || jumpId === targetId) return null;
  if (project.boards.some((b) => b !== home && b.edges.some((e) => e.target === jumpId))) return null;
  const incoming = home.edges.filter((e) => e.target === jumpId);
  const target = project.boards.flatMap((b) => b.nodes).find((n) => n.id === targetId);
  if (!incoming.length || !target || isJumpNode(target)) return null;
  const local = home.nodes.some((n) => n.id === targetId);
  return { edges: incoming.map((e) => redirect(e, targetId, local)) };
}
