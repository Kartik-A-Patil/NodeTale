import { memo, useCallback } from 'react';
import type { CanvasNode } from '../../adapters/reactFlow';
import { useStore, getSmoothStepPath, EdgeProps, Position, EdgeLabelRenderer, ReactFlowState } from 'reactflow';
import { Pencil, Sparkles, Lock, Zap, Timer, SlidersHorizontal } from 'lucide-react';
import { getEdgeParams, HandlePoint, NodeGeometry } from '../../utils/EdgeUtils';
import { arrowPath, connectionCurve, Curve, linePath, middle, OUT, straightCurve } from '../../core/canvas/curve';
import { useMorph } from '../../motion/useMorph';
import { useRestyle } from '../../motion/useRestyle';
import { dotCentre, hasDots, measuredDots } from './handleDots';
import { autoEdgeLabel, edgeLabelWidth, choiceRulesOf, ChoiceRules, toggleLabelMode } from '../../utils/edgeLabel';
import { ChoiceRulesPopover } from './ChoiceRulesPopover';
import { Branch } from '../../models/story';
import { useEditor } from '../../editor/EditorContext';
import type { EdgeData } from '../../models/story';

/** The small round buttons that appear on a label's corners on hover. */
const cornerButton = 'nodrag absolute -top-2 p-0.5 rounded-full border border-nt-line bg-nt-raised text-nt-ink-2 hover:text-nt-ink opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity';

type EndpointGeometry = NodeGeometry & { type?: string; branches?: Branch[]; label?: string; dots?: string };

const toGeometry = (node: CanvasNode | undefined): EndpointGeometry | null =>
  node
    ? {
        type: node.type,
        x: node.positionAbsolute?.x ?? 0,
        y: node.positionAbsolute?.y ?? 0,
        width: node.width ?? 0,
        height: node.height ?? 0,
        // Only condition sources are labelled by branch.
        branches: node.type === 'conditionNode' && 'branches' in node.data ? node.data.branches : undefined,
        // Where its dots really are, as the browser laid them out.
        dots: hasDots(node.type) ? measuredDots(node) : undefined,
        // The auto label reads the target's title (and, harmlessly, the
        // source's — never used since only conditionNode sources branch).
        label: node.data?.label,
      }
    : null;

const sameGeometry = (a: EndpointGeometry | null, b: EndpointGeometry | null) =>
  a === b ||
  (!!a && !!b && a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height &&
    a.type === b.type && a.branches === b.branches && a.label === b.label && a.dots === b.dots);

// Branch and Set values nodes have visible dots on their right edge, and their
// lines start there. Every other endpoint floats to the side facing the other.
const getBranchHandle = (node: EndpointGeometry, handleId: string | null | undefined): HandlePoint | undefined => {
  if (!hasDots(node.type)) return undefined;
  const dot = dotCentre(node.dots, handleId, node.type === 'setNode');
  if (dot) return { x: node.x + dot.x, y: node.y + dot.y, position: Position.Right };
  const width = node.width > 0 ? node.width : 240;
  return { x: node.x + width, y: node.y + (node.height > 0 ? node.height : 100) / 2, position: Position.Right };
};

function FloatingEdge({ id, source, target, sourceHandleId, style, selected, data, label, labelStyle }: EdgeProps<EdgeData>) {
  // ReactFlow rebuilds every node's internals object on each nodes update, so
  // selecting the node itself re-rendered every edge on every drag frame.
  // Selecting just the geometry (compared field-by-field) limits re-renders
  // to edges whose own endpoints changed.
  const sourceNode = useStore(useCallback((s: ReactFlowState) => toGeometry(s.nodeInternals.get(source)), [source]), sameGeometry);
  const targetNode = useStore(useCallback((s: ReactFlowState) => toGeometry(s.nodeInternals.get(target)), [target]), sameGeometry);
  const { updateEdge } = useEditor();

  // Every edge always shows a label: the target's title, or (from a condition
  // node) the branch that this specific edge is — no opt-in, no retyping what
  // the board already says. A custom label is the opt-out, not the default.
  // When the target is itself a logic node (condition/jump), the board editor
  // precomputes what the player actually lands on (see resolvedEdgeLabels)
  // and hands it to us here — FloatingEdge doesn't have the full board/edges
  // graph to do that chase itself without re-rendering every edge on every
  // unrelated change, which is exactly what the narrow store selectors above
  // are for.
  const isManual = !!data?.manualLabel;
  // EdgeProps' `data` is untyped (any), so the `typeof` check alone doesn't
  // narrow it — cast explicitly or the "any" silently spreads into labelText
  // and beyond (this is exactly how it surfaced: a wrong element type two
  // lines into an unrelated useMemo below).
  const resolvedFromChain: string | null = typeof data?.autoResolvedLabel === 'string' ? data.autoResolvedLabel : null;
  const autoText = resolvedFromChain ?? autoEdgeLabel(sourceNode, targetNode, sourceHandleId);
  const labelText = isManual ? (typeof label === 'string' ? label : '') : autoText;

  const measuredWidth = edgeLabelWidth(labelText);

  const pathType = data?.pathType || 'bezier';
  const ends = sourceNode && targetNode ? getEdgeParams(sourceNode, targetNode, getBranchHandle(sourceNode, sourceHandleId)) : null;
  const shape: Curve = !ends ? [0, 0, 0, 0, 0, 0, 0, 0]
    : pathType === 'straight' ? straightCurve(ends.sx, ends.sy, ends.tx, ends.ty)
    : connectionCurve(ends.sx, ends.sy, ends.sourcePos, ends.tx, ends.ty, ends.targetPos,
      // A line from a dot goes round its node when its target is behind.
      hasDots(sourceNode!.type) ? { top: sourceNode!.y, bottom: sourceNode!.y + sourceNode!.height } : undefined);
  // A change of side, shape or ends is a jump; the line flows across it.
  const curve = useMorph(shape, ends ? `${source}:${sourceHandleId}>${target}:${ends.sourcePos}${ends.targetPos}:${shape.length}` : '');

  const [sx, sy] = curve;
  let edgePath = linePath(curve);
  let [labelX, labelY] = middle(curve);
  let arrow = arrowPath(curve);

  if (ends && (pathType === 'step' || pathType === 'smoothstep')) {
    const params = { sourceX: ends.sx, sourceY: ends.sy, sourcePosition: ends.sourcePos, targetX: ends.tx, targetY: ends.ty, targetPosition: ends.targetPos };
    [edgePath, labelX, labelY] = getSmoothStepPath(pathType === 'step' ? { ...params, borderRadius: 0 } : params);
    // These arrive square to the side.
    const [ox, oy] = OUT[ends.targetPos];
    arrow = arrowPath([ends.sx, ends.sy, 0, 0, ends.tx + ox, ends.ty + oy, ends.tx, ends.ty]);
  }
  const drawn = useRestyle(ends ? edgePath : '', pathType);

  if (!sourceNode || !targetNode || !ends) {
    return null;
  }

  const colour = selected ? 'oklch(var(--nt-accent))' : (style?.stroke || 'oklch(var(--nt-ink-3))');

  const rules = choiceRulesOf({ data });
  const isChoice = sourceNode.type === 'elementNode';
  const updateRules = (patch: Partial<ChoiceRules>) =>
    updateEdge(id, (e) => ({ ...e, data: { ...(e.data || {}), ...patch } }), `${id}:rules`);

  const updateLabel = (newLabel: string) => {
    updateEdge(id, (e) => ({ ...e, label: newLabel }), `${id}:label`);
  };

  const toggleMode = () => updateEdge(id, (e) => toggleLabelMode(e, autoText));

  return (
    <>
      <path
        d={drawn}
        fill="none"
        strokeOpacity={0}
        strokeWidth={20}
        className="react-flow__edge-interaction"
      />
      <path
        id={id}
        className="react-flow__edge-path"
        d={drawn}
        style={{
          ...style,
          strokeWidth: 2,
          stroke: colour,
          // No `d` transition: animating the path made edges trail behind a dragged
          // node (and split from the endpoint dot, which moves instantly).
          transition: 'stroke 0.1s ease, stroke-width 0.1s ease',
        }}
      />
      {/* Drawn here, not as an SVG marker: it takes the line's colour and always points the way the line arrives. */}
      <path className="nt-arrow" d={arrow} style={{ fill: colour, transition: 'fill 0.1s ease' }} />
      {!hasDots(sourceNode.type) && <EdgeLabelRenderer>
        <div
          style={{
            position: 'absolute',
            transform: `translate(-50%, -50%) translate(${sx}px,${sy}px)`,
            width: 8,
            height: 8,
            borderRadius: '50%',
            backgroundColor: style?.stroke || 'oklch(var(--nt-ink-3))',
            zIndex: 10,
            pointerEvents: 'none',
          }}
          className="nodrag nopan"
          data-edge-dot={id}
        />
      </EdgeLabelRenderer>}
      <EdgeLabelRenderer>
        <div
          style={{
            position: 'absolute',
            transform: `translate(-50%, -50%) translate(${labelX}px,${labelY}px)`,
            pointerEvents: 'all',
            zIndex: 10,
            width: measuredWidth,
            ...labelStyle,
          }}
          className={`nt-edge-label nodrag nopan group rounded-full border bg-nt-surface text-xs text-nt-ink-2 shadow-sm shadow-black/40 ${
            selected ? 'border-nt-accent' : isManual ? 'border-nt-line-strong' : 'border-nt-line'
          }`}
          data-edge-label={id}
          onMouseDown={(e) => e.stopPropagation()}
        >
          {isChoice && (rules.condition?.trim() || rules.effect?.trim() || rules.timeout) && (
            <div className="absolute -bottom-2 left-1/2 -translate-x-1/2 flex gap-0.5 text-nt-accent pointer-events-none" aria-hidden>
              {rules.condition?.trim() && <Lock size={10} />}
              {rules.effect?.trim() && <Zap size={10} />}
              {!!rules.timeout && <Timer size={10} />}
            </div>
          )}
          {isManual ? (
            <input
              className="nodrag w-full rounded-full bg-transparent border-none outline-none px-2.5 py-1 text-xs text-center text-nt-ink placeholder:text-nt-ink-3 focus-visible:ring-1 focus-visible:ring-nt-focus"
              value={labelText}
              onChange={(e) => updateLabel(e.target.value.slice(0, 100))}
              placeholder="Type a label…"
              onMouseDown={(e) => e.stopPropagation()}
            />
          ) : (
            <div className="px-2.5 py-1 text-center truncate select-none">
              {labelText}
            </div>
          )}
          <button
            title={isManual ? 'Use the automatic label' : 'Use a custom label'}
            onClick={(e) => { e.stopPropagation(); toggleMode(); }}
            className={`${cornerButton} -right-2`}
          >
            {isManual ? <Sparkles size={10} /> : <Pencil size={10} />}
          </button>
          {isChoice && (
            <ChoiceRulesPopover rules={rules} onChange={updateRules}>
              <button
                title="Choice rules: when it can be taken, what it does"
                onClick={(e) => e.stopPropagation()}
                className={`${cornerButton} -left-2 data-[state=open]:opacity-100`}
              >
                <SlidersHorizontal size={10} />
              </button>
            </ChoiceRulesPopover>
          )}
        </div>
      </EdgeLabelRenderer>
    </>
  );
}

// ReactFlow also passes its own computed sourceX/targetX/... and handler props,
// which this edge ignores (it computes floating geometry itself). Compare only
// the props actually used, so unrelated changes don't re-render it.
const USED_PROPS = ['id', 'source', 'target', 'sourceHandleId', 'style', 'selected', 'data', 'label', 'labelStyle'] as const;

export default memo(FloatingEdge, (a, b) => USED_PROPS.every((k) => a[k] === b[k]));
