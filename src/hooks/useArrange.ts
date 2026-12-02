// Lining up, spacing out and grouping the selected nodes.
import { useCallback } from 'react';
import type { Node } from 'reactflow';
import { CanvasNode } from '../adapters/reactFlow';
import { align, distribute, AlignMode, Box, Positions } from '../core/layout/arrange';
import { SECTION_TITLE } from '../core/layout/frame';
import { wrapSelection } from '../core/layout/wrap';
import { moveNodesCommand, NodeMove } from '../editor/commands/moveNodeCommand';
import { wrapSectionCommand } from '../editor/commands/wrapSectionCommand';
import { Command, CommandContext } from '../editor/commands/types';
import { nodeRegistry } from '../core/nodes/nodeRegistry';
import { chipsHeight } from '../editor/portalStore';
import { settleLayoutButton } from '../motion/animate';
import { createId } from '../utils/id';

interface Args {
  nodes: CanvasNode[];
  /** How many portal chips hang below a node. */
  chipCount: (id: string) => number;
  ctx: CommandContext;
  executeCommand: (command: Command) => void;
  setNotice: (notice: { kind: string; text: string } | null) => void;
}

export function useArrange({ nodes, chipCount, ctx, executeCommand, setNotice }: Args) {
  // ---------- align ----------
  const boxOf = (n: Node): Box => ({
    id: n.id, x: n.position.x, y: n.position.y,
    width: n.width ?? (typeof n.style?.width === 'number' ? n.style.width : 250),
    height: (n.height ?? (typeof n.style?.height === 'number' ? n.style.height : 150)) + chipsHeight(chipCount(n.id)),
    headroom: n.type === 'sectionNode' ? SECTION_TITLE : 0,
  });
  const applyPositions = useCallback((positions: Positions) => {
    const moves: NodeMove[] = [];
    for (const n of nodes) {
      const to = positions.get(n.id);
      if (!to || (to.x === n.position.x && to.y === n.position.y)) continue;
      const extent = (n as CanvasNode & { extent?: NodeMove['from']['extent'] }).extent;
      moves.push({ id: n.id, from: { position: n.position, parentNode: n.parentNode, extent }, to: { position: to, parentNode: n.parentNode, extent } });
    }
    if (moves.length) executeCommand(moveNodesCommand(ctx, moves));
  }, [nodes, executeCommand, ctx]);

  // Only nodes that share a coordinate space (same parent section) move together.
  const selectionBoxes = () => {
    const sel = nodes.filter((n) => n.selected);
    const parent = sel[0]?.parentNode;
    return sel.filter((n) => n.parentNode === parent).map(boxOf);
  };
  /** What the selection must not cover: the other nodes beside it. */
  const obstaclesFor = (boxes: Box[]) => {
    const ids = new Set(boxes.map((b) => b.id));
    const parent = nodes.find((n) => ids.has(n.id))?.parentNode;
    return nodes.filter((n) => !ids.has(n.id) && n.parentNode === parent).map(boxOf);
  };
  const alignSelection = (mode: AlignMode) => {
    const boxes = selectionBoxes();
    applyPositions(align(boxes, mode, obstaclesFor(boxes)));
    settleLayoutButton();
  };
  const distributeSelection = (axis: 'horizontal' | 'vertical') => {
    const boxes = selectionBoxes();
    applyPositions(distribute(boxes, axis, obstaclesFor(boxes)));
    settleLayoutButton();
  };

  /** A new section the given nodes become members of, without moving them on screen. */
  const wrapNodes = useCallback((ids: string[]) => {
    const all = ctx.getNodes();
    const items = all.map((n) => ({ ...boxOf(n), type: n.type ?? '', parentId: n.parentNode }));
    const wrap = wrapSelection(items, new Set(ids));
    if (!wrap) return;
    const { x, y, width, height } = wrap.frame;
    const section: CanvasNode = {
      id: createId('node'), type: 'sectionNode', position: { x, y }, style: { width, height }, width, height,
      zIndex: nodeRegistry.sectionNode.defaultZIndex, parentNode: wrap.parentId,
      data: nodeRegistry.sectionNode.create({ label: 'New section' }),
    } as CanvasNode;
    executeCommand(wrapSectionCommand(ctx, section, wrap.positions));
    setNotice(wrap.skipped ? { kind: 'wrap-skipped', text: `${wrap.skipped} selected in other sections were left out.` } : null);
  }, [ctx, executeCommand, setNotice]); // eslint-disable-line react-hooks/exhaustive-deps

  return { alignSelection, distributeSelection, wrapNodes };
}
