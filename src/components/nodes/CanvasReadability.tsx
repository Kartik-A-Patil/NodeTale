import { useEffect } from 'react';
import type { CanvasEdge } from '../../adapters/reactFlow';
import { ReactFlowState, useStore, useStoreApi } from 'reactflow';
import { focusSet, inverseZoom, zoomLevel, ZoomLevel } from '../../core/canvas/readability';

type FocusNodes = Parameters<typeof focusSet>[0];

const selectDom = (s: ReactFlowState) => s.domNode;
const selectBusy = (s: ReactFlowState) => !!s.connectionNodeId || s.userSelectionActive;

/** data-zoom-level and --nt-inv on the canvas; CSS does the rest (index.css).
 *  Written straight to the DOM, so zooming re-renders no node. */
function useZoomDetail(simplify: boolean) {
  const store = useStoreApi();
  const canvas = useStore(selectDom);
  useEffect(() => {
    if (!canvas) return;
    // Unless asked for, cards stay whole at every zoom.
    if (!simplify) {
      canvas.dataset.zoomLevel = 'full';
      return;
    }
    let level: ZoomLevel = 'full';
    let scale = 0;
    const apply = () => {
      const zoom = store.getState().transform[2];
      const next = zoomLevel(zoom, level);
      if (next !== level || !canvas.dataset.zoomLevel) canvas.dataset.zoomLevel = level = next;
      // Close up nothing reads the scale: leave it, so zooming there restyles nothing.
      const nextScale = next === 'full' ? scale : inverseZoom(zoom);
      if (nextScale !== scale) canvas.style.setProperty('--nt-inv', String(scale = nextScale));
    };
    apply();
    return store.subscribe(apply);
  }, [canvas, store, simplify]);
}

const only = (selector: string, attribute: string, ids: Set<string>, prefix = '') =>
  ids.size ? `${selector}:not(${[...ids].map((id) => `[${attribute}="${CSS.escape(prefix + id)}"]`).join(',')})` : selector;

/** One stylesheet dims everything outside the focus. Nodes aren't touched, so
 *  none re-render, nothing can be saved, and culled nodes come back right. */
function focusCss({ nodes, edges }: NonNullable<ReturnType<typeof focusSet>>) {
  // Nodes and label text stay at 0.82, which keeps the quietest text at WCAG AA.
  return `${only('.react-flow__node', 'data-id', nodes)}, ${only('[data-edge-label]', 'data-edge-label', edges)} { opacity: 0.82; }
${only('.react-flow__edge', 'data-testid', edges, 'rf__edge-')}, ${only('[data-edge-dot]', 'data-edge-dot', edges)} { opacity: 0.45; }`;
}

interface CanvasReadabilityProps {
  nodes: FocusNodes;
  /** Every connection, portals included: they are direct connections too. */
  edges: CanvasEdge[];
  /** Something else is deciding what's bright (Highlight path, a layout preview). */
  focusOff: boolean;
  /** The author chose titles-only cards when zoomed out. */
  simplify: boolean;
}

/** Goes inside <ReactFlow>: detail by zoom, and "follow your focus". */
export function CanvasReadability({ nodes, edges, focusOff, simplify }: CanvasReadabilityProps) {
  useZoomDetail(simplify);
  const busy = useStore(selectBusy);
  const focus = focusOff || busy ? null : focusSet(nodes, edges);
  return focus && <style data-focus-style>{focusCss(focus)}</style>;
}
