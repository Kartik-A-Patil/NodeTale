// Shared control styles so every button/input on the dashboard (and later the
// editor) uses one vocabulary. Heights: 36px controls, 32px compact.
const focus = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nt-focus';

export const buttonPrimary = `inline-flex h-9 items-center gap-2 rounded-md bg-nt-accent px-3.5 text-sm font-semibold text-nt-accent-ink transition-[filter] duration-150 hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60 ${focus}`;
export const buttonSecondary = `inline-flex h-9 items-center gap-2 rounded-md border border-nt-line bg-nt-surface px-3 text-sm font-medium text-nt-ink-2 transition-colors duration-150 hover:bg-nt-raised hover:text-nt-ink disabled:cursor-not-allowed disabled:opacity-60 ${focus}`;
export const buttonDanger = `inline-flex h-9 items-center gap-2 rounded-md bg-nt-danger px-3.5 text-sm font-semibold text-nt-bg transition-[filter] duration-150 hover:brightness-110 ${focus}`;
export const buttonGhostIcon = `inline-flex h-8 w-8 items-center justify-center rounded-md text-nt-ink-3 transition-colors duration-150 hover:bg-nt-raised hover:text-nt-ink ${focus}`;
export const input = `h-9 w-full rounded-md border border-nt-line-strong bg-nt-bg px-3 text-sm text-nt-ink placeholder:text-nt-ink-3 transition-colors duration-150 hover:border-nt-ink-3 ${focus} focus-visible:outline-offset-0`;
export const focusRing = focus;
/** The focus outline flush with the element (no offset), for tight spots like chips and canvas controls. */
export const focusOutline = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-nt-focus';

/** A bordered choice among several (export formats, cards); add `optionOn` to the chosen one. */
export const option = 'rounded-lg border border-nt-line transition-colors duration-150 hover:border-nt-line-strong';
export const optionOn = 'border-nt-accent bg-nt-accent/10';
/** A dashed area to add or drop something. */
export const dropTile = `rounded-md border border-dashed border-nt-line-strong text-nt-ink-3 transition-colors duration-150 hover:border-nt-ink-3 hover:text-nt-ink ${focus}`;
/** A row of mutually exclusive buttons; each one uses `segment` with aria-checked or aria-pressed. */
export const segmented = 'flex rounded-lg border border-nt-line bg-nt-bg p-0.5';
export const segment = 'rounded-md px-2.5 py-1 text-xs text-nt-ink-3 transition-colors hover:text-nt-ink aria-checked:bg-nt-raised aria-checked:text-nt-ink aria-pressed:bg-nt-raised aria-pressed:text-nt-ink';
/** A label sitting on a field's top border (set its background to what the field sits on). */
export const borderLabel = 'pointer-events-none absolute left-2 top-0 -translate-y-1/2 px-1 font-sans text-[11px] leading-none text-nt-ink-3';
