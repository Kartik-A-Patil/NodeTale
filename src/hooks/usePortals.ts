import { useEffect, useMemo, useState } from 'react';
import type { Edge } from 'reactflow';
import { CanvasNode, toStoryEdge, toStoryNode } from '../adapters/reactFlow';
import { portalChips, sameBoardPortals } from '../core/boards/portals';
import { Project } from '../models/story';
import { createPortalStore } from '../editor/portalStore';
import { useNodeContent } from './useNodeContent';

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
