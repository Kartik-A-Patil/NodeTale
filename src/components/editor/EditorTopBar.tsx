import { memo } from 'react';
import {
  ArrowLeft, ChevronDown, Plus, Settings2, Variable, Image as ImageIcon, TriangleAlert, MoreHorizontal,
  Download, Command, HelpCircle, Play, LayoutList,
  Link2,
  Share2,
} from 'lucide-react';
import { Board } from '../../models/story';
import { folderGroups } from '../../core/boards/boardOps';
import { VIEW_MODES, ViewMode } from '../views/viewModes';
import { formatRelativeTime } from '../../utils/localPrefs';
import { dropdownItem, dropdownLabel, dropdownPanel, island, toolButton, toolButtonActive } from './editorStyles';
import { Hint } from './Hint';
import { ShortcutKbd } from '../ui/kbd';
import { NARROW, useWindowWidth } from '../ui/useWindowWidth';
import { KEYS } from '../../editor/shortcuts/keymap';
import type { ShortcutKeys } from '../../editor/shortcuts/types';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuRadioGroup,
  DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from '../ui/dropdown-menu';

export type PanelId = 'boards' | 'variables' | 'assets' | 'problems';

interface EditorTopBarProps {
  projectName: string;
  boards: Board[];
  activeBoardId: string;
  lastSaved: Date | null;
  viewMode: ViewMode;
  panel: PanelId | null;
  problemCount: number;
  canPlay: boolean;
  onBack: () => void;
  onSwitchBoard: (id: string) => void;
  onAddBoard: () => void;
  onViewMode: (mode: ViewMode) => void;
  onPanel: (panel: PanelId | null) => void;
  onExport: () => void;
  onShare: () => void;
  /** False for a guest in someone else's live session (only the host invites). */
  canShare?: boolean;
  onPalette: () => void;
  onHelp: () => void;
  onSave: () => void;
  onPlay: () => void;
}

const divider = <span aria-hidden className="mx-1 h-5 w-px shrink-0 bg-nt-line" />;
/** Below this, "Saved …" and the word Share give up their room. */
const ROOMY = 960;
/** Below this, the board switcher is its icon alone. */
const SLIM = 400;
// Share and Play stand alone, as tall as the pill beside them.
const standalone = 'inline-flex h-[42px] min-w-[42px] items-center justify-center gap-2 rounded-xl text-sm shadow-lg shadow-black/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nt-focus';

const PANELS: { id: PanelId; label: string; icon: typeof Variable; keys: ShortcutKeys }[] = [
  { id: 'variables', label: 'Variables', icon: Variable, keys: KEYS.panelVariables },
  { id: 'assets', label: 'Assets', icon: ImageIcon, keys: KEYS.panelAssets },
  { id: 'problems', label: 'Problems', icon: TriangleAlert, keys: KEYS.panelProblems },
];

function Badge({ count }: { count: number }) {
  return (
    <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-nt-danger px-1 text-[11px] font-semibold leading-none text-nt-bg">{count > 99 ? '99+' : count}</span>
  );
}

// Everything above the canvas: one floating pill top-left (story, board, view,
// panels, more) and Play top-right. Board editing tools live in the dock. In a
// narrow window the view and the panels move under More.
export const EditorTopBar = memo((props: EditorTopBarProps) => {
  const { projectName, boards, activeBoardId, lastSaved, viewMode, panel, problemCount, canPlay } = props;
  const board = boards.find((b) => b.id === activeBoardId) ?? boards[0];
  const view = VIEW_MODES.find((v) => v.id === viewMode)!;
  const width = useWindowWidth();
  const narrow = width < NARROW;
  const roomy = width >= ROOMY;
  const badge = (id: PanelId) => (id === 'problems' ? problemCount : 0);

  const viewItems = (
    <DropdownMenuRadioGroup value={viewMode} onValueChange={(id) => props.onViewMode(id as ViewMode)}>
      {VIEW_MODES.map((v, i) => (
        <DropdownMenuRadioItem key={v.id} value={v.id} data-view={v.id} className={`${dropdownItem} pl-8 ${narrow ? '' : 'items-start'}`}>
          <v.icon size={14} className={narrow ? 'shrink-0' : 'mt-0.5 shrink-0'} />
          <span className="min-w-0 flex-1">
            <span className={`block ${v.id === viewMode ? 'font-semibold text-nt-ink' : ''}`}>{v.label}</span>
            {!narrow && <span className="block text-xs text-nt-ink-3">{v.description}</span>}
          </span>
          {!narrow && <ShortcutKbd keys={{ key: String(i + 1), alt: true }} className="ml-auto" />}
        </DropdownMenuRadioItem>
      ))}
    </DropdownMenuRadioGroup>
  );

  return (
    <div className="pointer-events-none absolute inset-x-3 top-3 z-30 flex items-start justify-between gap-2">
      <div data-topbar="story" className={`pointer-events-auto flex min-w-0 items-center gap-0.5 p-1 ${island}`}>
        <Hint label="All stories" side="bottom">
          <button type="button" data-action="back" onClick={props.onBack} className={`${toolButton} shrink-0`} aria-label="Back to all stories">
            <ArrowLeft size={16} />
          </button>
        </Hint>
        <Hint side="bottom" keys={KEYS.save} label={lastSaved ? `Saved ${lastSaved.toLocaleTimeString()} · save now` : 'Save'}>
          <button type="button" data-action="save" onClick={props.onSave}
            className="flex h-8 min-w-14 items-center gap-2 rounded-md px-2 text-left hover:bg-nt-raised focus-visible:outline focus-visible:outline-2 focus-visible:outline-nt-focus">
            <span className="max-w-44 truncate text-sm font-semibold text-nt-ink">{projectName}</span>
            {roomy && <span className="whitespace-nowrap text-xs text-nt-ink-3">{lastSaved ? `Saved ${formatRelativeTime(lastSaved.getTime())}` : 'Not saved yet'}</span>}
          </button>
        </Hint>
        {divider}

        {/* Board switcher */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button type="button" data-action="switch-board" aria-haspopup="menu" aria-label={`Board: ${board?.name}`} title={board?.name}
              className={`${toolButton} px-2 text-sm ${narrow ? 'max-w-28 shrink-0' : 'max-w-40 min-w-16'}`}>
              <LayoutList size={16} className="shrink-0" aria-hidden />
              {width >= SLIM && <span className="truncate">{board?.name}</span>}
              <ChevronDown size={12} className="shrink-0" aria-hidden />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className={`min-w-52 max-w-[calc(100vw-1rem)] ${dropdownPanel}`}>
            <DropdownMenuRadioGroup value={activeBoardId} onValueChange={props.onSwitchBoard}>
              {folderGroups(boards).flatMap((g) => g.boards).map((b) => (
                <DropdownMenuRadioItem key={b.id} value={b.id} data-board={b.id} className={`${dropdownItem} pl-8`}>
                  <span className="truncate">{b.name}</span>
                  <span className="ml-auto pl-4 text-xs text-nt-ink-3">{b.nodes.length}</span>
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
            <DropdownMenuSeparator className="bg-nt-line" />
            <DropdownMenuItem data-action="add-board" className={dropdownItem} onSelect={props.onAddBoard}>
              <Plus size={14} /> New board
            </DropdownMenuItem>
            <DropdownMenuItem data-action="manage-boards" className={dropdownItem} onSelect={() => props.onPanel('boards')}>
              <Settings2 size={14} /> Rename or delete boards…
              <ShortcutKbd keys={KEYS.panelBoards} className="ml-auto" />
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        {!narrow && <>
          {/* View switcher */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button type="button" aria-haspopup="menu" aria-label={`View: ${view.label}`} className={`${toolButton} shrink-0 px-2 text-sm`}>
                <view.icon size={16} aria-hidden /><span className={roomy ? undefined : 'sr-only'}>{view.label}</span><ChevronDown size={12} aria-hidden />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className={`w-80 ${dropdownPanel}`}>{viewItems}</DropdownMenuContent>
          </DropdownMenu>
          {divider}
          {PANELS.map(({ id, label, icon: Icon, keys }) => (
            <Hint key={id} label={label} keys={keys} side="bottom">
              <button type="button" data-action={`panel-${id}`} onClick={() => props.onPanel(panel === id ? null : id)} aria-pressed={panel === id}
                aria-label={badge(id) ? `${label} (${badge(id)})` : label} className={`${toolButton} relative shrink-0 ${panel === id ? toolButtonActive : ''}`}>
                <Icon size={16} />
                {badge(id) > 0 && <Badge count={badge(id)} />}
              </button>
            </Hint>
          ))}
        </>}

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button type="button" aria-haspopup="menu" aria-label="More" title="More" className={`${toolButton} relative shrink-0`}>
              <MoreHorizontal size={16} />
              {narrow && problemCount > 0 && <Badge count={problemCount} />}
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align={narrow ? 'end' : 'start'} className={`w-56 ${dropdownPanel}`}>
            {narrow && <>
              {PANELS.map(({ id, label, icon: Icon, keys }) => (
                <DropdownMenuItem key={id} data-action={`panel-${id}`} className={dropdownItem} onSelect={() => props.onPanel(panel === id ? null : id)}>
                  <Icon size={14} /> {label}
                  {badge(id) > 0 && <span className="text-xs text-nt-danger">{badge(id)}</span>}
                  <ShortcutKbd keys={keys} className="ml-auto" />
                </DropdownMenuItem>
              ))}
              <DropdownMenuSeparator className="bg-nt-line" />
              <DropdownMenuLabel className={dropdownLabel}>View</DropdownMenuLabel>
              {viewItems}
              <DropdownMenuSeparator className="bg-nt-line" />
            </>}
            <DropdownMenuItem data-action="share" className={dropdownItem} onSelect={props.onShare}>
              <Link2 size={14} /> Share…
            </DropdownMenuItem>
            <DropdownMenuItem data-action="export" className={dropdownItem} onSelect={props.onExport}>
              <Download size={14} /> Export…
            </DropdownMenuItem>
            <DropdownMenuItem data-action="palette" className={dropdownItem} onSelect={props.onPalette}>
              <Command size={14} /> All commands <ShortcutKbd keys={KEYS.palette} className="ml-auto" />
            </DropdownMenuItem>
            <DropdownMenuItem data-action="help" className={dropdownItem} onSelect={props.onHelp}>
              <HelpCircle size={14} /> Help <ShortcutKbd keys={KEYS.help} className="ml-auto" />
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <div data-topbar="actions" className="pointer-events-auto flex shrink-0 items-center gap-2">
        {props.canShare !== false && <button type="button" data-action="share" onClick={props.onShare} title="Share this story, or edit it together"
          className={`${standalone} border border-nt-line bg-nt-surface/95 font-medium text-nt-ink backdrop-blur transition-colors hover:bg-nt-raised ${roomy ? 'px-4' : ''}`}>
          <Share2 size={16} aria-hidden /><span className={roomy ? undefined : 'sr-only'}>Share</span>
        </button>}
        {viewMode === 'flow' && (
          <button type="button" data-action="play" onClick={props.onPlay} disabled={!canPlay}
            title={canPlay ? 'Play the story from Start' : 'Name a scene “Start” to play'}
            className={`${standalone} bg-nt-accent font-semibold text-nt-accent-ink transition-[filter] duration-150 hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50 ${narrow ? '' : 'px-4'}`}>
            <Play size={16} fill="currentColor" aria-hidden /><span className={narrow ? 'sr-only' : undefined}>Play</span>
          </button>
        )}
      </div>
    </div>
  );
});
