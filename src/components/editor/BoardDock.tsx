import { Fragment, memo, useMemo, useState } from 'react';
import { useReactFlow, useStore } from 'reactflow';
import {
  MousePointer2, Hand, Undo2, Redo2, PlusCircle, GitFork, MessageSquare, LayoutTemplate,
  Wand2, AlignStartVertical, AlignCenterVertical, AlignEndVertical, AlignStartHorizontal, AlignCenterHorizontal,
  AlignEndHorizontal, AlignHorizontalSpaceAround, AlignVerticalSpaceAround, Search, Flag, Minus, Plus, Maximize,
  Map as MapIcon, Grid3x3, Lock, Unlock, Info, ChevronDown, Eye, LayoutDashboard, Frame, ScanSearch, Route,
  Variable as VariableIcon, Waypoints, Minimize2, Sparkles, MoreHorizontal, SquarePlus,
} from 'lucide-react';
import { NodeTypeKey } from '../../core/nodes/nodeRegistry';
import { AlignMode } from '../../core/layout/arrange';
import { DirectionChoice } from '../../core/layout/smartLayout';
import { Spacing } from '../../core/layout/types';
import { htmlToText } from '../../utils/html';
import { dropdownItem, dropdownLabel, dropdownPanel, island, menuItem, toolButton, toolButtonActive } from './editorStyles';
import { MenuSub } from '../ui/menu';
import { SHEET_HEIGHT, sidePanelSpace, useNarrow, useWindowWidth } from '../ui/useWindowWidth';
import {
  DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuRadioGroup,
  DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from '../ui/dropdown-menu';
import { Popover, PopoverContent, PopoverTrigger } from '../ui/popover';
import { ShortcutKbd } from '../ui/kbd';
import { KEYS } from '../../editor/shortcuts/keymap';
import type { ShortcutKeys } from '../../editor/shortcuts/types';
import { Hint } from './Hint';
import { useBarTop } from './useBarTop';
import { useBarMagnify } from '../../motion/useBarMagnify';
import { MotionLevel } from '../../core/motion/motion';

export interface FindableNode {
  id: string;
  label: string;
  content?: string;
}

interface BoardDockProps {
  isPanMode: boolean;
  onPanMode: (pan: boolean) => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onAdd: (type: NodeTypeKey) => void;
  selectionCount: number;
  onArrange: (scope: 'board' | 'selection') => void;
  onAlign: (mode: AlignMode) => void;
  onDistribute: (axis: 'horizontal' | 'vertical') => void;
  findOpen: boolean;
  onFindOpen: (open: boolean) => void;
  findable: FindableNode[];
  onFocusNode: (id: string) => void;
  startId: string | null;
  minimap: boolean;
  onMinimap: (on: boolean) => void;
  snap: boolean;
  onSnap: (on: boolean) => void;
  locked: boolean;
  onLocked: (on: boolean) => void;
  direction: DirectionChoice;
  onDirection: (direction: DirectionChoice) => void;
  spacing: Spacing;
  onSpacing: (spacing: Spacing) => void;
  onWrap: () => void;
  highlight: boolean;
  onHighlight: (on: boolean) => void;
  motion: MotionLevel;
  onMotion: (level: MotionLevel) => void;
  /** Titles-only cards when zoomed out. */
  simplify: boolean;
  onSimplify: (on: boolean) => void;
  /** False for a view-only guest: their lock isn't theirs to lift. */
  canUnlock: boolean;
  onPortal: () => void;
  /** How far the bar reaches up from the bottom, so the minimap can sit above it. */
  minimapOffset: (barTop: number) => void;
  /** A side panel is open: the bar moves into the room beside it, or above a bottom sheet. */
  panelOpen: boolean;
}

/** All labels, icons only, or the essentials with the rest under More. */
type Size = 'full' | 'compact' | 'tiny';
/** The room each size needs for its three groups to share one row. */
const FULL_ROOM = 940;
const COMPACT_ROOM = 640;

type AddItem = { type: NodeTypeKey; label: string; icon: typeof PlusCircle; payload: string; keys: ShortcutKeys };

/** One click away. */
const PINNED: AddItem[] = [
  { type: 'elementNode', label: 'Scene', icon: PlusCircle, payload: 'New scene', keys: KEYS.addScene },
  { type: 'conditionNode', label: 'Branch', icon: GitFork, payload: 'Logic Check', keys: KEYS.addBranch },
];
const ADD_GROUPS: [string, AddItem[]][] = [
  ['Story', [
    { type: 'setNode', label: 'Set values', icon: VariableIcon, payload: 'Set values', keys: KEYS.addValues },
  ]],
  ['Organize', [
    { type: 'sectionNode', label: 'Section', icon: LayoutTemplate, payload: 'New Section', keys: KEYS.addSection },
    { type: 'commentNode', label: 'Comment', icon: MessageSquare, payload: '', keys: KEYS.addComment },
    { type: 'annotationNode', label: 'Annotation', icon: Info, payload: 'Annotation', keys: KEYS.addAnnotation },
  ]],
];

const dragNode = (item: AddItem) => (e: React.DragEvent) => {
  e.dataTransfer.setData('application/reactflow/type', item.type);
  e.dataTransfer.setData('application/reactflow/payload', JSON.stringify({ label: item.payload }));
  e.dataTransfer.effectAllowed = 'move';
};

const MOTION: [MotionLevel, string, string][] = [['full', 'Full', 'threads'], ['calm', 'Calm', 'fades'], ['off', 'Off', 'none']];

const ALIGN: [AlignMode, string, typeof AlignStartVertical][] = [
  ['left', 'Left edges', AlignStartVertical], ['center', 'Centres (vertical line)', AlignCenterVertical], ['right', 'Right edges', AlignEndVertical],
  ['top', 'Top edges', AlignStartHorizontal], ['middle', 'Middles (horizontal line)', AlignCenterHorizontal], ['bottom', 'Bottom edges', AlignEndHorizontal],
];
const DIRECTIONS: [DirectionChoice, string][] = [['auto', 'Auto'], ['LR', 'Left to right'], ['TB', 'Top to bottom']];
const SPACINGS: [Spacing, string][] = [['compact', 'Compact'], ['normal', 'Normal'], ['roomy', 'Roomy']];

const divider = <span aria-hidden className="mx-1 h-5 w-px shrink-0 bg-nt-line" />;

function FindPopover({ findable, onFocusNode, onClose, startId }: { findable: FindableNode[]; onFocusNode: (id: string) => void; onClose: () => void; startId: string | null }) {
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
        className="h-9 w-full rounded-md border border-nt-line-strong bg-nt-bg px-3 text-sm text-nt-ink placeholder:text-nt-ink-3 focus-visible:outline focus-visible:outline-2 focus-visible:outline-nt-focus" />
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

const labelled = (size: Size) => (size === 'full' ? `${toolButton} px-2 text-sm` : toolButton);

/** Shortened to its icon, a button keeps its label for screen readers. */
function Label({ size, menu, children }: { size: Size; menu?: boolean; children: string }) {
  return (
    <>
      <span className={size === 'full' ? undefined : 'sr-only'}>{children}</span>
      {menu && size === 'full' && <ChevronDown size={12} aria-hidden />}
    </>
  );
}

function Group({ name, children }: { name: string; children: React.ReactNode }) {
  return <div role="toolbar" aria-label={name} data-dock-group={name} className={`pointer-events-auto flex items-center gap-0.5 p-1 ${island}`}>{children}</div>;
}

function AddMenu({ size, disabled, onAdd }: { size: Size; disabled: boolean; onAdd: (type: NodeTypeKey) => void }) {
  const [open, setOpen] = useState(false);
  return (
    // Not modal: a modal menu would stop items being dragged onto the board.
    <DropdownMenu open={open} onOpenChange={setOpen} modal={false}>
      <Hint label="Add something else">
        <DropdownMenuTrigger asChild>
          <button type="button" data-action="add-menu" className={labelled(size)} disabled={disabled} aria-label="Add">
            {size === 'full' ? <Plus size={16} /> : <SquarePlus size={16} />}<Label size={size} menu>Add</Label>
          </button>
        </DropdownMenuTrigger>
      </Hint>
      <DropdownMenuContent side="top" align="center" className={`w-56 ${dropdownPanel}`}>
        {ADD_GROUPS.map(([group, items], i) => (
          <Fragment key={group}>
            {i > 0 && <DropdownMenuSeparator className="bg-nt-line" />}
            <DropdownMenuLabel className={dropdownLabel}>{group}</DropdownMenuLabel>
            {items.map((item) => (
              <DropdownMenuItem key={item.type} data-add={item.type} className={dropdownItem} draggable
                onDragStart={dragNode(item)} onDragEnd={() => setOpen(false)} onSelect={() => onAdd(item.type)}>
                <item.icon size={14} /> {item.label}
                <ShortcutKbd keys={item.keys} className="ml-auto" />
              </DropdownMenuItem>
            ))}
          </Fragment>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function LayoutItems(p: BoardDockProps) {
  const few = (n: number) => p.selectionCount < n;
  return (
    <>
      <DropdownMenuItem data-action="tidy-board" className={dropdownItem} onSelect={() => p.onArrange('board')}>
        <Wand2 size={14} /> <span className="whitespace-nowrap">Tidy up the whole board</span>
        <ShortcutKbd keys={KEYS.tidyBoard} className="ml-auto pl-2" />
      </DropdownMenuItem>
      <DropdownMenuItem data-action="tidy-selection" className={dropdownItem} disabled={few(2)} onSelect={() => p.onArrange('selection')}>
        <Wand2 size={14} /> Tidy up the selection
      </DropdownMenuItem>
      <DropdownMenuItem data-action="wrap-section" className={dropdownItem} disabled={few(1)} onSelect={p.onWrap}>
        <Frame size={14} /> Wrap in a section
      </DropdownMenuItem>
      <DropdownMenuSeparator className="bg-nt-line" />
      <MenuSub label="Align" icon={<AlignStartVertical size={14} />} disabled={few(2)} className="w-60">
        {ALIGN.map(([mode, label, Icon]) => (
          <DropdownMenuItem key={mode} data-action={`align-${mode}`} className={dropdownItem} onSelect={() => p.onAlign(mode)}><Icon size={14} /> {label}</DropdownMenuItem>
        ))}
      </MenuSub>
      <MenuSub label="Space evenly" icon={<AlignHorizontalSpaceAround size={14} />} disabled={few(3)}>
        <DropdownMenuItem data-action="distribute-horizontal" className={dropdownItem} onSelect={() => p.onDistribute('horizontal')}><AlignHorizontalSpaceAround size={14} /> Across</DropdownMenuItem>
        <DropdownMenuItem data-action="distribute-vertical" className={dropdownItem} onSelect={() => p.onDistribute('vertical')}><AlignVerticalSpaceAround size={14} /> Down</DropdownMenuItem>
      </MenuSub>
      <DropdownMenuSeparator className="bg-nt-line" />
      <MenuSub label="Spacing" dataAction="layout-spacing">
        <DropdownMenuRadioGroup value={p.spacing} onValueChange={(v) => p.onSpacing(v as Spacing)}>
          {SPACINGS.map(([id, label]) => <DropdownMenuRadioItem key={id} value={id} data-spacing={id} className={`${dropdownItem} pl-8`}>{label}</DropdownMenuRadioItem>)}
        </DropdownMenuRadioGroup>
      </MenuSub>
      <MenuSub label="Direction">
        <DropdownMenuRadioGroup value={p.direction} onValueChange={(v) => p.onDirection(v as DirectionChoice)}>
          {DIRECTIONS.map(([id, label]) => <DropdownMenuRadioItem key={id} value={id} data-direction={id} className={`${dropdownItem} pl-8`}>{label}</DropdownMenuRadioItem>)}
        </DropdownMenuRadioGroup>
      </MenuSub>
    </>
  );
}

function LayoutMenu(p: BoardDockProps & { size: Size }) {
  return (
    <DropdownMenu>
      <Hint label="Tidy, align and group">
        <DropdownMenuTrigger asChild>
          <button type="button" data-action="layout-menu" className={labelled(p.size)} disabled={p.locked} aria-label="Layout">
            <LayoutDashboard size={16} /><Label size={p.size} menu>Layout</Label>
          </button>
        </DropdownMenuTrigger>
      </Hint>
      <DropdownMenuContent side="top" align="center" className={`w-72 ${dropdownPanel}`}>
        <LayoutItems {...p} />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function ViewItems(p: BoardDockProps) {
  const { fitView, getNodes } = useReactFlow();
  const toggle = (action: string, label: string, Icon: typeof MapIcon, on: boolean, set: (on: boolean) => void, keys?: ShortcutKeys, disabled?: boolean) => (
    <DropdownMenuCheckboxItem data-action={action} className={`${dropdownItem} pl-8`} checked={on} onCheckedChange={set} disabled={disabled}>
      <Icon size={14} aria-hidden /> {label}
      {keys && <ShortcutKbd keys={keys} className="ml-auto" />}
    </DropdownMenuCheckboxItem>
  );
  return (
    <>
      {toggle('toggle-minimap', 'Minimap', MapIcon, p.minimap, p.onMinimap, KEYS.minimap)}
      {toggle('toggle-snap', 'Snap to grid', Grid3x3, p.snap, p.onSnap)}
      {toggle('toggle-lock', 'Lock the board', p.locked ? Lock : Unlock, p.locked, p.onLocked, KEYS.lock, !p.canUnlock)}
      {toggle('toggle-highlight', 'Highlight path', Route, p.highlight, p.onHighlight)}
      {toggle('toggle-simplify', 'Simplify when zoomed out', Minimize2, p.simplify, p.onSimplify)}
      <MenuSub label="Motion" icon={<Sparkles size={14} />} className="w-52" dataAction="motion-menu">
        <DropdownMenuRadioGroup value={p.motion} onValueChange={(v) => p.onMotion(v as MotionLevel)}>
          {MOTION.map(([id, label, hint]) => (
            <DropdownMenuRadioItem key={id} value={id} data-motion-choice={id} className={dropdownItem}>
              {label}<span className="ml-auto pl-3 text-xs text-nt-ink-3">{hint}</span>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </MenuSub>
      <DropdownMenuSeparator className="bg-nt-line" />
      <DropdownMenuItem data-action="zoom-selection" className={`${dropdownItem} pl-8`} disabled={!p.selectionCount}
        onSelect={() => fitView({ nodes: getNodes().filter((n) => n.selected), duration: 300, padding: 0.3, maxZoom: 1.5 })}>
        <ScanSearch size={14} /> Zoom to selection
      </DropdownMenuItem>
      <DropdownMenuItem data-action="go-to-start" className={`${dropdownItem} pl-8`} disabled={!p.startId} onSelect={() => p.startId && p.onFocusNode(p.startId)}>
        <Flag size={14} /> Go to Start
      </DropdownMenuItem>
    </>
  );
}

const lockedLook = 'bg-nt-accent/15 text-nt-accent';

function ViewMenu(p: BoardDockProps & { size: Size }) {
  return (
    <DropdownMenu>
      <Hint label="View options">
        <DropdownMenuTrigger asChild>
          <button type="button" data-action="view-menu" data-locked={p.locked || undefined} className={`${labelled(p.size)} ${p.locked ? lockedLook : ''}`}
            aria-label={p.locked ? 'View options (board locked)' : 'View options'}>
            {p.locked ? <Lock size={16} /> : <Eye size={16} />}<Label size={p.size} menu>View</Label>
          </button>
        </DropdownMenuTrigger>
      </Hint>
      <DropdownMenuContent side="top" align="end" className={`w-64 ${dropdownPanel}`}>
        <ViewItems {...p} />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** In the narrowest bar: everything that has no button of its own. */
function MoreMenu(p: BoardDockProps & { zoomPercent: number }) {
  const { zoomIn, zoomOut, zoomTo } = useReactFlow();
  // Zooming keeps the menu open: it's rarely one step.
  const zoom = (action: string, label: string, Icon: typeof MapIcon, run: () => void, value?: string) => (
    <DropdownMenuItem data-action={action} className={`${dropdownItem} pl-8`} onSelect={(e) => { e.preventDefault(); run(); }}>
      <Icon size={14} /> {label}
      {value && <span className="ml-auto font-mono text-xs text-nt-ink-3">{value}</span>}
    </DropdownMenuItem>
  );
  return (
    <DropdownMenu>
      <Hint label="More board tools">
        <DropdownMenuTrigger asChild>
          <button type="button" data-action="dock-more" data-locked={p.locked || undefined} className={`${toolButton} ${p.locked ? lockedLook : ''}`}
            aria-label={p.locked ? 'More board tools (board locked)' : 'More board tools'}>
            {p.locked ? <Lock size={16} /> : <MoreHorizontal size={16} />}
          </button>
        </DropdownMenuTrigger>
      </Hint>
      <DropdownMenuContent side="top" align="end" className={`w-64 ${dropdownPanel}`}>
        <DropdownMenuRadioGroup value={p.isPanMode ? 'pan' : 'select'} onValueChange={(v) => p.onPanMode(v === 'pan')}>
          <DropdownMenuRadioItem value="select" data-action="tool-select" className={`${dropdownItem} pl-8`}><MousePointer2 size={14} /> Select tool</DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="pan" data-action="tool-pan" className={`${dropdownItem} pl-8`}><Hand size={14} /> Pan tool</DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator className="bg-nt-line" />
        <DropdownMenuItem data-action="add-portal" className={`${dropdownItem} pl-8`} disabled={p.locked} onSelect={p.onPortal}>
          <Waypoints size={14} /> Portal
        </DropdownMenuItem>
        <DropdownMenuSeparator className="bg-nt-line" />
        {zoom('zoom-in', 'Zoom in', Plus, () => zoomIn({ duration: 200 }))}
        {zoom('zoom-out', 'Zoom out', Minus, () => zoomOut({ duration: 200 }))}
        {zoom('zoom-reset', 'Reset to 100%', Search, () => zoomTo(1, { duration: 200 }), `${p.zoomPercent}%`)}
        <DropdownMenuSeparator className="bg-nt-line" />
        <ViewItems {...p} />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

// Board tools in three groups at the bottom of the canvas (Flow view only),
// centred in whatever room the side panel leaves. With less room the buttons
// shrink to icons, and the narrowest bar keeps the rest under More.
export const BoardDock = memo((p: BoardDockProps) => {
  const { zoomIn, zoomOut, fitView, zoomTo } = useReactFlow();
  const zoomPercent = useStore((s) => Math.round(s.transform[2] * 100));
  const windowWidth = useWindowWidth();
  const narrow = useNarrow();
  const sheet = p.panelOpen && narrow;
  const left = p.panelOpen && !narrow ? sidePanelSpace(windowWidth) : 0;
  const room = windowWidth - left - 16;
  const size: Size = room >= FULL_ROOM ? 'full' : room >= COMPACT_ROOM ? 'compact' : 'tiny';
  const tiny = size === 'tiny';
  const bar = useBarTop(p.minimapOffset, sheet);
  useBarMagnify(bar);

  const find = (
    <Popover open={p.findOpen} onOpenChange={p.onFindOpen}>
      <Hint label="Find a scene" keys={KEYS.find}>
        <PopoverTrigger asChild>
          <button type="button" data-action="find" className={`${toolButton} ${p.findOpen ? toolButtonActive : ''}`} aria-label="Find a scene">
            <Search size={16} />
          </button>
        </PopoverTrigger>
      </Hint>
      <PopoverContent side="top" align="center" sideOffset={8} collisionPadding={8} className={`w-80 max-w-[calc(100vw-1rem)] p-2 ${dropdownPanel}`}>
        <FindPopover findable={p.findable} onFocusNode={p.onFocusNode} startId={p.startId} onClose={() => p.onFindOpen(false)} />
      </PopoverContent>
    </Popover>
  );
  const fit = (
    <Hint label="Fit the board" keys={KEYS.fitView}>
      <button type="button" data-action="fit-view" className={toolButton} onClick={() => fitView({ duration: 300, padding: 0.15 })} aria-label="Fit the board"><Maximize size={16} /></button>
    </Hint>
  );

  return (
    <div ref={bar} className="pointer-events-none absolute right-0 z-30 flex flex-wrap items-center justify-center gap-1 px-2 sm:gap-2"
      style={{ left, bottom: sheet ? `calc(${SHEET_HEIGHT} + 20px)` : 12 }}>
      <Group name="Edit">
        {!tiny && <>
          <Hint label="Select" keys={KEYS.toolSelect}>
            <button type="button" data-action="tool-select" className={`${toolButton} ${!p.isPanMode ? toolButtonActive : ''}`} aria-pressed={!p.isPanMode} onClick={() => p.onPanMode(false)} aria-label="Select tool">
              <MousePointer2 size={16} />
            </button>
          </Hint>
          <Hint label="Pan" keys={KEYS.toolPan}>
            <button type="button" data-action="tool-pan" className={`${toolButton} ${p.isPanMode ? toolButtonActive : ''}`} aria-pressed={p.isPanMode} onClick={() => p.onPanMode(true)} aria-label="Pan tool">
              <Hand size={16} />
            </button>
          </Hint>
          {divider}
        </>}
        <Hint label="Undo" keys={KEYS.undo}>
          <button type="button" data-action="undo" className={toolButton} onClick={p.onUndo} disabled={!p.canUndo} aria-label="Undo"><Undo2 size={16} /></button>
        </Hint>
        <Hint label="Redo" keys={KEYS.redo}>
          <button type="button" data-action="redo" className={toolButton} onClick={p.onRedo} disabled={!p.canRedo} aria-label="Redo"><Redo2 size={16} /></button>
        </Hint>
      </Group>

      <Group name="Create and arrange">
        {PINNED.map((a) => (
          <Hint key={a.type} label={`Add a ${a.label.toLowerCase()} (or drag it onto the board)`} keys={a.keys}>
            <button type="button" data-add={a.type} className={`${labelled(size)} cursor-grab active:cursor-grabbing`} disabled={p.locked}
              aria-label={`Add ${a.label}`} draggable onDragStart={dragNode(a)} onClick={() => p.onAdd(a.type)}>
              <a.icon size={16} /><Label size={size}>{a.label}</Label>
            </button>
          </Hint>
        ))}
        <AddMenu size={size} disabled={p.locked} onAdd={p.onAdd} />
        {!tiny && <>
          <Hint label="Portal: link the selected node to a scene on any board" keys={KEYS.linkTo}>
            <button type="button" data-action="add-portal" className={labelled(size)} disabled={p.locked} onClick={p.onPortal} aria-label="Portal">
              <Waypoints size={16} /><Label size={size}>Portal</Label>
            </button>
          </Hint>
          {divider}
        </>}
        <LayoutMenu {...p} size={size} />
        {find}
      </Group>

      <Group name="View">
        {tiny ? <>
          {fit}
          <MoreMenu {...p} zoomPercent={zoomPercent} />
        </> : <>
          <Hint label="Zoom out" keys={KEYS.zoomOut}>
            <button type="button" data-action="zoom-out" className={toolButton} onClick={() => zoomOut({ duration: 200 })} aria-label="Zoom out"><Minus size={16} /></button>
          </Hint>
          <Hint label="Reset to 100%">
            <button type="button" data-action="zoom-reset" className={`${toolButton} w-12 font-mono text-xs`} onClick={() => zoomTo(1, { duration: 200 })} aria-label={`Zoom ${zoomPercent}%, reset to 100%`}>
              {zoomPercent}%
            </button>
          </Hint>
          <Hint label="Zoom in" keys={KEYS.zoomIn}>
            <button type="button" data-action="zoom-in" className={toolButton} onClick={() => zoomIn({ duration: 200 })} aria-label="Zoom in"><Plus size={16} /></button>
          </Hint>
          {fit}
          {divider}
          <ViewMenu {...p} size={size} />
        </>}
      </Group>
    </div>
  );
});
