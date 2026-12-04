import React, { useState, useRef, useMemo, useCallback, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { resolveProjectId } from '../services/storageService';
import { useStable } from '../hooks/useStable';
import { useBarBoards } from '../hooks/useBarBoards';
import { TooltipProvider } from './ui/tooltip';
import type { EditorAction } from '../editor/shortcuts/types';
import type { FindableNode } from './editor/BoardDock';
import { useEditorSession } from '../hooks/useEditorSession';
import { useBoardActions } from '../hooks/useBoardActions';
import { useArrange } from '../hooks/useArrange';
import { LINKS_OUT, useEditorActions } from '../hooks/useEditorActions';
import ReactFlow, { Background, MiniMap, ReactFlowProvider, BackgroundVariant, ReactFlowInstance, Viewport, OnConnectStartParams, PanOnScrollMode } from 'reactflow';
import ContextMenu from './ContextMenu';
import { AssetSelectorModal } from './modals/AssetSelectorModal';
import { ExportProjectModal } from './modals/ExportProjectModal';
import { ShareDialog } from './share/ShareDialog';
import { HelpModal } from './modals/HelpModal';
import { ViewMode } from './views/viewModes';
import { EditorTopBar, PanelId } from './editor/EditorTopBar';
import { SidePanel } from './editor/SidePanel';
import { BoardDock } from './editor/BoardDock';
import { useFlowLogic } from '../hooks/useFlowLogic';
import { useNarrow } from './ui/useWindowWidth';
import { useResolvedEdgeLabels } from '../hooks/useResolvedEdgeLabels';
import { useNodeContent } from '../hooks/useNodeContent';
import { SharePanel } from './share/SharePanel';
import NotFound from './NotFound';
import { liveSession } from '../services/liveSession';
import { useContextMenu } from '../hooks/useContextMenu';
import { useDragAndDrop } from '../hooks/useDragAndDrop';
import { useMenuOptions } from '../hooks/useMenuOptions';
import { deleteElementsCommand } from '../editor/commands/deleteElementsCommand';
import { nodeTypes as initialNodeTypes, edgeTypes as initialEdgeTypes } from './flowConfig';
import { KEYS } from '../editor/shortcuts/keymap';
import { Project, isStartNode } from '../models/story';
import { useShortcuts } from '../editor/shortcuts/useShortcuts';
import { CommandPalette } from './CommandPalette';
import { EditorContext } from '../editor/EditorContext';
import { useNodeStatusStore } from '../editor/nodeStatusStore';
import { markProjectOpened, useLocalPref } from '../utils/localPrefs';
import { linkProblems, validateProject } from '../core/validation/Validator';
import { AlignMode } from '../core/layout/arrange';
import { NodeTypeKey } from '../core/nodes/nodeRegistry';
import { useLayoutPreview } from '../hooks/useLayoutPreview';
import { LayoutPreviewBar } from './editor/LayoutPreviewBar';
import { tracePath } from '../core/graph/pathTrace';
import { storyLinks } from '../core/layout/storyLinks';
import { withPathHighlight } from './pathHighlight';
import { CanvasReadability } from './nodes/CanvasReadability';
import { usePortals } from '../hooks/usePortals';
import { PortalContext } from '../editor/portalStore';
import { LinkRequest, LinkSceneDialog } from './modals/LinkSceneDialog';
import { resolveJump } from '../core/boards/convertJumps';
import { resolveJumpCommand } from '../editor/commands/resolveJumpCommand';
import { alreadyLinked } from '../editor/commands/connectEdgeCommand';
import { CanvasMotion, requestFlash } from '../motion/CanvasMotion';
import { markDraggedConnection } from '../motion/animate';
import { ConnectionLine } from './edge/ConnectionLine';
import { useGlide } from '../motion/useGlide';
import { fadeToView, throughPortal, travel } from '../motion/travel';
import { useMotionLevel } from '../motion/useMotionLevel';
import { useExit } from '../motion/useExit';
import { withAttachedAsset } from '../utils/nodeAssets';
import { CanvasNode, toStoryEdge, toStoryNode, withoutMissingParents } from '../adapters/reactFlow';

// Loaded on demand: play mode isn't needed until the author presses Play, and
// the story views (with d3) until one is opened.
const PlayMode = React.lazy(() => import('./PlayMode'));
const CULL_ABOVE = 150;
// Outside the component: React Flow takes a new array or object as a change.
const FIT_VIEW = { minZoom: 0.5 };
const PRO_OPTIONS = { hideAttribution: true };
const MULTI_SELECT_KEYS = ['Control', 'Meta'];
const PAN_WITH_ANY = [0, 1, 2];
const PAN_WITH_OTHERS = [1, 2];
const SNAP_GRID: [number, number] = [20, 20];
const NOTHING = () => {};
const NO_ACTIONS: EditorAction[] = [];
const NOTHING_TO_FIND: FindableNode[] = [];
const StoryViews = React.lazy(() => import('./views/StoryViews'));

function ProjectEditor() {
  const { projectId: requestedId } = useParams();
  // A link from before the project got its short id still opens it.
  const projectId = requestedId && resolveProjectId(requestedId);
  const [viewMode, setViewModeState] = useState<ViewMode>('flow');
  const [isPlaying, setIsPlaying] = useState(false);
  const [playStartNodeId, setPlayStartNodeId] = useState<string | null>(null);
  const [isConnecting, setIsConnecting] = useState(false);
  const [isPanMode, setIsPanMode] = useState(false);
  const [showAssetSelectorModal, setShowAssetSelectorModal] = useState(false);
  const [selectedNodeForAsset, setSelectedNodeForAsset] = useState<string | null>(null);
  const [showCommandPalette, setShowCommandPalette] = useState(false);
  const navigate = useNavigate();
  React.useEffect(() => {
    if (projectId && projectId !== requestedId) navigate(`/${projectId}`, { replace: true });
  }, [projectId, requestedId, navigate]);
  const [panel, setPanel] = useState<PanelId | null>(null);
  const [exporting, setExporting] = useState<Project | null>(null);
  const [sharing, setSharing] = useState<Project | null>(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const [findOpen, setFindOpen] = useState(false);
  const [minimap, setMinimap] = useLocalPref('nodetale:board:minimap', false);
  const [snap, setSnap] = useLocalPref('nodetale:board:snap', false);
  const [simplify, setSimplify] = useLocalPref('nodetale:board:simplifyZoomedOut', false);
  const [locked, setLocked] = useState(false);
  const [highlight, setHighlight] = useState(false);
  const [dockTop, setDockTop] = useState(54);
  const narrow = useNarrow();
  /** A short message under Play. `kind` is what it's about (also for tests). */
  const [notice, setNotice] = useState<{ kind: string; text: string } | null>(null);

  const reactFlowWrapper = useRef<HTMLDivElement>(null);
  const [reactFlowInstance, setReactFlowInstance] = useState<ReactFlowInstance | null>(null);

  const nodeTypes = useMemo(() => initialNodeTypes, []);
  const edgeTypes = useMemo(() => initialEdgeTypes, []);

  const sizeRefreshDone = React.useRef(false);

  const {
    nodes,
    edges,
    setNodes,
    setEdges,
    onNodesChange,
    onEdgesChange,
    onConnect,
    onReconnect,
    addNode,
    deleteNode,
    deleteEdge,
    updateNodeData,
    updateNode,
    updateEdge,
    updateEdgeData,
    updateEdgeColor,
    project,
    setProject,
    isInitializing,
    notFound,
    lastSaved,
    saveNow,
    getLiveProject,
    copySelected,
    pasteClipboard,
    hasClipboard,
    duplicateNodes,
    addConnectedScene,
    upgraded,
    undo: undoOnly,
    redo: redoOnly,
    canUndo,
    canRedo,
    onNodeDragStart,
    dragStartRef,
    ctx,
    executeCommand
  } = useFlowLogic(projectId);

  // A choice into a condition/jump node shows what the player actually lands
  // on, not that logic node's own name — see resolvedEdgeLabels. Only these
  // wrapped edges (not the real `edges`) go to the canvas and the edge menu.
  const edgesForCanvas = useResolvedEdgeLabels(nodes, edges, project);

  // Counted so the canvas can point out what an undo or redo changed.
  const [historyStep, setHistoryStep] = useState(0);
  const undo = useCallback(() => { setHistoryStep((n) => n + 1); undoOnly(); }, [undoOnly]);
  const redo = useCallback(() => { setHistoryStep((n) => n + 1); redoOnly(); }, [redoOnly]);
  const [motion, setMotion] = useMotionLevel();

  // Portals: connections shown as chips (always, when they cross boards).
  const portals = usePortals(project, nodes, edgesForCanvas);
  const [linking, setLinking] = useState<LinkRequest | null>(null);
  useEffect(() => { if (upgraded) setNotice({ kind: 'converted', text: upgraded }); }, [upgraded]);

  const { session, publish, sessionEnded, setSessionEnded } = useEditorSession({
    projectId, ready: !isInitializing, nodes, edges, setNodes, setEdges, project, setProject, getLiveProject,
  });

  // Keyed on the selected ids, not `nodes`: a drag changes `nodes` every frame,
  // and a fresh array here would rebuild editorActions (re-binding the global
  // keydown listener) and the context-menu callbacks on every frame.
  // For the dashboard's "Recently opened" sort (per device).
  React.useEffect(() => {
    if (!isInitializing && project.id) markProjectOpened(project.id);
  }, [isInitializing, project.id]);

  const selectedKey = nodes.filter(n => n.selected).map(n => n.id).join(',');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const selectedNodes = useMemo(() => nodes.filter(n => n.selected), [selectedKey]);

  // The hooks' callbacks are already stable; pass them through directly. (Wrapping
  // them in useCallback keyed on the hooks' return objects — new every render —
  // changed their identity each render, and ReactFlow hands onEdgeContextMenu to
  // every edge, so every edge re-rendered whenever the editor did.)
  const { menu, setMenu, onNodeContextMenu, onEdgeContextMenu: openEdgeMenu, onPaneContextMenu, onPaneClick } = useContextMenu(selectedNodes);
  const onEdgeContextMenu = useCallback((event: React.MouseEvent, edge: any) => {
    openEdgeMenu(event, edge);
    setEdges((eds) => eds.map((e) => e.id === edge.id ? { ...e, selected: false } : e));
  }, [openEdgeMenu, setEdges]);

  const { onDragOver, onNodeDragStop, onDrop } = useDragAndDrop(
    nodes,
    ctx,
    reactFlowInstance,
    reactFlowWrapper,
    executeCommand,
    dragStartRef
  );

  const nodeStatus = useNodeStatusStore(nodes, edges, getLiveProject, project.boards);
  // From the live canvas, not project.boards (which lags until autosave).
  const startId = nodes.find(isStartNode)?.id ?? null;
  const canPlay = startId !== null;

  // Tidy up: previewed on the canvas, stored only on Apply.
  const viewBeforePreview = useRef<Viewport | null>(null);
  const layoutPreview = useLayoutPreview({
    nodes, edges: edgesForCanvas, chips: portals.chips, startId, boardKey: `${project.activeBoardId}:${viewMode}`, ctx, execute: executeCommand,
    screen: () => reactFlowWrapper.current?.getBoundingClientRect() ?? { width: window.innerWidth, height: window.innerHeight },
    // The preview zooms to show itself; cancelling goes back to where you were.
    onCancel: () => { if (viewBeforePreview.current) reactFlowInstance?.setViewport(viewBeforePreview.current, { duration: 300 }); },
  });
  const previewing = layoutPreview.active;
  useEffect(() => {
    if (!previewing) return;
    viewBeforePreview.current = reactFlowInstance?.getViewport() ?? null;
    setMenu(null);
    setShowCommandPalette(false);
    setFindOpen(false);
  }, [previewing, setMenu]); // eslint-disable-line react-hooks/exhaustive-deps
  // Show the whole preview, again after each change of options.
  useEffect(() => {
    if (!layoutPreview.ready) return;
    const timer = setTimeout(() => reactFlowInstance?.fitView({ duration: 300, padding: 0.15 }), 50);
    return () => clearTimeout(timer);
  }, [layoutPreview.ready, layoutPreview.direction, layoutPreview.spacing, reactFlowInstance]);
  // The canvas holds the preview, so nothing it reports may reach the stored
  // nodes (a node's own setNodes call would send the previewed positions back).
  // Only first measurements get through.
  const previewReady = layoutPreview.ready;
  const handleNodesChange = useCallback((changes: Parameters<typeof onNodesChange>[0]) => {
    if (!previewing) onNodesChange(changes);
    else if (!previewReady) onNodesChange(changes.filter((c) => c.type === 'dimensions'));
  }, [onNodesChange, previewing, previewReady]);

  // A view-only guest in a live session: nothing here can change.
  const readOnly = !!session && !session.canEdit;
  const boardLocked = locked || readOnly || previewing;
  const frozen = readOnly || previewing;
  const editorContext = useMemo(() => {
    const noop = () => {};
    return frozen
      ? { variables: project.variables, assets: project.assets, updateNodeData: noop, updateNode: noop, updateEdge: noop, nodeStatus, readOnly: true }
      : { variables: project.variables, assets: project.assets, updateNodeData, updateNode, updateEdge, nodeStatus, readOnly: false };
  }, [project.variables, project.assets, updateNodeData, updateNode, updateEdge, nodeStatus, frozen]);

  const edgesRef = useRef(edges);
  edgesRef.current = edges;
  const focusRef = useRef<(id: string) => void>(() => {});
  const portalContext = useMemo(() => ({
    store: portals.store,
    edgeData: (id: string) => edgesRef.current.find((e) => e.id === id)?.data,
    edgeLabel: (id: string) => String(edgesRef.current.find((e) => e.id === id)?.label ?? ''),
    actions: {
      go: (id: string) => focusRef.current(id),
      remove: deleteEdge,
      showAsLine: (id: string) => updateEdgeData(id, { portal: false }),
      pickJumpTarget: (id: string) => setLinking({ source: id, mode: 'jump' as const }),
    },
  }), [portals.store, deleteEdge, updateEdgeData]);

  const onToolbarPlay = useCallback(() => { setPlayStartNodeId(null); setIsPlaying(true); }, []);
  // The single export: a dialog with the formats, fed the live canvas.
  const onToolbarExport = useCallback(() => setExporting(getLiveProject()), [getLiveProject]);
  // Only the host invites: a guest in someone's live session can't start sharing.
  const onToolbarShare = useCallback(() => {
    const s = liveSession.get();
    if (s && s.role === 'guest' && s.projectId === projectId) return;
    setSharing(getLiveProject());
  }, [getLiveProject, projectId]);

  const startPlayFromNode = React.useCallback((nodeId: string) => {
      setPlayStartNodeId(nodeId);
      setIsPlaying(true);
  }, []);

  // Snapshot of the live canvas taken when Play starts.
  const playProject = useMemo(() => (isPlaying ? getLiveProject() : null), [isPlaying, getLiveProject]);

  // Problems for the active board (the Problems panel and its badge).
  // Links cross boards, so their problems are listed wherever they are.
  const diagnostics = useMemo(() => [
    ...validateProject(project, { boardIds: [project.activeBoardId] }),
    ...linkProblems(project).filter((d) => d.boardId !== project.activeBoardId)
      .map((d) => ({ ...d, message: `${project.boards.find((b) => b.id === d.boardId)?.name}: ${d.message}` })),
  ], [project]);

  // The command palette's "Validate Project" action opens the Problems panel.
  React.useEffect(() => {
    const show = () => setPanel('problems');
    window.addEventListener('nodetale:show-problems', show);
    return () => window.removeEventListener('nodetale:show-problems', show);
  }, []);

  const { switchBoard, addBoard, publishBoard, duplicate, transfer } = useBoardActions({ setProject, getLiveProject, publish, ctx, executeCommand, setNotice });

  const openBoard = useCallback((id: string) => {
    switchBoard(id);
    setViewModeState('flow');
  }, [switchBoard]);

  /** Add a node in the middle of what's on screen. */
  const addAtCenter = useCallback((type: NodeTypeKey) => {
    const box = reactFlowWrapper.current?.getBoundingClientRect();
    if (!reactFlowInstance || !box) return addNode(type);
    const center = reactFlowInstance.screenToFlowPosition({ x: box.left + box.width / 2, y: box.top + box.height / 2 });
    addNode(type, { x: center.x - 125, y: center.y - 60 });
  }, [reactFlowInstance, addNode]);

  const { alignSelection, distributeSelection, wrapNodes } = useArrange({
    nodes, ctx, executeCommand, setNotice, chipCount: (id) => portals.store.get(id).length,
  });
  const startLayout = layoutPreview.start;
  const tidyBoard = useCallback(() => startLayout('board'), [startLayout]);

  // From content only, so a drag doesn't hand BoardDock a new list each frame.
  const nodeContent = useNodeContent(nodes);
  const findable = useMemo(
    () => nodeContent.filter((n) => n.type !== 'sectionNode').map((n) => ({ id: n.id, label: String(n.data?.label || n.data?.text || 'Untitled'), content: n.data?.content ?? n.data?.text })),
    [nodeContent]
  );

  // Every editor action — keyboard shortcut and/or command palette entry.
  // Migrated from a single scattered keydown handler (Phase 8): one list drives
  // both, so there's one place that knows the full shortcut/action surface.
  const cutSelected = React.useCallback(() => {
    if (selectedNodes.length === 0) return;
    copySelected();
    executeCommand(deleteElementsCommand(ctx, selectedNodes.map(n => n.id)));
  }, [selectedNodes, copySelected, executeCommand, ctx]);

  const selectAll = React.useCallback(() => {
    setNodes(nds => nds.map(n => ({ ...n, selected: true })));
    setEdges(eds => eds.map(e => ({ ...e, selected: true })));
  }, [setNodes, setEdges]);

  const deselectAll = React.useCallback(() => {
    setNodes(nds => nds.map(n => (n.selected ? { ...n, selected: false } : n)));
    setEdges(eds => eds.map(e => (e.selected ? { ...e, selected: false } : e)));
  }, [setNodes, setEdges]);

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
        nodes: nodes.map(n => toStoryNode(n as CanvasNode)),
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

  // Going to a node on another board (a portal, a problem, a use) is a journey.
  focusRef.current = (nodeId: string) => {
    const live = getLiveProject();
    const board = live.boards.find((b) => b.nodes.some((n) => n.id === nodeId));
    if (!board || board.id === live.activeBoardId) return focusNode(nodeId);
    throughPortal(
      () => focusNode(nodeId),
      () => !!document.querySelector(`.react-flow__node[data-id="${CSS.escape(nodeId)}"]`),
      () => setTimeout(() => requestFlash([nodeId]), 150),
    );
  };

  React.useEffect(() => {
    const id = pendingFocus;
    if (!id || viewMode !== 'flow' || !reactFlowInstance || !nodes.some((n) => n.id === id)) return;
    setPendingFocus(null);
    setNodes((nds) => nds.map((n) => (n.selected || n.id === id ? { ...n, selected: n.id === id } : n)));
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
  React.useEffect(() => () => clearTimeout(focusTimerRef.current), []);

  const highlighted = highlight && !previewing && selectedNodes.length === 1 ? selectedNodes[0].id : null;
  // Positions don't change who leads where: don't retrace on every drag frame.
  const linkNodes = useNodeContent(nodes);
  const path = useMemo(() => (highlighted ? tracePath(storyLinks(linkNodes, edgesForCanvas), highlighted) : null), [highlighted, linkNodes, edgesForCanvas]);
  // Tidy up: nodes flow to their places instead of jumping.
  const flowing = useGlide(layoutPreview.displayNodes, previewing, motion);
  const canvas = useMemo(() => {
    const drawn = withoutMissingParents(flowing);
    if (!highlighted || !path) return { nodes: drawn, edges: portals.lines };
    return withPathHighlight(drawn, portals.lines, highlighted, path);
  }, [flowing, portals.lines, highlighted, path]);

  const editorActions = useEditorActions({
    undo, redo, canUndo, canRedo, selectedNodes, ctx, executeCommand, saveNow, copySelected, cutSelected, pasteClipboard, selectAll, deselectAll, canPlay, onToolbarExport, onToolbarShare, setViewMode, viewMode, boardLocked, locked, minimap, snap, setMinimap, setSnap, tidyBoard, addAtCenter, duplicateNodes, startPlayFromNode, reactFlowInstance, transfer, project, setPanel, setLinking, setPlayStartNodeId, setIsPlaying, setLocked, setFindOpen, setShowCommandPalette, setHelpOpen, setIsPanMode,
  });

  // While previewing, only the preview and looking around work.
  const shortcutActions = useMemo(() => (previewing
    ? [
      { id: 'layout-apply', label: 'Apply the layout', category: 'Edit' as const, keys: KEYS.edit, run: layoutPreview.apply },
      { id: 'layout-cancel', label: 'Cancel the layout', category: 'Edit' as const, keys: KEYS.deselect, run: layoutPreview.cancel },
      ...editorActions.filter((a) => ['fit-view', 'zoom-in', 'zoom-out'].includes(a.id)),
    ]
    : editorActions), [previewing, editorActions, layoutPreview.apply, layoutPreview.cancel]);
  useShortcuts(shortcutActions);


  // Latest arrange/align handlers for the menu without rebuilding it every render.
  const alignRef = useRef({ alignSelection, distributeSelection });
  alignRef.current = { alignSelection, distributeSelection };
  const boardMenu = useMemo(() => ({
    locked: boardLocked,
    onUnlock: () => setLocked(false),
    canPaste: hasClipboard,
    paste: pasteClipboard,
    selectAll,
    fitView: () => reactFlowInstance?.fitView({ duration: 300, padding: 0.15 }),
    tidyBoard,
    tidySelection: () => startLayout('selection'),
    align: (mode: AlignMode) => alignRef.current.alignSelection(mode),
    distribute: (axis: 'horizontal' | 'vertical') => alignRef.current.distributeSelection(axis),
    minimap,
    toggleMinimap: () => setMinimap(!minimap),
    snap,
    toggleSnap: () => setSnap(!snap),
    duplicate: duplicateNodes,
    wrap: wrapNodes,
    otherBoards: project.boards.filter((b) => b.id !== project.activeBoardId).map((b) => ({ id: b.id, name: b.name })),
    transfer,
    linkTo: (id: string) => setLinking({ source: id, mode: 'connect' }),
    addConnected: addConnectedScene,
    focusNode,
  }), [boardLocked, hasClipboard, pasteClipboard, selectAll, reactFlowInstance, tidyBoard, minimap, setMinimap, snap, setSnap, duplicateNodes, addConnectedScene, focusNode, startLayout, wrapNodes, transfer, project.boards, project.activeBoardId]);

  const getMenuOptions = useMenuOptions({
      menu,
      nodes,
      edges: edgesForCanvas,
      updateNodeData,
      deleteNode,
      updateEdge,
      updateEdgeColor,
      updateEdgeData,
      deleteEdge,
      addNode,
      assets: project.assets,
      setShowAssetSelectorModal,
      setSelectedNodeForAsset,
      reactFlowInstance,
      startPlayFromNode,
      board: boardMenu
  });

  const connectingFrom = useRef<OnConnectStartParams | null>(null);
  const onConnectStart = React.useCallback((_event: unknown, params: OnConnectStartParams) => {
    connectingFrom.current = params;
    setIsConnecting(true);
  }, []);

  // A connection dropped on empty canvas: choose where it leads, on any board.
  const onConnectEnd = React.useCallback((event: MouseEvent | TouchEvent) => {
    setIsConnecting(false);
    const from = connectingFrom.current;
    connectingFrom.current = null;
    if (boardLocked || !from?.nodeId || from.handleType !== 'source') return;
    if (event.target instanceof Element && event.target.classList.contains('react-flow__pane')) {
      setLinking({ source: from.nodeId, sourceHandle: from.handleId, mode: 'connect' });
    }
  }, [boardLocked]);

  /** The bar's Portal button: explains itself when nothing suitable is selected. */
  const startPortal = () => {
    const [only] = selectedNodes;
    if (selectedNodes.length === 1 && LINKS_OUT.has(only.type ?? '')) setLinking({ source: only.id, mode: 'connect' });
    else setNotice({ kind: 'portal-help', text: 'To make a portal, select one scene, branch or Set values node, then choose Portal. You can also drag a connection onto empty canvas.' });
  };

  // Deleting what other boards link to leaves those links leading nowhere: say so.
  const arrivals = useRef({ board: '', links: new Map<string, number>() });
  useEffect(() => {
    const board = project.activeBoardId;
    const links = new Map([...portals.chips].map(([id, chips]) => [id, chips.filter((c) => !c.out && !c.sameBoard).length] as const).filter(([, n]) => n));
    const previous = arrivals.current;
    arrivals.current = { board, links };
    if (previous.board !== board) return;
    const here = new Set(nodes.map((n) => n.id));
    // Moved to another board is not deleted.
    const elsewhere = () => new Set(getLiveProject().boards.flatMap((b) => (b.id === board ? [] : b.nodes.map((n) => n.id))));
    const gone = [...previous.links].filter(([id]) => !here.has(id));
    if (!gone.length) return;
    const moved = elsewhere();
    const broken = gone.reduce((sum, [id, n]) => sum + (moved.has(id) ? 0 : n), 0);
    if (broken) setNotice({ kind: 'broke-links', text: `${broken === 1 ? '1 link from another board now leads' : `${broken} links from other boards now lead`} nowhere. Undo restores ${broken === 1 ? 'it' : 'them'}.` });
  }, [portals.chips]); // eslint-disable-line react-hooks/exhaustive-deps

  const pickLink = (targetId: string, sourceHandle: string | null) => {
    if (!linking) return;
    if (linking.mode === 'jump') {
      const target = getLiveProject().boards.flatMap((b) => b.nodes).find((n) => n.id === targetId);
      // With only this board leading in, it becomes a portal straight away.
      const resolved = resolveJump(getLiveProject(), linking.source, targetId);
      if (resolved) executeCommand(resolveJumpCommand(ctx, linking.source, resolved.edges));
      else updateNodeData(linking.source, { jumpTargetId: targetId, jumpTargetLabel: target?.data.label || 'Untitled scene' });
    } else if (alreadyLinked(ctx.getNodes(), ctx.getEdges(), linking.source, targetId, sourceHandle)) {
      setNotice({ kind: 'already-linked', text: 'Those two are already connected.' });
    } else onConnect({ source: linking.source, target: targetId, sourceHandle, targetHandle: null });
    setLinking(null);
  };

  // One-time size refresh right after a project/board load to avoid user interaction requirement
  React.useEffect(() => {
    if (!reactFlowInstance || isInitializing || sizeRefreshDone.current) return;
    const updater = (reactFlowInstance as any).updateNodeInternals;
    if (typeof updater !== 'function') return;

    // Defer to next frame so React Flow has mounted DOM nodes
    const id = requestAnimationFrame(() => {
      nodes.forEach((n) => {
        const hasSize = typeof n.width === 'number' || typeof n.height === 'number' || typeof (n as any)?.style?.width === 'number' || typeof (n as any)?.style?.height === 'number';
        if (hasSize) updater(n.id);
      });
      sizeRefreshDone.current = true;
    });

    return () => cancelAnimationFrame(id);
  }, [reactFlowInstance, isInitializing, nodes]);

  // Reset the one-time refresh when switching boards/projects
  React.useEffect(() => {
    sizeRefreshDone.current = false;
  }, [project.activeBoardId, project.id]);

  const leaving = useExit(panel, motion === 'off' ? 0 : 150);

  // Stable, so the canvas and bars don't redraw whenever this component does.
  const connect = useStable((connection: Parameters<typeof onConnect>[0]) => { markDraggedConnection(); onConnect(connection); });
  const reconnect = useStable((...args: Parameters<typeof onReconnect>) => { markDraggedConnection(); onReconnect(...args); });
  const dockAlign = useStable(alignSelection);
  const dockDistribute = useStable(distributeSelection);
  const dockPortal = useStable(startPortal);
  const dockWrap = useStable(() => wrapNodes(selectedNodes.map((n) => n.id)));
  // The same date object until the time changes, for the same reason.
  const savedAt = useMemo(() => lastSaved ?? (project.modifiedAt ? new Date(project.modifiedAt) : null), [lastSaved, project.modifiedAt]);
  const closeExport = useStable(() => setExporting(null));
  const closeShare = useStable(() => setSharing(null));
  const closeHelp = useStable(() => setHelpOpen(false));
  const closePalette = useStable(() => setShowCommandPalette(false));
  // A closed popup is given nothing that changes, so it doesn't redraw.
  const barBoards = useBarBoards(project.boards);
  const openPalette = useStable(() => setShowCommandPalette(true));
  const openHelp = useStable(() => setHelpOpen(true));
  const showView = useStable((mode: Parameters<typeof setViewMode>[0]) => fadeToView(() => setViewMode(mode)));
  // The editor folds back into the story's card.
  const goBack = useStable(() => travel('close', () => navigate('/'), {
    ready: () => !!document.querySelector(`[data-story-card="${project.id}"]`),
    morph: () => document.querySelector<HTMLElement>(`[data-story-card="${project.id}"]`) ?? reactFlowWrapper.current,
  }));

  if (isInitializing) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-[#121212] text-zinc-400 flex-col gap-4">
        <div className="w-8 h-8 border-4 border-orange-500 border-t-transparent rounded-full animate-spin"></div>
        <p>Loading Project...</p>
      </div>
    );
  }

  // A link to a story that isn't on this device.
  if (notFound) return <NotFound what="story" />;

  return (
    <TooltipProvider delayDuration={350} skipDelayDuration={150}>
    <EditorContext.Provider value={editorContext}>
    <PortalContext.Provider value={portalContext}>
    {/* Canvas-first: the board fills the window; everything else floats over it.
        overflow-clip (not hidden) so focusing off-screen items can't scroll the page. */}
    <div className={`relative h-screen w-screen overflow-clip bg-[#0f0f11] text-zinc-100 ${isConnecting ? 'is-connecting' : ''}`}>
        <div className="absolute inset-0" ref={reactFlowWrapper} data-story-canvas>
          {viewMode === 'flow' ? (
            <ReactFlow
            key={project.activeBoardId}
            nodes={canvas.nodes}
            edges={canvas.edges}
            onNodesChange={handleNodesChange}
            onEdgesChange={onEdgesChange}
            onConnect={connect}
            connectionLineComponent={ConnectionLine}
            onConnectStart={onConnectStart}
            onConnectEnd={onConnectEnd}
            onReconnect={reconnect}
            onNodeDragStop={onNodeDragStop}
            onNodeDragStart={onNodeDragStart}
            onNodeContextMenu={previewing ? undefined : onNodeContextMenu}
            onEdgeContextMenu={previewing ? undefined : onEdgeContextMenu}
            onPaneContextMenu={previewing ? undefined : onPaneContextMenu}
            elementsSelectable={!previewing}
            // Big boards need to zoom out further than the default to be seen whole.
            minZoom={0.1}
            onPaneClick={onPaneClick}
            onInit={setReactFlowInstance}
            onDragOver={onDragOver}
            onDrop={boardLocked ? undefined : onDrop}
            nodeTypes={nodeTypes}
            fitView={!focusOnMount}
            // Opening a board still stops at 50%, so nodes stay readable.
            fitViewOptions={FIT_VIEW}
            edgeTypes={edgeTypes}
            proOptions={PRO_OPTIONS}
            className={`bg-[#0f0f11] ${previewing ? 'nt-layout-preview' : ''}`}
            multiSelectionKeyCode={MULTI_SELECT_KEYS}
            selectionOnDrag={!isPanMode}
            panOnDrag={isPanMode ? PAN_WITH_ANY : PAN_WITH_OTHERS}
            panOnScroll={true}
            panOnScrollMode={PanOnScrollMode.Free}
            connectionRadius={40}
            elevateNodesOnSelect={false}
            // Culling unmounts nodes as they leave the view, so panning keeps
            // remounting them; only worth it once a board is big enough.
            // A layout preview draws everything, to measure it.
            onlyRenderVisibleElements={nodes.length > CULL_ABOVE && !previewing}
            snapToGrid={snap}
            snapGrid={SNAP_GRID}
            nodesDraggable={!boardLocked}
            nodesConnectable={!boardLocked}
            edgesUpdatable={!boardLocked}
            deleteKeyCode={boardLocked ? null : undefined}
          >
            <Background color="#52525b" gap={20} size={1} variant={BackgroundVariant.Dots} />
            <CanvasMotion level={motion} nodes={canvas.nodes} edges={portals.lines} historyStep={historyStep} paused={previewing} />
            <CanvasReadability nodes={canvas.nodes} edges={edgesForCanvas} focusOff={!!path || previewing} simplify={simplify} />
            {minimap && (
              <MiniMap position="bottom-right" style={{ bottom: dockTop + 8, ...(narrow && { width: 140, height: 100 }) }} pannable zoomable ariaLabel="Board overview"
                className="!right-3 !m-0 overflow-hidden !rounded-xl !border !border-nt-line !bg-nt-surface"
                maskColor="oklch(0.1 0.005 55 / 0.6)" nodeColor="oklch(0.6 0.01 55)" nodeBorderRadius={4} />
            )}
          </ReactFlow>
          ) : (
            <div className="absolute inset-0 pt-16">
              <div className="relative h-full">
                <React.Suspense fallback={null}>
                  <StoryViews mode={viewMode} project={viewProject!} onFocusNode={focusNode} onOpenBoard={openBoard} onUpdateProject={setProject} />
                </React.Suspense>
              </div>
            </div>
          )}

          {menu && viewMode === 'flow' && (
            <ContextMenu
                x={menu.x}
                y={menu.y}
                onClose={() => setMenu(null)}
                options={getMenuOptions()}
            />
          )}
        </div>

        <EditorTopBar
          projectName={project.name}
          boards={barBoards}
          activeBoardId={project.activeBoardId}
          lastSaved={savedAt}
          viewMode={viewMode}
          panel={panel}
          problemCount={diagnostics.length}
          canPlay={canPlay}
          onBack={goBack}
          onSwitchBoard={switchBoard}
          onAddBoard={readOnly ? NOTHING : addBoard}
          onViewMode={showView}
          onPanel={setPanel}
          onExport={onToolbarExport}
          onShare={onToolbarShare}
          canShare={session?.role !== 'guest'}
          onPalette={openPalette}
          onHelp={openHelp}
          onSave={saveNow}
          onPlay={onToolbarPlay}
        />

        {leaving.shown && !previewing && <SidePanel closing={leaving.closing} variablesEditor={{ nodes: nodeContent, edges, ctx, executeCommand, getLiveProject, publishBoard, readOnly }} getLiveProject={getLiveProject} onDuplicateBoard={duplicate} readOnly={readOnly} panel={leaving.shown} project={project} setProject={setProject} diagnostics={diagnostics} onClose={() => setPanel(null)} />}

        {previewing && <LayoutPreviewBar preview={layoutPreview} minimapOffset={setDockTop} />}

        {viewMode === 'flow' && !previewing && (
          <BoardDock
            isPanMode={isPanMode}
            onPanMode={setIsPanMode}
            canUndo={canUndo}
            canRedo={canRedo}
            motion={motion}
            onMotion={setMotion}
            onUndo={undo}
            onRedo={redo}
            onAdd={addAtCenter}
            selectionCount={selectedNodes.length}
            onArrange={layoutPreview.start}
            onAlign={dockAlign}
            onDistribute={dockDistribute}
            findOpen={findOpen}
            onFindOpen={setFindOpen}
            findable={findOpen ? findable : NOTHING_TO_FIND}
            onFocusNode={focusNode}
            startId={startId}
            minimap={minimap}
            onMinimap={setMinimap}
            snap={snap}
            onSnap={setSnap}
            locked={boardLocked}
            canUnlock={!readOnly}
            onPortal={dockPortal}
            minimapOffset={setDockTop}
            panelOpen={panel !== null}
            onLocked={setLocked}
            direction={layoutPreview.direction}
            onDirection={layoutPreview.setDirection}
            spacing={layoutPreview.spacing}
            onSpacing={layoutPreview.setSpacing}
            onWrap={dockWrap}
            highlight={highlight}
            onHighlight={setHighlight}
            simplify={simplify}
            onSimplify={setSimplify}
          />
        )}

      {isPlaying && (
          <React.Suspense fallback={null}>
            <PlayMode
              project={playProject!}
              startNodeId={playStartNodeId}
              onClose={() => { setIsPlaying(false); setPlayStartNodeId(null); }}
              onShowInEditor={(nodeId) => { setIsPlaying(false); setPlayStartNodeId(null); focusNode(nodeId); }}
            />
          </React.Suspense>
      )}

      <ExportProjectModal project={exporting} onClose={closeExport} />
      <ShareDialog project={sharing} getProject={getLiveProject} onClose={closeShare} />
      {/* Sharing, top right under Play. It scrolls rather than reach down into the bottom bar. */}
      <div className="absolute right-3 top-[3.875rem] z-30 flex flex-col items-end gap-2 overflow-y-auto" style={{ maxHeight: `calc(100% - 3.875rem - ${dockTop + 8}px)` }}>
        {projectId && <SharePanel projectId={projectId} session={session} onInvite={onToolbarShare} onFocusNode={focusNode} />}
        {notice && (
          <div data-notice={notice.kind} className="flex w-64 items-start gap-2 rounded-xl border border-nt-line bg-nt-surface/95 py-2 pl-3 pr-1.5 text-xs text-nt-ink-2 shadow-lg" role="status">
            <span className="flex-1 leading-relaxed">{notice.text}</span>
            <button type="button" onClick={() => setNotice(null)} className="rounded px-2 py-0.5 text-nt-ink-3 hover:bg-nt-raised hover:text-nt-ink">Dismiss</button>
          </div>
        )}
        {!session && sessionEnded && (
          <div className="flex w-64 items-start gap-2 rounded-xl border border-nt-line bg-nt-surface/95 py-2 pl-3 pr-1.5 text-xs text-nt-ink-2 shadow-lg" role="status">
            <span className="flex-1 leading-relaxed">{sessionEnded}</span>
            <button type="button" onClick={() => setSessionEnded(null)} className="rounded px-2 py-0.5 text-nt-ink-3 hover:bg-nt-raised hover:text-nt-ink">Dismiss</button>
          </div>
        )}
      </div>
      {linking && <LinkSceneDialog request={linking} project={getLiveProject()} onPick={pickLink} onClose={() => setLinking(null)} />}
      <HelpModal isOpen={helpOpen} onClose={closeHelp} />

      <CommandPalette
          isOpen={showCommandPalette}
          onClose={closePalette}
          actions={showCommandPalette ? shortcutActions : NO_ACTIONS}
      />

      {showAssetSelectorModal && selectedNodeForAsset && (
          <AssetSelectorModal
              project={project}
              onUpload={(added) => setProject((p) => ({ ...p, assets: [...p.assets, ...added] }))}
              currentAssets={nodes.find(n => n.id === selectedNodeForAsset)?.data.assets || []}
              onSelect={(asset) => {
                  const node = nodes.find(n => n.id === selectedNodeForAsset);
                  const current: string[] = node?.data.assets || [];
                  const next = withAttachedAsset(current, asset, project.assets);
                  if (node && next !== current) {
                      // Height back to auto so the node grows to fit the new media.
                      updateNode(selectedNodeForAsset, {
                          style: { ...node.style, height: undefined },
                          data: { ...node.data, assets: next }
                      });
                  }
                  setShowAssetSelectorModal(false);
                  setSelectedNodeForAsset(null);
              }}
              onClose={() => {
                  setShowAssetSelectorModal(false);
                  setSelectedNodeForAsset(null);
              }}
          />
      )}
    </div>
    </PortalContext.Provider>
    </EditorContext.Provider>
    </TooltipProvider>
  );
}

export default function ProjectEditorRoute() {
  return (
    <ReactFlowProvider>
      <ProjectEditor />
    </ReactFlowProvider>
  );
}
