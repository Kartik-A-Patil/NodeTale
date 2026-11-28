import { ReactNode, useEffect, useId, useRef } from 'react';
import { ArrowDown, ArrowUp, Plus, X } from 'lucide-react';
import { ArrayValue, ObjectValue, VariableType, isArrayValue } from '../../../models/story';
import { ItemType, keyProblem, moveEntry, moveItem, newKey, renameKey, retypeItems, retypeKey, defaultValue } from '../../../core/variables/collections';
import { variableTypeInfo } from '../../variableTypes';
import { NameInput, ValueInput } from './inputs';
import { iconButton, textButton } from './styles';

const ITEM_TYPES: ItemType[] = [VariableType.STRING, VariableType.NUMBER, VariableType.BOOLEAN];
const KEY_PROBLEMS = { empty: 'A key needs a name.', duplicate: 'There is already a key with that name.', reserved: 'That name can’t be used as a key.' };

/** Item type as a row of radios: no popup, so it also works inside a dialog. */
function ItemTypeRadios({ value, onChange, label, readOnly }: { value: ItemType; onChange: (type: ItemType) => void; label: string; readOnly: boolean }) {
  const name = useId();
  return (
    <span role="radiogroup" aria-label={label} className="inline-flex shrink-0 rounded-md border border-nt-line">
      {ITEM_TYPES.map((type) => {
        const { icon: Icon, label: typeLabel, color } = variableTypeInfo(type);
        return (
          <label key={type} title={typeLabel}
            className="flex h-6 w-7 cursor-pointer items-center justify-center rounded-md text-nt-ink-3 hover:text-nt-ink has-[:checked]:bg-nt-raised has-[:disabled]:cursor-default has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-nt-focus">
            <input type="radio" name={name} value={type} data-item-type={type} className="sr-only" aria-label={typeLabel}
              checked={value === type} disabled={readOnly} onChange={() => onChange(type)} />
            <Icon size={12} aria-hidden="true" style={value === type ? { color } : undefined} />
          </label>
        );
      })}
    </span>
  );
}

interface CollectionEditorProps {
  /** The variable's name, for labels. */
  name: string;
  value: ArrayValue | ObjectValue;
  onChange: (value: ArrayValue | ObjectValue) => void;
  readOnly: boolean;
  /** Sits beside the Add button. */
  extra?: ReactNode;
}

/** A list's items or an object's keys: add, change, reorder, remove. */
export function CollectionEditor({ name, value, onChange, readOnly, extra }: CollectionEditorProps) {
  const root = useRef<HTMLDivElement>(null);
  // Where focus goes once a move, removal or addition has rendered.
  const nextFocus = useRef<string | null>(null);
  useEffect(() => {
    if (!nextFocus.current) return;
    const target = root.current?.querySelector<HTMLElement>(nextFocus.current);
    target?.focus();
    // A new key or value is there to be typed over.
    if (target instanceof HTMLInputElement) target.select();
    nextFocus.current = null;
  });

  const list = isArrayValue(value) ? value : null;
  const object = list ? null : (value as ObjectValue);
  const entries = object ? Object.entries(object.keys) : [];
  const count = list ? list.elements.length : entries.length;
  const noun = list ? 'item' : 'key';

  const move = (index: number, delta: -1 | 1) => {
    const to = index + delta;
    if (to < 0 || to >= count) return;
    nextFocus.current = `[data-entry="${to}"] [data-move="${delta}"]`;
    onChange(list ? { ...list, elements: moveItem(list.elements, index, delta) } : moveEntry(object!, entries[index][0], delta));
  };
  const remove = (index: number) => {
    nextFocus.current = count > 1 ? `[data-entry="${Math.min(index, count - 2)}"] [data-remove]` : '[data-add-entry]';
    onChange(list
      ? { ...list, elements: list.elements.filter((_, i) => i !== index) }
      : { keys: Object.fromEntries(entries.filter((_, i) => i !== index)) });
  };
  const add = () => {
    nextFocus.current = `[data-entry="${count}"] ${list ? '[data-value]' : '[data-key]'}`;
    onChange(list
      ? { ...list, elements: [...list.elements, defaultValue(list.elementType) as string | number | boolean] }
      : { keys: { ...object!.keys, [newKey(object!)]: { type: VariableType.STRING, value: '' } } });
  };

  const controls = (index: number, what: string) => !readOnly && (
    <>
      {([-1, 1] as const).map((delta) => (
        <button key={delta} type="button" data-move={delta} className={iconButton} onClick={() => move(index, delta)}
          // aria-disabled, so the button keeps focus when an item reaches the end.
          aria-disabled={delta < 0 ? index === 0 : index === count - 1}
          aria-label={`Move ${what} ${delta < 0 ? 'up' : 'down'}`} title={delta < 0 ? 'Move up' : 'Move down'}>
          {delta < 0 ? <ArrowUp size={14} /> : <ArrowDown size={14} />}
        </button>
      ))}
      <button type="button" data-remove className={`${iconButton} hover:text-nt-danger`} onClick={() => remove(index)} aria-label={`Remove ${what}`} title="Remove">
        <X size={14} />
      </button>
    </>
  );

  return (
    <div ref={root} data-collection={list ? 'list' : 'object'} className="space-y-2">
      {list && (
        <div className="flex items-center gap-2 text-xs text-nt-ink-3">
          <span>Items are</span>
          <ItemTypeRadios value={list.elementType} readOnly={readOnly} label={`Type of ${name}’s items`}
            onChange={(type) => onChange(retypeItems(list, type))} />
          <span className="text-nt-ink-2">{variableTypeInfo(list.elementType).label}</span>
        </div>
      )}
      {count === 0 && <p className="text-xs text-nt-ink-3">No {noun}s yet.</p>}
      <ol className="space-y-1">
        {list?.elements.map((item, i) => (
          <li key={i} data-entry={i} className="flex items-center gap-1">
            <span aria-hidden="true" className="w-6 shrink-0 text-right font-mono text-[11px] text-nt-ink-3">{i}</span>
            <ValueInput type={list.elementType} value={item} readOnly={readOnly} label={`${name} item ${i}`} className="flex-1"
              onChange={(next) => onChange({ ...list, elements: list.elements.map((e, j) => (j === i ? next : e)) })} />
            {controls(i, `item ${i}`)}
          </li>
        ))}
        {entries.map(([key, entry], i) => (
          // Keyed by position, so a renamed key keeps its fields (and focus).
          <li key={i} data-entry={i} className="space-y-1 border-b border-nt-line pb-1 last:border-0">
            <div className="flex items-center gap-1">
              <NameInput value={key} data-key readOnly={readOnly} aria-label={`Key ${i + 1} of ${name}`} className="flex-1"
                onCommit={(next) => {
                  const problem = keyProblem(object!, key, next);
                  if (problem) return KEY_PROBLEMS[problem];
                  onChange(renameKey(object!, key, next));
                  return null;
                }} />
              <ItemTypeRadios value={entry.type} readOnly={readOnly} label={`Type of ${key}`} onChange={(type) => onChange(retypeKey(object!, key, type))} />
            </div>
            <div className="flex items-center gap-1">
              <ValueInput type={entry.type} value={entry.value} readOnly={readOnly} label={`${name}.${key}`} className="flex-1"
                onChange={(next) => onChange({ keys: { ...object!.keys, [key]: { ...entry, value: next } } })} />
              {controls(i, key)}
            </div>
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap items-center gap-2">
        {!readOnly && <button type="button" data-add-entry className={textButton} onClick={add}><Plus size={12} /> Add {noun}</button>}
        {extra}
      </div>
    </div>
  );
}
