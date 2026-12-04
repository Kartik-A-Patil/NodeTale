import { memo, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Check, ClipboardPaste, Copy, QrCode as QrIcon, Send } from 'lucide-react';
import { Project } from '../../models/story';
import { invites, InviteMode } from '../../services/invites';
import { liveSession, myPeerName, Access } from '../../services/liveSession';
import { Dialog } from '../ui/NativeDialog';
import { buttonGhostIcon, buttonPrimary, buttonSecondary } from '../ui/styles';
import { Select } from '../ui/select';
import { TextField } from '../ui/field';
import { TransferProgress } from './TransferProgress';
import { QrCode } from './QrCode';
import { canShareLive } from '../../services/liveShare';
import { NoLiveSharing } from './NoLiveSharing';

interface ShareDialogProps {
  /** The story to share; null when closed. */
  project: Project | null;
  /** The story as it is right now (sent when they connect, not when the link was made). */
  getProject: () => Project;
  onClose: () => void;
}

const canSystemShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';
const smallButton = 'inline-flex h-8 items-center gap-1.5 rounded-md border border-nt-line px-2.5 text-xs text-nt-ink-2 transition-colors hover:bg-nt-raised hover:text-nt-ink disabled:opacity-40';

// Send someone the story (a copy, or to edit together). The invite lives in
// the invite store, so this can close while you wait for their reply.
export const ShareDialog = memo(function ShareDialog(props: ShareDialogProps) {
  return canShareLive() ? <Invite {...props} /> : <NoLiveSharing open={props.project !== null} onClose={props.onClose} />;
});

function Invite({ project, getProject, onClose }: ShareDialogProps) {
  const all = useSyncExternalStore(invites.subscribe, invites.all);
  const running = liveSession.get();
  const hosting = !!(running && project && running.projectId === project.id && running.role === 'host');
  const [mode, setMode] = useState<InviteMode>('copy');
  const [access, setAccess] = useState<Access>('edit');
  const [name, setName] = useState(() => myPeerName.get());
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [reply, setReply] = useState('');
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [qr, setQr] = useState(false);
  const [round, setRound] = useState(0);
  const creating = useRef(0);

  // Opening from the session panel's Invite: straight to editing together.
  useEffect(() => { if (project) setMode(hosting ? 'live' : 'copy'); }, [project, hosting]);

  // The invite shown: one already waiting for this story and mode, or a new one.
  useEffect(() => {
    if (!project) return;
    setError(''); setReply(''); setCopied(false); setQr(false);
    const waiting = round === 0 && invites.all().find((i) => i.projectId === project.id && i.mode === mode && i.access === access && i.status === 'waiting');
    if (waiting) { setCurrentId(waiting.id); return; }
    setCurrentId(null);
    const ticket = ++creating.current;
    invites.create(project.id, getProject, mode, access).then(
      (inv) => { if (ticket === creating.current) setCurrentId(inv.id); else invites.discard(inv.id); },
      (err: unknown) => setError(`Couldn’t prepare sharing: ${err instanceof Error ? err.message : String(err)}`),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project, mode, access, round]);

  const current = all.find((i) => i.id === currentId) ?? null;

  const gives = mode === 'copy' ? 'copy' : access;
  const switchTo = (next: string) => {
    if (next === gives) return;
    // The unused link for the other choice isn't needed.
    if (current?.status === 'waiting') invites.discard(current.id);
    setMode(next === 'copy' ? 'copy' : 'live');
    if (next !== 'copy') setAccess(next as Access);
  };

  const copy = async () => {
    if (!current) return;
    try { await navigator.clipboard.writeText(current.link); setCopied(true); }
    catch { setError('Couldn’t copy automatically. Select the link and copy it.'); }
  };

  const send = () => current && navigator.share({ title: project?.name, text: `Open this to ${mode === 'live' ? 'edit' : 'get'} “${project?.name}” in NodeTale`, url: current.link }).catch(() => {});

  const connect = async (text: string) => {
    if (!text.trim()) return;
    setError('');
    if (mode === 'live' && !hosting) myPeerName.set(name.trim() || 'Host');
    try { await invites.accept(text); }
    catch (err) { setError(err instanceof Error ? err.message : String(err)); }
  };

  const pasteFromClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      setReply(text);
      await connect(text);
    } catch {
      setError('Couldn’t read the clipboard. Paste the reply into the box instead.');
    }
  };

  const status = current?.status ?? 'waiting';
  const busy = status === 'sending' || status === 'sent';

  return (
    <Dialog
      status={current?.status}
      open={project !== null}
      onClose={onClose}
      title="Share"
      description={status === 'sent'
        ? mode === 'live' ? 'Connected. You’re editing together.' : 'Done. They have their own copy, with all its media.'
        : undefined}
      onSubmit={(e) => { e.preventDefault(); if (status === 'waiting') void connect(reply); }}
      actions={status === 'sent' ? (
        <>
          <button type="button" className={buttonSecondary} onClick={() => setRound((r) => r + 1)}>{mode === 'live' ? 'Invite someone else' : 'Share with someone else'}</button>
          <button type="button" data-action="done" className={buttonPrimary} onClick={onClose}>Done</button>
        </>
      ) : (
        <button type="button" data-action="close" className={buttonSecondary} onClick={onClose}>Close</button>
      )}
    >
      {!busy && (
        <div className="space-y-5">
          <div className="flex gap-2">
            <Select floating label="What they get" className="min-w-0 flex-1" value={gives} onChange={switchTo}
              options={[...(hosting ? [] : [{ value: 'copy', label: 'Their own copy' }]), { value: 'edit', label: 'Edit with you, live' }, { value: 'view', label: 'Watch live' }]} />
            {mode === 'live' && !hosting && <TextField label="Your name" aria-label="Your name" className="w-36" maxLength={24} value={name} onChange={(e) => setName(e.target.value)} />}
          </div>
          <div className="flex gap-2">
            <TextField readOnly label="1. Send this link" aria-label="Share link" className="min-w-0 flex-1 font-mono" value={current?.link ?? 'Preparing the link…'} onFocus={(e) => e.currentTarget.select()} />
            <button type="button" className={buttonGhostIcon} onClick={() => setQr((q) => !q)} disabled={!current} aria-pressed={qr} aria-label="QR code" title="QR code"><QrIcon size={16} /></button>
            {canSystemShare && <button type="button" className={buttonGhostIcon} onClick={send} disabled={!current} aria-label="Send…" title="Send…"><Send size={16} /></button>}
            <button type="button" className={buttonPrimary} onClick={copy} disabled={!current}>
              {copied ? <Check size={15} aria-hidden /> : <Copy size={15} aria-hidden />} {copied ? 'Copied' : 'Copy'}
            </button>
          </div>
          {qr && current && <div className="flex justify-center"><QrCode text={current.link} /></div>}
          <div className="flex gap-2">
            <TextField label="2. Paste the code they send back" aria-label="Reply code" className="min-w-0 flex-1 font-mono" value={reply} disabled={!current}
              onChange={(e) => setReply(e.target.value)}
              // A pasted reply is complete: connect right away.
              onPaste={(e) => { const text = e.clipboardData.getData('text'); if (text.trim()) { e.preventDefault(); setReply(text); void connect(text); } }} />
            {reply.trim()
              ? <button type="submit" className={buttonSecondary}>Connect</button>
              : <button type="button" className={buttonSecondary} onClick={pasteFromClipboard} disabled={!current} title="Paste their code from the clipboard"><ClipboardPaste size={15} aria-hidden /> Paste</button>}
          </div>
        </div>
      )}
      {busy && <TransferProgress progress={current?.progress ?? null} verb="Sending" finished={status === 'sent'} />}
      {(error || current?.error) && <p className="mt-3 text-xs leading-relaxed text-nt-danger">{error || current?.error}</p>}
      {status === 'failed' && <button type="button" className={`${smallButton} mt-3`} onClick={() => setRound((r) => r + 1)}>Make a new link</button>}
    </Dialog>
  );
}
