import { memo } from 'react';
import { NodeProps } from 'reactflow';
import { CornerDownRight, LocateFixed, Search } from 'lucide-react';
import { useEditor } from '../../editor/EditorContext';
import { useNodeStatus } from '../../editor/nodeStatusStore';
import { usePortalContext } from '../../editor/portalStore';
import { JumpNodeData } from '../../models/story';
import { ZoomedOut } from './ZoomedOut';
import { nodePropsEqual } from './nodePropsEqual';
import { NodeFrame, StatusBadge, nodeIconButton, useFocusCanvasNode } from './nodeChrome';

// Jumps became portals. What's left of them are the ones that couldn't be
// converted: no target yet, or nothing leading in.
const JumpNode = ({ id, data, selected }: NodeProps<JumpNodeData>) => {
  const { readOnly } = useEditor();
  const portals = usePortalContext();
  const status = useNodeStatus(id);
  const focusNode = useFocusCanvasNode();
  const choose = () => { if (!readOnly) portals?.actions.pickJumpTarget(id); };

  const badge = status === 'dead-end' || status === 'unreachable' ? <StatusBadge status={status} /> : null;
  const target = data.jumpTargetLabel || 'Untitled scene';

  return (
    <NodeFrame id={id} selected={selected} color={data.color} className="min-w-[220px] max-w-[280px]">
      <div className="flex items-center gap-2.5 py-2 pl-3 pr-1.5" onDoubleClick={choose}>
        <CornerDownRight size={16} className="nt-node-icon shrink-0" aria-hidden />
        <div className="min-w-0 flex-1">
          <div className="text-[11px] font-medium uppercase tracking-wider text-nt-ink-3">{data.jumpTargetId ? 'Jump to' : 'Unfinished portal'}</div>
          <div className="truncate text-sm font-medium text-nt-ink">
            {data.jumpTargetId ? target : <span className="text-nt-ink-3">No target yet</span>}
          </div>
        </div>
        {badge}
        {!readOnly && (
          <button type="button" data-action="choose-target" className={`nodrag ${nodeIconButton}`} onClick={choose} title="Choose where it leads" aria-label="Choose where it leads">
            <Search size={14} />
          </button>
        )}
        {data.jumpTargetId && (
          <button type="button" data-action="go-to-target" className={nodeIconButton} onClick={() => focusNode(data.jumpTargetId!)} title="Go to the target scene" aria-label="Go to the target scene">
            <LocateFixed size={14} />
          </button>
        )}
      </div>
      <ZoomedOut title={data.jumpTargetId ? `→ ${target}` : 'Unfinished portal'} status={badge} />
    </NodeFrame>
  );
};

export default memo(JumpNode, nodePropsEqual);
