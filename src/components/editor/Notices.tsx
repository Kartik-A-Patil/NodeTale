/** A short message under Play. `kind` is what it's about (also for tests). */
export interface Notice { kind: string; text: string }

const card = 'flex w-64 items-start gap-2 rounded-xl border border-nt-line bg-nt-surface/95 py-2 pl-3 pr-1.5 text-xs text-nt-ink-2 shadow-lg';
const dismiss = 'rounded px-2 py-0.5 text-nt-ink-3 hover:bg-nt-raised hover:text-nt-ink';

/** The editor's notices, and the one saying a live session ended. */
export function Notices({ notice, onDismiss, sessionEnded, onDismissSession }: {
  notice: Notice | null; onDismiss: () => void; sessionEnded: string | null; onDismissSession: () => void;
}) {
  return (
    <>
      {notice && (
        <div data-notice={notice.kind} className={card} role="status">
          <span className="flex-1 leading-relaxed">{notice.text}</span>
          <button type="button" onClick={onDismiss} className={dismiss}>Dismiss</button>
        </div>
      )}
      {sessionEnded && (
        <div className={card} role="status">
          <span className="flex-1 leading-relaxed">{sessionEnded}</span>
          <button type="button" onClick={onDismissSession} className={dismiss}>Dismiss</button>
        </div>
      )}
    </>
  );
}
