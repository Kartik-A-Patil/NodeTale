import { useCallback, useEffect, useRef } from 'react';
import type { ReactFlowInstance, Viewport } from 'reactflow';
import { useLayoutPreview } from './useLayoutPreview';
import type { useFlowLogic } from './useFlowLogic';

type Flow = ReturnType<typeof useFlowLogic>;
type PreviewArgs = Parameters<typeof useLayoutPreview>[0];

/** Tidy up: previewed on the canvas, stored only on Apply. */
export function useCanvasPreview({ instance, wrapper, onNodesChange, onStart, ...args }:
  Omit<PreviewArgs, 'screen' | 'onCancel'> & {
    instance: ReactFlowInstance | null;
    wrapper: React.RefObject<HTMLDivElement | null>;
    onNodesChange: Flow['onNodesChange'];
    /** Close what shouldn't stay open over a preview. */
    onStart: () => void;
  }) {
  const viewBefore = useRef<Viewport | null>(null);
  const layoutPreview = useLayoutPreview({
    ...args,
    screen: () => wrapper.current?.getBoundingClientRect() ?? { width: window.innerWidth, height: window.innerHeight },
    // The preview zooms to show itself; cancelling goes back to where you were.
    onCancel: () => { if (viewBefore.current) instance?.setViewport(viewBefore.current, { duration: 300 }); },
  });
  const previewing = layoutPreview.active;
  useEffect(() => {
    if (!previewing) return;
    viewBefore.current = instance?.getViewport() ?? null;
    onStart();
  }, [previewing]); // eslint-disable-line react-hooks/exhaustive-deps
  // Show the whole preview, again after each change of options.
  useEffect(() => {
    if (!layoutPreview.ready) return;
    const timer = setTimeout(() => instance?.fitView({ duration: 300, padding: 0.15 }), 50);
    return () => clearTimeout(timer);
  }, [layoutPreview.ready, layoutPreview.direction, layoutPreview.spacing, instance]);
  // The canvas holds the preview, so nothing it reports may reach the stored
  // nodes (a node's own setNodes call would send the previewed positions back).
  // Only first measurements get through.
  const ready = layoutPreview.ready;
  const handleNodesChange = useCallback((changes: Parameters<Flow['onNodesChange']>[0]) => {
    if (!previewing) onNodesChange(changes);
    else if (!ready) onNodesChange(changes.filter((c) => c.type === 'dimensions'));
  }, [onNodesChange, previewing, ready]);
  return { layoutPreview, previewing, handleNodesChange };
}
