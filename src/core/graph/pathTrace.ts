/** Every node that can lead to `id`, and every node reachable from it (`id` itself excluded). */
export function tracePath(links: { source: string; target: string }[], id: string): { before: Set<string>; after: Set<string> } {
  const walk = (from: 'source' | 'target', to: 'source' | 'target') => {
    const next = new Map<string, string[]>();
    for (const l of links) next.set(l[from], [...(next.get(l[from]) ?? []), l[to]]);
    const seen = new Set<string>();
    const queue = [id];
    for (let i = 0; i < queue.length; i++) {
      for (const n of next.get(queue[i]) ?? []) {
        if (!seen.has(n) && n !== id) {
          seen.add(n);
          queue.push(n);
        }
      }
    }
    return seen;
  };
  return { before: walk('target', 'source'), after: walk('source', 'target') };
}
