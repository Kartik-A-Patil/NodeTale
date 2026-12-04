import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactFlowInstance } from 'reactflow';
import type { EdgeData, NodeData, Project } from '../models/story';
import type { ViewMode } from '../components/views/viewModes';
import { type CanvasEdge, type CanvasNode, toStoryEdge, toStoryNode } from '../adapters/reactFlow';
import { isCollapsed } from '../core/canvas/foldSections';
import { throughPortal } from '../motion/travel';
import { requestFlash } from '../motion/CanvasMotion';

interface Args {
  project: Project;
  nodes: CanvasNode[];
  edges: CanvasEdge[];
  setNodes: React.Dispatch<React.SetStateAction<CanvasNode[]>>;
  setProject: React.Dispatch<React.SetStateAction<Project>>;
  getLiveProject: () => Project;
}

/** Moving around a story: which view is open, and going to a node on any board. */
export function useStoryNavigation({ project, nodes, edges, setNodes, setProject, getLiveProject }: Args) {
  const [viewMode, setViewModeState] = useState<ViewMode>('flow');
  const [reactFlowInstance, setReactFlowInstance] = useState<ReactFlowInstance<NodeData, EdgeData> | null>(null);

  // Leaving Flow unmounts the canvas; dropping the instance means focusNode's
  // effect waits for the fresh one (onInit) instead of using a dead viewport.
  // When a story view opens a node, the canvas mounts centred on that node, so
  // its usual fit-everything-on-mount must not run (it would win the race).
  const [focusOnMount, setFocusOnMount] = useState(false);
  const setViewMode = useCallback((mode: ViewMode) => {
    setViewModeState((prev) => {
      if (prev === 'flow' && mode !== 'flow') {
        setReactFlowInstance(null);
        setFocusOnMount(false);
      }
      return mode;
    });
  }, []);

  // Story views read the live canvas (the active board's nodes/edges), not
  // project.boards, which only catches up on autosave.
  const viewProject = useMemo(
    () => (viewMode === 'flow' ? null : {
      ...project,
      boards: project.boards.map((b) => (b.id === project.activeBoardId ? {
        ...b,
        nodes: nodes.map(toStoryNode),
        edges: edges.map(toStoryEdge),
      } : b)),
    }),
    [viewMode, project, nodes, edges]
  );

  // Open a node on the canvas from a story view: switch board if needed, back
  // to Flow, then select + centre it once the canvas and node are ready.
  // State, not a ref: focusing a node that's already on the open board (Find)
  // changes nothing else, and the effect below must still run.
  const [pendingFocus, setPendingFocus] = useState<string | null>(null);
  const focusTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const focusNode = useCallback((nodeId: string) => {
    const live = getLiveProject();
    const board = live.boards.find((b) => b.nodes.some((n) => n.id === nodeId));
    setPendingFocus(nodeId);
    setFocusOnMount(true);
    if (board && board.id !== live.activeBoardId) setProject((p) => ({ ...p, activeBoardId: board.id }));
    setViewMode('flow');
  }, [getLiveProject, setProject, setViewMode]);

  /** Going to a node on another board (a portal, a problem, a use) is a journey. */
  const goTo = useCallback((nodeId: string) => {
    const live = getLiveProject();
    const board = live.boards.find((b) => b.nodes.some((n) => n.id === nodeId));
    if (!board || board.id === live.activeBoardId) return focusNode(nodeId);
    throughPortal(
      () => focusNode(nodeId),
      () => !!document.querySelector(`.react-flow__node[data-id="${CSS.escape(nodeId)}"]`),
      () => setTimeout(() => requestFlash([nodeId]), 150),
    );
  }, [getLiveProject, focusNode]);

  useEffect(() => {
    const id = pendingFocus;
    if (!id || viewMode !== 'flow' || !reactFlowInstance || !nodes.some((n) => n.id === id)) return;
    setPendingFocus(null);
    setNodes((nds) => {
      // Collapsed sections around it open, or there'd be nothing to see.
      const around = new Set<string>();
      for (let at = nds.find((n) => n.id === id)?.parentNode; at && !around.has(at); at = nds.find((n) => n.id === at)?.parentNode) around.add(at);
      return nds.map((n) => {
        const node = around.has(n.id) && isCollapsed(n) ? { ...n, data: { ...n.data, collapsed: false } } : n;
        return n.selected || n.id === id ? { ...node, selected: n.id === id } : node;
      });
    });
    // Give ReactFlow a frame to measure the freshly mounted nodes. A node
    // outside the viewport was never rendered (culling), so it has no size and
    // fitView would ignore it: centre on its stored position instead.
    const timer = setTimeout(() => {
      const node = reactFlowInstance.getNode(id);
      if (node?.width && node.height) {
        reactFlowInstance.fitView({ nodes: [{ id }], duration: 400, padding: 0.5, maxZoom: 1.5 });
      } else if (node) {
        const at = node.positionAbsolute ?? node.position;
        reactFlowInstance.setCenter(at.x + 125, at.y + 75, { zoom: 1.1, duration: 400 });
      }
    }, 60);
    // Not cleared on re-run: selecting the node above changes `nodes`, which
    // re-runs this effect and would cancel the centring before it happens.
    focusTimerRef.current = timer;
  }, [pendingFocus, viewMode, reactFlowInstance, nodes, setNodes]);
  useEffect(() => () => clearTimeout(focusTimerRef.current), []);

  return { viewMode, setViewMode, reactFlowInstance, setReactFlowInstance, focusOnMount, viewProject, focusNode, goTo };
}
