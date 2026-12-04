import { InputHTMLAttributes, useId, useState } from 'react';
import { VariableType } from '../../../models/story';
import type { ItemType, Primitive } from '../../../core/variables/collections';
import { field, focusOutline } from './styles';
import { formatValue } from '../../../core/sim/simulate';

/** A value as text to edit; a list or object (a value of the wrong type) reads as itself, never [object Object]. */
const asText = (v: unknown) => (typeof v === 'string' || typeof v === 'number' ? String(v) : formatValue(v, 60));

type InputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type'>;

/** A starting value of one primitive type. Typing applies as soon as it reads
 *  as that type; a half-typed number ("-") is kept until it does. */
export function ValueInput({ type, value, onChange, readOnly, label, className = '' }: {
  type: ItemType;
  value: Primitive;
  onChange: (value: Primitive) => void;
  readOnly: boolean;
  label: string;
  className?: string;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  if (type === VariableType.BOOLEAN) {
    return (
      <button type="button" role="switch" aria-checked={value === true} aria-label={label} aria-disabled={readOnly} data-value
        onClick={() => !readOnly && onChange(value !== true)}
        className={`${field} flex items-center gap-1 text-left font-mono ${className}`}>
        <span aria-hidden="true" className={`h-2 w-2 shrink-0 rounded-full border ${value === true ? 'border-nt-success bg-nt-success' : 'border-nt-ink-3'}`} />
        {String(value === true)}
      </button>
    );
  }
  const numeric = type === VariableType.NUMBER;
  return (
    <input data-value type="text" inputMode={numeric ? 'decimal' : undefined} aria-label={label} readOnly={readOnly}
      className={`${field} font-mono text-ellipsis ${className}`}
      value={draft ?? asText(value)} title={asText(value)} placeholder={numeric ? '0' : 'text'}
      onChange={(e) => {
        const text = e.target.value;
        setDraft(text);
        if (!numeric) onChange(text);
        else if (text.trim() && Number.isFinite(Number(text))) onChange(Number(text));
      }}
      onBlur={() => setDraft(null)} />
  );
}

/** A name that changes only on Enter or leaving the field. `onCommit` returns
 *  why the new one was refused, or null once it is taken. */
export function NameInput({ value, onCommit, className = '', ...props }: InputProps & { value: string; onCommit: (next: string) => string | null }) {
  const [draft, setDraft] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const errorId = useId();
  const commit = (leaving: boolean) => {
    if (draft === null) return;
    const problem = draft === value ? null : onCommit(draft);
    setError(problem);
    // Refused on Enter: keep what was typed to fix it. On leaving: put the old name back.
    if (!problem || leaving) setDraft(null);
  };
  return (
    <span className={`relative block min-w-0 ${className}`}>
      <input {...props} type="text" spellCheck={false} autoComplete="off"
        className={`h-7 w-full min-w-0 text-ellipsis rounded-md border bg-transparent px-1 font-mono text-sm text-nt-ink hover:bg-nt-raised/60 focus:bg-nt-bg ${focusOutline} ${error ? 'border-nt-danger' : 'border-transparent'}`}
        value={draft ?? value} title={value} aria-invalid={!!error} aria-describedby={error ? errorId : undefined}
        onChange={(e) => { setDraft(e.target.value); setError(null); }}
        onFocus={() => setError(null)}
        onBlur={() => commit(true)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') commit(false);
          if (e.key === 'Escape') { setDraft(null); setError(null); }
        }} />
      {error && (
        <span id={errorId} role="alert" data-name-error
          className="absolute left-0 top-8 z-10 w-56 rounded-md border border-nt-danger bg-nt-surface px-2 py-1 text-xs text-nt-ink shadow-lg">
          {error}
        </span>
      )}
    </span>
  );
}
