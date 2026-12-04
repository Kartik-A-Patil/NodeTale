import React, { useMemo, useRef, useState } from 'react';
import { Plus, Search, Undo2, X } from 'lucide-react';
import { Project, StoryEdge, StoryNode, Variable, VariableType } from '../../models/story';
import { CanvasNode, toStoryEdge, toStoryNode, CanvasEdge } from '../../adapters/reactFlow';
import { Command, CommandContext } from '../../editor/commands/types';
import { defaultValue, freshName, wouldClear } from '../../core/variables/collections';
import { NameProblem, findUses, isNameShared, nameProblem } from '../../core/variables/projectRefs';
import { renameVariableCommand } from '../../core/variables/renameCommand';
import { createId } from '../../utils/id';
import { variableTypeInfo } from '../variableTypes';
import { ArrayObjectEditorModal } from '../modals/ArrayObjectEditorModal';
import { Dialog } from '../ui/NativeDialog';
import { buttonDanger, buttonPrimary, buttonSecondary } from '../ui/styles';
import { TextField } from '../ui/field';
import { NameInput } from './variables/inputs';
import { VariableRow } from './variables/VariableRow';
import { TypeMenu } from './variables/TypeMenu';
import { placeCount } from './variables/UsageButton';
import { field, iconButton, textButton } from './variables/styles';

/** What renaming and "where used" need from the editor. */
export interface VariablesEditor {
  /** The open board's canvas, which `project.boards` lags behind. */
  nodes: CanvasNode[];
  edges: CanvasEdge[];
  ctx: CommandContext;
  executeCommand: (command: Command) => void;
  getLiveProject: () => Project;
  publishBoard: (boardId: string, nodes: StoryNode[], edges: StoryEdge[]) => void;
  /** A view-only guest: nothing here can change. */
  readOnly: boolean;
}

interface VariablesListProps {
  project: Project;
  setProject: React.Dispatch<React.SetStateAction<Project>>;
  editor: VariablesEditor;
}

const NAME_PROBLEMS: Record<NameProblem, (name: string) => string> = {
  empty: () => 'A variable needs a name.',
  invalid: () => 'Use letters, numbers, _ or $, not starting with a number.',
  reserved: (name) => `“${name}” already means something in logic. Pick another name.`,
  duplicate: (name) => `Another variable is already called “${name}”.`,
  captured: (name) => `A function in your logic already uses “${name}” as its own name. Pick another.`,
};

interface Renamed {
  id: string;
  to: string;
  message: string;
  command: Command;
}

export const VariablesList: React.FC<VariablesListProps> = ({ project, setProject, editor }) => {
  const { nodes, edges, readOnly } = editor;
  const [query, setQuery] = useState('');
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());
  const [windowId, setWindowId] = useState<string | null>(null);
  const [retype, setRetype] = useState<{ id: string; type: VariableType } | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [grouping, setGrouping] = useState<{ id: string; draft: string } | null>(null);
  const [renamed, setRenamed] = useState<Renamed | null>(null);
  const [dragging, setDragging] = useState(false);
  const [over, setOver] = useState<string | null>(null);
  /** The variable just added, to be named. */
  const added = useRef<string | null>(null);

  // The story as it is now: the open board from the canvas.
  const live = useMemo((): Project => ({
    ...project,
    boards: project.boards.map((b) => (b.id === project.activeBoardId ? { ...b, nodes: nodes.map(toStoryNode), edges: edges.map(toStoryEdge) } : b)),
  }), [project, nodes, edges]);
  const uses = useMemo(() => findUses(live), [live]);
  const usesOf = (v: Variable) => uses.get(v.name) ?? [];

  const byId = (id: string | null | undefined) => project.variables.find((v) => v.id === id);
  const change = (update: (variables: Variable[]) => Variable[]) => {
    if (!readOnly) setProject((p) => ({ ...p, variables: update(p.variables) }));
  };
  const patch = (id: string, next: Partial<Variable>) => change((all) => all.map((v) => (v.id === id ? { ...v, ...next } : v)));

  const add = (type: VariableType, group?: string): string | null => {
    if (readOnly) return null;
    const variable: Variable = { id: createId('var'), name: freshName(project.variables.map((v) => v.name)), type, value: defaultValue(type), ...(group ? { group } : {}) };
    change((all) => [...all, variable]);
    setQuery('');
    return variable.id;
  };

  const rename = (variable: Variable, typed: string): string | null => {
    if (readOnly) return null;
    const to = typed.trim();
    const problem = nameProblem(live, variable.id, to);
    if (problem) return NAME_PROBLEMS[problem](to);
    if (to === variable.name) return null;
    const places = usesOf(variable);
    const unread = places.filter((u) => u.unreadable).length;
    const command = renameVariableCommand(
      { ctx: editor.ctx, setProject, getLiveProject: editor.getLiveProject, publishBoard: editor.publishBoard },
      variable.id, variable.name, to,
    );
    editor.executeCommand(command);
    const message = isNameShared(live, variable.id, variable.name)
      ? `Another variable is also called ${variable.name}, so its uses were left as they are.`
      : `Renamed ${variable.name} to ${to}${places.length ? ` in ${placeCount(places.length - unread)}` : ''}.`
        + (unread ? ` ${placeCount(unread)} with an error in its logic still needs changing by hand.` : '');
    // Naming a variable nothing uses yet needs no notice.
    setRenamed(places.length ? { id: variable.id, to, message, command } : null);
    return null;
  };
  // The reverse as its own step, so Ctrl+Z stays in order, also after a board
  // switch has cleared the history.
  const undoRename = () => {
    if (!renamed || readOnly) return;
    const { command } = renamed;
    editor.executeCommand({ execute: () => command.undo(), undo: () => command.execute() });
    setRenamed(null);
  };

  const changeType = (id: string, type: VariableType) => {
    patch(id, { type, value: defaultValue(type) });
    setRetype(null);
  };
  const askType = (variable: Variable, type: VariableType) =>
    (wouldClear(variable) ? setRetype({ id: variable.id, type }) : changeType(variable.id, type));

  const remove = (id: string) => {
    change((all) => all.filter((v) => v.id !== id));
    setDeletingId(null);
  };
  const askDelete = (variable: Variable) => (usesOf(variable).length ? setDeletingId(variable.id) : remove(variable.id));

  const saveGroup = (e: React.SubmitEvent) => {
    e.preventDefault();
    if (grouping) patch(grouping.id, { group: grouping.draft.trim() || undefined });
    setGrouping(null);
  };

  // Naming a group like another joins the two.
  const renameGroup = (from: string, to: string) => {
    change((all) => all.map((v) => (v.group === from ? { ...v, group: to.trim() || undefined } : v)));
    return null;
  };
  const drop = (group: string) => (e: React.DragEvent) => {
    const id = e.dataTransfer.getData('text/x-nodetale-variable');
    setOver(null);
    setDragging(false);
    if (!id) return;
    e.preventDefault();
    patch(id, { group: group || undefined });
  };

  const search = query.trim().toLowerCase();
  const shown = project.variables.filter((v) => !search || `${v.name}\n${v.group ?? ''}`.toLowerCase().includes(search));
  const groups = [...new Set(project.variables.flatMap((v) => v.group || []))].sort((a, b) => a.localeCompare(b));
  const sections = ['', ...groups]
    .map((group) => ({ group, variables: shown.filter((v) => (v.group || '') === group) }))
    // While one is dragged there is always somewhere to take it out of its group.
    .filter((s) => s.variables.length || (dragging && !s.group));

  const focusName = (id: string | null) => {
    const el = id ? document.querySelector<HTMLInputElement>(`[data-variable-id="${id}"] [data-name-input]`) : null;
    el?.focus();
    el?.select();
  };
  // A function, not a component: it must not remount when the list re-renders.
  const addMenu = (label: string, group?: string) => (
    <TypeMenu onPick={(type) => { added.current = add(type, group); }} focusAfterPick={() => focusName(added.current)}>
      {group
        ? <button type="button" data-action="add-to-group" className={iconButton} aria-label={label} title={label}><Plus size={14} /></button>
        : <button type="button" data-action="add-variable" className={textButton}><Plus size={14} /> {label}</button>}
    </TypeMenu>
  );

  const windowVariable = byId(windowId);
  const retypeVariable = byId(retype?.id);
  const deleting = byId(deletingId);
  const undoable = renamed && byId(renamed.id)?.name === renamed.to ? renamed : null;

  return (
    <div data-variables data-readonly={readOnly}>
      {project.variables.length > 0 && (
        <div className="flex items-center gap-2 border-b border-nt-line py-2 pl-2 pr-2">
          <div className="relative min-w-0 flex-1">
            <Search size={14} aria-hidden="true" className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-nt-ink-3" />
            <input type="search" data-variable-search className={`${field} !pl-7`} value={query} onChange={(e) => setQuery(e.target.value)}
              placeholder="Search variables" aria-label="Search variables" />
          </div>
          {!readOnly && addMenu('Add')}
        </div>
      )}

      {undoable && (
        <div role="status" data-renamed className="flex items-start gap-2 border-b border-nt-line bg-nt-raised/60 py-2 pl-4 pr-2 text-xs text-nt-ink-2">
          <p className="min-w-0 flex-1 break-words leading-relaxed">{undoable.message}</p>
          {!readOnly && <button type="button" data-action="undo-rename" className={textButton} onClick={undoRename}><Undo2 size={12} /> Undo</button>}
          <button type="button" className={iconButton} onClick={() => setRenamed(null)} aria-label="Dismiss" title="Dismiss"><X size={14} /></button>
        </div>
      )}

      {project.variables.length === 0 && (
        <div className="px-4 py-6 text-center">
          <p className="text-sm text-nt-ink-2">No variables yet.</p>
          <p className="mb-4 mt-1 text-xs text-nt-ink-3">They remember what happened: gold found, doors opened.</p>
          {!readOnly && addMenu('Add a variable')}
        </div>
      )}
      {project.variables.length > 0 && shown.length === 0 && <p role="status" data-no-match className="px-4 py-4 text-xs text-nt-ink-3">No variable matches “{query.trim()}”.</p>}

      {sections.map(({ group, variables }) => (
        <section key={group} data-group={group} aria-label={group || 'Variables'}
          onDragOver={(e) => { if (dragging) { e.preventDefault(); setOver(group); } }} onDrop={drop(group)}
          className={dragging && over === group ? 'bg-nt-accent/10' : ''}>
          {group ? (
            <div className="flex items-center gap-1 border-t border-nt-line pl-3 pr-1 pt-2">
              <NameInput value={group} readOnly={readOnly} onCommit={(to) => renameGroup(group, to)} data-group-name aria-label="Group name" className="flex-1 [&_input]:!font-sans [&_input]:!text-xs [&_input]:!font-semibold [&_input]:!text-nt-ink-2" />
              {!readOnly && addMenu(`Add to ${group}`, group)}
            </div>
          ) : dragging && groups.length > 0 && <p className="px-4 py-1.5 text-xs text-nt-ink-3">No group</p>}
          <ul>
            {variables.map((v) => (
              <VariableRow key={v.id} variable={v} uses={usesOf(v)} readOnly={readOnly}
                expanded={expanded.has(v.id)}
                onExpand={(open) => setExpanded((all) => { const next = new Set(all); if (open) next.add(v.id); else next.delete(v.id); return next; })}
                onRename={(name) => rename(v, name)}
                onChange={(next) => patch(v.id, next)}
                onType={(type) => askType(v, type)}
                onDelete={() => askDelete(v)}
                groups={groups}
                onGroup={(g) => patch(v.id, { group: g })}
                onNewGroup={() => setGrouping({ id: v.id, draft: '' })}
                onDrag={setDragging}
                onOpenWindow={() => setWindowId(v.id)} />
            ))}
          </ul>
        </section>
      ))}

      {windowVariable && (windowVariable.type === VariableType.ARRAY || windowVariable.type === VariableType.OBJECT) && (
        <ArrayObjectEditorModal onClose={() => setWindowId(null)} variableName={windowVariable.name} readOnly={readOnly}
          value={windowVariable.value as Exclude<Variable['value'], string | number | boolean>}
          onChange={(value) => patch(windowVariable.id, { value })} />
      )}

      <Dialog
        open={!!(retype && retypeVariable)}
        status="change-type"
        onClose={() => setRetype(null)}
        title="Change the type?"
        description={retype && retypeVariable && (
          <>Changing <span className="break-all font-mono text-nt-ink">{retypeVariable.name}</span> from {variableTypeInfo(retypeVariable.type).label} to {variableTypeInfo(retype.type).label} clears its starting value.</>
        )}
        actions={
          <>
            <button type="button" className={buttonSecondary} onClick={() => setRetype(null)}>Cancel</button>
            <button type="button" data-action="confirm-type" className={buttonPrimary} onClick={() => retype && changeType(retype.id, retype.type)}>Change type</button>
          </>
        }
      />

      <Dialog
        open={!!deleting}
        status="delete-variable"
        onClose={() => setDeletingId(null)}
        title="Delete a variable in use?"
        description={deleting && (
          <><span className="break-all font-mono text-nt-ink">{deleting.name}</span> is used in {placeCount(usesOf(deleting).length)}. Logic and text that use it will stop working.</>
        )}
        actions={
          <>
            <button type="button" className={buttonSecondary} onClick={() => setDeletingId(null)}>Cancel</button>
            <button type="button" data-action="confirm-delete" className={buttonDanger} onClick={() => deleting && remove(deleting.id)}>Delete</button>
          </>
        }
      />

      {grouping && (
        <Dialog
          open
          status="group"
          onClose={() => setGrouping(null)}
          onSubmit={saveGroup}
          title="New group"
          actions={
            <>
              <button type="button" className={buttonSecondary} onClick={() => setGrouping(null)}>Cancel</button>
              <button type="submit" className={buttonPrimary}>Create</button>
            </>
          }
        >
          <TextField autoFocus data-group-input label="Group name" value={grouping.draft}
            onChange={(e) => setGrouping({ ...grouping, draft: e.target.value })} />
        </Dialog>
      )}
    </div>
  );
};
