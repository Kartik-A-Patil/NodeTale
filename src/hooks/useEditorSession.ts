// Editing a story together, as the editor sees it: keeping the open board in
// step, saying why a session ended, and not losing one by leaving.
import { useEffect, useRef, useState } from 'react';
import { useLiveSessionFor, useLiveSync } from './useLiveSync';
import { liveSession } from '../services/liveSession';
import { invites } from '../services/invites';
import { markSynced } from '../services/backups';

type Sync = Omit<Parameters<typeof useLiveSync>[0], 'session'> & { projectId: string | undefined };

export function useEditorSession({ projectId, ...sync }: Sync) {
  const { getLiveProject } = sync;
  // Editing together: keep this board in step with everyone in the session.
  const session = useLiveSessionFor(projectId);
  const { publish } = useLiveSync({ session, ...sync });
  // Why a session ended, shown until dismissed.
  const [sessionEnded, setSessionEnded] = useState<string | null>(null);
  const lastSession = useRef(session);
  useEffect(() => {
    const prev = lastSession.current;
    if (prev && !session && prev.ended) {
      setSessionEnded(prev.ended);
      // What this copy was when the session left it: edits made alone after
      // this get backed up before a later session replaces them.
      if (prev.role === 'guest') markSynced(getLiveProject());
    }
    if (session) setSessionEnded(null);
    lastSession.current = session;
  }, [session, getLiveProject]);
  // Leaving the story leaves (or, for the host, ends) its session, and drops links still waiting.
  useEffect(() => liveSession.endWhenLeft(projectId), [projectId]);
  useEffect(() => () => { if (projectId) invites.discardFor(projectId); }, [projectId]);
  // Closing the tab would end the session for everyone, or cut a transfer short: ask first.
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      const s = liveSession.get();
      const hostingOthers = s && s.projectId === projectId && s.role === 'host' && s.peers.length > 1;
      if (hostingOthers || (projectId && invites.busy(projectId))) e.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [projectId]);

  return { session, publish, sessionEnded, setSessionEnded };
}
