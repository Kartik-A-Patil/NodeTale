// A connection that jumps (it moves to another side, or is reconnected) flows
// into its new shape. Only the jump is animated: what's left of it shrinks to
// nothing, on top of the real shape, so a dragged node's lines never lag.
import { useLayoutEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import type { Curve } from '../core/canvas/curve';

const SECONDS = 0.38;

/** `joins` changes exactly when a jump should be smoothed over. */
export function useMorph(curve: Curve, joins: string): Curve {
  const [rest, setRest] = useState<Curve | null>(null);
  const shown = useRef<Curve>(curve);
  const lastJoins = useRef(joins);
  const tween = useRef<gsap.core.Tween | null>(null);

  useLayoutEffect(() => {
    if (lastJoins.current === joins) return;
    lastJoins.current = joins;
    tween.current?.kill();
    if (document.documentElement.dataset.motion !== 'full') {
      setRest(null);
      return;
    }
    const jump = shown.current.map((v, i) => v - curve[i]) as Curve;
    const left = { k: 1 };
    const set = () => setRest(jump.map((v) => v * left.k) as Curve);
    set();
    tween.current = gsap.to(left, { k: 0, duration: SECONDS, ease: 'power3.out', onUpdate: set, onComplete: () => setRest(null) });
  }, [joins, curve]);

  useLayoutEffect(() => () => { tween.current?.kill(); }, []);

  const result = rest ? (curve.map((v, i) => v + rest[i]) as Curve) : curve;
  // What's on screen now: where the next jump starts from.
  useLayoutEffect(() => {
    if (lastJoins.current === joins) shown.current = result;
  });
  return result;
}
