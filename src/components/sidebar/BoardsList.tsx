import React, { useState } from 'react';
import { ArrowDown, ArrowUp, Copy, Folder, Layout, MoreHorizontal, Pencil, Plus, Trash2 } from 'lucide-react';
import { Board, Project } from '../../models/story';
import { fileBoard, folderGroups, incomingLinks, placeBoard } from '../../core/boards/boardOps';
import { createId } from '../../utils/id';
import { Dialog } from '../ui/NativeDialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '../ui/dropdown-menu';
import { dropdownDanger, dropdownItem, dropdownPanel, toolButton } from '../editor/editorStyles';
import { PanelBar } from '../ui/panel';

interface BoardsListProps {
  project: Project;
  setProject: React.Dispatch<React.SetStateAction<Project>>;
  /** The story including the open board's unsaved edits. */
  getLiveProject: () => Project;
  onDuplicate: (boardId: string) => void;
  readOnly?: boolean;
}

const input = 'h-7 w-full rounded-md border border-nt-line-strong bg-nt-bg px-2 text-sm text-nt-ink outline-none focus-visible:border-nt-focus';

/** One line of text that saves on Enter or blur; Escape keeps the old value. */
function Inline({ label, initial, list, onDone }: { label: string; initial: string; list?: string; onDone: (value: string | null) => void }) {
  const [value, setValue] = useState(initial);
  return (
    <input autoFocus aria-label={label} list={list} className={input} value={value} maxLength={60}
      onClick={(e) => e.stopPropagation()} onChange={(e) => setValue(e.target.value)} onBlur={() => onDone(value)}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'Enter') onDone(value);
        if (e.key === 'Escape') onDone(null);
      }} />
  );
}

export const BoardsList: React.FC<BoardsListProps> = ({ project, setProject, getLiveProject, onDuplicate, readOnly = false }) => {
  const [editing, setEditing] = useState<{ id: string; field: 'name' | 'folder' } | null>(null);
  const [deleting, setDeleting] = useState<Board | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const groups = folderGroups(project.boards);
  const folders = groups.flatMap((g) => (g.folder ? [g.folder] : []));

  // After the menu has closed: while open it holds focus, and the field would lose it and close.
  const startEditing = (id: string, field: 'name' | 'folder') => setTimeout(() => setEditing({ id, field }), 0);
  const addBoard = () => {
    const board: Board = { id: createId('board'), name: 'New board', nodes: [], edges: [] };
    setProject((p) => ({ ...p, boards: [...p.boards, board], activeBoardId: board.id }));
  };
  const finish = (board: Board, value: string | null) => {
    const field = editing?.field;
    setEditing(null);
    if (value === null) return;
    if (field === 'folder') setProject((p) => fileBoard(p, board.id, value));
    else if (value.trim()) setProject((p) => ({ ...p, boards: p.boards.map((b) => (b.id === board.id ? { ...b, name: value.trim() } : b)) }));
  };
  /** Drop onto a board: go before it, in its folder. */
  const drop = (target: Board) => {
    if (dragging && dragging !== target.id) setProject((p) => placeBoard(fileBoard(p, dragging, target.folder ?? ''), dragging, target.id));
    setDragging(null);
  };
  const remove = (id: string) => {
    setProject((p) => {
      if (p.boards.length <= 1) return p;
      const boards = p.boards.filter((b) => b.id !== id);
      return { ...p, boards, activeBoardId: p.activeBoardId === id ? boards[0].id : p.activeBoardId };
    });
    setDeleting(null);
  };

  const live = deleting ? getLiveProject() : null;
  const doomed = live?.boards.find((b) => b.id === deleting?.id);
  const breaking = live && deleting ? incomingLinks(live, deleting.id) : [];

  const row = (board: Board, group: Board[], index: number) => {
    const active = project.activeBoardId === board.id;
    return (
      <li key={board.id} data-board-row={board.id} draggable={!editing && !readOnly}
        onDragStart={() => setDragging(board.id)} onDragEnd={() => setDragging(null)}
        onDragOver={(e) => { if (dragging) e.preventDefault(); }} onDrop={(e) => { e.preventDefault(); drop(board); }}
        className={`group flex items-center gap-1 rounded-md pr-1 text-sm ${active ? 'bg-nt-raised text-nt-ink' : 'text-nt-ink-2 hover:bg-nt-raised/60'}`}>
        {editing?.id === board.id ? (
          <div className="flex-1 px-2 py-0.5">
            <Inline label={editing.field === 'name' ? 'Board name' : 'Folder name (empty for none)'} list={editing.field === 'folder' ? 'nt-folders' : undefined}
              initial={editing.field === 'name' ? board.name : board.folder ?? ''} onDone={(v) => finish(board, v)} />
          </div>
        ) : (
          <button type="button" onClick={() => setProject((p) => ({ ...p, activeBoardId: board.id }))} onDoubleClick={() => { if (!readOnly) setEditing({ id: board.id, field: 'name' }); }}
            aria-current={active || undefined} className="flex h-8 min-w-0 flex-1 items-center gap-2 rounded-md px-2 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-nt-focus">
            <Layout size={14} className={active ? 'shrink-0 text-nt-accent' : 'shrink-0 text-nt-ink-3'} aria-hidden />
            <span className="truncate">{board.name}</span>
          </button>
        )}
        {!readOnly && <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button type="button" data-action="board-menu" className={toolButton} aria-label={`Options for ${board.name}`}><MoreHorizontal size={14} /></button>
          </DropdownMenuTrigger>
          {/* The rename field must keep focus after the menu closes. */}
          <DropdownMenuContent align="end" onCloseAutoFocus={(e) => e.preventDefault()} className={`w-44 ${dropdownPanel}`}>
            <DropdownMenuItem className={dropdownItem} onSelect={() => startEditing(board.id, 'name')}><Pencil size={14} /> Rename</DropdownMenuItem>
            <DropdownMenuItem data-action="board-folder" className={dropdownItem} onSelect={() => startEditing(board.id, 'folder')}><Folder size={14} /> Folder…</DropdownMenuItem>
            <DropdownMenuItem data-action="board-up" className={dropdownItem} disabled={index === 0} onSelect={() => setProject((p) => placeBoard(p, board.id, group[index - 1].id))}><ArrowUp size={14} /> Move up</DropdownMenuItem>
            <DropdownMenuItem data-action="board-down" className={dropdownItem} disabled={index === group.length - 1} onSelect={() => setProject((p) => placeBoard(p, group[index + 1].id, board.id))}><ArrowDown size={14} /> Move down</DropdownMenuItem>
            <DropdownMenuItem data-action="board-duplicate" className={dropdownItem} onSelect={() => onDuplicate(board.id)}><Copy size={14} /> Duplicate</DropdownMenuItem>
            <DropdownMenuSeparator className="bg-nt-line" />
            <DropdownMenuItem data-action="board-delete" className={dropdownDanger} disabled={project.boards.length <= 1} onSelect={() => setDeleting(board)}><Trash2 size={14} /> Delete…</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>}
      </li>
    );
  };

  return (
    <>
      <PanelBar caption={`${project.boards.length} ${project.boards.length === 1 ? 'board' : 'boards'} in this story`}>
        {!readOnly && <button type="button" data-action="new-board" onClick={addBoard} className={toolButton} title="New board" aria-label="New board"><Plus size={16} /></button>}
      </PanelBar>
      <div className="space-y-1 p-2">
      <datalist id="nt-folders">{folders.map((f) => <option key={f} value={f} />)}</datalist>
      {groups.map((g) => (
        <section key={g.folder ?? ''} data-board-folder={g.folder}>
          {g.folder && <h3 className="flex items-center gap-2 px-2 pb-1 pt-2 text-xs text-nt-ink-3"><Folder size={12} aria-hidden /> {g.folder}</h3>}
          <ul className={g.folder ? 'ml-2 border-l border-nt-line pl-1' : ''}>{g.boards.map((b, i) => row(b, g.boards, i))}</ul>
        </section>
      ))}
      {deleting && (
        <Dialog open onClose={() => setDeleting(null)} title={`Delete “${deleting.name}”?`} status="delete-board"
          description={`It has ${doomed?.nodes.length ?? 0} nodes. This can’t be undone.`}
          actions={<>
            <button type="button" onClick={() => setDeleting(null)} className="h-8 rounded-md px-3 text-sm text-nt-ink-2 hover:bg-nt-raised hover:text-nt-ink">Cancel</button>
            <button type="button" data-action="confirm-delete-board" onClick={() => remove(deleting.id)} className="h-8 rounded-md bg-nt-danger px-3 text-sm font-semibold text-nt-bg hover:brightness-110">Delete board</button>
          </>}>
          {breaking.length > 0 && (
            <div className="text-sm text-nt-ink-2">
              <p className="mb-1" data-breaking={breaking.length}>{breaking.length === 1 ? '1 link from another board will break:' : `${breaking.length} links from other boards will break:`}</p>
              <ul className="max-h-40 overflow-y-auto text-xs text-nt-ink-3">
                {breaking.map((l, i) => <li key={i}>{l.sourceLabel} → {l.targetLabel}</li>)}
              </ul>
            </div>
          )}
        </Dialog>
      )}
      </div>
    </>
  );
};
