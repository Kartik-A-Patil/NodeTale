// Reduces the canvas to just what a layout depends on. The preview recomputes
// only when this changes, not on every keystroke from a live peer.
import { autoEdgeLabel, edgeLabelWidth, manualEdgeLabel } from '../../utils/edgeLabel';
import { Branch } from '../../models/story';
import { storyLinks } from './storyLinks';
import { Item, Link } from './types';

interface InputNode {
  id: string;
  type?: string;
  parentNode?: string;
  position: { x: number; y: number };
  width?: number | null;
  height?: number | null;
  style?: { width?: unknown; height?: unknown };
  data?: object;
}

interface InputEdge {
  source: string;
  target: string;
  sourceHandle?: string | null;
  label?: unknown;
  data?: Record<string, unknown>;
}

const px = (v: unknown) => (typeof v === 'number' ? v : undefined);

/** A section's size is what it's set to; anything else is as big as it's drawn. */
export const sizeOf = (n: InputNode) =>
  n.type === 'sectionNode'
    ? { width: px(n.style?.width) ?? n.width, height: px(n.style?.height) ?? n.height }
    : { width: n.width, height: n.height };

/** `edges` as drawn, so the room left for each label matches the screen. */
export function layoutInput(nodes: InputNode[], edges: InputEdge[], below: (id: string) => number = () => 0): { items: Item[]; links: Link[] } {
  const items = nodes.map((n) => {
    const size = sizeOf(n) as { width: number; height: number };
    return { id: n.id, type: n.type ?? '', parentId: n.parentNode, x: n.position.x, y: n.position.y, width: size.width, height: size.height + below(n.id) };
  });
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const labelled = edges.map((e) => {
    const source = byId.get(e.source), target = byId.get(e.target);
    const resolved = e.data?.autoResolvedLabel;
    const text = e.data?.manualLabel
      ? manualEdgeLabel(e as Parameters<typeof manualEdgeLabel>[0]) ?? ''
      : typeof resolved === 'string' ? resolved
      : autoEdgeLabel(source && { type: source.type, branches: (source.data as { branches?: Branch[] })?.branches }, target?.data as { label?: string }, e.sourceHandle);
    return { source: e.source, target: e.target, labelWidth: edgeLabelWidth(text) };
  });
  return { items, links: storyLinks(nodes, labelled) };
}
