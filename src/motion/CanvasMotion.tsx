import { useEffect, useLayoutEffect, useRef } from 'react';
import { ReactFlowState, useStore } from 'reactflow';
import { CanvasNode, CanvasEdge } from '../adapters/reactFlow';
import { arrivals, changedIds, MotionLevel } from '../core/motion/motion';
import { drawLine, finishAll, flash, growIn, pulse, snapIn, wasJustDragged } from './animate';

/** Ask the canvas to point out nodes (a live peer changed them, say). */
export const FLASH_EVENT = 'nodetale:flash';
export const requestFlash = (ids: string[]) => window.dispatchEvent(new CustomEvent(FLASH_EVENT, { detail: ids }));

const HOVER_MS = 300;
const selectDom = (s: ReactFlowState) => s.domNode;

interface Props {
  level: MotionLevel;
  nodes: CanvasNode[];
  edges: CanvasEdge[];
  /** Goes up with every undo or redo. */
  historyStep: number;
  /** Something else is moving things (a layout preview). */
  paused: boolean;
}

const card = (canvas: Element, id: string) =>
  canvas.querySelector<HTMLElement>(`.react-flow__node[data-id="${CSS.escape(id)}"] > :first-child`);
const line = (canvas: Element, id: string) =>
  canvas.querySelector<SVGPathElement>(`[data-testid="${CSS.escape(`rf__edge-${id}`)}"] .react-flow__edge-path`);

/** Which side of a new node its thread arrives from. */
function originOf(id: string, nodes: CanvasNode[], edges: CanvasEdge[]): string {
  const from = edges.find((e) => e.target === id);
  const source = from && nodes.find((n) => n.id === from.source);
  const node = nodes.find((n) => n.id === id);
  if (!source || !node) return '50% 50%';
  const dx = source.position.x - node.position.x, dy = source.position.y - node.position.y;
  return Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? '0% 50%' : '100% 50%') : dy < 0 ? '50% 0%' : '50% 100%';
}

/**
 * Everyday canvas motion, goes inside <ReactFlow>. It only decorates what is
 * drawn: nothing here changes nodes, edges, history or what is saved.
 */
export function CanvasMotion({ level, nodes, edges, historyStep, paused }: Props) {
  const canvas = useStore(selectDom);
  const latest = useRef({ level, edges, paused });
  latest.current = { level, edges, paused };
  /** A pointer is down: something may be about to be dragged. */
  const pressed = useRef(false);
  const seen = useRef<{ nodes: CanvasNode[]; edgeIds: Set<string>; step: number } | null>(null);

  // New nodes grow, new lines draw, and what undo or redo touched flashes.
  useLayoutEffect(() => {
    const before = seen.current;
    seen.current = { nodes, edgeIds: new Set(edges.map((e) => e.id)), step: historyStep };
    if (!before || !canvas || paused || level === 'off') return;
    const added = arrivals(new Set(before.nodes.map((n) => n.id)), new Set(nodes.map((n) => n.id)));
    const lines = arrivals(before.edgeIds, seen.current.edgeIds);
    const touched = before.step === historyStep ? [] : changedIds(before.nodes, nodes);
    if (!added.length && !lines.length && !touched.length) return;
    // After the browser has laid the new elements out.
    const frame = requestAnimationFrame(() => {
      for (const id of added) {
        const el = card(canvas, id);
        if (el) growIn(el, originOf(id, nodes, edges), level);
      }
      for (const id of lines) {
        const el = line(canvas, id);
        if (el) (wasJustDragged() ? snapIn : drawLine)(el, level);
      }
      for (const id of touched) {
        const el = !added.includes(id) && card(canvas, id);
        if (el) flash(el, level);
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [canvas, nodes, edges, historyStep, level, paused]);

  /** One bead along each of a node's connections, to show where they lead. */
  const thread = (id: string) => {
    if (!canvas || latest.current.paused || pressed.current) return;
    for (const e of latest.current.edges) {
      if (e.hidden || (e.source !== id && e.target !== id)) continue;
      const el = line(canvas, e.id);
      if (el && !el.parentNode?.querySelector('.nt-pulse')) pulse(el, latest.current.level);
    }
  };
  const threadRef = useRef(thread);
  threadRef.current = thread;

  // Once for the node you select.
  const selected = nodes.filter((n) => n.selected);
  const only = selected.length === 1 ? selected[0].id : null;
  useEffect(() => {
    if (!only) return;
    // After a press has finished, so it isn't cut short by the click itself.
    const timer = setTimeout(() => threadRef.current(only), 120);
    return () => clearTimeout(timer);
  }, [only]);

  useEffect(() => {
    if (!canvas) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let over: string | null = null;
    // Once per visit: resting the pointer on a node, not passing over it.
    const onOver = (e: Event) => {
      const id = (e.target as Element).closest?.('.react-flow__node')?.getAttribute('data-id') ?? null;
      if (id === over) return;
      over = id;
      clearTimeout(timer);
      if (id && !(e as PointerEvent).buttons) timer = setTimeout(() => threadRef.current(id), HOVER_MS);
    };
    // Input always wins; and nothing may be mid-flight while something is dragged.
    const interrupt = () => {
      clearTimeout(timer);
      finishAll();
    };
    const onDown = () => { pressed.current = true; interrupt(); };
    const onUp = () => { pressed.current = false; };
    const onFlash = (e: Event) => {
      const ids = (e as CustomEvent<string[]>).detail;
      if (ids.length > 12) return;
      requestAnimationFrame(() => ids.forEach((id) => {
        const el = card(canvas, id);
        if (el) flash(el, latest.current.level);
      }));
    };
    canvas.addEventListener('pointerover', onOver);
    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('pointerup', onUp, true);
    window.addEventListener('pointercancel', onUp, true);
    window.addEventListener('keydown', interrupt, true);
    window.addEventListener(FLASH_EVENT, onFlash);
    return () => {
      interrupt();
      canvas.removeEventListener('pointerover', onOver);
      window.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('pointerup', onUp, true);
      window.removeEventListener('pointercancel', onUp, true);
      window.removeEventListener('keydown', interrupt, true);
      window.removeEventListener(FLASH_EVENT, onFlash);
    };
  }, [canvas]);

  return null;
}
