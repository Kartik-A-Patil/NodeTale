// The pure half of canvas readability: how much detail a zoom shows, and what
// is in focus. Applied to the canvas by components/nodes/CanvasReadability.

/** full: the whole card. mid: title, picture and status. far: titles and lines. */
export type ZoomLevel = 'full' | 'mid' | 'far';

const MID_BELOW = 0.6;
const FAR_BELOW = 0.3;
/** A level is only left this far past its threshold, so it can't flicker. */
const SLACK = 0.02;

export function zoomLevel(zoom: number, previous: ZoomLevel): ZoomLevel {
  if (zoom < FAR_BELOW + (previous === 'far' ? SLACK : -SLACK)) return 'far';
  return zoom < MID_BELOW + (previous === 'full' ? -SLACK : SLACK) ? 'mid' : 'full';
}

const STEP = Math.log(1.12);

/** About 1 / zoom, in steps, for text that stays one size on screen. Rounds the
 *  zoom down a step (so text is never smaller than asked), and changes only a
 *  couple of dozen times over the whole zoom range. */
export function inverseZoom(zoom: number): number {
  const stepped = 0.1 * Math.exp(STEP * Math.floor(Math.log(zoom / 0.1) / STEP));
  return Math.max(1, 1 / stepped);
}

interface FocusNode { id: string; selected?: boolean; dragging?: boolean; parentNode?: string }
interface FocusEdge { id: string; source: string; target: string; selected?: boolean }

/** The selection and its direct connections; null when nothing should dim
 *  (nothing selected, or a drag under way). */
export function focusSet(nodes: FocusNode[], edges: FocusEdge[]) {
  if (nodes.some((n) => n.dragging)) return null;
  const chosen = new Set(nodes.filter((n) => n.selected).map((n) => n.id));
  if (!chosen.size && !edges.some((e) => e.selected)) return null;
  const parents = new Map(nodes.map((n) => [n.id, n.parentNode]));
  const insideChosen = (id: string) => {
    for (let at = parents.get(id); at; at = parents.get(at)) if (chosen.has(at)) return true;
    return false;
  };
  // What a selected section holds is selected with it.
  for (const n of nodes) if (insideChosen(n.id)) chosen.add(n.id);

  const lit = new Set(chosen);
  const litEdges = new Set<string>();
  for (const e of edges) {
    if (!e.selected && !chosen.has(e.source) && !chosen.has(e.target)) continue;
    litEdges.add(e.id);
    lit.add(e.source);
    lit.add(e.target);
  }
  // A section around something in focus stays bright too.
  for (const id of [...lit]) for (let at = parents.get(id); at; at = parents.get(at)) lit.add(at);
  return { nodes: lit, edges: litEdges };
}
