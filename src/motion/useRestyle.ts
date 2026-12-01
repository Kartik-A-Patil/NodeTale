// Changing a connection's line style (curved, straight, right-angled) morphs the
// old line into the new one. The styles are different kinds of path, so both are
// walked at the same points and those points are moved.
import { useLayoutEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { blend, Points } from '../core/canvas/blend';

/** Enough to keep right angles looking square on the way. */
const STEPS = 64;
const SECONDS = 0.36;

function walk(d: string): Points {
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', d);
  const length = path.getTotalLength();
  return Array.from({ length: STEPS + 1 }, (_, i) => {
    const at = path.getPointAtLength((length * i) / STEPS);
    return [at.x, at.y];
  });
}

/** The line to draw: `path`, or on the way to it just after `style` changed. */
export function useRestyle(path: string, style: string): string {
  const [between, setBetween] = useState<string | null>(null);
  const last = useRef({ path, style });
  const tween = useRef<gsap.core.Tween | null>(null);

  useLayoutEffect(() => {
    const before = last.current;
    last.current = { path, style };
    if (before.style === style) {
      // The line moved while changing (a dragged node): show where it is now.
      if (before.path !== path) {
        tween.current?.kill();
        setBetween(null);
      }
      return;
    }
    tween.current?.kill();
    if (document.documentElement.dataset.motion !== 'full' || !before.path || !path) {
      setBetween(null);
      return;
    }
    const from = walk(before.path), to = walk(path);
    const state = { k: 0 };
    const draw = () => setBetween(blend(from, to, state.k));
    draw();
    tween.current = gsap.to(state, { k: 1, duration: SECONDS, ease: 'power3.inOut', onUpdate: draw, onComplete: () => setBetween(null) });
  }, [path, style]);

  useLayoutEffect(() => () => { tween.current?.kill(); }, []);

  return between ?? path;
}
