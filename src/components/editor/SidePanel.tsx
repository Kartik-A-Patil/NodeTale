import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { Project } from '../../models/story';
import { Diagnostic } from '../../core/validation/types';
import { BoardsList } from '../sidebar/BoardsList';
import { VariablesList, VariablesEditor } from '../sidebar/VariablesList';
import { AssetsList } from '../sidebar/AssetsList';
import { ProblemsList } from '../sidebar/ProblemsList';
import { PanelHeader } from '../ui/panel';
import { SHEET_HEIGHT, sidePanelWidth, useNarrow, useWindowWidth } from '../ui/useWindowWidth';
import { island, toolButton } from './editorStyles';
import { PanelId } from './EditorTopBar';

interface SidePanelProps {
  panel: PanelId;
  project: Project;
  setProject: React.Dispatch<React.SetStateAction<Project>>;
  getLiveProject: () => Project;
  onDuplicateBoard: (boardId: string) => void;
  /** A view-only guest: boards can be opened, not changed. */
  readOnly: boolean;
  diagnostics: Diagnostic[];
  variablesEditor: VariablesEditor;
  onClose: () => void;
  /** On its way out: still drawn, no longer usable. */
  closing?: boolean;
}

const TITLES: Record<PanelId, string> = { boards: 'Boards', variables: 'Variables', assets: 'Assets', problems: 'Problems' };

// One floating panel for the story's lists: down the canvas's left side, or a
// bottom sheet in a narrow window. Escape closes it (unless focus is in one of
// its fields).
export function SidePanel({ panel, project, setProject, getLiveProject, onDuplicateBoard, readOnly, diagnostics, variablesEditor, onClose, closing }: SidePanelProps) {
  const narrow = useNarrow();
  const windowWidth = useWindowWidth();
  // Registered once, reading the latest onClose from a ref. Re-registering on
  // every render (onClose is a new function each time) lost Escape presses: the
  // shortcut handler's state update committed between document listeners, and
  // a listener removed/added mid-dispatch is never called for that event.
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.key === 'Escape' && !t.closest('input, textarea, select, [contenteditable=true], [role=dialog], dialog')) onCloseRef.current();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  return (
    <aside data-side-panel={panel} data-sheet={narrow || undefined} data-closing={closing || undefined} inert={closing || undefined} aria-label={TITLES[panel]}
      style={narrow ? { height: SHEET_HEIGHT } : { width: sidePanelWidth(windowWidth) }}
      className={`absolute bottom-3 left-3 z-20 flex flex-col overflow-hidden ${narrow ? 'right-3' : 'top-[3.875rem]'} ${island}`}>
      <PanelHeader title={TITLES[panel]}>
        <button type="button" onClick={onClose} className={toolButton} aria-label={`Close ${TITLES[panel]}`}><X size={16} /></button>
      </PanelHeader>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {panel === 'boards' && <BoardsList project={project} setProject={setProject} getLiveProject={getLiveProject} onDuplicate={onDuplicateBoard} readOnly={readOnly} />}
        {panel === 'variables' && <VariablesList project={project} setProject={setProject} editor={variablesEditor} />}
        {panel === 'assets' && <AssetsList project={project} setProject={setProject} />}
        {panel === 'problems' && <ProblemsList diagnostics={diagnostics} />}
      </div>
    </aside>
  );
}
