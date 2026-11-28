import { useMemo, useState } from 'react';
import { ArrowRight, Folder, Layout, TriangleAlert } from 'lucide-react';
import { Project } from '../../models/story';
import { boardMap, folderGroups } from '../../core/boards/boardOps';
import { layoutBoard, SECTION_TITLE } from '../../core/layout/boardLayout';
import { Item } from '../../core/layout/types';
import { Popover, PopoverContent, PopoverTrigger } from '../ui/popover';
import { dropdownPanel } from '../editor/editorStyles';
import { FocusNode } from './shared';

const CARD = { width: 220, height: 88 };
const PAD = 40;

interface Props {
  project: Project;
  onFocusNode: FocusNode;
  onOpenBoard: (boardId: string) => void;
}

const scenes = (board: Project['boards'][number]) => {
  const n = board.nodes.filter((node) => node.type === 'elementNode').length;
  return n === 1 ? '1 scene' : `${n} scenes`;
};

/** Where the line from a box's centre toward `to` leaves the box. */
function edgePoint(box: { x: number; y: number; width: number; height: number }, to: { x: number; y: number }) {
  const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
  const dx = to.x - cx, dy = to.y - cy;
  const t = Math.min(dx ? box.width / 2 / Math.abs(dx) : Infinity, dy ? box.height / 2 / Math.abs(dy) : Infinity);
  return Number.isFinite(t) ? { x: cx + dx * t, y: cy + dy * t } : { x: cx, y: cy };
}

/** One card per board, arrows for the links between them, folders as frames. */
export default function BoardMap({ project, onFocusNode, onOpenBoard }: Props) {
  const [open, setOpen] = useState<string | null>(null);
  const { links, broken } = useMemo(() => boardMap(project), [project]);

  const { cards, frames, width, height } = useMemo(() => {
    // The canvas layout engine does the arranging: folders are its sections.
    const folders = folderGroups(project.boards).flatMap((g) => (g.folder ? [g.folder] : []));
    const items: Item[] = [
      ...folders.map((f) => ({ id: `folder:${f}`, type: 'sectionNode', x: 0, y: 0, width: 400, height: 300 })),
      ...project.boards.map((b) => ({ id: b.id, type: 'elementNode', x: 0, y: 0, ...CARD, parentId: b.folder ? `folder:${b.folder}` : undefined })),
    ];
    const lifted = links.map((l) => ({ source: l.from, target: l.to, labelWidth: 48 }));
    const result = layoutBoard(items, lifted, { direction: 'LR', spacing: 'normal', startId: project.boards[0]?.id });
    const placed = new Map(items.map((i) => [i.id, { ...i, ...result.positions.get(i.id), ...result.sizes.get(i.id) }]));
    const absolute = (id: string) => {
      const i = placed.get(id)!;
      const parent = i.parentId ? placed.get(i.parentId) : undefined;
      return { ...i, x: i.x + (parent?.x ?? 0), y: i.y + (parent?.y ?? 0) };
    };
    const all = items.map((i) => absolute(i.id));
    const left = Math.min(...all.map((i) => i.x)), top = Math.min(...all.map((i) => i.y - (i.type === 'sectionNode' ? SECTION_TITLE : 0)));
    const shifted = all.map((i) => ({ ...i, x: i.x - left + PAD, y: i.y - top + PAD }));
    return {
      cards: new Map(shifted.filter((i) => i.type !== 'sectionNode').map((i) => [i.id, i])),
      frames: shifted.filter((i) => i.type === 'sectionNode'),
      width: Math.max(...shifted.map((i) => i.x + i.width)) + PAD,
      height: Math.max(...shifted.map((i) => i.y + i.height)) + PAD,
    };
  }, [project, links]);

  const arrows = links.flatMap((l) => {
    const a = cards.get(l.from), b = cards.get(l.to);
    if (!a || !b) return [];
    // Links both ways run side by side.
    const back = links.some((o) => o.from === l.to && o.to === l.from);
    const mid = (c: typeof a) => ({ x: c.x + c.width / 2, y: c.y + c.height / 2 });
    const from = edgePoint(a, mid(b)), to = edgePoint(b, mid(a));
    const length = Math.hypot(to.x - from.x, to.y - from.y) || 1;
    const shift = back ? 14 : 0;
    const off = { x: (-(to.y - from.y) / length) * shift, y: ((to.x - from.x) / length) * shift };
    return [{ ...l, key: `${l.from}>${l.to}`, x1: from.x + off.x, y1: from.y + off.y, x2: to.x + off.x, y2: to.y + off.y }];
  });
  const nameOf = (id: string) => project.boards.find((b) => b.id === id)?.name ?? '';

  return (
    <div className="absolute inset-0 overflow-auto bg-nt-bg" data-board-map>
      <div className="relative" style={{ width, height }}>
        {frames.map((f) => (
          <div key={f.id} data-map-folder={f.id.slice(7)} className="absolute rounded-2xl border border-dashed border-nt-line-strong" style={{ left: f.x, top: f.y, width: f.width, height: f.height }}>
            <span className="absolute -top-7 left-1 flex items-center gap-1.5 text-sm font-semibold text-nt-ink-2"><Folder size={14} aria-hidden /> {f.id.slice(7)}</span>
          </div>
        ))}
        <svg className="pointer-events-none absolute inset-0" width={width} height={height} aria-hidden>
          <defs>
            <marker id="nt-map-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" className="fill-nt-ink-3" /></marker>
          </defs>
          {arrows.map((a) => <line key={a.key} x1={a.x1} y1={a.y1} x2={a.x2} y2={a.y2} className="stroke-nt-ink-3" strokeWidth={1.5} markerEnd="url(#nt-map-arrow)" />)}
        </svg>
        {[...cards.values()].map((card) => {
          const board = project.boards.find((b) => b.id === card.id)!;
          const bad = broken.get(board.id) ?? 0;
          return (
            <button key={board.id} type="button" data-map-board={board.id} onClick={() => onOpenBoard(board.id)}
              className={`absolute flex flex-col justify-center gap-1 rounded-xl border bg-nt-surface px-3.5 text-left shadow-lg shadow-black/40 hover:bg-nt-raised focus-visible:outline focus-visible:outline-2 focus-visible:outline-nt-focus ${board.id === project.activeBoardId ? 'border-nt-accent' : 'border-nt-line'}`}
              style={{ left: card.x, top: card.y, width: card.width, height: card.height }}>
              <span className="flex items-center gap-2 text-sm font-semibold text-nt-ink"><Layout size={14} className="shrink-0" aria-hidden /><span className="truncate">{board.name}</span></span>
              <span className="text-xs text-nt-ink-3">{scenes(board)}{board.id === project.activeBoardId ? ' · open' : ''}</span>
              {bad > 0 && <span className="flex items-center gap-1 text-xs text-nt-danger" data-map-broken={bad}><TriangleAlert size={12} aria-hidden /> {bad} broken {bad === 1 ? 'link' : 'links'}</span>}
            </button>
          );
        })}
        {arrows.map((a) => (
          <Popover key={a.key} open={open === a.key} onOpenChange={(o) => setOpen(o ? a.key : null)}>
            <PopoverTrigger asChild>
              <button type="button" data-map-link={a.key} aria-label={`${a.items.length} links from ${nameOf(a.from)} to ${nameOf(a.to)}`}
                className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full border border-nt-line bg-nt-surface px-2 py-0.5 text-xs text-nt-ink-2 hover:bg-nt-raised hover:text-nt-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-nt-focus"
                style={{ left: a.x1 + (a.x2 - a.x1) / 2, top: a.y1 + (a.y2 - a.y1) / 2 }}>
                {a.items.length}
              </button>
            </PopoverTrigger>
            <PopoverContent className={`w-72 p-1.5 ${dropdownPanel}`}>
              <p className="px-2 py-1 text-xs text-nt-ink-3">{nameOf(a.from)} to {nameOf(a.to)}</p>
              <ul className="max-h-64 overflow-y-auto">
                {a.items.map((item, i) => (
                  <li key={i}>
                    <button type="button" onClick={() => onFocusNode(item.sourceId)} className="flex w-full items-center gap-1.5 rounded-md px-2 py-1.5 text-left text-sm text-nt-ink-2 hover:bg-nt-raised hover:text-nt-ink">
                      <span className="truncate">{item.sourceLabel}</span><ArrowRight size={12} className="shrink-0 text-nt-ink-3" aria-hidden /><span className="truncate">{item.targetLabel}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </PopoverContent>
          </Popover>
        ))}
        {project.boards.length > 1 && !links.length && <p className="absolute left-10 text-sm text-nt-ink-3" style={{ top: height }}>No links between boards yet. Drag a connection onto empty canvas to make one.</p>}
      </div>
    </div>
  );
}
