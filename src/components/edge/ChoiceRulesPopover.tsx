import { ReactNode } from 'react';
import { Popover, PopoverContent, PopoverTrigger } from '../ui/popover';
import { ChoiceRules } from '../../utils/edgeLabel';
import { TextField, TextAreaField } from '../ui/field';
import { Switch } from '../ui/switch';

interface ChoiceRulesPopoverProps {
  rules: ChoiceRules;
  onChange: (patch: Partial<ChoiceRules>) => void;
  children: ReactNode;
}

// When a choice can be taken (condition) and what taking it does (effect).
export function ChoiceRulesPopover({ rules, onChange, children }: ChoiceRulesPopoverProps) {
  return (
    <Popover>
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent
        className="nodrag nopan w-72 space-y-4 border-nt-line bg-nt-surface p-3 text-xs text-nt-ink-2"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <p className="text-nt-ink-3">Both optional. Leave If empty and Then runs every time.</p>
        <TextField label="If, e.g. gold >= 50" className="font-mono"
          value={rules.condition ?? ''} onChange={(e) => onChange({ condition: e.target.value })} />
        {rules.condition?.trim() && (
          <>
            <TextField label={`Message when locked, e.g. Needs ${rules.condition.trim()}`}
              value={rules.lockedText ?? ''} onChange={(e) => onChange({ lockedText: e.target.value })} />
            <label className="flex items-center gap-2 text-nt-ink-2">
              <Switch checked={!!rules.hideWhenLocked} onCheckedChange={(on) => onChange({ hideWhenLocked: on })} />
              Hide it instead of showing it locked
            </label>
          </>
        )}
        <TextAreaField label="Then, e.g. gold -= 10" className="font-mono"
          value={rules.effect ?? ''} onChange={(e) => onChange({ effect: e.target.value })} />
        <TextField type="number" min={0} label="Take it by itself after (seconds)"
          aria-label="Seconds before this choice is taken automatically"
          value={rules.timeout ?? ''} onChange={(e) => onChange({ timeout: e.target.value === '' ? undefined : Math.max(0, Number(e.target.value)) })} />
      </PopoverContent>
    </Popover>
  );
}
