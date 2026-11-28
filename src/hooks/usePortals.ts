import { useEffect, useMemo, useState } from 'react';
import type { Edge } from 'reactflow';
import { CanvasNode, toStoryEdge, toStoryNode } from '../adapters/reactFlow';
import { isChipEdge, portalChips } from '../core/boards/portals';
import { Project } from '../models/story';
import { createPortalStore } from '../editor/portalStore';
import { useNodeContent } from './useNodeContent';

/** This board's connections that are drawn as chips although both ends are here. */
function sameBoardPortals(nodes: CanvasNode[], edges: Edge[]): string[] {
  const marked = edges.filter((e) => e.data?.portal);
  if (!marked.length) return [];
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const rects = new Map(nodes.map((n) => {
    let { x, y } = n.position;
    for (let p = n.parentNode && byId.get(n.parentNode), hops = 0; p && hops < nodes.length; p = p.parentNode ? byId.get(p.parentNode) : undefined, hops++) {
      x += p.position.x;
      y += p.position.y;
    }
    return [n.id, { x, y, width: n.width ?? 250, height: n.height ?? 150 }];
  }));
  const solid = nodes.filter((n) => n.type !== 'sectionNode' && n.type !== 'commentNode' && n.type !== 'annotationNode');
  return marked.filter((e) => {
    const source = rects.get(e.source), target = rects.get(e.target);
    return !!source && !!target && isChipEdge(e.data.portal, source, target, solid.filter((n) => n.id !== e.source && n.id !== e.target).map((n) => rects.get(n.id)!));
  }).map((e) => e.id);
}

/** Portal chips for the open board, and the connections left to draw as lines. */
export function usePortals(project: Project, nodes: CanvasNode[], edges: Edge[]) {
  const [store] = useState(createPortalStore);
  // Positions only matter for which links become chips; the key changes only
  // when that answer does, so a drag doesn't rebuild the chips.
  const shownKey = useMemo(() => sameBoardPortals(nodes, edges).join('\n'), [nodes, edges]);
  const content = useNodeContent(nodes);

  const chips = useMemo(() => portalChips(
    { ...project, boards: project.boards.map((b) => (b.id === project.activeBoardId ? { ...b, nodes: content.map(toStoryNode), edges: edges.map(toStoryEdge) } : b)) },
    project.activeBoardId,
    new Set(shownKey.split('\n')),
  ), [project, content, edges, shownKey]);
  useEffect(() => store.set(new Map(chips)), [store, chips]);

  const lines = useMemo(() => {
    const here = new Set(content.map((n) => n.id));
    const shown = new Set(shownKey.split('\n'));
    // A line needs both ends on this board; portals have only one.
    const local = edges.filter((e) => here.has(e.source) && here.has(e.target));
    if (local.length === edges.length && !local.some((e) => shown.has(e.id))) return edges;
    return local.map((e) => (shown.has(e.id) ? { ...e, hidden: true } : e));
  }, [edges, content, shownKey]);

  return { store, chips, lines };
}
