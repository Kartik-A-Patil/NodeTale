import React from 'react';
import { usePortalContext } from '../../editor/portalStore';
import { AlertCircle, AlertTriangle } from 'lucide-react';
import { Diagnostic } from '../../core/validation/types';
import { PanelBar, PanelEmpty } from '../ui/panel';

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

  if (diagnostics.length === 0) return <PanelEmpty>No problems found.</PanelEmpty>;

  return (
    <>
      <PanelBar caption={`${diagnostics.length} ${diagnostics.length === 1 ? 'problem' : 'problems'} to look at`} />
      <div className="space-y-1 p-2">
        {diagnostics.map((d, i) => (
          <button
            type="button"
            key={`${d.code}-${d.nodeId}-${i}`}
            data-problem={d.code}
            data-node={d.nodeId}
            onClick={() => focusNode(d.nodeId)}
            className="flex w-full items-start gap-2 rounded-md p-2 text-left text-sm text-nt-ink-2 transition-colors hover:bg-nt-raised hover:text-nt-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-nt-focus"
          >
            {d.severity === 'error' ? (
              <AlertCircle size={16} className="mt-0.5 shrink-0 text-nt-danger" aria-label="Error" />
            ) : (
              <AlertTriangle size={16} className="mt-0.5 shrink-0 text-nt-accent" aria-label="Warning" />
            )}
            <span className="min-w-0 break-words leading-snug">{d.message}</span>
          </button>
        ))}
      </div>
    </>
  );
};
