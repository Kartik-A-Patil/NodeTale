import { useState } from 'react';
import type { Use, Where } from '../../../core/variables/projectRefs';
import { usePortalContext } from '../../../editor/portalStore';
import { Popover, PopoverContent, PopoverTrigger } from '../../ui/popover';
import { focusOutline, iconButton } from './styles';

const WHERE: Record<Where, string> = {
  text: 'story text',
  script: 'logic block',
  branch: 'branch condition',
  change: 'set values',
  'choice-condition': 'choice condition',
  'choice-effect': 'choice effect',
};

export const placeCount = (n: number) => (n === 1 ? '1 place' : `${n} places`);

/** How many places use a variable; opens the list, each leading to its node. */
export function UsageButton({ name, uses }: { name: string; uses: Use[] }) {
  const [open, setOpen] = useState(false);
  const portals = usePortalContext();
  const label = uses.length ? `${name} is used in ${placeCount(uses.length)}` : `${name} isn’t used yet`;
  return (
    <Popover open={open} onOpenChange={(next) => setOpen(next && uses.length > 0)}>
      <PopoverTrigger asChild>
        <button type="button" data-uses={uses.length} aria-label={label} title={label} aria-disabled={!uses.length}
          // Zero is information, so it isn’t faded like a disabled control.
          className={`${iconButton} !w-6 font-mono text-xs tabular-nums aria-disabled:!opacity-100`}>
          {uses.length}
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" aria-label={label}
        onEscapeKeyDown={(e) => e.stopPropagation()}
        className="flex max-h-72 w-72 flex-col rounded-xl border-nt-line bg-nt-surface p-1 text-nt-ink shadow-2xl shadow-black/50">
        <p className="px-2 py-1 text-xs text-nt-ink-3">Used in {placeCount(uses.length)}</p>
        <ul className="min-h-0 overflow-y-auto">
          {uses.map((use) => (
            <li key={`${use.boardId}:${use.nodeId}:${use.where}`}>
              <button type="button" data-use-node={use.nodeId} data-use-where={use.where}
                className={`w-full rounded-md px-2 py-1 text-left hover:bg-nt-raised ${focusOutline}`}
                onClick={() => { setOpen(false); portals?.actions.go(use.nodeId); }}>
                <span className="block truncate text-sm" title={use.label}>{use.label}</span>
                <span className="block truncate text-xs text-nt-ink-3" title={use.boardName}>
                  {use.boardName} · {WHERE[use.where]}
                  {use.unreadable && <span className="text-nt-danger"> · has an error</span>}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  );
}
