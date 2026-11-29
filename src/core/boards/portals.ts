// A portal is a connection drawn as a pair of chips instead of a line: always
// when its target is on another board, and for a same-board one when asked.
import { isElementNode, Project, StoryNode } from '../../models/story';
import { DEFAULT_BRANCHES, branchLabel } from '../branch';

export interface PortalChip {
  edgeId: string;
  /** Leaving this node (else arriving at it). */
  out: boolean;
  /** The node at the other end; empty board name when it no longer exists. */
  otherId: string;
  label: string;
  boardName: string;
  sameBoard: boolean;
  broken: boolean;
  /** Which branch it leaves from, for a branch node. */
  branch?: string;
}

interface Rect { x: number; y: number; width: number; height: number }

const FAR = 900;

/** Does the straight line from a to b pass through r? */
function crosses(a: { x: number; y: number }, b: { x: number; y: number }, r: Rect): boolean {
  // Most rectangles are nowhere near: rule them out cheaply.
  if (r.x > Math.max(a.x, b.x) || r.x + r.width < Math.min(a.x, b.x) || r.y > Math.max(a.y, b.y) || r.y + r.height < Math.min(a.y, b.y)) return false;
  let from = 0, to = 1;
  for (const [start, delta, min, max] of [[a.x, b.x - a.x, r.x, r.x + r.width], [a.y, b.y - a.y, r.y, r.y + r.height]]) {
    if (!delta) {
      if (start < min || start > max) return false;
      continue;
    }
    const [p, q] = [(min - start) / delta, (max - start) / delta].sort((m, n) => m - n);
    from = Math.max(from, p);
    to = Math.min(to, q);
  }
  return from < to;
}

/**
 * Whether a same-board connection is drawn as chips. `portal` is what the
 * connection says: true or false chosen by hand, 'auto' for converted jumps,
 * nothing for ordinary connections. `others` are the other nodes' rectangles.
 */
export function isChipEdge(portal: unknown, source: Rect, target: Rect, others: Rect[]): boolean {
  if (portal !== 'auto') return portal === true;
  const a = { x: source.x + source.width / 2, y: source.y + source.height / 2 };
  const b = { x: target.x + target.width / 2, y: target.y + target.height / 2 };
  return Math.hypot(b.x - a.x, b.y - a.y) > FAR || target.x + target.width < source.x
    // `others` may be the whole board: the two ends don't count.
    || others.some((r) => r !== source && r !== target && crosses(a, b, r));
}

const titleOf = (node: StoryNode) => node.data.label || 'Untitled';

/**
 * The chips on each of one board's nodes. `shown` are that board's own
 * connections drawn as portals; anything crossing boards always is one.
 * `project` must hold the live nodes and edges of the open board.
 */
export function portalChips(project: Project, boardId: string, shown: Set<string>): Map<string, PortalChip[]> {
  const where = new Map<string, { node: StoryNode; boardId: string; boardName: string }>();
  for (const b of project.boards) for (const node of b.nodes) where.set(node.id, { node, boardId: b.id, boardName: b.name });
  const chips = new Map<string, PortalChip[]>();
  const add = (id: string, chip: PortalChip) => chips.set(id, [...(chips.get(id) ?? []), chip]);

  for (const board of project.boards) {
    for (const edge of board.edges) {
      const source = where.get(edge.source);
      if (!source) continue;
      const target = where.get(edge.target);
      const local = !!target && target.boardId === board.id;
      if (local && !(board.id === boardId && shown.has(edge.id))) continue;
      const branches = source.node.type === 'conditionNode' ? (source.node.data as { branches?: typeof DEFAULT_BRANCHES }).branches || DEFAULT_BRANCHES : undefined;
      const found = branches?.find((x) => x.id === edge.sourceHandle);
      const branch = found ? branchLabel(found) : undefined;
      if (board.id === boardId) {
        add(edge.source, {
          edgeId: edge.id, out: true, otherId: edge.target, sameBoard: local, broken: !target, branch,
          label: target ? titleOf(target.node) : 'Missing scene', boardName: target?.boardName ?? '',
        });
      }
      if (target?.boardId === boardId) {
        add(edge.target, {
          edgeId: edge.id, out: false, otherId: edge.source, sameBoard: local, broken: false, branch,
          label: isElementNode(source.node) ? titleOf(source.node) : branch ?? titleOf(source.node), boardName: board.name,
        });
      }
    }
  }
  return chips;
}

interface PlacedNode {
  id: string;
  type?: string;
  parentNode?: string;
  position: { x: number; y: number };
  width?: number | null;
  height?: number | null;
}

const OPEN_SPACE = new Set(['sectionNode', 'commentNode', 'annotationNode']);

/** One board's connections that are drawn as chips although both ends are on it.
 *  Runs on every drag frame, so rectangles are built once for all of them. */
export function sameBoardPortals(nodes: PlacedNode[], edges: { id: string; source: string; target: string; data?: { portal?: unknown } }[]): string[] {
  const marked = edges.filter((e) => e.data?.portal);
  if (!marked.length) return [];
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const rects = new Map<string, Rect>();
  const solid: Rect[] = [];
  for (const n of nodes) {
    let { x, y } = n.position;
    for (let p = n.parentNode ? byId.get(n.parentNode) : undefined, hops = 0; p && hops < nodes.length; p = p.parentNode ? byId.get(p.parentNode) : undefined, hops++) {
      x += p.position.x;
      y += p.position.y;
    }
    const rect = { x, y, width: n.width ?? 250, height: n.height ?? 150 };
    rects.set(n.id, rect);
    if (!OPEN_SPACE.has(n.type ?? '')) solid.push(rect);
  }
  return marked.filter((e) => {
    const source = rects.get(e.source), target = rects.get(e.target);
    return !!source && !!target && isChipEdge(e.data!.portal, source, target, solid);
  }).map((e) => e.id);
}
