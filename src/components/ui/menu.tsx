import type { ReactNode } from 'react';
import { DropdownMenuItem, DropdownMenuLabel, DropdownMenuSub, DropdownMenuSubContent, DropdownMenuSubTrigger } from './dropdown-menu';
import { dropdownItem, dropdownLabel, dropdownPanel, dropdownSubTrigger } from '../editor/editorStyles';
import { useNarrow } from './useWindowWidth';

interface MenuSubProps {
  label: string;
  icon?: ReactNode;
  disabled?: boolean;
  /** Width of the submenu. */
  className?: string;
  dataAction?: string;
  children: ReactNode;
}

/** A submenu; in a narrow window, where there's no room beside the menu, a headed group inside it. */
export function MenuSub({ label, icon, disabled, className = 'w-48', dataAction, children }: MenuSubProps) {
  const narrow = useNarrow();
  if (narrow) {
    if (disabled) return <DropdownMenuItem disabled data-action={dataAction} className={dropdownItem}>{icon}{label}</DropdownMenuItem>;
    return (
      <div role="group" aria-label={label}>
        <DropdownMenuLabel data-action={dataAction} className={dropdownLabel}>{label}</DropdownMenuLabel>
        {children}
      </div>
    );
  }
  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger data-action={dataAction} className={dropdownSubTrigger} disabled={disabled}>{icon}<span className="flex-1">{label}</span></DropdownMenuSubTrigger>
      <DropdownMenuSubContent className={`${className} ${dropdownPanel}`}>{children}</DropdownMenuSubContent>
    </DropdownMenuSub>
  );
}
