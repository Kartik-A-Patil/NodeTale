import { Edge, MarkerType, Node } from 'reactflow';
import { EdgeData, NodeData, StoryEdge, StoryNode, DEFAULT_EDGE_STROKE } from '../models/story';

export type CanvasNode = Node<NodeData>;
export type CanvasEdge = Edge<EdgeData>;

// Fields only some node types carry, read from any node.
export const nodeText = (data: NodeData): string | undefined =>
  'content' in data && typeof data.content === 'string' ? data.content : 'text' in data ? data.text : undefined;
export const nodeAssetIds = (data: NodeData): string[] => ('assets' in data && data.assets) || [];
export const nodeDate = (data: NodeData): string | undefined => ('date' in data ? data.date : undefined);

/** What every connection looks like on the canvas unless the author changed it.
 *  Not stored per edge: filled in here on load, and by new connections. */
export const EDGE_DEFAULTS = {
  type: 'floating',
  animated: false,
  markerEnd: { type: MarkerType.ArrowClosed, width: 20, height: 20 },
  style: { stroke: DEFAULT_EDGE_STROKE },
} satisfies Partial<Edge>;

export const toCanvasNode = (node: StoryNode): CanvasNode => ({
  ...node,
  type: node.type,
  position: { ...node.position },
  data: { ...node.data },
  selected: false,
});

export const toStoryNode = (node: CanvasNode): StoryNode => ({
  id: node.id,
  type: node.type as StoryNode['type'],
  position: { ...node.position },
  data: { ...node.data },
  ...(node.parentNode ? { parentNode: node.parentNode } : {}),
  ...(node.extent ? { extent: node.extent } : {}),
  ...(typeof node.width === 'number' ? { width: node.width } : {}),
  ...(typeof node.height === 'number' ? { height: node.height } : {}),
  ...(typeof node.zIndex === 'number' ? { zIndex: node.zIndex } : {}),
  ...(node.style ? { style: node.style as StoryNode['style'] } : {}),
} as StoryNode);

export const toCanvasEdge = (edge: StoryEdge): Edge => ({
  ...EDGE_DEFAULTS,
  ...edge,
  type: edge.type || EDGE_DEFAULTS.type,
  // Saves from before this always had the arrow and an `animated` flag.
  animated: false,
  markerEnd: EDGE_DEFAULTS.markerEnd,
  style: edge.style ?? EDGE_DEFAULTS.style,
});

export const toStoryEdge = (edge: CanvasEdge): StoryEdge => ({
  id: edge.id,
  source: edge.source,
  target: edge.target,
  ...(edge.sourceHandle != null ? { sourceHandle: edge.sourceHandle } : {}),
  ...(edge.targetHandle != null ? { targetHandle: edge.targetHandle } : {}),
  ...(edge.type ? { type: edge.type } : {}),
  ...(typeof edge.label === 'string' ? { label: edge.label } : {}),
  ...(edge.style ? { style: edge.style as StoryEdge['style'] } : {}),
  ...(edge.data ? { data: edge.data } : {}),
});

/** The canvas throws on a node whose section isn't there (damaged data, or a
 *  live peer's delete arriving first): draw such a node loose. Same list back
 *  when there's nothing to fix. */
export const withoutMissingParents = (nodes: CanvasNode[]): CanvasNode[] => {
  const ids = new Set(nodes.map((n) => n.id));
  const missing = (n: CanvasNode) => !!n.parentNode && !ids.has(n.parentNode);
  return nodes.some(missing) ? nodes.map((n) => (missing(n) ? { ...n, parentNode: undefined, extent: undefined } : n)) : nodes;
};

/** Same nodes saying the same things, wherever they sit. A drag or pan hands
 *  over new node objects every frame but keeps each node's `data`, so work that
 *  depends only on content can skip those frames. */
export const sameNodeContent = (a: Node[], b: Node[]) =>
  a === b || (a.length === b.length && a.every((n, i) => n.id === b[i].id && n.type === b[i].type && n.data === b[i].data));
