// Folding or unfolding a branch of a diagram: what stays moves to its new
// place, what appears fades in, what goes fades out. Parts are marked
// data-morph (who it is) and data-at (its transform, or its path).
import { RefObject, useLayoutEffect, useRef } from 'react';
import gsap from 'gsap';
import { currentMotion } from './travel';
import { interruptible } from './screens';

const SECONDS = 0.3;

/** Call the returned function just before a change that should be animated. */
export function useTreeMorph(root: RefObject<SVGGElement | null>, layout: unknown): () => void {
  const armed = useRef(false);
  const last = useRef(new Map<string, { el: Element; at: string }>());

  useLayoutEffect(() => {
    if (!root.current) return;
    const parts = [...root.current.querySelectorAll('[data-morph]')];
    const before = last.current;
    last.current = new Map(parts.map((el) => [el.getAttribute('data-morph')!, { el, at: el.getAttribute('data-at')! }]));
    const play = armed.current;
    armed.current = false;
    if (!play || currentMotion() !== 'full' || parts.length > 600) return;

    const timeline = gsap.timeline();
    const ghosts: Element[] = [];
    for (const el of parts) {
      const was = before.get(el.getAttribute('data-morph')!);
      const at = el.getAttribute('data-at')!;
      const name = el.tagName === 'path' ? 'd' : 'transform';
      if (!was) timeline.fromTo(el, { opacity: 0 }, { opacity: 1, duration: 0.2, clearProps: 'opacity' }, 0.12);
      else if (was.at !== at) {
        timeline.fromTo(el, { attr: { [name]: was.at } }, { attr: { [name]: at }, duration: SECONDS, ease: 'power3.inOut' }, 0);
      }
    }
    for (const [key, { el }] of before) {
      if (last.current.has(key)) continue;
      const ghost = el.cloneNode(true) as Element;
      for (const node of [ghost, ...ghost.querySelectorAll('*')]) {
        for (const attribute of ['data-morph', 'data-state-key', 'tabindex', 'role', 'aria-label']) node.removeAttribute(attribute);
      }
      ghost.setAttribute('aria-hidden', 'true');
      ghost.setAttribute('pointer-events', 'none');
      root.current.prepend(ghost);
      ghosts.push(ghost);
      timeline.fromTo(ghost, { opacity: 1 }, { opacity: 0, duration: 0.16 }, 0);
    }
    interruptible(timeline, () => ghosts.forEach((g) => g.remove()));
  }, [root, layout]);

  return () => { armed.current = true; };
}
