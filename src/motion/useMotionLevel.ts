import { useEffect, useSyncExternalStore } from 'react';
import { MotionLevel, resolveMotion } from '../core/motion/motion';
import { useLocalPref } from '../utils/localPrefs';

const QUERY = '(prefers-reduced-motion: reduce)';
const media = () => (typeof window.matchMedia === 'function' ? window.matchMedia(QUERY) : null);
const subscribe = (changed: () => void) => {
  const m = media();
  m?.addEventListener('change', changed);
  return () => m?.removeEventListener('change', changed);
};

/** Full, Calm or Off, remembered on this device and put on <html data-motion> for CSS. */
export function useMotionLevel(): [MotionLevel, (level: MotionLevel) => void] {
  const reduced = useSyncExternalStore(subscribe, () => !!media()?.matches, () => false);
  const [stored, setStored] = useLocalPref<MotionLevel | null>('nodetale:motion', null);
  const level = resolveMotion(stored, reduced);
  useEffect(() => { document.documentElement.dataset.motion = level; }, [level]);
  return [level, setStored];
}
