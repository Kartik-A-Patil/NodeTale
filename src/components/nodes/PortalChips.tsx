import { memo, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, MoreHorizontal, SlidersHorizontal, TriangleAlert } from 'lucide-react';
import type { PortalChip } from '../../core/boards/portals';
import { useEditor } from '../../editor/EditorContext';
import { useNodeChips, usePortalContext } from '../../editor/portalStore';
import { choiceRulesOf, ChoiceRules } from '../../utils/edgeLabel';
import { ChoiceRulesPopover } from '../edge/ChoiceRulesPopover';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '../ui/dropdown-menu';
import { dropdownDanger, dropdownItem, dropdownPanel } from '../editor/editorStyles';
import { focusOutline } from '../ui/styles';

/** The pill every chip under a node is drawn on. */
const pill = 'h-[26px] rounded-full border bg-nt-surface text-[11px] shadow-md shadow-black/40';
const small = `inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-nt-ink-3 hover:bg-nt-raised hover:text-nt-ink ${focusOutline}`;

function Chip({ chip }: { chip: PortalChip }) {
  const { actions } = usePortalContext()!;
  const { updateEdge, readOnly } = useEditor();
  // The choice's own text, while being typed ('' goes back to the scene's name).
  const [draft, setDraft] = useState<string | null>(null);
  const portals = usePortalContext()!;
  const save = () => {
    if (draft === null) return;
    const text = draft.trim().slice(0, 100);
    updateEdge(chip.edgeId, (e) => ({ ...e, label: text, data: { ...e.data, manualLabel: !!text } }));
    setDraft(null);
  };
  const place = chip.sameBoard ? '' : `${chip.boardName} · `;
  const Icon = chip.broken ? TriangleAlert : chip.out ? ArrowUpRight : ArrowDownLeft;
  const text = chip.broken ? 'Missing scene' : `${place}${chip.label}`;
  const name = chip.broken ? 'Broken link' : chip.out ? `Go to ${text}` : `Linked from ${text}`;
  // Arriving chips are read here and edited at their source.
  const editable = chip.out && !readOnly;
  if (draft !== null) {
    return (
      <input autoFocus value={draft} aria-label={`Choice text for the link to ${text}`} placeholder="Choice text (empty: the scene’s name)" maxLength={100}
        onChange={(e) => setDraft(e.target.value)} onBlur={save}
        onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') save(); if (e.key === 'Escape') setDraft(null); }}
        className="h-[26px] w-full self-end rounded-full border border-nt-line-strong bg-nt-bg px-3 text-[11px] text-nt-ink outline-none focus-visible:border-nt-focus" />
    );
  }
  return (
    <div data-portal={chip.out ? 'out' : 'in'} data-broken={chip.broken || undefined} data-to={chip.otherId}
      className={`flex max-w-full items-center gap-0.5 pl-1 pr-0.5 ${pill} ${chip.out ? 'self-end' : 'self-start'} ${chip.broken ? 'border-nt-danger text-nt-danger' : 'border-dashed border-nt-line-strong text-nt-ink-2'}`}>
      <button type="button" data-action="portal-go" disabled={chip.broken} onClick={() => actions.go(chip.otherId)} title={name} aria-label={name}
        className={`flex min-w-0 items-center gap-1 rounded-full px-1 py-0.5 hover:text-nt-ink ${focusOutline} disabled:cursor-default`}>
        <Icon size={12} className="shrink-0" aria-hidden />
        <span className="truncate">{chip.out && chip.branch ? `${chip.branch}: ` : ''}{text}</span>
      </button>
      {editable && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button type="button" data-action="portal-menu" className={small} aria-label={`Options for the link to ${text}`}><MoreHorizontal size={12} /></button>
          </DropdownMenuTrigger>
          <DropdownMenuContent className={`w-52 ${dropdownPanel}`}>
            {chip.sameBoard && <DropdownMenuItem data-action="portal-line" className={dropdownItem} onSelect={() => actions.showAsLine(chip.edgeId)}>Show as a line</DropdownMenuItem>}
            <DropdownMenuItem className={dropdownItem} onSelect={() => {
              const data = portals.edgeData(chip.edgeId);
              // After the menu has closed and given focus back.
              setTimeout(() => setDraft(data?.manualLabel ? portals.edgeLabel(chip.edgeId) : ''), 0);
            }}>Set choice text…</DropdownMenuItem>
            <DropdownMenuItem data-action="portal-remove" data-danger className={dropdownDanger} onSelect={() => actions.remove(chip.edgeId)}>Remove link</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </div>
  );
}

/** A choice's own rules; the popover needs the connection's current ones. */
function Rules({ chip, data }: { chip: PortalChip; data: Record<string, unknown> | undefined }) {
  const { updateEdge } = useEditor();
  return (
    <ChoiceRulesPopover rules={choiceRulesOf({ data })}
      onChange={(patch: Partial<ChoiceRules>) => updateEdge(chip.edgeId, (e) => ({ ...e, data: { ...e.data, ...patch } }), `${chip.edgeId}:rules`)}>
      <button type="button" className={small} aria-label={`Choice rules for the link to ${chip.label}`}><SlidersHorizontal size={12} /></button>
    </ChoiceRulesPopover>
  );
}

/** The portals leaving and arriving at a node, hung below it. */
function PortalChips({ nodeId, rules }: { nodeId: string; rules?: boolean }) {
  const chips = useNodeChips(nodeId);
  const portals = usePortalContext();
  const { readOnly } = useEditor();
  if (!portals || !chips.length) return null;
  return (
    <div className="nt-portal-chips nodrag nopan absolute inset-x-0 top-full z-[101] mt-1.5 flex cursor-default flex-col gap-1" onDoubleClick={(e) => e.stopPropagation()}>
      {chips.map((chip) => (
        <div key={`${chip.out}:${chip.edgeId}`} className={`flex items-center gap-1 ${chip.out ? 'justify-end' : 'justify-start'}`}>
          {rules && chip.out && !readOnly && <Rules chip={chip} data={portals.edgeData(chip.edgeId)} />}
          <Chip chip={chip} />
        </div>
      ))}
    </div>
  );
}

export default memo(PortalChips);
