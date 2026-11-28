const focus = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-nt-focus';

/** A compact (h-7) text field. */
export const field = `h-7 w-full min-w-0 rounded-md border border-nt-line-strong bg-nt-bg px-2 text-xs text-nt-ink placeholder:text-nt-ink-3 read-only:border-nt-line hover:border-nt-ink-3 ${focus}`;
/** A compact square button holding one icon. */
export const iconButton = `inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-nt-ink-3 hover:bg-nt-raised hover:text-nt-ink aria-disabled:cursor-default aria-disabled:opacity-40 aria-disabled:hover:bg-transparent data-[state=open]:bg-nt-raised data-[state=open]:text-nt-ink ${focus}`;
export const textButton = `inline-flex h-7 shrink-0 items-center gap-1 rounded-md border border-nt-line px-2 text-xs font-medium text-nt-ink-2 hover:bg-nt-raised hover:text-nt-ink ${focus}`;
export const focusOutline = focus;
