import ReactFlow, { Background, BackgroundVariant, MiniMap, PanOnScrollMode, type ReactFlowProps } from 'reactflow';
import type { CanvasEdge, CanvasNode } from '../../adapters/reactFlow';
import type { MotionLevel } from '../../core/motion/motion';
import { nodeTypes, edgeTypes } from '../flowConfig';
import { ConnectionLine } from '../edge/ConnectionLine';
import { CanvasMotion } from '../../motion/CanvasMotion';
import { CanvasReadability } from '../nodes/CanvasReadability';

const CULL_ABOVE = 150;
// Outside the component: React Flow takes a new array or object as a change.
const FIT_VIEW = { minZoom: 0.5 };
const PRO_OPTIONS = { hideAttribution: true };
const MULTI_SELECT_KEYS = ['Control', 'Meta'];
const PAN_WITH_ANY = [0, 1, 2];
const PAN_WITH_OTHERS = [1, 2];
const SNAP_GRID: [number, number] = [20, 20];

type Handlers = Pick<ReactFlowProps,
  'onNodesChange' | 'onEdgesChange' | 'onConnect' | 'onConnectStart' | 'onConnectEnd' | 'onReconnect' | 'onNodeDragStop' | 'onNodeDragStart'
  | 'onNodeContextMenu' | 'onEdgeContextMenu' | 'onPaneContextMenu' | 'onPaneClick' | 'onInit' | 'onDragOver' | 'onDrop'>;

/** The board itself: React Flow with the app's settings and its overlays. */
export function FlowCanvas({ on, nodes, edges, lines, readingEdges, nodeCount, previewing, locked, panMode, snap, fitOnMount, minimap, minimapBottom, narrow, motion, historyStep, pathShown, simplify }: {
  on: Handlers;
  nodes: CanvasNode[];
  edges: CanvasEdge[];
  /** Connections drawn as lines (the rest are portal chips). */
  lines: CanvasEdge[];
  /** Every connection, for the readability overlay. */
  readingEdges: CanvasEdge[];
  nodeCount: number;
  previewing: boolean;
  locked: boolean;
  panMode: boolean;
  snap: boolean;
  fitOnMount: boolean;
  minimap: boolean;
  minimapBottom: number;
  narrow: boolean;
  motion: MotionLevel;
  historyStep: number;
  pathShown: boolean;
  simplify: boolean;
}) {
  return (
    <ReactFlow
      {...on}
      nodes={nodes}
      edges={edges}
      connectionLineComponent={ConnectionLine}
      onNodeContextMenu={previewing ? undefined : on.onNodeContextMenu}
      onEdgeContextMenu={previewing ? undefined : on.onEdgeContextMenu}
      onPaneContextMenu={previewing ? undefined : on.onPaneContextMenu}
      onDrop={locked ? undefined : on.onDrop}
      elementsSelectable={!previewing}
      // Big boards need to zoom out further than the default to be seen whole.
      minZoom={0.1}
      nodeTypes={nodeTypes}
      edgeTypes={edgeTypes}
      fitView={fitOnMount}
      // Opening a board still stops at 50%, so nodes stay readable.
      fitViewOptions={FIT_VIEW}
      proOptions={PRO_OPTIONS}
      className={`bg-[#0f0f11] ${previewing ? 'nt-layout-preview' : ''}`}
      multiSelectionKeyCode={MULTI_SELECT_KEYS}
      selectionOnDrag={!panMode}
      panOnDrag={panMode ? PAN_WITH_ANY : PAN_WITH_OTHERS}
      panOnScroll={true}
      panOnScrollMode={PanOnScrollMode.Free}
      connectionRadius={40}
      elevateNodesOnSelect={false}
      // Culling unmounts nodes as they leave the view, so panning keeps
      // remounting them; only worth it once a board is big enough.
      // A layout preview draws everything, to measure it.
      onlyRenderVisibleElements={nodeCount > CULL_ABOVE && !previewing}
      snapToGrid={snap}
      snapGrid={SNAP_GRID}
      nodesDraggable={!locked}
      nodesConnectable={!locked}
      edgesUpdatable={!locked}
      deleteKeyCode={locked ? null : undefined}
    >
      <Background color="#52525b" gap={20} size={1} variant={BackgroundVariant.Dots} />
      <CanvasMotion level={motion} nodes={nodes} edges={lines} historyStep={historyStep} paused={previewing} />
      <CanvasReadability nodes={nodes} edges={readingEdges} focusOff={pathShown || previewing} simplify={simplify} />
      {minimap && (
        <MiniMap position="bottom-right" style={{ bottom: minimapBottom, ...(narrow && { width: 140, height: 100 }) }} pannable zoomable ariaLabel="Board overview"
          className="!right-3 !m-0 overflow-hidden !rounded-xl !border !border-nt-line !bg-nt-surface"
          maskColor="oklch(0.1 0.005 55 / 0.6)" nodeColor="oklch(0.6 0.01 55)" nodeBorderRadius={4} />
      )}
    </ReactFlow>
  );
}
