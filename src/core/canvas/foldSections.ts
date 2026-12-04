// A collapsed section is drawn as one small card: what it holds is hidden, and
// connections that crossed its frame end on the card instead. Only drawn so;
// the story itself doesn't change.

interface FoldNode { id: string; type?: string; parentNode?: string; hidden?: boolean; data: object }
interface FoldEdge { id: string; source: string; target: string; sourceHandle?: string | null; targetHandle?: string | null; updatable?: unknown }

export const isCollapsed = (n: FoldNode) => n.type === 'sectionNode' && 'collapsed' in n.data && !!n.data.collapsed;

/** The same lists back when nothing is collapsed. */
export function foldSections<N extends FoldNode, E extends FoldEdge>(nodes: N[], edges: E[]): { nodes: N[]; edges: E[] } {
  const closed = new Set(nodes.filter(isCollapsed).map((n) => n.id));
  // `hidden` can linger on a node whose section was opened again.
  if (!closed.size && !nodes.some((n) => n.hidden)) return { nodes, edges };
  const parents = new Map(nodes.map((n) => [n.id, n.parentNode]));
  /** The outermost collapsed section around a node, or the node itself. */
  const shownAs = (id: string) => {
    let out = id;
    for (let at = parents.get(id), hops = 0; at && hops < nodes.length; at = parents.get(at), hops++) if (closed.has(at)) out = at;
    return out;
  };
  const seen = new Set<string>();
  return {
    nodes: nodes.map((n) => {
      const hidden = shownAs(n.id) !== n.id;
      return !!n.hidden === hidden ? n : { ...n, hidden };
    }),
    edges: edges.flatMap((e) => {
      const source = shownAs(e.source), target = shownAs(e.target);
      if (source === e.source && target === e.target) return [e];
      // Inside the section, or one more between the same two cards.
      const pair = `${source}>${target}`;
      if (source === target || seen.has(pair)) return [];
      seen.add(pair);
      return [{ ...e, source, target, updatable: false,
        sourceHandle: source === e.source ? e.sourceHandle : null, targetHandle: target === e.target ? e.targetHandle : null }];
    }),
  };
}
