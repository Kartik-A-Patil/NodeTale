import { useEffect, useRef } from 'react';
import type { ReactFlowInstance } from 'reactflow';
import type { CanvasNode } from '../adapters/reactFlow';

/** Once after a board loads, have React Flow re-measure nodes that carry a
 *  size, so they draw right without waiting for the author to touch them. */
export function useSizeRefresh(instance: ReactFlowInstance | null, loading: boolean, nodes: CanvasNode[], boardKey: string) {
  const done = useRef(false);
  useEffect(() => { done.current = false; }, [boardKey]);
  useEffect(() => {
    if (!instance || loading || done.current) return;
    const updater = (instance as { updateNodeInternals?: (id: string) => void }).updateNodeInternals;
    if (typeof updater !== 'function') return;
    // Next frame, so React Flow has mounted the DOM nodes.
    const id = requestAnimationFrame(() => {
      nodes.forEach((n) => {
        const hasSize = typeof n.width === 'number' || typeof n.height === 'number' || typeof n.style?.width === 'number' || typeof n.style?.height === 'number';
        if (hasSize) updater(n.id);
      });
      done.current = true;
    });
    return () => cancelAnimationFrame(id);
  }, [instance, loading, nodes]);
}
