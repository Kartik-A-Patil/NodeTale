import { useMemo, useState } from 'react';
import { Project } from '../../models/story';
import { DEFAULT_BRANCHES, branchLabel } from '../../core/branch';
import { Dialog } from '../ui/NativeDialog';

const TARGETS: Record<string, string> = { elementNode: 'Scene', conditionNode: 'Branch', setNode: 'Set values' };
const LIMIT = 60;

export interface LinkRequest {
  /** The node linking out. */
  source: string;
  sourceHandle?: string | null;
  /** 'jump': set an unfinished jump's target rather than add a connection. */
  mode: 'connect' | 'jump';
}

interface Props {
  request: LinkRequest;
  /** With the open board's live nodes. */
  project: Project;
  onPick: (targetId: string, sourceHandle: string | null) => void;
  onClose: () => void;
}

/** Find a scene on any board and link to it. */
export function LinkSceneDialog({ request, project, onPick, onClose }: Props) {
  const source = project.boards.flatMap((b) => b.nodes).find((n) => n.id === request.source);
  const branches = request.mode === 'connect' && source?.type === 'conditionNode'
    ? (source.data as { branches?: typeof DEFAULT_BRANCHES }).branches || DEFAULT_BRANCHES : null;
  const [handle, setHandle] = useState(request.sourceHandle ?? branches?.[0].id ?? null);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);

  const all = useMemo(() => {
    // The open board first: it's the likeliest target.
    const boards = [...project.boards].sort((a, b) => Number(b.id === project.activeBoardId) - Number(a.id === project.activeBoardId));
    return boards.flatMap((b) => b.nodes.filter((n) => TARGETS[n.type] && n.id !== request.source)
      .map((n) => ({ id: n.id, label: n.data.label || 'Untitled', board: b.name, kind: TARGETS[n.type] })));
  }, [project, request.source]);
  const q = query.trim().toLowerCase();
  const found = q ? all.filter((t) => `${t.board} ${t.label}`.toLowerCase().includes(q)) : all;
  const results = found.slice(0, LIMIT);
  const pick = (id: string) => onPick(id, branches ? handle : request.sourceHandle ?? null);

  return (
    <Dialog open onClose={onClose} title="Link to a scene" description="Scenes on other boards become portals."
      actions={<button type="button" onClick={onClose} className="rounded-lg px-3 py-1.5 text-sm text-nt-ink-2 hover:bg-nt-raised hover:text-nt-ink">Cancel</button>}>
      {branches && (
        <label className="mb-3 block text-xs text-nt-ink-3">From branch
          <select value={handle ?? ''} onChange={(e) => setHandle(e.target.value)} className="mt-1 h-9 w-full rounded-md border border-nt-line-strong bg-nt-bg px-2 text-sm text-nt-ink">
            {branches.map((b) => <option key={b.id} value={b.id}>{branchLabel(b)}</option>)}
          </select>
        </label>
      )}
      <input autoFocus value={query} placeholder="Search all boards" aria-label="Search scenes on all boards" data-link-search
        onChange={(e) => { setQuery(e.target.value); setActive(0); }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(a + 1, results.length - 1)); }
          if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
          if (e.key === 'Enter' && results[active]) { e.preventDefault(); pick(results[active].id); }
        }}
        className="h-9 w-full rounded-md border border-nt-line-strong bg-nt-bg px-3 text-sm text-nt-ink placeholder:text-nt-ink-3 focus-visible:outline focus-visible:outline-2 focus-visible:outline-nt-focus" />
      <ul role="listbox" aria-label="Scenes" className="mt-2 max-h-64 overflow-y-auto">
        {results.map((t, i) => (
          <li key={t.id} role="option" aria-selected={i === active}>
            <button type="button" data-link-target={t.id} onClick={() => pick(t.id)} onMouseEnter={() => setActive(i)}
              className={`flex w-full items-baseline gap-2 rounded-md px-2 py-1.5 text-left ${i === active ? 'bg-nt-raised' : ''}`}>
              <span className="min-w-0 flex-1 truncate text-sm text-nt-ink">{t.label}</span>
              <span className="shrink-0 text-xs text-nt-ink-3">{t.board} · {t.kind}</span>
            </button>
          </li>
        ))}
        {!results.length && <li className="px-2 py-3 text-sm text-nt-ink-3">Nothing matches.</li>}
        {found.length > LIMIT && <li className="px-2 py-2 text-xs text-nt-ink-3">Keep typing to narrow down {found.length} results.</li>}
      </ul>
    </Dialog>
  );
}
