import React from 'react';
import { usePortalContext } from '../../editor/portalStore';
import { AlertCircle, AlertTriangle } from 'lucide-react';
import { Diagnostic } from '../../core/validation/types';

interface ProblemsListProps {
  // Computed once by the parent (SidebarLeft, already scoped to the active
  // board) so this and the sidebar's badge count don't each run their own
  // independent full validation pass.
  diagnostics: Diagnostic[];
}

export const ProblemsList: React.FC<ProblemsListProps> = ({ diagnostics }) => {
  const portals = usePortalContext();
  // The editor's own "go there", which switches boards when needed.
  const focusNode = (nodeId?: string) => { if (nodeId) portals?.actions.go(nodeId); };

  if (diagnostics.length === 0) {
    return (
      <div className="px-3 py-8 text-center text-zinc-600 text-xs">
        No problems found.
      </div>
    );
  }

  return (
    <div className="space-y-1">
      <div className="px-2 py-2 text-[10px] font-bold text-zinc-500 uppercase tracking-wider mt-2">
        Problems ({diagnostics.length})
      </div>
      {diagnostics.map((d, i) => (
        <button
          type="button"
          key={`${d.code}-${d.nodeId}-${i}`}
          data-problem={d.code}
          data-node={d.nodeId}
          onClick={() => focusNode(d.nodeId)}
          className="group flex w-full items-start gap-2 px-3 py-2 rounded-md cursor-pointer text-left text-xs text-zinc-400 hover:bg-zinc-800/30 hover:text-zinc-300 transition-all"
        >
          {d.severity === 'error' ? (
            <AlertCircle size={14} className="text-red-500 shrink-0 mt-0.5" />
          ) : (
            <AlertTriangle size={14} className="text-amber-500 shrink-0 mt-0.5" />
          )}
          <span className="leading-snug">{d.message}</span>
        </button>
      ))}
    </div>
  );
};
