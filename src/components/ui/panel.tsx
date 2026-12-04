import type { ReactNode } from 'react';

/** A thin vertical line between groups of toolbar buttons. */
export const Divider = ({ className = '' }: { className?: string }) => <span aria-hidden className={`mx-1 h-5 w-px shrink-0 bg-nt-line ${className}`} />;

// The header and sections every side panel shares.
const bar = 'flex shrink-0 items-center gap-2 border-b border-nt-line py-2 pl-4 pr-2';

export function PanelHeader({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <header className={bar}>
      <h2 className="min-w-0 flex-1 truncate text-sm font-semibold text-nt-ink">{title}</h2>
      {children}
    </header>
  );
}

/** Under the header: what the list below holds, and what can be added to it. */
export function PanelBar({ caption, children }: { caption: ReactNode; children?: ReactNode }) {
  return (
    <div className={`${bar} min-h-12`}>
      <p className="min-w-0 flex-1 text-xs text-nt-ink-3">{caption}</p>
      {children}
    </div>
  );
}

export function PanelEmpty({ children }: { children: ReactNode }) {
  return <p className="px-4 py-6 text-center text-xs text-nt-ink-3">{children}</p>;
}
