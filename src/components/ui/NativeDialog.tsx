import React, { useEffect, useRef } from 'react';

interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: React.ReactNode;
  children?: React.ReactNode;
  /** Buttons, right-aligned. */
  actions: React.ReactNode;
  /** Wraps content + actions in a form so Enter submits. */
  onSubmit?: (e: React.SubmitEvent) => void;
  /** Exposed as data-status, for tests to read a dialog's state without matching its wording. */
  status?: string;
  /** For editors that need more room. */
  wide?: boolean;
}

// Native <dialog> with showModal(): focus is trapped, Escape closes, the rest
// of the page is inert, and the backdrop comes from ::backdrop. No portal or
// focus-trap library needed.
/**
 * The bare modal: a native <dialog> opened with showModal(), so focus is
 * trapped, Escape closes and the page behind is inert. A click on the
 * backdrop closes too. Every dialog in the app is built on this.
 */
export function Modal({ open = true, onClose, label, className = '', children, onClick, ...rest }:
  { open?: boolean; onClose: () => void; label: string; className?: string; children: React.ReactNode } & Omit<React.DialogHTMLAttributes<HTMLDialogElement>, 'open'>) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);
  return (
    <dialog ref={ref} aria-label={label} {...rest}
      onClose={onClose}
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      onClick={(e) => { onClick?.(e); if (e.target === ref.current) onClose(); }}
      className={`nt-dialog rounded-xl border border-nt-line bg-nt-surface p-0 text-nt-ink shadow-2xl [&:not([open])]:hidden ${className}`}>
      {children}
    </dialog>
  );
}

export function Dialog({ open, onClose, title, description, children, actions, onSubmit, status, wide }: DialogProps) {
  const body = (
    <>
      <h2 className="text-base font-semibold text-nt-ink">{title}</h2>
      {description && <div className="mt-1.5 text-sm leading-relaxed text-nt-ink-2">{description}</div>}
      {children && <div className="mt-5">{children}</div>}
      <div className="mt-6 flex justify-end gap-2">{actions}</div>
    </>
  );

  return (
    <Modal open={open} onClose={onClose} label={title} data-status={status}
      className={wide ? 'w-[min(40rem,calc(100vw-2rem))]' : 'w-[min(28rem,calc(100vw-2rem))]'}>
      {onSubmit ? <form onSubmit={onSubmit} className="p-6">{body}</form> : <div className="p-6">{body}</div>}
    </Modal>
  );
}
