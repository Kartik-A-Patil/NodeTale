import { borderLabel } from './styles';
import { forwardRef, useId, type InputHTMLAttributes, type TextareaHTMLAttributes } from 'react';

// Outlined fields whose label starts inside, like a placeholder, and slides
// onto the top border when the field is focused or filled. Pure CSS: the
// label follows the input's :placeholder-shown state (placeholder is " ").
// `bg` must match what the field sits on, so the label cuts the border cleanly.

const box = 'peer w-full rounded-md border border-nt-line-strong bg-transparent px-3 text-sm text-nt-ink outline-none transition-colors duration-150 placeholder:text-transparent hover:border-nt-ink-3 focus:border-nt-focus disabled:opacity-60';
const label = `${borderLabel} max-w-[calc(100%-1rem)] truncate transition-all duration-150 motion-reduce:transition-none peer-focus:top-0 peer-focus:text-[11px] peer-focus:text-nt-focus`;
// Where the label rests while the field is empty: on the first line.
const resting = 'peer-placeholder-shown:top-[1.125rem] peer-placeholder-shown:text-sm';

type Common = { label: string; bg?: string; className?: string };

export const TextField = forwardRef<HTMLInputElement, Common & Omit<InputHTMLAttributes<HTMLInputElement>, 'placeholder'>>(
  ({ label: text, bg = 'bg-nt-surface', className = '', id, ...props }, ref) => {
    const auto = useId();
    return (
      <div className={`relative ${className}`}>
        <input ref={ref} id={id ?? auto} placeholder=" " className={`${box} h-9`} {...props} />
        <label htmlFor={id ?? auto} className={`${label} ${resting} ${bg}`}>{text}</label>
      </div>
    );
  });
TextField.displayName = 'TextField';

export const TextAreaField = forwardRef<HTMLTextAreaElement, Common & Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'placeholder'>>(
  ({ label: text, bg = 'bg-nt-surface', className = '', id, ...props }, ref) => {
    const auto = useId();
    return (
      <div className={`relative ${className}`}>
        <textarea ref={ref} id={id ?? auto} placeholder=" " className={`${box} min-h-[56px] resize-y py-2`} {...props} />
        <label htmlFor={id ?? auto} className={`${label} ${resting} ${bg}`}>{text}</label>
      </div>
    );
  });
TextAreaField.displayName = 'TextAreaField';
