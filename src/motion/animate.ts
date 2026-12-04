// The canvas effects, drawn with GSAP. Each marks its element with data-anim
// while it runs, cleans up after itself, and finishes at once when the author
// presses a pointer or a key: input always wins.
import gsap from 'gsap';
import type { MotionLevel } from '../core/motion/motion';

const running = new Set<gsap.core.Tween>();

export const finishAll = () => [...running].forEach((tween) => { tween.progress(1); });

function run(el: Element, name: string, from: gsap.TweenVars, to: gsap.TweenVars, done?: () => void) {
  el.setAttribute('data-anim', name);
  const end = () => {
    running.delete(tween);
    el.removeAttribute('data-anim');
    done?.();
  };
  const tween: gsap.core.Tween = gsap.fromTo(el, from, { ...to, onComplete: end, onInterrupt: end });
  running.add(tween);
}

/** A new node grows out of the side its thread comes from. */
export function growIn(card: HTMLElement, origin: string, level: MotionLevel) {
  if (level === 'off') return;
  if (level === 'calm') run(card, 'grow', { opacity: 0 }, { opacity: 1, duration: 0.14, ease: 'power1.out', clearProps: 'opacity' });
  else {
    run(card, 'grow', { opacity: 0, scale: 0.86, transformOrigin: origin },
      { opacity: 1, scale: 1, duration: 0.34, ease: 'back.out(1.5)', clearProps: 'opacity,transform,transformOrigin' });
  }
}

/** A new connection draws itself from source to target. */
export function drawLine(path: SVGPathElement, level: MotionLevel) {
  if (level === 'off') return;
  if (level === 'calm') {
    run(path, 'draw', { opacity: 0 }, { opacity: 1, duration: 0.14, clearProps: 'opacity' });
    return;
  }
  const length = path.getTotalLength();
  run(path, 'draw', { strokeDasharray: length, strokeDashoffset: length },
    { strokeDashoffset: 0, duration: 0.42, ease: 'power2.inOut', clearProps: 'strokeDasharray,strokeDashoffset' });
}

/** "This is what just changed": a ring that fades. It moves nothing, so Calm keeps it. */
export function flash(card: HTMLElement, level: MotionLevel) {
  if (level === 'off') return;
  const ring = document.createElement('span');
  ring.className = 'nt-flash';
  ring.setAttribute('aria-hidden', 'true');
  card.append(ring);
  run(ring, 'flash', { opacity: 1 }, { opacity: 0, duration: 0.7, ease: 'power1.in' }, () => ring.remove());
}

/** One bead of light runs along a connection, in the story's direction. */
export function pulse(path: SVGPathElement, level: MotionLevel) {
  if (level !== 'full') return;
  const length = path.getTotalLength();
  const bead = path.cloneNode(false) as SVGPathElement;
  for (const attribute of ['id', 'marker-end', 'style', 'class']) bead.removeAttribute(attribute);
  bead.setAttribute('class', 'nt-pulse');
  path.parentNode?.append(bead);
  const size = Math.min(28, length / 2);
  run(bead, 'pulse', { strokeDasharray: `${size} ${length + size}`, strokeDashoffset: size },
    { strokeDashoffset: -length, duration: Math.min(0.9, 0.35 + length / 1400), ease: 'power1.inOut' }, () => bead.remove());
}

/** Set as a dragged connection is let go: that line was already seen. */
let draggedAt = -Infinity;
export const markDraggedConnection = () => { draggedAt = performance.now(); };
export const wasJustDragged = () => performance.now() - draggedAt < 600;

/** It clicks into place: the line thickens and settles, the arrow lands. */
export function snapIn(path: SVGPathElement, level: MotionLevel) {
  if (level !== 'full') return;
  run(path, 'snap', { strokeWidth: 6 }, { strokeWidth: 2, duration: 0.45, ease: 'back.out(2.2)' });
  const arrow = path.parentNode?.querySelector<SVGPathElement>('.nt-arrow');
  if (arrow) run(arrow, 'snap', { scale: 2.2, transformOrigin: '50% 50%' }, { scale: 1, duration: 0.45, ease: 'back.out(2.2)', clearProps: 'transform,transformOrigin' });
}

/** The bar's Layout button settles once, after the board has been rearranged. */
export function settleLayoutButton() {
  if (document.documentElement.dataset.motion !== 'full') return;
  // The dock may only just be coming back from the preview bar.
  setTimeout(() => {
    const icon = document.querySelector('[data-action="layout-menu"] svg');
    if (icon) gsap.fromTo(icon, { scale: 1 }, { scale: 1.2, duration: 0.17, yoyo: true, repeat: 1, ease: 'power2.out', clearProps: 'transform', overwrite: true });
  }, 80);
}
