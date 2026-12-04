import { Check, ChevronDown, ChevronRight, Eye, FolderInput, GripVertical, Maximize2, MoreHorizontal, Trash2 } from 'lucide-react';
import { Variable, VariableType, isArrayValue, isObjectValue } from '../../../models/story';
import { defaultValue } from '../../../core/variables/collections';
import type { Use } from '../../../core/variables/projectRefs';
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '../../ui/dropdown-menu';
import { MenuSub } from '../../ui/menu';
import { dropdownDanger, dropdownItem, dropdownPanel } from '../../editor/editorStyles';
import { variableTypeInfo } from '../../variableTypes';
import { CollectionEditor } from './CollectionEditor';
import { TypeMenu, TypeTag, TypeTagButton } from './TypeMenu';
import { UsageButton } from './UsageButton';
import { NameInput, ValueInput } from './inputs';
import { field, iconButton, textButton } from './styles';

interface VariableRowProps {
  variable: Variable;
  uses: Use[];
  readOnly: boolean;
  expanded: boolean;
  onExpand: (open: boolean) => void;
  onRename: (name: string) => string | null;
  onChange: (patch: Partial<Variable>) => void;
  onType: (type: VariableType) => void;
  onDelete: () => void;
  groups: string[];
  /** Into this group, or none. */
  onGroup: (group: string | undefined) => void;
  onNewGroup: () => void;
  /** Dragged by its grip, to drop on a group. */
  onDrag: (dragging: boolean) => void;
  onOpenWindow: () => void;
}

/** One variable on one line; lists and objects open below it. */
export function VariableRow({ variable, uses, readOnly, expanded, onExpand, onRename, onChange, onType, onDelete, groups, onGroup, onNewGroup, onDrag, onOpenWindow }: VariableRowProps) {
  const { name, type } = variable;
  const collection = type === VariableType.ARRAY || type === VariableType.OBJECT;
  // An imported file can hold a value that doesn't fit its type.
  const fallback = defaultValue(type);
  const value = collection && !isArrayValue(variable.value) && !isObjectValue(variable.value) ? fallback : variable.value;
  const size = isArrayValue(value) ? value.elements.length : isObjectValue(value) ? Object.keys(value.keys).length : 0;
  const summary = `${size} ${type === VariableType.ARRAY ? (size === 1 ? 'item' : 'items') : size === 1 ? 'key' : 'keys'}`;

  return (
    <li data-variable-row={name} data-variable-id={variable.id} data-type={type} className="group/row relative border-t border-nt-line">
      <div className="flex h-9 items-center gap-1 pl-3.5 pr-1">
        {!readOnly && (
          <span draggable data-grip title="Drag to a group" aria-hidden
            onDragStart={(e) => {
              e.dataTransfer.effectAllowed = 'move';
              e.dataTransfer.setData('text/x-nodetale-variable', variable.id);
              const row = e.currentTarget.closest('li');
              if (row) e.dataTransfer.setDragImage(row, 8, 18);
              // After this event: changing the page inside it cancels the drag.
              setTimeout(() => onDrag(true));
            }}
            onDragEnd={() => onDrag(false)}
            className="absolute left-0 top-0 flex h-9 w-3.5 cursor-grab items-center justify-center text-nt-ink-3 opacity-0 transition-opacity group-hover/row:opacity-100"><GripVertical size={12} /></span>
        )}
        {readOnly ? <TypeTag type={type} title={variableTypeInfo(type).label} /> : (
          <TypeMenu value={type} onPick={(next) => next !== type && onType(next)}>
            <TypeTagButton type={type} data-type-button aria-label={`Type of ${name}: ${variableTypeInfo(type).label}. Change type`} title={variableTypeInfo(type).label} />
          </TypeMenu>
        )}
        <NameInput value={name} onCommit={onRename} readOnly={readOnly} data-name-input aria-label="Variable name" className="flex-1" />
        {variable.showInPlay && (
          <span data-shown role="img" aria-label="Shown to players" title="Shown to players in Play Mode" className="shrink-0 text-nt-accent">
            <Eye size={12} />
          </span>
        )}
        <div className="w-[4.25rem] shrink-0">
          {collection ? (
            <button type="button" data-expand aria-expanded={expanded} onClick={() => onExpand(!expanded)}
              aria-label={`${name}: ${summary}. ${expanded ? 'Close' : 'Open'}`} title={summary}
              className={`${field} flex items-center gap-0.5 !px-1`}>
              {expanded ? <ChevronDown size={12} className="shrink-0" /> : <ChevronRight size={12} className="shrink-0" />}
              <span className="truncate">{summary}</span>
            </button>
          ) : (
            <ValueInput type={type} value={variable.value as string | number | boolean}
              readOnly={readOnly} label={`${name} starting value`} onChange={(next) => onChange({ value: next })} />
          )}
        </div>
        <UsageButton name={name} uses={uses} />
        {!readOnly && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button type="button" data-more className={iconButton} aria-label={`More for ${name}`} title="More"><MoreHorizontal size={14} /></button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className={`w-52 rounded-xl ${dropdownPanel}`} onEscapeKeyDown={(e) => e.stopPropagation()}>
              <DropdownMenuCheckboxItem data-action="show-to-players" className={dropdownItem} checked={!!variable.showInPlay}
                onCheckedChange={(shown) => onChange({ showInPlay: shown })}>
                Show to players
              </DropdownMenuCheckboxItem>
              <MenuSub label="Move to group" icon={<FolderInput size={16} className="ml-6" aria-hidden />} dataAction="set-group">
                {[undefined, ...groups].map((g) => (
                  <DropdownMenuItem key={g ?? ''} data-group-option={g ?? ''} className={dropdownItem} onSelect={() => onGroup(g)}>
                    <span className="min-w-0 flex-1 truncate">{g ?? 'No group'}</span>
                    {(variable.group || undefined) === g && <Check size={14} className="text-nt-accent" aria-label="Current group" />}
                  </DropdownMenuItem>
                ))}
                <DropdownMenuSeparator className="bg-nt-line" />
                <DropdownMenuItem data-action="new-group" className={dropdownItem} onSelect={onNewGroup}>New group…</DropdownMenuItem>
              </MenuSub>
              <DropdownMenuSeparator className="bg-nt-line" />
              <DropdownMenuItem data-action="delete-variable" className={`pl-8 ${dropdownDanger}`} onSelect={onDelete}>
                <Trash2 aria-hidden="true" /> Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
      {collection && expanded && (
        <div className="pb-2 pl-4 pr-1">
          <CollectionEditor name={name} value={value as Exclude<Variable['value'], string | number | boolean>} readOnly={readOnly}
            onChange={(next) => onChange({ value: next })}
            extra={<button type="button" data-open-window className={textButton} onClick={onOpenWindow}><Maximize2 size={12} /> Open in window</button>} />
        </div>
      )}
    </li>
  );
}
