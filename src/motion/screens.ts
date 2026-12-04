// One-off effects outside the editor canvas: the branch map assembling, and the
// choice that leads into the next scene in Play mode.
import gsap from 'gsap';
import { currentMotion } from './travel';

/** Any press or key finishes `tween` at once. */
export function interruptible(tween: gsap.core.Animation, done?: () => void) {
  const finish = () => { tween.progress(1); };
  const stop = () => {
    window.removeEventListener('pointerdown', finish, true);
    window.removeEventListener('keydown', finish, true);
    done?.();
  };
  window.addEventListener('pointerdown', finish, true);
  window.addEventListener('keydown', finish, true);
  tween.eventCallback('onComplete', stop);
  tween.eventCallback('onInterrupt', stop);
}

/**
 * The story builds from Start: each part of a left-to-right diagram appears in
 * order of how far along it is: boxes spring into place, solid lines draw themselves.
 */
export function assemble(root: Element): () => void {
  const level = currentMotion();
  if (level === 'off') return () => {};
  const parts = [...root.children] as SVGGElement[];
  if (!parts.length || parts.length > 600) return () => {};
  if (level === 'calm') {
    const fade = gsap.fromTo(root, { opacity: 0 }, { opacity: 1, duration: 0.16, clearProps: 'opacity' });
    interruptible(fade);
    return () => { fade.progress(1); };
  }
  // Both a box's transform and a line's path start with how far along it is.
  const x = new Map(parts.map((el) => [el, Number(/-?[\d.]+/.exec(el.getAttribute('data-at') ?? '')?.[0] ?? 0)]));
  const xs = [...x.values()];
  const left = Math.min(...xs), span = Math.max(1, Math.max(...xs) - left);
  const timeline = gsap.timeline();
  for (const el of parts) {
    const at = ((x.get(el)! - left) / span) * 0.7;
    timeline.fromTo(el, { opacity: 0 }, { opacity: 1, duration: 0.2, clearProps: 'opacity' }, at);
    const place = /^translate\(([^,]+),(.+)\)$/.exec(el.getAttribute('data-at') ?? '');
    if (place) {
      timeline.fromTo(el, { attr: { transform: `translate(${Number(place[1]) - 56},${place[2]})` } },
        { attr: { transform: place[0] }, duration: 0.55, ease: 'back.out(1.8)' }, at);
    } else if (el instanceof SVGPathElement && !el.hasAttribute('stroke-dasharray')) {
      const length = el.getTotalLength();
      timeline.fromTo(el, { strokeDasharray: length, strokeDashoffset: length },
        { strokeDashoffset: 0, duration: 0.35, ease: 'power2.inOut', clearProps: 'strokeDasharray,strokeDashoffset' }, at);
    }
  }
  interruptible(timeline);
  return () => { timeline.progress(1); };
}

/**
 * The chosen option carries the eye to the next scene: a copy of it lifts
 * toward the top of the text and fades as the scene arrives. The scene itself
 * is already there and usable; this only draws over it.
 */
export function leadFromChoice(button: HTMLElement) {
  if (currentMotion() !== 'full') return;
  const from = button.getBoundingClientRect();
  const ghost = button.cloneNode(true) as HTMLElement;
  ghost.removeAttribute('id');
  ghost.setAttribute('aria-hidden', 'true');
  ghost.setAttribute('data-anim', 'lead');
  ghost.className = `${button.className} nt-lead`;
  Object.assign(ghost.style, { position: 'fixed', left: `${from.x}px`, top: `${from.y}px`, width: `${from.width}px`, height: `${from.height}px`, margin: '0', zIndex: '200', pointerEvents: 'none' });
  document.body.append(ghost);
  const rise = Math.min(from.y - 96, window.innerHeight * 0.6);
  interruptible(
    gsap.to(ghost, { y: -Math.max(40, rise), scale: 0.94, opacity: 0, duration: 0.5, ease: 'power3.inOut', onComplete: () => ghost.remove() }),
    () => ghost.remove(),
  );
}
