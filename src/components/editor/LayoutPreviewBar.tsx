import { useEffect, useRef } from 'react';
import type { LayoutPreview } from '../../hooks/useLayoutPreview';
import { DirectionChoice } from '../../core/layout/smartLayout';
import { Spacing } from '../../core/layout/types';
import { island, toolButton } from './editorStyles';
import { useBarTop } from './useBarTop';
import { settleLayoutButton } from '../../motion/animate';

const DIRECTIONS: [DirectionChoice, string][] = [['auto', 'Auto'], ['LR', 'Left to right'], ['TB', 'Top to bottom']];
const SPACINGS: [Spacing, string][] = [['compact', 'Compact'], ['normal', 'Normal'], ['roomy', 'Roomy']];

function Choice<T extends string>({ name, options, value, onChange }: { name: string; options: [T, string][]; value: T; onChange: (v: T) => void }) {
  return (
    <fieldset className="flex items-center gap-0.5">
      <legend className="sr-only">{name}</legend>
      {options.map(([id, label]) => (
        <label key={id} className="cursor-pointer">
          <input type="radio" name={name} value={id} checked={value === id} onChange={() => onChange(id)} className="peer sr-only" />
          <span className={`${toolButton} px-2 text-sm peer-checked:bg-nt-raised peer-checked:text-nt-ink peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-nt-focus`}>{label}</span>
        </label>
      ))}
    </fieldset>
  );
}

const divider = <span aria-hidden className="mx-1 hidden h-5 w-px shrink-0 bg-nt-line sm:block" />;
const action = 'inline-flex h-8 items-center rounded-md px-3 text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nt-focus disabled:cursor-not-allowed disabled:opacity-50';

/** Takes the dock's place while a Tidy up preview is on the board. */
export function LayoutPreviewBar({ preview, minimapOffset }: { preview: LayoutPreview; minimapOffset: (barTop: number) => void }) {
  const barRef = useBarTop(minimapOffset);
  const applyRef = useRef<HTMLButtonElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);

  // Focus moves to the bar, and back to where it was once the bar closes.
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    return () => { if (before?.isConnected) before.focus(); };
  }, []);
  const focused = useRef(false);
  useEffect(() => {
    if (!preview.ready || focused.current) return;
    focused.current = true;
    (preview.changed ? applyRef : cancelRef).current?.focus();
    // Only when the first result arrives: later changes must not steal focus from the options.
  }, [preview.ready]); // eslint-disable-line react-hooks/exhaustive-deps

  const apply = () => {
    preview.apply();
    settleLayoutButton();
  };

  const picked = preview.direction === 'auto' && preview.chosen ? (preview.chosen === 'LR' ? 'left to right' : 'top to bottom') : null;
  const note = !preview.ready ? (preview.measuring ? 'Measuring the board…' : 'Laying out…')
    : !preview.changed ? 'Already tidy.'
    : [picked && `Auto chose ${picked}.`, preview.skipped > 0 && `${preview.skipped} selected in other sections stay put.`].filter(Boolean).join(' ');

  return (
    <div ref={barRef} role="toolbar" aria-label="Layout preview" data-layout-preview={preview.ready ? 'ready' : 'measuring'}
      // Editor shortcuts skip inputs, so the options handle Esc and Enter here.
      onKeyDown={(e) => {
        if (!(e.target instanceof HTMLInputElement) || (e.key !== 'Escape' && e.key !== 'Enter')) return;
        e.preventDefault();
        if (e.key === 'Escape') preview.cancel();
        else apply();
      }}
      className={`absolute bottom-3 left-1/2 z-30 flex w-max max-w-[calc(100vw-1.5rem)] -translate-x-1/2 flex-col items-center gap-1 p-2 ${island}`}>
      <p role="status" className="px-2 text-xs text-nt-ink-3">{note || 'Preview: nothing has changed yet.'}</p>
      <div className="flex flex-wrap items-center justify-center gap-1 sm:gap-0.5">
        <Choice name="Direction" options={DIRECTIONS} value={preview.direction} onChange={preview.setDirection} />
        {divider}
        <Choice name="Spacing" options={SPACINGS} value={preview.spacing} onChange={preview.setSpacing} />
        {divider}
        <button ref={cancelRef} type="button" data-action="layout-cancel" onClick={preview.cancel} className={`${action} text-nt-ink-2 hover:bg-nt-raised hover:text-nt-ink`}>Cancel</button>
        <button ref={applyRef} type="button" data-action="layout-apply" onClick={apply} disabled={!preview.ready || !preview.changed} className={`${action} bg-nt-accent text-nt-accent-ink hover:brightness-110`}>Apply</button>
      </div>
    </div>
  );
}
