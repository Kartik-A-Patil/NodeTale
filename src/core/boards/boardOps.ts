// Whole-board operations. All pure: they take a project and return a new one.
// A connection is always stored on its source's board; that alone is what turns
// links into portals when nodes move between boards.
import { Board, Project, StoryEdge, StoryNode } from '../../models/story';

export type NewId = (kind: 'node' | 'edge' | 'board') => string;

const GAP = 120;

const widthOf = (n: StoryNode) => (typeof n.style?.width === 'number' ? n.style.width : n.width ?? 250);

/** Copies of nodes and edges under new ids; references among them follow. */
function reissue(nodes: StoryNode[], edges: StoryEdge[], newId: NewId) {
  const ids = new Map(nodes.map((n) => [n.id, newId('node')]));
  const to = (id: string) => ids.get(id) ?? id;
  return {
    ids,
    nodes: nodes.map((n) => {
      const data = structuredClone(n.data) as StoryNode['data'] & { jumpTargetId?: string };
      if (data.jumpTargetId) data.jumpTargetId = to(data.jumpTargetId);
      return { ...n, id: to(n.id), data, ...(n.parentNode ? { parentNode: to(n.parentNode) } : {}) } as StoryNode;
    }),
    edges: edges.map((e) => ({ ...structuredClone(e), id: newId('edge'), source: to(e.source), target: to(e.target) })),
  };
}

/** The given nodes plus everything inside any section among them. */
export function withContents(nodes: StoryNode[], ids: Set<string>): Set<string> {
  const all = new Set(nodes.filter((n) => ids.has(n.id)).map((n) => n.id));
  for (let grew = true; grew;) {
    grew = false;
    for (const n of nodes) {
      if (n.parentNode && all.has(n.parentNode) && !all.has(n.id)) {
        all.add(n.id);
        grew = true;
      }
    }
  }
  return all;
}

/** Move or copy nodes to another board. Their outgoing connections go with them. */
export function transferNodes(project: Project, fromId: string, picked: Set<string>, toId: string, opts: { copy: boolean; newId: NewId }): { project: Project; ids: string[] } {
  const from = project.boards.find((b) => b.id === fromId);
  const to = project.boards.find((b) => b.id === toId);
  if (!from || !to || fromId === toId) return { project, ids: [] };
  const going = withContents(from.nodes, picked);
  if (!going.size) return { project, ids: [] };

  const byId = new Map(from.nodes.map((n) => [n.id, n]));
  // A node leaving its section behind needs its position on the board itself.
  const absolute = (n: StoryNode) => {
    let { x, y } = n.position;
    for (let p = n.parentNode && byId.get(n.parentNode), hops = 0; p && hops < from.nodes.length; p = p.parentNode ? byId.get(p.parentNode) : undefined, hops++) {
      x += p.position.x;
      y += p.position.y;
    }
    return { x, y };
  };
  let nodes = from.nodes.filter((n) => going.has(n.id)).map((n) => {
    if (n.parentNode && going.has(n.parentNode)) return n;
    const { parentNode: _p, extent: _e, ...rest } = n;
    return { ...rest, position: absolute(n) } as StoryNode;
  });
  // To the right of what's already there.
  const roots = nodes.filter((n) => !n.parentNode);
  const there = to.nodes.filter((n) => !n.parentNode);
  const dx = there.length ? Math.max(...there.map((n) => n.position.x + widthOf(n))) + GAP - Math.min(...roots.map((n) => n.position.x)) : 0;
  const dy = there.length ? Math.min(...there.map((n) => n.position.y)) - Math.min(...roots.map((n) => n.position.y)) : 0;
  nodes = nodes.map((n) => (n.parentNode ? n : { ...n, position: { x: Math.round(n.position.x + dx), y: Math.round(n.position.y + dy) } }));

  let edges = from.edges.filter((e) => going.has(e.source));
  let ids = [...going];
  if (opts.copy) {
    const fresh = reissue(nodes, edges, opts.newId);
    ({ nodes, edges } = fresh);
    ids = [...fresh.ids.values()];
  }
  const boards = project.boards.map((b) => {
    if (b.id === toId) return { ...b, nodes: [...b.nodes, ...nodes], edges: [...b.edges, ...edges] };
    if (b.id === fromId && !opts.copy) return { ...b, nodes: b.nodes.filter((n) => !going.has(n.id)), edges: b.edges.filter((e) => !going.has(e.source)) };
    return b;
  });
  return { project: { ...project, boards }, ids };
}

export function duplicateBoard(project: Project, boardId: string, newId: NewId): Project {
  const at = project.boards.findIndex((b) => b.id === boardId);
  if (at < 0) return project;
  const source = project.boards[at];
  const { nodes, edges } = reissue(source.nodes, source.edges, newId);
  const copy: Board = { ...source, id: newId('board'), name: `${source.name} copy`, nodes, edges };
  return { ...project, boards: [...project.boards.slice(0, at + 1), copy, ...project.boards.slice(at + 1)] };
}

export interface BoardLink {
  sourceId: string;
  targetId: string;
  sourceLabel: string;
  targetLabel: string;
}

/** Every connection or unfinished-jump link that crosses boards, plus how many on each board lead nowhere. */
export function boardMap(project: Project): { links: { from: string; to: string; items: BoardLink[] }[]; broken: Map<string, number> } {
  const where = new Map<string, { node: StoryNode; boardId: string }>();
  for (const b of project.boards) for (const node of b.nodes) where.set(node.id, { node, boardId: b.id });
  const pairs = new Map<string, { from: string; to: string; items: BoardLink[] }>();
  const broken = new Map<string, number>();
  for (const board of project.boards) {
    const outgoing = [
      ...board.edges.map((e) => [e.source, e.target]),
      ...board.nodes.flatMap((n) => {
        const target = n.type === 'jumpNode' ? (n.data as { jumpTargetId?: string }).jumpTargetId : undefined;
        return target ? [[n.id, target]] : [];
      }),
    ];
    for (const [sourceId, targetId] of outgoing) {
      const source = where.get(sourceId), target = where.get(targetId);
      if (!source) continue;
      if (!target) {
        broken.set(board.id, (broken.get(board.id) ?? 0) + 1);
        continue;
      }
      if (target.boardId === board.id) continue;
      const key = `${board.id}>${target.boardId}`;
      if (!pairs.has(key)) pairs.set(key, { from: board.id, to: target.boardId, items: [] });
      pairs.get(key)!.items.push({ sourceId, targetId, sourceLabel: source.node.data.label || 'Untitled', targetLabel: target.node.data.label || 'Untitled' });
    }
  }
  return { links: [...pairs.values()], broken };
}

/** What would break if this board were deleted. */
export const incomingLinks = (project: Project, boardId: string): BoardLink[] =>
  boardMap(project).links.filter((l) => l.to === boardId).flatMap((l) => l.items)
    .sort((a, b) => a.sourceId.localeCompare(b.sourceId));

/** Move a board before another, or to the end. */
export function placeBoard(project: Project, boardId: string, beforeId: string | null): Project {
  const board = project.boards.find((b) => b.id === boardId);
  if (!board || boardId === beforeId) return project;
  const rest = project.boards.filter((b) => b !== board);
  const at = beforeId ? rest.findIndex((b) => b.id === beforeId) : -1;
  return { ...project, boards: at < 0 ? [...rest, board] : [...rest.slice(0, at), board, ...rest.slice(at)] };
}

/** Put a board in a folder; an empty name takes it out. */
export const fileBoard = (project: Project, boardId: string, folder: string): Project => ({
  ...project,
  boards: project.boards.map((b) => {
    if (b.id !== boardId) return b;
    const { folder: _old, ...rest } = b;
    const name = folder.trim().slice(0, 60);
    return name ? { ...rest, folder: name } : rest;
  }),
});

/** Unfiled boards first, then each folder where its first board sits. */
export function folderGroups(project: Project): { folder: string | undefined; boards: Board[] }[] {
  const groups = new Map<string | undefined, Board[]>([[undefined, []]]);
  for (const b of project.boards) groups.set(b.folder, [...(groups.get(b.folder) ?? []), b]);
  return [...groups].filter(([, boards]) => boards.length).map(([folder, boards]) => ({ folder, boards }));
}
