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
import { useEditorActions } from '../hooks/useEditorActions';
import { useStoryNavigation } from '../hooks/useStoryNavigation';
import { useLinking } from '../hooks/useLinking';
import { useCanvasPreview } from '../hooks/useCanvasPreview';
import { useSelectionActions } from '../hooks/useSelectionActions';
import { useSizeRefresh } from '../hooks/useSizeRefresh';
import { Notices, type Notice } from './editor/Notices';
import { SceneAssetPicker } from './editor/SceneAssetPicker';
import { ReactFlowProvider } from 'reactflow';
import ContextMenu from './ContextMenu';
import { ExportProjectModal } from './modals/ExportProjectModal';
import { ShareDialog } from './share/ShareDialog';
import { HelpModal } from './modals/HelpModal';
import { EditorTopBar, PanelId } from './editor/EditorTopBar';
import { SidePanel } from './editor/SidePanel';
import { FlowCanvas } from './editor/FlowCanvas';
import { VariableCard } from './editor/VariableCard';
import { foldSections } from '../core/canvas/foldSections';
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
import { useBoardMenu } from '../hooks/useBoardMenu';
import { KEYS } from '../editor/shortcuts/keymap';
import { Project, isStartNode } from '../models/story';
import { useShortcuts } from '../editor/shortcuts/useShortcuts';
import { CommandPalette } from './CommandPalette';
import { EditorContext } from '../editor/EditorContext';
import { useNodeStatusStore } from '../editor/nodeStatusStore';
import { markProjectOpened, useLocalPref } from '../utils/localPrefs';
import { linkProblems, validateProject } from '../core/validation/Validator';
import { NodeTypeKey } from '../core/nodes/nodeRegistry';
import { LayoutPreviewBar } from './editor/LayoutPreviewBar';
import { tracePath } from '../core/graph/pathTrace';
import { storyLinks } from '../core/layout/storyLinks';
import { withPathHighlight } from './pathHighlight';
import { usePortals } from '../hooks/usePortals';
import { PortalContext } from '../editor/portalStore';
import { LinkSceneDialog } from './modals/LinkSceneDialog';
import { markDraggedConnection } from '../motion/animate';
import { useGlide } from '../motion/useGlide';
import { fadeToView, travel } from '../motion/travel';
import { useMotionLevel } from '../motion/useMotionLevel';
import { useExit } from '../motion/useExit';
import { CanvasEdge, nodeText, withoutMissingParents } from '../adapters/reactFlow';

// Loaded on demand: play mode isn't needed until the author presses Play, and
// the story views (with d3) until one is opened.
const PlayMode = React.lazy(() => import('./PlayMode'));
const NOTHING = () => {};
const NO_ACTIONS: EditorAction[] = [];
const NOTHING_TO_FIND: FindableNode[] = [];
const StoryViews = React.lazy(() => import('./views/StoryViews'));

function ProjectEditor() {
  const { projectId: requestedId } = useParams();
  // A link from before the project got its short id still opens it.
  const projectId = requestedId && resolveProjectId(requestedId);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playStartNodeId, setPlayStartNodeId] = useState<string | null>(null);
  const [isPanMode, setIsPanMode] = useState(false);
  const [selectedNodeForAsset, setSelectedNodeForAsset] = useState<string | null>(null);
  const [showCommandPalette, setShowCommandPalette] = useState(false);
  const navigate = useNavigate();
  React.useEffect(() => {
    if (projectId && projectId !== requestedId) void navigate(`/${projectId}`, { replace: true });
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
  const [notice, setNotice] = useState<Notice | null>(null);

  const reactFlowWrapper = useRef<HTMLDivElement>(null);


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

  const {
    viewMode, setViewMode, reactFlowInstance, setReactFlowInstance, focusOnMount, viewProject, focusNode, goTo,
  } = useStoryNavigation({ project, nodes, edges, setNodes, setProject, getLiveProject });
  useSizeRefresh(reactFlowInstance, isInitializing, nodes, `${project.id}:${project.activeBoardId}`);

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
  const onEdgeContextMenu = useCallback((event: React.MouseEvent, edge: CanvasEdge) => {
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

  const { layoutPreview, previewing, handleNodesChange } = useCanvasPreview({
    nodes, edges: edgesForCanvas, chips: portals.chips, startId, boardKey: `${project.activeBoardId}:${viewMode}`, ctx, execute: executeCommand,
    instance: reactFlowInstance, wrapper: reactFlowWrapper, onNodesChange,
    onStart: () => { setMenu(null); setShowCommandPalette(false); setFindOpen(false); },
  });

  // A view-only guest in a live session: nothing here can change.
  const readOnly = !!session && !session.canEdit;
  const boardLocked = locked || readOnly || previewing;
  const frozen = readOnly || previewing;
  const { linking, setLinking, isConnecting, onConnectStart, onConnectEnd, startPortal, pickLink } = useLinking({
    boardLocked, selectedNodes, activeBoardId: project.activeBoardId, chips: portals.chips, setNotice,
    nodes, getLiveProject, ctx, executeCommand, updateNodeData, onConnect,
  });
  const editorContext = useMemo(() => {
    const noop = () => {};
    return frozen
      ? { variables: project.variables, assets: project.assets, updateNodeData: noop, updateNode: noop, updateEdge: noop, nodeStatus, readOnly: true }
      : { variables: project.variables, assets: project.assets, updateNodeData, updateNode, updateEdge, nodeStatus, readOnly: false };
  }, [project.variables, project.assets, updateNodeData, updateNode, updateEdge, nodeStatus, frozen]);

  const edgesRef = useRef(edges);
  edgesRef.current = edges;
  const portalContext = useMemo(() => ({
    store: portals.store,
    edgeData: (id: string) => edgesRef.current.find((e) => e.id === id)?.data,
    edgeLabel: (id: string) => { const label = edgesRef.current.find((e) => e.id === id)?.label; return typeof label === 'string' ? label : ''; },
    actions: {
      go: goTo,
      remove: deleteEdge,
      showAsLine: (id: string) => updateEdgeData(id, { portal: false }),
      pickJumpTarget: (id: string) => setLinking({ source: id, mode: 'jump' as const }),
    },
  }), [portals.store, deleteEdge, updateEdgeData, goTo, setLinking]);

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
    setViewMode('flow');
  }, [switchBoard, setViewMode]);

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
    () => nodeContent.filter((n) => n.type !== 'sectionNode').map((n) => ({ id: n.id, label: n.data.label || ('text' in n.data && n.data.text) || 'Untitled', content: nodeText(n.data) })),
    [nodeContent]
  );

  const { cutSelected, selectAll, deselectAll } = useSelectionActions({ selectedNodes, copySelected, executeCommand, ctx, setNodes, setEdges });


  const highlighted = highlight && !previewing && selectedNodes.length === 1 ? selectedNodes[0].id : null;
  // Positions don't change who leads where: don't retrace on every drag frame.
  const linkNodes = useNodeContent(nodes);
  const path = useMemo(() => (highlighted ? tracePath(storyLinks(linkNodes, edgesForCanvas), highlighted) : null), [highlighted, linkNodes, edgesForCanvas]);
  // Tidy up: nodes flow to their places instead of jumping.
  const flowing = useGlide(layoutPreview.displayNodes, previewing, motion);
  const canvas = useMemo(() => {
    const drawn = withoutMissingParents(flowing);
    const lit = highlighted && path ? withPathHighlight(drawn, portals.lines, highlighted, path) : { nodes: drawn, edges: portals.lines };
    // A layout preview arranges everything, so it shows everything.
    return previewing ? lit : foldSections(lit.nodes, lit.edges);
  }, [flowing, portals.lines, highlighted, path, previewing]);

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


  const tidySelection = useCallback(() => startLayout('selection'), [startLayout]);
  const boardMenu = useBoardMenu({
    locked: boardLocked, setLocked, canPaste: hasClipboard, paste: pasteClipboard, selectAll, instance: reactFlowInstance, tidyBoard, tidySelection,
    alignSelection, distributeSelection, minimap, setMinimap, snap, setSnap, duplicate: duplicateNodes, wrap: wrapNodes, project, transfer,
    setLinking, addConnected: addConnectedScene, focusNode,
  });
  const getMenuOptions = useMenuOptions({
    menu, nodes, edges: edgesForCanvas, updateNodeData, deleteNode, updateEdge, updateEdgeColor, updateEdgeData, deleteEdge, addNode,
    assets: project.assets, setSelectedNodeForAsset, reactFlowInstance, startPlayFromNode, board: boardMenu,
  });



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
  const goBack = useStable(() => travel('close', () => { void navigate('/'); }, {
    ready: () => !!document.querySelector(`[data-story-card="${project.id}"]`),
    morph: () => document.querySelector<HTMLElement>(`[data-story-card="${project.id}"]`) ?? reactFlowWrapper.current,
  }));

  const assetNode = selectedNodeForAsset ? nodes.find((n) => n.id === selectedNodeForAsset) : undefined;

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
            <FlowCanvas key={project.activeBoardId}
              on={{ onNodesChange: handleNodesChange, onEdgesChange, onConnect: connect, onConnectStart, onConnectEnd, onReconnect: reconnect, onNodeDragStop, onNodeDragStart, onNodeContextMenu, onEdgeContextMenu, onPaneContextMenu, onPaneClick, onInit: setReactFlowInstance, onDragOver, onDrop }}
              nodes={canvas.nodes} edges={canvas.edges} lines={portals.lines} readingEdges={edgesForCanvas} nodeCount={nodes.length}
              previewing={previewing} locked={boardLocked} panMode={isPanMode} snap={snap} fitOnMount={!focusOnMount}
              minimap={minimap} minimapBottom={dockTop + 8} narrow={narrow} motion={motion} historyStep={historyStep} pathShown={!!path} simplify={simplify} />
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
          projectName={project.name} boards={barBoards} activeBoardId={project.activeBoardId} lastSaved={savedAt} viewMode={viewMode} panel={panel} problemCount={diagnostics.length} canPlay={canPlay}
          onBack={goBack} onSwitchBoard={switchBoard} onAddBoard={readOnly ? NOTHING : addBoard} onViewMode={showView} onPanel={setPanel} onExport={onToolbarExport} onShare={onToolbarShare} canShare={session?.role !== 'guest'}
          onPalette={openPalette} onHelp={openHelp} onSave={saveNow} onPlay={onToolbarPlay} />

        {leaving.shown && !previewing && <SidePanel closing={leaving.closing} variablesEditor={{ nodes: nodeContent, edges, ctx, executeCommand, getLiveProject, publishBoard, readOnly }} getLiveProject={getLiveProject} onDuplicateBoard={duplicate} readOnly={readOnly} panel={leaving.shown} project={project} setProject={setProject} diagnostics={diagnostics} onClose={() => setPanel(null)} />}

        {previewing && <LayoutPreviewBar preview={layoutPreview} minimapOffset={setDockTop} />}

        {viewMode === 'flow' && !previewing && (
          <BoardDock
            isPanMode={isPanMode} onPanMode={setIsPanMode} canUndo={canUndo} canRedo={canRedo} onUndo={undo} onRedo={redo} motion={motion} onMotion={setMotion} onAdd={addAtCenter} selectionCount={selectedNodes.length}
            onArrange={layoutPreview.start} onAlign={dockAlign} onDistribute={dockDistribute} onWrap={dockWrap} onPortal={dockPortal} direction={layoutPreview.direction} onDirection={layoutPreview.setDirection} spacing={layoutPreview.spacing} onSpacing={layoutPreview.setSpacing}
            findOpen={findOpen} onFindOpen={setFindOpen} findable={findOpen ? findable : NOTHING_TO_FIND} onFocusNode={focusNode} startId={startId}
            minimap={minimap} onMinimap={setMinimap} minimapOffset={setDockTop} snap={snap} onSnap={setSnap} locked={boardLocked} canUnlock={!readOnly} onLocked={setLocked} panelOpen={panel !== null}
            highlight={highlight} onHighlight={setHighlight} simplify={simplify} onSimplify={setSimplify} />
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
        <Notices notice={notice} onDismiss={() => setNotice(null)} sessionEnded={session ? null : sessionEnded} onDismissSession={() => setSessionEnded(null)} />
      </div>
      {linking && <LinkSceneDialog request={linking} project={getLiveProject()} onPick={pickLink} onClose={() => setLinking(null)} />}
      <HelpModal isOpen={helpOpen} onClose={closeHelp} />

      <CommandPalette
          isOpen={showCommandPalette}
          onClose={closePalette}
          actions={showCommandPalette ? shortcutActions : NO_ACTIONS}
      />

      <VariableCard variables={project.variables} readOnly={readOnly}
        onChange={(id, value) => setProject((p) => ({ ...p, variables: p.variables.map((v) => (v.id === id ? { ...v, value } : v)) }))} />
      {assetNode && (
        <SceneAssetPicker project={project} node={assetNode} setProject={setProject} updateNode={updateNode} onClose={() => setSelectedNodeForAsset(null)} />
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
