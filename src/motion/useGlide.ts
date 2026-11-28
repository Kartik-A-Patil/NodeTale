import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { CanvasNode } from '../adapters/reactFlow';
import { MotionLevel } from '../core/motion/motion';

const DURATION = 480;
/** The last node in story order starts this much after the first. */
const SPREAD = 180;
const MOST = 150;
type Point = { x: number; y: number };

const ease = (t: number) => 1 - (1 - t) ** 3;

/**
 * Tidy up: nodes flow to their new places, earlier in the story first. Only
 * what's drawn moves (connections follow it); stored nodes aren't touched.
 */
export function useGlide(nodes: CanvasNode[], engaged: boolean, level: MotionLevel): CanvasNode[] {
  const [frame, setFrame] = useState<Map<string, Point> | null>(null);
  /** Where each node was last drawn. */
  const drawn = useRef(new Map<string, Point>());
  const wasEngaged = useRef(engaged);

  useLayoutEffect(() => {
    // Leaving the preview (Cancel) glides too.
    const active = engaged || wasEngaged.current;
    wasEngaged.current = engaged;
    const targets = new Map(nodes.map((n) => [n.id, n.position]));
    const from = new Map<string, Point>();
    for (const [id, to] of targets) {
      const was = drawn.current.get(id);
      if (was && (was.x !== to.x || was.y !== to.y)) from.set(id, was);
    }
    drawn.current = new Map(targets);
    if (!active || level !== 'full' || !from.size || from.size > MOST) {
      setFrame(null);
      return;
    }
    // Story order reads along the layout: left to right, then top to bottom.
    const order = [...from.keys()].sort((a, b) => targets.get(a)!.x - targets.get(b)!.x || targets.get(a)!.y - targets.get(b)!.y);
    const delay = new Map(order.map((id, i) => [id, order.length > 1 ? (i / (order.length - 1)) * SPREAD : 0]));
    let handle = 0;
    let began = 0;
    const at = (elapsed: number) => new Map(order.map((id) => {
      const t = ease(Math.min(1, Math.max(0, (elapsed - delay.get(id)!) / DURATION)));
      const a = from.get(id)!, b = targets.get(id)!;
      return [id, { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }];
    }));
    const stop = () => {
      cancelAnimationFrame(handle);
      setFrame(null);
      drawn.current = new Map(targets);
    };
    const step = (now: number) => {
      began ||= now;
      const elapsed = now - began;
      if (elapsed >= DURATION + SPREAD) return stop();
      const positions = at(elapsed);
      for (const [id, p] of positions) drawn.current.set(id, p);
      setFrame(positions);
      handle = requestAnimationFrame(step);
    };
    setFrame(at(0));
    handle = requestAnimationFrame(step);
    window.addEventListener('pointerdown', stop, true);
    window.addEventListener('keydown', stop, true);
    return () => {
      cancelAnimationFrame(handle);
      window.removeEventListener('pointerdown', stop, true);
      window.removeEventListener('keydown', stop, true);
    };
  }, [nodes, engaged, level]);

  useEffect(() => { if (!engaged && frame === null) wasEngaged.current = false; }, [engaged, frame]);

  return frame ? nodes.map((n) => (frame.has(n.id) ? { ...n, position: frame.get(n.id)! } : n)) : nodes;
}
