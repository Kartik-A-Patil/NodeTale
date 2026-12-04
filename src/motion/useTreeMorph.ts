// Folding or unfolding a branch of a diagram: what stays springs to its new
// place, what appears grows out of the part it hangs from, and what goes is
// drawn back into it. Parts are marked data-morph (who it is), data-at (its
// transform, or its path) and data-from (the part it hangs from).
import { RefObject, useLayoutEffect, useRef } from 'react';
import gsap from 'gsap';
import { currentMotion } from './travel';
import { interruptible } from './screens';

const SPRING = { duration: 0.55, ease: 'back.out(1.6)' };

interface Part { el: Element; at: string; from: string | null }
type Parts = Map<string, Part>;

const numbers = (at: string) => (at.match(/-?[\d.]+(?:e-?\d+)?/g) ?? []).map(Number);

/** Where `part` is when folded into the nearest part above it that `there` also shows. */
function tucked(part: Part, here: Parts, there: Parts): string | null {
  let key = part.from;
  for (let hops = 0; key && !there.has(key) && hops < here.size; hops++) key = here.get(key)?.from ?? null;
  const anchor = key && there.get(key);
  if (!anchor) return null;
  if (part.el.tagName !== 'path') return anchor.at;
  // A line shrinks to the point where it leaves its box.
  const box = here.get(part.from!);
  if (!box) return null;
  const [ax, ay] = numbers(anchor.at), [bx, by] = numbers(box.at), [x, y] = numbers(part.at);
  const point = `${x + ax - bx},${y + ay - by}`;
  return `M${point}C${point},${point},${point}`;
}

/** Call the returned function just before a change that should be animated. */
export function useTreeMorph(root: RefObject<SVGGElement | null>, layout: unknown): () => void {
  const armed = useRef(false);
  const last = useRef<Parts>(new Map());

  useLayoutEffect(() => {
    if (!root.current) return;
    const before = last.current;
    const now: Parts = new Map([...root.current.querySelectorAll('[data-morph]')].map((el) =>
      [el.getAttribute('data-morph')!, { el, at: el.getAttribute('data-at')!, from: el.getAttribute('data-from') }]));
    last.current = now;
    const play = armed.current;
    armed.current = false;
    if (!play || currentMotion() !== 'full' || now.size > 600) return;

    const timeline = gsap.timeline();
    const ghosts: Element[] = [];
    const attr = (el: Element) => (el.tagName === 'path' ? 'd' : 'transform');
    for (const [key, part] of now) {
      const { el, at } = part;
      const was = before.get(key);
      const start = was ? was.at : tucked(part, now, before);
      if (!was) timeline.fromTo(el, { opacity: 0 }, { opacity: 1, duration: 0.2, clearProps: 'opacity' }, 0);
      if (start && start !== at) timeline.fromTo(el, { attr: { [attr(el)]: start } }, { attr: { [attr(el)]: at }, ...SPRING }, 0);
    }
    for (const [key, part] of before) {
      if (now.has(key)) continue;
      const ghost = part.el.cloneNode(true) as Element;
      for (const node of [ghost, ...ghost.querySelectorAll('*')]) {
        for (const attribute of ['data-morph', 'data-state-key', 'data-extra', 'tabindex', 'role', 'aria-label']) node.removeAttribute(attribute);
      }
      ghost.setAttribute('aria-hidden', 'true');
      ghost.setAttribute('pointer-events', 'none');
      root.current.prepend(ghost);
      ghosts.push(ghost);
      const end = tucked(part, before, now);
      timeline.fromTo(ghost, { opacity: 1 }, { opacity: 0, duration: 0.24, ease: 'power1.in' }, 0);
      if (end) timeline.fromTo(ghost, { attr: { [attr(ghost)]: part.at } }, { attr: { [attr(ghost)]: end }, duration: 0.26, ease: 'power2.in' }, 0);
    }
    interruptible(timeline, () => ghosts.forEach((g) => g.remove()));
  }, [root, layout]);

  return () => { armed.current = true; };
}
