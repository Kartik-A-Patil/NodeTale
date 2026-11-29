// Moving between screens. Opening and closing a story use the browser's View
// Transitions, so a card is seen to become the editor. Moves inside the editor
// (portals, views) animate only the canvas: a view transition would swallow
// clicks on the bars and panels, and input always wins.
import gsap from 'gsap';
import { MotionLevel } from '../core/motion/motion';

export const currentMotion = (): MotionLevel => (document.documentElement.dataset.motion as MotionLevel | undefined) ?? 'full';

/** Wait for the new screen, without frames: the browser holds rendering during a transition. */
const until = (ready: () => boolean, ms: number) => new Promise<void>((resolve) => {
  const end = Date.now() + ms;
  const poll = () => (ready() || Date.now() > end ? resolve() : setTimeout(poll, 20));
  poll();
});

interface TravelOptions {
  /** True once the destination is on screen. */
  ready: () => boolean;
  /** The element to treat as the same thing on both screens ("the story"): asked before the change and after. */
  morph: () => HTMLElement | null;
}

/** Opening or closing a story. */
export function travel(kind: 'open' | 'close', change: () => void, { ready, morph }: TravelOptions) {
  const start = (document as Document & { startViewTransition?: (update: () => Promise<void>) => ViewTransition }).startViewTransition;
  if (currentMotion() === 'off' || !start || document.visibilityState === 'hidden') {
    change();
    return;
  }
  const named: HTMLElement[] = [];
  const name = () => {
    const el = currentMotion() === 'full' ? morph() : null;
    if (el) {
      el.style.viewTransitionName = 'nt-story';
      named.push(el);
    }
  };
  const unname = () => named.splice(0).forEach((el) => (el.style.viewTransitionName = ''));
  name();
  document.documentElement.dataset.travel = kind;
  const transition = start.call(document, async () => {
    // Only one element may carry the name at a time.
    unname();
    change();
    await until(ready, 900);
    name();
  });
  const skip = () => transition.skipTransition();
  window.addEventListener('pointerdown', skip, { capture: true, once: true });
  window.addEventListener('keydown', skip, { capture: true, once: true });
  transition.ready.catch(() => {});
  transition.finished.catch(() => {}).finally(() => {
    window.removeEventListener('pointerdown', skip, { capture: true });
    window.removeEventListener('keydown', skip, { capture: true });
    unname();
    delete document.documentElement.dataset.travel;
  });
}

const canvasElement = () => document.querySelector<HTMLElement>('[data-story-canvas]');
const clear = 'opacity,transform';

/** Through a portal: this board slides away along the thread, the next arrives after it. */
export function throughPortal(change: () => void, ready: () => boolean, arrived: () => void) {
  const level = currentMotion();
  const canvas = canvasElement();
  if (level === 'off' || !canvas) {
    change();
    arrived();
    return;
  }
  const full = level === 'full';
  gsap.to(canvas, {
    opacity: 0, x: full ? -70 : 0, scale: full ? 0.97 : 1, duration: full ? 0.18 : 0.08, ease: 'power2.in',
    onComplete: async () => {
      change();
      await until(ready, 900);
      gsap.fromTo(canvas, { opacity: 0, x: full ? 70 : 0, scale: full ? 0.97 : 1 },
        { opacity: 1, x: 0, scale: 1, duration: full ? 0.34 : 0.12, ease: 'power3.out', clearProps: clear, onComplete: arrived });
    },
  });
}

/** Switching story views: the new one fades in. The switch itself isn't delayed. */
export function fadeToView(change: () => void) {
  change();
  const level = currentMotion();
  const canvas = canvasElement();
  if (level !== 'off' && canvas) gsap.fromTo(canvas, { opacity: 0 }, { opacity: 1, duration: level === 'full' ? 0.24 : 0.12, ease: 'power1.out', clearProps: 'opacity' });
}
