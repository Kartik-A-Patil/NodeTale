import { memo, useCallback } from 'react';
import { Handle, NodeProps, Position, useStore } from 'reactflow';
import { ChevronDown, ChevronRight, LayoutTemplate } from 'lucide-react';
import { useEditor } from '../../editor/EditorContext';
import { SectionNodeData } from '../../models/story';
import JumpTargetBadge from './JumpTargetBadge';
import { nodePropsEqual } from './nodePropsEqual';
import { EditableTitle, NodeResizeGrip, accentStyle, nodeIconButton } from './nodeChrome';

const EDGES = ['inset-x-0 -top-1 h-2.5', 'inset-x-0 -bottom-1 h-2.5', 'inset-y-0 -left-1 w-2.5', 'inset-y-0 -right-1 w-2.5'];

// The frame's inside lets the pointer through to the nodes and the board behind
// it (.react-flow__node-sectionNode in index.css): a section is held by its
// title or its border.
const SectionNode = ({ id, data, selected }: NodeProps<SectionNodeData>) => {
  const { updateNodeData, readOnly } = useEditor();
  const style = accentStyle(data.color);
  const collapsed = !!data.collapsed;
  const holds = useStore(useCallback((s) => (collapsed ? [...s.nodeInternals.values()].filter((n) => n.parentNode === id).length : 0), [collapsed, id]));
  const Chevron = collapsed ? ChevronRight : ChevronDown;

  const title = (
    <>
      <button type="button" data-action="fold-section" className={nodeIconButton} disabled={readOnly} aria-expanded={!collapsed}
        title={collapsed ? 'Open the section' : 'Collapse the section'} aria-label={collapsed ? 'Open the section' : 'Collapse the section'}
        onClick={() => updateNodeData(id, { collapsed: !collapsed })}><Chevron size={15} /></button>
      <LayoutTemplate size={15} className="nt-section-icon shrink-0" aria-hidden />
      <EditableTitle nodeId={id}
        value={data.label}
        placeholder="Untitled section"
        onChange={(label) => updateNodeData(id, { label }, `${id}:label`)}
        className="max-w-80 text-base font-semibold text-nt-ink-2"
      />
      <JumpTargetBadge nodeId={id} />
    </>
  );

  if (collapsed) {
    return (
      <div className="nt-section nt-section-grab relative flex h-12 w-fit items-center gap-2 !bg-nt-surface pl-1.5 pr-4" style={style} data-collapsed data-selected={selected} data-accent={!!style}>
        {/* Where connections that cross the frame end while it is closed. */}
        <Handle type="target" position={Position.Left} isConnectable={false} className="!pointer-events-none !opacity-0" />
        <Handle type="source" position={Position.Right} isConnectable={false} className="!pointer-events-none !opacity-0" />
        {title}
        <span className="shrink-0 text-xs text-nt-ink-3">{holds} inside</span>
      </div>
    );
  }

  return (
    <>
      <div className="nt-section relative h-full w-full" style={{ ...style, minWidth: 400, minHeight: 300 }} data-selected={selected} data-accent={!!style}>
        {EDGES.map((edge) => <div key={edge} className={`nt-section-grab absolute ${edge}`} />)}
        {/* Title sits above the frame, so nodes inside keep the whole area. */}
        <div className="nt-section-title nt-section-grab absolute -top-8 left-0 flex h-7 max-w-full items-center gap-1.5">{title}</div>
      </div>
      <NodeResizeGrip minWidth={400} minHeight={300} />
    </>
  );
};

export default memo(SectionNode, nodePropsEqual);
