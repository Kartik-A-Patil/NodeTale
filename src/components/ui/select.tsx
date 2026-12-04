import { useRef, useState, type ReactNode } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from './dropdown-menu';
import { dropdownItem, dropdownLabel, dropdownPanel } from '../editor/editorStyles';
import { borderLabel, focusRing } from './styles';

export interface SelectOption { value: string; label: ReactNode; group?: string }

/** A choice in the app's own menu style (a native <select> opens the system's). */
export function Select({ value, options, onChange, placeholder = 'Choose…', label, className = '', size = 'md', floating, bg = 'bg-nt-surface', disabled }: {
  value: string;
  options: SelectOption[];
  onChange: (value: string) => void;
  placeholder?: ReactNode;
  label: string;
  className?: string;
  /** 'pill' is the quiet one for rows on canvas nodes. */
  size?: 'sm' | 'md' | 'pill';
  /** Show the label on the top border, like TextField. */
  floating?: boolean;
  /** What the field sits on, for the floating label's backing. */
  bg?: string;
  disabled?: boolean;
}) {
  const current = options.find((o) => o.value === value);
  // Inside a modal <dialog>, the menu is drawn in it (a modal covers the rest of the page).
  const trigger = useRef<HTMLButtonElement>(null);
  const [container, setContainer] = useState<HTMLElement | null>(null);
  const look = size === 'pill'
    ? 'nodrag h-7 gap-1 bg-nt-bg/60 px-1.5 text-xs text-nt-ink-2 hover:bg-nt-raised data-[state=open]:bg-nt-raised'
    : `w-full gap-2 border border-nt-line-strong text-nt-ink hover:border-nt-ink-3 data-[state=open]:border-nt-focus ${floating ? 'bg-transparent' : 'bg-nt-bg'} ${size === 'sm' ? 'h-8 px-2 text-xs' : 'h-9 px-3 text-sm'}`;
  let lastGroup: string | undefined;
  const menu = (
    <DropdownMenu onOpenChange={(open) => { if (open) setContainer(trigger.current?.closest('dialog') ?? null); }}>
      <DropdownMenuTrigger ref={trigger} aria-label={label} disabled={disabled}
        className={`peer inline-flex min-w-0 items-center justify-between rounded-md text-left transition-colors ${look} ${focusRing} ${floating ? '' : className}`}>
        <span className={`truncate ${current ? '' : 'text-nt-ink-3'}`}>{current?.label ?? placeholder}</span>
        <ChevronDown size={14} className="shrink-0 text-nt-ink-3" aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent container={container} align="start" className={`max-h-72 min-w-[var(--radix-dropdown-menu-trigger-width)] overflow-y-auto ${dropdownPanel}`}
        // Keys are the menu's: on a canvas node, arrows would also move the node.
        onKeyDown={(e) => e.stopPropagation()} onEscapeKeyDown={(e) => e.stopPropagation()}>
        {options.map((o) => {
          const heading = o.group && o.group !== lastGroup ? o.group : undefined;
          lastGroup = o.group;
          return (
            <div key={o.value}>
              {heading && <DropdownMenuLabel className={dropdownLabel}>{heading}</DropdownMenuLabel>}
              <DropdownMenuItem className={dropdownItem} onSelect={() => onChange(o.value)}>
                <span className="min-w-0 flex-1 truncate">{o.label}</span>
                {o.value === value && <Check size={14} className="shrink-0 text-nt-accent" aria-hidden />}
              </DropdownMenuItem>
            </div>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
  if (!floating) return menu;
  return (
    <div className={`relative ${className}`}>
      {menu}
      <span aria-hidden className={`${borderLabel} peer-data-[state=open]:text-nt-focus ${bg}`}>{label}</span>
    </div>
  );
}
