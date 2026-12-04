import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Variable, VariableType, isArrayValue, isObjectValue } from '../../models/story';
import { formatValue } from '../../core/sim/simulate';
import { VARIABLE_TOKEN_CLASS } from '../../utils/html';
import { ValueInput } from '../sidebar/variables/inputs';

// Where a variable is used: {{gold}} in text, a logic block, or a control
// marked with the code it holds.
const USES = `.${VARIABLE_TOKEN_CLASS}, .nt-prose pre, [data-uses]`;
const OPEN_AFTER = 350;
const CLOSE_AFTER = 250;
const WIDTH = 256;

/** The variables named in a piece of logic, in the order they appear. */
export const variablesIn = (code: string, variables: Variable[]): Variable[] => {
  const names = new Set(code.replace(/"[^"]*"|'[^']*'/g, '').match(/[A-Za-z_$][\w$]*/g));
  return [...names].flatMap((name) => variables.find((v) => v.name === name) ?? []);
};

interface At { ids: string[]; x: number; y: number; below: boolean; container: Element }

/** Point at a variable on the board to see its starting value, and change it there. */
export function VariableCard({ variables, readOnly, onChange }: { variables: Variable[]; readOnly: boolean; onChange: (id: string, value: string | number | boolean) => void }) {
  const [at, setAt] = useState<At | null>(null);
  const card = useRef<HTMLDivElement>(null);
  const latest = useRef(variables);
  latest.current = variables;

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let over: Element | null = null;
    const inCard = (t: EventTarget | null) => t instanceof Node && !!card.current?.contains(t);
    const move = (e: PointerEvent) => {
      const target = e.target instanceof Element ? e.target : null;
      const use = inCard(target) ? null : target?.closest(USES) ?? null;
      if (inCard(target)) { clearTimeout(timer); over = null; return; }
      if (use === over && use) return;
      over = use;
      clearTimeout(timer);
      if (!use) {
        // Typing in the card keeps it open.
        timer = setTimeout(() => { if (!inCard(document.activeElement)) setAt(null); }, CLOSE_AFTER);
      } else if (!e.buttons && use.closest('[data-story-canvas], dialog')) {
        timer = setTimeout(() => {
          const found = variablesIn(use.getAttribute('data-uses') ?? use.textContent ?? '', latest.current);
          if (!found.length || !use.isConnected) return;
          const r = use.getBoundingClientRect();
          const below = r.top < 160;
          setAt({ ids: found.map((v) => v.id), x: Math.max(8, Math.min(r.left, window.innerWidth - WIDTH - 8)), y: below ? r.bottom + 6 : window.innerHeight - r.top + 6, below, container: use.closest('dialog') ?? document.body });
        }, OPEN_AFTER);
      }
    };
    const away = (e: Event) => { if (!inCard(e.target)) { clearTimeout(timer); setAt(null); } };
    document.addEventListener('pointerover', move);
    document.addEventListener('pointerdown', away, true);
    document.addEventListener('wheel', away, { capture: true, passive: true });
    return () => {
      clearTimeout(timer);
      document.removeEventListener('pointerover', move);
      document.removeEventListener('pointerdown', away, true);
      document.removeEventListener('wheel', away, true);
    };
  }, []);

  const shown = at ? variables.filter((v) => at.ids.includes(v.id)) : [];
  if (!at || !shown.length) return null;
  return createPortal(
    <div ref={card} data-variable-card role="group" aria-label="Starting values"
      onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Escape' || e.key === 'Enter') { e.preventDefault(); setAt(null); } }}
      className="fixed z-[60] max-h-60 space-y-1 overflow-y-auto rounded-lg border border-nt-line bg-nt-surface p-2 text-nt-ink shadow-xl shadow-black/40"
      style={{ width: WIDTH, left: at.x, [at.below ? 'top' : 'bottom']: at.y }}>
      <p className="px-1 text-[11px] text-nt-ink-3">Starts as</p>
      {shown.map((v) => (
        <div key={v.id} className="flex items-center gap-2 pl-1">
          <span className="min-w-0 flex-1 truncate font-mono text-xs" title={v.name}>{v.name}</span>
          {isArrayValue(v.value) || isObjectValue(v.value)
            ? <span className="max-w-[60%] break-words text-right font-mono text-xs text-nt-ink-2">{formatValue(v.value, 120)}</span>
            : <div className="w-28 shrink-0"><ValueInput type={v.type as VariableType.STRING} value={v.value} readOnly={readOnly} label={`${v.name} starting value`} onChange={(value) => onChange(v.id, value)} /></div>}
        </div>
      ))}
    </div>,
    at.container,
  );
}
