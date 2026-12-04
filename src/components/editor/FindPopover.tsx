import { useMemo, useState } from 'react';
import { Flag } from 'lucide-react';
import { htmlToText } from '../../utils/html';
import { input } from '../ui/styles';
import { menuItem } from './editorStyles';

export interface FindableNode {
  id: string;
  label: string;
  content?: string;
}

/** Find a scene by its name or text, from the board dock. */
export function FindPopover({ findable, onFocusNode, onClose, startId }: { findable: FindableNode[]; onFocusNode: (id: string) => void; onClose: () => void; startId: string | null }) {
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const texts = useMemo(() => new Map(findable.map((n) => [n.id, n.content ? htmlToText(n.content).replace(/\s+/g, ' ') : ''])), [findable]);
  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return findable
      .filter((n) => n.label.toLowerCase().includes(q) || texts.get(n.id)!.toLowerCase().includes(q))
      .slice(0, 8);
  }, [query, findable, texts]);
  const go = (id: string) => { onFocusNode(id); onClose(); };
  const snippet = (id: string) => {
    const text = texts.get(id)!;
    const i = text.toLowerCase().indexOf(query.trim().toLowerCase());
    return i < 0 ? text.slice(0, 60) : `${i > 20 ? '…' : ''}${text.slice(Math.max(0, i - 20), i + 50)}`;
  };

  return (
    <div>
      <input autoFocus value={query} placeholder="Find a scene by name or text" aria-label="Find a scene"
        onChange={(e) => { setQuery(e.target.value); setActive(0); }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(a + 1, results.length - 1)); }
          if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
          if (e.key === 'Enter' && results[active]) { e.preventDefault(); go(results[active].id); }
          if (e.key === 'Escape') onClose();
        }}
        className={input} />
      {query.trim() && (
        <ul role="listbox" aria-label="Matching scenes" className="mt-1 max-h-72 overflow-y-auto">
          {results.length === 0 && <li className="px-2 py-3 text-sm text-nt-ink-3">No scene matches “{query.trim()}”.</li>}
          {results.map((n, i) => (
            <li key={n.id} role="option" aria-selected={i === active}>
              <button type="button" onClick={() => go(n.id)} onMouseEnter={() => setActive(i)}
                className={`w-full rounded-md px-2 py-1 text-left ${i === active ? 'bg-nt-raised' : ''}`}>
                <span className="block truncate text-sm text-nt-ink">{n.label}</span>
                {texts.get(n.id) && <span className="block truncate text-xs text-nt-ink-3">{snippet(n.id)}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
      {startId && (
        <button type="button" onClick={() => go(startId)} className={`${menuItem} mt-1 rounded-md px-2`}>
          <Flag size={14} /> Go to Start
        </button>
      )}
    </div>
  );
}
