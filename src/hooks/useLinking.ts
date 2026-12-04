import { useCallback, useEffect, useRef, useState } from 'react';
import type { OnConnectStartParams } from 'reactflow';
import type { CanvasNode } from '../adapters/reactFlow';
import type { PortalChip } from '../core/boards/portals';
import { resolveJump } from '../core/boards/convertJumps';
import { resolveJumpCommand } from '../editor/commands/resolveJumpCommand';
import { alreadyLinked } from '../editor/commands/connectEdgeCommand';
import type { LinkRequest } from '../components/modals/LinkSceneDialog';
import type { Notice } from '../components/editor/Notices';
import { LINKS_OUT } from './useEditorActions';
import type { useFlowLogic } from './useFlowLogic';

type Flow = ReturnType<typeof useFlowLogic>;

interface Args extends Pick<Flow, 'nodes' | 'getLiveProject' | 'ctx' | 'executeCommand' | 'updateNodeData' | 'onConnect'> {
  boardLocked: boolean;
  selectedNodes: CanvasNode[];
  activeBoardId: string;
  chips: Map<string, PortalChip[]>;
  setNotice: (notice: Notice) => void;
}

/** Making connections: dragging one onto empty canvas, the dock's Portal
 *  button, and picking where a link or a jump leads, on any board. */
export function useLinking({ boardLocked, selectedNodes, activeBoardId, chips, setNotice, nodes, getLiveProject, ctx, executeCommand, updateNodeData, onConnect }: Args) {
  const [linking, setLinking] = useState<LinkRequest | null>(null);
  const [isConnecting, setIsConnecting] = useState(false);

  const connectingFrom = useRef<OnConnectStartParams | null>(null);
  const onConnectStart = useCallback((_event: unknown, params: OnConnectStartParams) => {
    connectingFrom.current = params;
    setIsConnecting(true);
  }, []);

  // A connection dropped on empty canvas: choose where it leads, on any board.
  const onConnectEnd = useCallback((event: MouseEvent | TouchEvent) => {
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
    const board = activeBoardId;
    const links = new Map([...chips].map(([id, list]) => [id, list.filter((c) => !c.out && !c.sameBoard).length] as const).filter(([, n]) => n));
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
  }, [chips]); // eslint-disable-line react-hooks/exhaustive-deps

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

  return { linking, setLinking, isConnecting, onConnectStart, onConnectEnd, startPortal, pickLink };
}
