import { useEffect, useRef } from 'react';
import { useStore } from 'reactflow';

/**
 * For a bar along the bottom of the canvas: reports how far up it reaches, so
 * the minimap (and the sharing cards) can stay clear of it however it wraps.
 * `moved` is anything that moves the bar without resizing it.
 */
export function useBarTop(report: (barTop: number) => void, moved?: unknown) {
  const ref = useRef<HTMLDivElement>(null);
  const canvasHeight = useStore((s) => s.height);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => report((el.offsetParent?.clientHeight ?? 0) - el.offsetTop);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [report, canvasHeight, moved]);
  return ref;
}
