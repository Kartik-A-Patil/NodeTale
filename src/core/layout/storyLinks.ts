import { Link } from './types';

type LinkNode = { id: string; type?: string; data?: { jumpTargetId?: string } };

/** What orders the story on one board: its connections, plus each Jump to its target. */
export function storyLinks(nodes: LinkNode[], edges: { source: string; target: string; labelWidth?: number }[]): Link[] {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const jumps = nodes
    .filter((n) => n.type === 'jumpNode' && n.data?.jumpTargetId)
    .map((n) => ({ source: n.id, target: n.data!.jumpTargetId!, labelWidth: undefined }));
  return [...edges, ...jumps]
    .filter((l) => l.source !== l.target && byId.has(l.source) && byId.has(l.target))
    .map(({ source, target, labelWidth }) => ({ source, target, labelWidth, sourceType: byId.get(source)!.type }));
}
