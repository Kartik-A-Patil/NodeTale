import { useMemo, useRef } from 'react';
import type { ReactFlowInstance } from 'reactflow';
import type { AlignMode } from '../core/layout/arrange';
import type { Project } from '../models/story';
import type { LinkRequest } from '../components/modals/LinkSceneDialog';
import type { BoardMenuActions } from './useMenuOptions';

interface Args extends Pick<BoardMenuActions, 'locked' | 'selectAll' | 'tidyBoard' | 'minimap' | 'snap' | 'duplicate' | 'wrap' | 'transfer' | 'addConnected' | 'focusNode'> {
  setLocked: (locked: boolean) => void;
  canPaste: () => boolean;
  paste: () => void;
  instance: ReactFlowInstance | null;
  tidySelection: () => void;
  alignSelection: (mode: AlignMode) => void;
  distributeSelection: (axis: 'horizontal' | 'vertical') => void;
  setMinimap: (on: boolean) => void;
  setSnap: (on: boolean) => void;
  project: Pick<Project, 'boards' | 'activeBoardId'>;
  setLinking: (request: LinkRequest) => void;
}

/** What the board's right-click menu can do. */
export function useBoardMenu(a: Args): BoardMenuActions {
  // Latest arrange/align handlers for the menu without rebuilding it every render.
  const alignRef = useRef({ alignSelection: a.alignSelection, distributeSelection: a.distributeSelection });
  alignRef.current = { alignSelection: a.alignSelection, distributeSelection: a.distributeSelection };
  const { locked, setLocked, canPaste, paste, selectAll, instance, tidyBoard, tidySelection, minimap, setMinimap, snap, setSnap, duplicate, wrap, project, transfer, setLinking, addConnected, focusNode } = a;
  const { boards, activeBoardId } = project;
  return useMemo(() => ({
    locked,
    onUnlock: () => setLocked(false),
    canPaste,
    paste,
    selectAll,
    fitView: () => instance?.fitView({ duration: 300, padding: 0.15 }),
    tidyBoard,
    tidySelection,
    align: (mode: AlignMode) => alignRef.current.alignSelection(mode),
    distribute: (axis: 'horizontal' | 'vertical') => alignRef.current.distributeSelection(axis),
    minimap,
    toggleMinimap: () => setMinimap(!minimap),
    snap,
    toggleSnap: () => setSnap(!snap),
    duplicate,
    wrap,
    otherBoards: boards.filter((b) => b.id !== activeBoardId).map((b) => ({ id: b.id, name: b.name })),
    transfer,
    linkTo: (id: string) => setLinking({ source: id, mode: 'connect' }),
    addConnected,
    focusNode,
  }), [locked, setLocked, canPaste, paste, selectAll, instance, tidyBoard, tidySelection, minimap, setMinimap, snap, setSnap, duplicate, wrap, boards, activeBoardId, transfer, setLinking, addConnected, focusNode]);
}
