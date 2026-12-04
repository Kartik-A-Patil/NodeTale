import { useCallback } from 'react';
import type { CanvasNode } from '../adapters/reactFlow';
import { deleteElementsCommand } from '../editor/commands/deleteElementsCommand';
import type { useFlowLogic } from './useFlowLogic';

type Flow = ReturnType<typeof useFlowLogic>;

/** Cut, select all and select none, for the shortcuts and the palette. */
export function useSelectionActions({ selectedNodes, copySelected, executeCommand, ctx, setNodes, setEdges }:
  Pick<Flow, 'copySelected' | 'executeCommand' | 'ctx' | 'setNodes' | 'setEdges'> & { selectedNodes: CanvasNode[] }) {
  const cutSelected = useCallback(() => {
    if (selectedNodes.length === 0) return;
    copySelected();
    executeCommand(deleteElementsCommand(ctx, selectedNodes.map((n) => n.id)));
  }, [selectedNodes, copySelected, executeCommand, ctx]);

  const selectAll = useCallback(() => {
    setNodes((nds) => nds.map((n) => ({ ...n, selected: true })));
    setEdges((eds) => eds.map((e) => ({ ...e, selected: true })));
  }, [setNodes, setEdges]);

  const deselectAll = useCallback(() => {
    setNodes((nds) => nds.map((n) => (n.selected ? { ...n, selected: false } : n)));
    setEdges((eds) => eds.map((e) => (e.selected ? { ...e, selected: false } : e)));
  }, [setNodes, setEdges]);

  return { cutSelected, selectAll, deselectAll };
}
