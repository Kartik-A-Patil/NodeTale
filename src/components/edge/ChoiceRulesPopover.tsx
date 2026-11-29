import { ReactNode } from 'react';
import { Popover, PopoverContent, PopoverTrigger } from '../ui/popover';
import { ChoiceRules } from '../../utils/edgeLabel';

interface ChoiceRulesPopoverProps {
  rules: ChoiceRules;
  onChange: (patch: Partial<ChoiceRules>) => void;
  children: ReactNode;
}

const field = 'w-full rounded-md border border-nt-line bg-nt-bg px-2 py-1.5 font-mono text-xs text-nt-ink placeholder:text-nt-ink-3 outline-none focus-visible:border-nt-focus';

// When a choice can be taken (condition) and what taking it does (effect).
export function ChoiceRulesPopover({ rules, onChange, children }: ChoiceRulesPopoverProps) {
  return (
    <Popover>
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent
        className="nodrag nopan w-72 space-y-3 border-nt-line bg-nt-surface p-3 text-xs text-nt-ink-2"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <label className="block space-y-1">
          <span className="font-medium text-nt-ink">Only when</span>
          <input
            className={field}
            value={rules.condition ?? ''}
            onChange={(e) => onChange({ condition: e.target.value })}
            placeholder="gold >= 50"
          />
        </label>
        {rules.condition?.trim() && (
          <>
            <label className="block space-y-1">
              <span className="text-nt-ink-2">Message when locked</span>
              <input
                className={field}
                value={rules.lockedText ?? ''}
                onChange={(e) => onChange({ lockedText: e.target.value })}
                placeholder={`Needs ${rules.condition.trim()}`}
              />
            </label>
            <label className="flex items-center gap-2 text-nt-ink-2">
              <input
                type="checkbox"
                className="accent-[oklch(var(--nt-accent))]"
                checked={!!rules.hideWhenLocked}
                onChange={(e) => onChange({ hideWhenLocked: e.target.checked })}
              />
              Hide it instead of showing it locked
            </label>
          </>
        )}
        <label className="block space-y-1">
          <span className="font-medium text-nt-ink">When chosen, run</span>
          <textarea
            className={`${field} min-h-[56px] resize-y`}
            value={rules.effect ?? ''}
            onChange={(e) => onChange({ effect: e.target.value })}
            placeholder={'gold -= 10\ntrust += 1'}
          />
        </label>
        <label className="flex items-center gap-2 text-nt-ink-2">
          <span className="flex-1">Take it by itself after</span>
          <input
            type="number"
            min={0}
            className={`${field.replace('w-full ', '')} w-16 text-right`}
            value={rules.timeout ?? ''}
            onChange={(e) => onChange({ timeout: e.target.value === '' ? undefined : Math.max(0, Number(e.target.value)) })}
            placeholder="—"
            aria-label="Seconds before this choice is taken automatically"
          />
          <span>sec</span>
        </label>
      </PopoverContent>
    </Popover>
  );
}
