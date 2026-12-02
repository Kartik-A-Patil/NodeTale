// What the branch map and the variable tree share: their lines, and folding a
// branch away and back.
import { Dispatch, RefObject, SetStateAction } from 'react';
import { linkHorizontal } from 'd3-shape';
import { itemProps } from './shared';
import { useTreeMorph } from '../../motion/useTreeMorph';

export const linkPath = linkHorizontal<{ source: [number, number]; target: [number, number] }, [number, number]>()
  .source((d) => d.source)
  .target((d) => d.target);

/** `toggle` folds or unfolds one branch; call `morph` before any other fold. */
export function useFoldToggle(content: RefObject<SVGGElement | null>, layout: unknown, setCollapsed: Dispatch<SetStateAction<Set<string>>>) {
  const morph = useTreeMorph(content, layout);
  const toggle = (key: string) => {
    morph();
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };
  return { toggle, morph };
}

/** The round +/− beside a box with something after it. */
export function FoldButton({ x, y, folded, count, what, after, onToggle }: {
  x: number; y: number; folded: boolean; count: number; what: string; after: string; onToggle: () => void;
}) {
  return (
    <g transform={`translate(${x},${y})`} {...itemProps(`${folded ? 'Expand' : 'Collapse'} ${count} ${what} after ${after}`, onToggle)}>
      <rect className="nt-focus-ring" x={-12} y={-12} width={24} height={24} rx={12} fill="none" stroke="oklch(var(--nt-focus))" strokeWidth={2} />
      <circle r={9} fill="oklch(var(--nt-raised))" stroke="oklch(var(--nt-line-strong))" />
      <text y={4} textAnchor="middle" fontSize="12" fill="oklch(var(--nt-ink-2))">{folded ? '+' : '−'}</text>
      {folded && <text x={14} y={4} fontSize="11" fill="oklch(var(--nt-ink-3))">{count} hidden</text>}
    </g>
  );
}
