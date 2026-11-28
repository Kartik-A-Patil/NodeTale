// Arranges one flat set of boxes. dagre orders them and reduces crossings; this
// handles what it doesn't: loops (Start stays first) and separate groups.
import { Graph, layout } from '@dagrejs/dagre';
import { Box, Direction, Link, Positions, Spacing } from './types';

export const SPACING: Record<Spacing, { node: number; rank: number }> = {
  compact: { node: 32, rank: 80 },
  normal: { node: 48, rank: 120 },
  roomy: { node: 80, rank: 180 },
};
const LABEL_HEIGHT = 24;

/** The links that close a loop, found by walking the story from Start. */
function loopLinks(ids: string[], links: Link[], startId?: string | null): Set<Link> {
  const out = new Map<string, Link[]>(ids.map((id) => [id, []]));
  const hasIncoming = new Set<string>();
  for (const l of links) {
    out.get(l.source)!.push(l);
    hasIncoming.add(l.target);
  }
  const roots = [...(startId && out.has(startId) ? [startId] : []), ...ids.filter((id) => !hasIncoming.has(id)), ...ids];
  const back = new Set<Link>();
  const state = new Map<string, 'open' | 'done'>();
  for (const root of roots) {
    if (state.has(root)) continue;
    const stack = [{ id: root, i: 0 }];
    state.set(root, 'open');
    while (stack.length) {
      const top = stack[stack.length - 1];
      const link = out.get(top.id)![top.i++];
      if (!link) {
        state.set(top.id, 'done');
        stack.pop();
      } else if (state.get(link.target) === 'open') back.add(link);
      else if (!state.has(link.target)) {
        state.set(link.target, 'open');
        stack.push({ id: link.target, i: 0 });
      }
    }
  }
  return back;
}

/** Groups of ids joined by any link, in the order their first id appears. */
function components(ids: string[], links: Link[]): string[][] {
  const near = new Map<string, string[]>(ids.map((id) => [id, []]));
  for (const l of links) {
    near.get(l.source)!.push(l.target);
    near.get(l.target)!.push(l.source);
  }
  const seen = new Set<string>();
  return ids.flatMap((id) => {
    if (seen.has(id)) return [];
    seen.add(id);
    const group = [id];
    for (let i = 0; i < group.length; i++) {
      for (const n of near.get(group[i])!) {
        if (!seen.has(n)) {
          seen.add(n);
          group.push(n);
        }
      }
    }
    return [group];
  });
}

/**
 * Top-left positions for the boxes. Story order runs in `direction`; groups that
 * aren't connected are stacked across it, Start's first. The result keeps the
 * boxes' top-left corner.
 */
export function layoutGraph(boxes: Box[], links: Link[], opts: { direction: Direction; spacing: Spacing; startId?: string | null }): Positions {
  const result: Positions = new Map();
  if (boxes.length === 0) return result;
  const lr = opts.direction === 'LR';
  const gap = SPACING[opts.spacing];
  const byId = new Map(boxes.map((b) => [b.id, b]));
  // Current order across the flow settles ties, so tidying twice changes nothing.
  const ids = [...boxes]
    .sort((a, b) => (lr ? a.y - b.y || a.x - b.x : a.x - b.x || a.y - b.y) || a.id.localeCompare(b.id))
    .map((b) => b.id);
  const rank = new Map(ids.map((id, i) => [id, i]));
  const inside = links
    .filter((l) => l.source !== l.target && byId.has(l.source) && byId.has(l.target))
    .sort((a, b) => rank.get(a.source)! - rank.get(b.source)! || rank.get(a.target)! - rank.get(b.target)!);
  const back = loopLinks(ids, inside, opts.startId);

  const groups = components(ids, inside).sort((a, b) => Number(b.includes(opts.startId ?? '')) - Number(a.includes(opts.startId ?? '')));
  let offset = 0;
  for (const group of groups) {
    const members = new Set(group);
    const g = new Graph({ multigraph: true });
    g.setGraph({ rankdir: opts.direction, nodesep: gap.node, ranksep: gap.rank, edgesep: gap.node / 2 });
    g.setDefaultEdgeLabel(() => ({}));
    for (const id of ids) if (members.has(id)) g.setNode(id, { width: byId.get(id)!.width, height: byId.get(id)!.height });
    inside.forEach((l, i) => {
      if (!members.has(l.source)) return;
      // A loop goes in reversed: it keeps its label room without pushing anything back.
      const [from, to] = back.has(l) ? [l.target, l.source] : [l.source, l.target];
      g.setEdge(from, to, { width: l.labelWidth ?? 0, height: LABEL_HEIGHT, labelpos: 'c' }, `e${i}`);
    });
    layout(g);

    const placed = group.map((id) => {
      const n = g.node(id) as { x: number; y: number };
      return { id, x: n.x - byId.get(id)!.width / 2, y: n.y - byId.get(id)!.height / 2 };
    });
    const left = Math.min(...placed.map((p) => p.x));
    const top = Math.min(...placed.map((p) => p.y));
    let across = 0;
    for (const p of placed) {
      const x = p.x - left + (lr ? 0 : offset);
      const y = p.y - top + (lr ? offset : 0);
      result.set(p.id, { x, y });
      across = Math.max(across, lr ? y + byId.get(p.id)!.height : x + byId.get(p.id)!.width);
    }
    offset = across + gap.node * 2;
  }

  const originX = Math.min(...boxes.map((b) => b.x));
  const originY = Math.min(...boxes.map((b) => b.y));
  for (const [id, p] of result) result.set(id, { x: Math.round(originX + p.x), y: Math.round(originY + p.y) });
  return result;
}
