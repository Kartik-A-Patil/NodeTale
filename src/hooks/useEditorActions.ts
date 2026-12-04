// Every editor action: keyboard shortcut and/or command palette entry. One list
// drives both, so there is one place that knows the whole surface.
import { useMemo } from 'react';
import type { ReactFlowInstance } from 'reactflow';
import { CanvasNode } from '../adapters/reactFlow';
import { Project } from '../models/story';
import { NodeTypeKey } from '../core/nodes/nodeRegistry';
import { deleteElementsCommand } from '../editor/commands/deleteElementsCommand';
import { Command, CommandContext } from '../editor/commands/types';
import { EditorAction, ShortcutKeys } from '../editor/shortcuts/types';
import { KEYS } from '../editor/shortcuts/keymap';
import { requestNodeEdit } from '../components/nodes/nodeChrome';
import { ViewMode, VIEW_MODES } from '../components/views/viewModes';
import type { PanelId } from '../components/editor/EditorTopBar';
import type { LinkRequest } from '../components/modals/LinkSceneDialog';
import type { EdgeData, NodeData } from '../models/story';

/** Node types a connection can be drawn out of. */
export const LINKS_OUT = new Set(['elementNode', 'conditionNode', 'setNode']);

interface Args {
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  selectedNodes: CanvasNode[];
  ctx: CommandContext;
  executeCommand: (command: Command) => void;
  saveNow: () => void;
  copySelected: () => void;
  cutSelected: () => void;
  pasteClipboard: () => void;
  selectAll: () => void;
  deselectAll: () => void;
  canPlay: boolean;
  onToolbarExport: () => void;
  onToolbarShare: () => void;
  setViewMode: (mode: ViewMode) => void;
  viewMode: ViewMode;
  boardLocked: boolean;
  locked: boolean;
  minimap: boolean;
  snap: boolean;
  setMinimap: (on: boolean) => void;
  setSnap: (on: boolean) => void;
  tidyBoard: () => void;
  addAtCenter: (type: NodeTypeKey) => void;
  duplicateNodes: (ids: string[]) => void;
  startPlayFromNode: (nodeId: string) => void;
  reactFlowInstance: ReactFlowInstance<NodeData, EdgeData> | null;
  transfer: (ids: string[], toId: string | null, copy: boolean) => void;
  project: Project;
  setPanel: (panel: PanelId) => void;
  setLinking: (request: LinkRequest) => void;
  setPlayStartNodeId: (id: string | null) => void;
  setIsPlaying: (on: boolean) => void;
  setLocked: (locked: boolean) => void;
  setFindOpen: (open: boolean) => void;
  setShowCommandPalette: (open: boolean) => void;
  setHelpOpen: (open: boolean) => void;
  setIsPanMode: (on: boolean) => void;
}

export function useEditorActions(args: Args): EditorAction[] {
  const {
    undo,
    redo,
    canUndo,
    canRedo,
    selectedNodes,
    ctx,
    executeCommand,
    saveNow,
    copySelected,
    cutSelected,
    pasteClipboard,
    selectAll,
    deselectAll,
    canPlay,
    onToolbarExport,
    onToolbarShare,
    setViewMode,
    viewMode,
    boardLocked,
    locked,
    minimap,
    snap,
    setMinimap,
    setSnap,
    tidyBoard,
    addAtCenter,
    duplicateNodes,
    startPlayFromNode,
    reactFlowInstance,
    transfer,
    project,
    setPanel,
    setLinking,
    setPlayStartNodeId,
    setIsPlaying,
    setLocked,
    setFindOpen,
    setShowCommandPalette,
    setHelpOpen,
    setIsPanMode,
  } = args;
  return useMemo(() => {
    const flow = viewMode === 'flow';
    const single = selectedNodes.length === 1 ? selectedNodes[0] : undefined;
    const editable = flow && !boardLocked;
    const add = (id: string, label: string, type: NodeTypeKey, keys: ShortcutKeys): EditorAction =>
      ({ id, label, category: 'Edit', keys, run: () => addAtCenter(type), enabled: editable });
    const panelAction = (id: PanelId, label: string, keys: ShortcutKeys): EditorAction =>
      ({ id: `panel-${id}`, label: `Open the ${label} panel`, category: 'View', keys, run: () => setPanel(id) });
    return [
      { id: 'undo', label: 'Undo', category: 'Edit', keys: KEYS.undo, run: undo, enabled: canUndo },
      { id: 'redo', label: 'Redo', category: 'Edit', keys: [KEYS.redo, KEYS.redoAlt], run: redo, enabled: canRedo },
      { id: 'delete', label: 'Delete selected', category: 'Edit', keys: KEYS.delete, run: () => executeCommand(deleteElementsCommand(ctx, selectedNodes.map(n => n.id))), enabled: !boardLocked && selectedNodes.length > 0 },
      { id: 'copy', label: 'Copy', category: 'Edit', keys: KEYS.copy, run: copySelected, enabled: selectedNodes.length > 0 },
      { id: 'cut', label: 'Cut', category: 'Edit', keys: KEYS.cut, run: cutSelected, enabled: !boardLocked && selectedNodes.length > 0 },
      { id: 'paste', label: 'Paste', category: 'Edit', keys: KEYS.paste, run: pasteClipboard, enabled: !boardLocked },
      { id: 'duplicate', label: 'Duplicate selected', category: 'Edit', keys: KEYS.duplicate, run: () => duplicateNodes(selectedNodes.map(n => n.id)), enabled: editable && selectedNodes.length > 0 },
      { id: 'select-all', label: 'Select all', category: 'Edit', keys: KEYS.selectAll, run: selectAll },
      { id: 'deselect', label: 'Deselect', category: 'Edit', keys: KEYS.deselect, run: deselectAll },
      { id: 'edit-node', label: 'Edit the selected node', category: 'Edit', keys: [KEYS.edit, KEYS.editAlt], run: () => single && requestNodeEdit(single.id, 'content'), enabled: flow && !!single && (single.type === 'elementNode' || single.type === 'commentNode') },
      { id: 'rename-node', label: 'Rename the selected node', category: 'Edit', keys: KEYS.rename, run: () => single && requestNodeEdit(single.id, 'title'), enabled: flow && !!single },
      add('add-scene', 'Add a scene', 'elementNode', KEYS.addScene),
      add('add-branch', 'Add a branch', 'conditionNode', KEYS.addBranch),
      { id: 'link-to', label: 'Link the selected node to a scene…', category: 'Edit', keys: KEYS.linkTo, run: () => single && setLinking({ source: single.id, mode: 'connect' }), enabled: editable && !!single && LINKS_OUT.has(single.type ?? '') },
      add('add-values', 'Add set values', 'setNode', KEYS.addValues),
      add('add-comment', 'Add a comment', 'commentNode', KEYS.addComment),
      add('add-section', 'Add a section', 'sectionNode', KEYS.addSection),
      add('add-annotation', 'Add an annotation', 'annotationNode', KEYS.addAnnotation),
      { id: 'tidy-board', label: 'Tidy up the whole board', category: 'Edit', keys: KEYS.tidyBoard, run: tidyBoard, enabled: editable },
      { id: 'toggle-lock', label: locked ? 'Unlock the board' : 'Lock the board', category: 'Edit', keys: KEYS.lock, run: () => setLocked(!locked), enabled: flow },
      { id: 'save', label: 'Save', category: 'File', keys: KEYS.save, run: saveNow },
      { id: 'validate', label: 'Show problems', category: 'File', run: () => window.dispatchEvent(new CustomEvent('nodetale:show-problems')) },
      { id: 'export', label: 'Export the story', category: 'File', run: onToolbarExport },
      { id: 'share', label: 'Share the story', category: 'File', run: onToolbarShare },
      { id: 'play', label: 'Play the story', category: 'Story', run: () => { setPlayStartNodeId(null); setIsPlaying(true); }, enabled: canPlay },
      { id: 'play-here', label: 'Play from the selected scene', category: 'Story', keys: KEYS.playFromHere, run: () => single && startPlayFromNode(single.id), enabled: flow && single?.type === 'elementNode' },
      ...VIEW_MODES.map((v, i) => ({ id: `view-${v.id}`, label: `View: ${v.label}`, category: 'View' as const, keys: { key: String(i + 1), alt: true }, run: () => setViewMode(v.id) })),
      { id: 'find', label: 'Find a scene', category: 'View', keys: KEYS.find, run: () => { setViewMode('flow'); setFindOpen(true); } },
      { id: 'palette', label: 'Command palette', category: 'View', keys: KEYS.palette, run: () => setShowCommandPalette(true) },
      { id: 'help', label: 'Help', category: 'View', keys: KEYS.help, run: () => setHelpOpen(true) },
      { id: 'tool-select', label: 'Select tool', category: 'View', keys: KEYS.toolSelect, run: () => setIsPanMode(false), enabled: flow },
      { id: 'tool-pan', label: 'Pan tool', category: 'View', keys: KEYS.toolPan, run: () => setIsPanMode(true), enabled: flow },
      { id: 'fit-view', label: 'Fit the board', category: 'View', keys: KEYS.fitView, run: () => reactFlowInstance?.fitView({ duration: 300, padding: 0.15 }), enabled: flow },
      { id: 'zoom-in', label: 'Zoom in', category: 'View', keys: KEYS.zoomIn, run: () => reactFlowInstance?.zoomIn({ duration: 200 }), enabled: flow },
      { id: 'zoom-out', label: 'Zoom out', category: 'View', keys: KEYS.zoomOut, run: () => reactFlowInstance?.zoomOut({ duration: 200 }), enabled: flow },
      { id: 'toggle-minimap', label: minimap ? 'Hide minimap' : 'Show minimap', category: 'View', keys: KEYS.minimap, run: () => setMinimap(!minimap), enabled: flow },
      { id: 'toggle-snap', label: snap ? 'Turn off snap to grid' : 'Snap to grid', category: 'View', run: () => setSnap(!snap) },
      // Moving between boards, for the keyboard (the right-click menu has it too).
      ...(editable && selectedNodes.length ? project.boards.filter((b) => b.id !== project.activeBoardId).flatMap((b) => [
        { id: `move-to-${b.id}`, label: `Move the selection to “${b.name}”`, category: 'Edit' as const, run: () => transfer(selectedNodes.map((n) => n.id), b.id, false) },
        { id: `copy-to-${b.id}`, label: `Copy the selection to “${b.name}”`, category: 'Edit' as const, run: () => transfer(selectedNodes.map((n) => n.id), b.id, true) },
      ]) : []),
      panelAction('boards', 'Boards', KEYS.panelBoards),
      panelAction('variables', 'Variables', KEYS.panelVariables),
      panelAction('assets', 'Assets', KEYS.panelAssets),
      panelAction('problems', 'Problems', KEYS.panelProblems),
    ];
    // The rest are state setters, which never change.
  }, [undo, redo, canUndo, canRedo, selectedNodes, ctx, executeCommand, saveNow, copySelected, cutSelected, pasteClipboard, selectAll, deselectAll, canPlay, onToolbarExport, onToolbarShare, setViewMode, viewMode, boardLocked, locked, minimap, snap, setMinimap, setSnap, tidyBoard, addAtCenter, duplicateNodes, startPlayFromNode, reactFlowInstance, project.boards, project.activeBoardId, transfer]); // eslint-disable-line react-hooks/exhaustive-deps
}
