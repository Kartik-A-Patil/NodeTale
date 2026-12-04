// Grid ⇄ list: each story keeps its identity. Its item glides from where it
// was and its picture reshapes, so nothing blinks. Text is never stretched.
import gsap from 'gsap';
import { flushSync } from 'react-dom';
import { currentMotion } from './travel';

const pictures = () => [...document.querySelectorAll<HTMLElement>('[data-story-card]')];

export function flipCards(change: () => void) {
  if (currentMotion() !== 'full' || pictures().length > 60) {
    change();
    return;
  }
  const before = new Map(pictures().map((p) => [p.dataset.storyCard!, p.getBoundingClientRect()]));
  flushSync(change);
  const moved: gsap.core.Tween[] = [];
  for (const picture of pictures()) {
    const was = before.get(picture.dataset.storyCard!);
    const item = picture.closest<HTMLElement>('.nt-card');
    if (!was || !item) continue;
    item.style.animation = 'none'; // its entrance has been seen
    const now = picture.getBoundingClientRect();
    const dx = was.x - now.x, dy = was.y - now.y;
    moved.push(
      gsap.fromTo(item, { x: dx, y: dy }, { x: 0, y: 0, duration: 0.34, ease: 'power3.inOut', clearProps: 'transform' }),
      // The picture rides inside the item, so it only needs to change size.
      gsap.fromTo(picture, { scaleX: was.width / now.width, scaleY: was.height / now.height, transformOrigin: '0 0' },
        { scaleX: 1, scaleY: 1, duration: 0.34, ease: 'power3.inOut', clearProps: 'transform,transformOrigin' }),
    );
  }
  const finish = () => moved.forEach((t) => { t.progress(1); });
  window.addEventListener('pointerdown', finish, { capture: true, once: true });
  window.addEventListener('keydown', finish, { capture: true, once: true });
}
