import { ReactNode, forwardRef, ButtonHTMLAttributes, HTMLAttributes, useRef } from 'react';
import { Check } from 'lucide-react';
import { VariableType } from '../../../models/story';
import { VARIABLE_TYPES, variableTypeInfo } from '../../variableTypes';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '../../ui/dropdown-menu';
import { dropdownItem, dropdownPanel } from '../../editor/editorStyles';
import { focusOutline } from './styles';

// A type's icon and name in its code colour, tinted behind.
const tagClass = 'inline-flex h-7 w-[5.75rem] shrink-0 items-center gap-1 rounded-md px-1 text-[11px] font-medium tracking-tight';
const tint = (color: string) => ({ color, backgroundColor: `color-mix(in oklch, ${color} 12%, transparent)` });

function TagBody({ type }: { type: VariableType }) {
  const { icon: Icon, label } = variableTypeInfo(type);
  return (
    <>
      <Icon size={12} aria-hidden="true" className="shrink-0" />
      <span className="truncate">{label}</span>
    </>
  );
}

export const TypeTag = ({ type, ...props }: { type: VariableType } & HTMLAttributes<HTMLSpanElement>) => (
  <span {...props} className={tagClass} style={tint(variableTypeInfo(type).color)}><TagBody type={type} /></span>
);

/** The tag as a button that opens the type menu. */
export const TypeTagButton = forwardRef<HTMLButtonElement, { type: VariableType } & Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'type'>>(
  ({ type, ...props }, ref) => (
    <button ref={ref} type="button" {...props} className={`${tagClass} hover:brightness-125 ${focusOutline}`} style={tint(variableTypeInfo(type).color)}>
      <TagBody type={type} />
    </button>
  )
);
TypeTagButton.displayName = 'TypeTagButton';

interface TypeMenuProps {
  /** The trigger button. */
  children: ReactNode;
  value?: VariableType;
  onPick: (type: VariableType) => void;
  /** After a pick closes the menu: move focus here rather than back to the trigger. */
  focusAfterPick?: () => void;
}

export function TypeMenu({ children, value, onPick, focusAfterPick }: TypeMenuProps) {
  const picked = useRef(false);
  return (
    <DropdownMenu onOpenChange={(open) => { if (open) picked.current = false; }}>
      <DropdownMenuTrigger asChild>{children}</DropdownMenuTrigger>
      <DropdownMenuContent align="start" className={`w-64 rounded-xl ${dropdownPanel}`}
        // Escape closes the menu, not the panel behind it.
        onEscapeKeyDown={(e) => e.stopPropagation()}
        onCloseAutoFocus={(e) => {
          if (!picked.current || !focusAfterPick) return;
          e.preventDefault();
          focusAfterPick();
        }}>
        {VARIABLE_TYPES.map((t) => (
          <DropdownMenuItem key={t.type} data-type-option={t.type} className={`gap-2 py-1 ${dropdownItem}`}
            onSelect={() => { picked.current = true; onPick(t.type); }}>
            <TypeTag type={t.type} />
            <code className="min-w-0 flex-1 truncate font-mono text-xs text-nt-ink-3">{t.example}</code>
            {t.type === value && <Check size={14} aria-label="Current type" className="text-nt-accent" />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
