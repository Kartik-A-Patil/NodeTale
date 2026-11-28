// Jump nodes become portals: every connection into a jump goes straight to
// where the jump led. A connection to another board needs no marker; one on the
// same board is marked so the canvas can choose a line or a portal chip.
import { isJumpNode, isStartNode, Project, StoryNode } from '../../models/story';

export interface Conversion {
  /** The same object when there was nothing to convert. */
  project: Project;
  converted: number;
  /** Jumps kept because they lead nowhere yet. */
  unfinished: number;
}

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
            const sameBoard = nodes.get(to)!.boardId === board.id;
            return { ...e, target: to, targetHandle: undefined, ...(sameBoard ? { data: { ...e.data, portal: 'auto' } } : {}) };
          }),
      })),
    },
  };
}
