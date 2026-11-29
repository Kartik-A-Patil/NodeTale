import { useEffect } from 'react';
import { magnification } from '../core/motion/motion';

/**
 * Bar buttons swell toward the pointer. Only what's inside each button is
 * scaled (see --nt-mag in index.css), so the buttons keep their places and
 * their clickable areas, and labels stay.
 */
export function useBarMagnify(bar: React.RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = bar.current;
    if (!el) return;
    const buttons = () => el.querySelectorAll<HTMLElement>('[data-dock-group] button');
    const rest = () => buttons().forEach((b) => b.style.removeProperty('--nt-mag'));
    const onMove = (e: PointerEvent) => {
      if (document.documentElement.dataset.motion !== 'full' || e.buttons || e.pointerType === 'touch') {
        rest();
        return;
      }
      for (const button of buttons()) {
        const r = button.getBoundingClientRect();
        // Measured from the button's edge, so a wide labelled button counts as near all along it.
        const dx = Math.max(0, Math.abs(e.clientX - r.x - r.width / 2) - r.width / 2);
        const dy = Math.abs(e.clientY - r.y - r.height / 2);
        const scale = dy > r.height ? 1 : magnification(dx);
        if (scale > 1) button.style.setProperty('--nt-mag', scale.toFixed(3));
        else button.style.removeProperty('--nt-mag');
      }
    };
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerleave', rest);
    el.addEventListener('pointerdown', rest);
    return () => {
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerleave', rest);
      el.removeEventListener('pointerdown', rest);
    };
  }, [bar]);
}
