import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { assemble } from '../../motion/screens';
import { FoldButton, linkPath, useFoldToggle } from './folding';
import { hierarchy, tree } from 'd3-hierarchy';
import { GraphLink, StoryGraph } from '../../core/graph/storyGraph';
import {
  EmptyView, FocusNode, itemProps, LegendItem, NodeTooltip, Tooltip, ViewFrame,
  branchColor, branchMark, branchName, truncate, useTooltip, useZoomPan,
} from './shared';
import { focusOutline } from '../ui/styles';

interface TreeDatum {
  key: string;
  nodeId: string;
  linkLabel?: string;
  children: TreeDatum[];
  descendants: number;
}

/** A way into a scene that already has its place: paths meeting again, or a loop back. */
interface Extra { source: string; target: string; loop: boolean; label?: string }

const ROW = 52;
const COL = 270;
const BOX_W = 190;
const BOX_H = 34;
// Big maps open with deeper levels folded so the first view is readable (and fast).
const AUTO_COLLAPSE_SIZE = 250;
const AUTO_COLLAPSE_DEPTH = 6;

// The story from Start, each scene once. A scene sits after everything that
// leads to it, so paths that meet again run forward to the same box.
function buildTree(graph: StoryGraph): { root: TreeDatum; extras: Extra[]; parent: Map<string, GraphLink> } | null {
  if (!graph.startId) return null;
  const forward = (id: string) => (graph.out.get(id) ?? []).filter((l) => !graph.backEdges.has(l));
  const waiting = new Map<string, number>();
  for (const id of graph.reachable) for (const l of forward(id)) waiting.set(l.target, (waiting.get(l.target) ?? 0) + 1);

  const depth = new Map([[graph.startId, 0]]);
  const parent = new Map<string, GraphLink>();
  const ready = [graph.startId];
  for (let id = ready.pop(); id !== undefined; id = ready.pop()) {
    for (const l of forward(id)) {
      const d = depth.get(id)! + 1;
      if (d > (depth.get(l.target) ?? -1)) { depth.set(l.target, d); parent.set(l.target, l); }
      const left = waiting.get(l.target)! - 1;
      waiting.set(l.target, left);
      if (left === 0) ready.push(l.target);
    }
  }

  const extras: Extra[] = [];
  const root: TreeDatum = { key: graph.startId, nodeId: graph.startId, children: [], descendants: 0 };
  const stack = [root];
  while (stack.length) {
    const datum = stack.pop()!;
    const drawn = new Set<string>();
    const links = graph.out.get(datum.nodeId) ?? [];
    // Two choices to the same scene are one line.
    for (const l of [...links].sort((a, b) => Number(parent.get(b.target) === b) - Number(parent.get(a.target) === a))) {
      if (drawn.has(l.target)) continue;
      drawn.add(l.target);
      if (parent.get(l.target) === l) {
        const child: TreeDatum = { key: l.target, nodeId: l.target, linkLabel: l.label, children: [], descendants: 0 };
        datum.children.push(child);
        stack.push(child);
      } else extras.push({ source: datum.nodeId, target: l.target, loop: graph.backEdges.has(l), label: l.label });
    }
  }
  const count = (d: TreeDatum): number => (d.descendants = d.children.reduce((n, c) => n + 1 + count(c), 0));
  count(root);
  return { root, extras, parent };
}

export default function BranchMap({ graph, onFocusNode }: { graph: StoryGraph; onFocusNode: FocusNode }) {
  const svgRef = useRef<SVGSVGElement>(null);
  const contentRef = useRef<SVGGElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const { fit, zoomBy } = useZoomPan(svgRef, contentRef);
  // Assembles once, when first shown; later edits don't replay it.
  const finishAssembling = useRef<(() => void) | null>(null);
  useEffect(() => {
    if (finishAssembling.current || !contentRef.current?.childElementCount) return;
    finishAssembling.current = assemble(contentRef.current);
  });
  // Only leaving ends it early, not the next redraw.
  useEffect(() => () => { finishAssembling.current?.(); finishAssembling.current = null; }, []);
  // Start (tree root) sits at (0, 0) in layout coords; anchor there when the map is too big to fit readably.
  const fitReadable = useCallback(() => fit({ minScale: 0.8, anchor: [-BOX_W / 2, 0] }), [fit]);
  const { tooltip, show, hide } = useTooltip(frameRef);
  const built = useMemo(() => buildTree(graph), [graph]);
  const data = built?.root;
  /** The scene pointed at: its connections stand out. */
  const [hot, setHot] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState<Set<string>>(() => {
    const folded = new Set<string>();
    if (!data || data.descendants < AUTO_COLLAPSE_SIZE) return folded;
    const walk = (d: TreeDatum, depth: number) => {
      if (depth >= AUTO_COLLAPSE_DEPTH && d.children.length) folded.add(d.key);
      else d.children.forEach((c) => walk(c, depth + 1));
    };
    walk(data, 0);
    return folded;
  });
  const layout = useMemo(() => {
    if (!data) return null;
    const root = hierarchy(data, (d) => (collapsed.has(d.key) ? null : d.children));
    return tree<TreeDatum>().nodeSize([ROW, COL])(root);
  }, [data, collapsed]);

  // Fit once the first layout is on screen; later collapse/expand keeps the viewport.
  const fitted = useRef(false);
  useEffect(() => {
    if (!layout || fitted.current) return;
    fitted.current = true;
    requestAnimationFrame(() => fitReadable());
  }, [layout, fitReadable]);

  const deadEndsByNode = useMemo(() => {
    const map = new Map<string, string[]>();
    graph.deadEnds.forEach((d) => map.set(d.nodeId, [...(map.get(d.nodeId) || []), d.what]));
    return map;
  }, [graph]);
  const endingSet = useMemo(() => new Set(graph.endings), [graph]);

  const { toggle, morph } = useFoldToggle(contentRef, layout, setCollapsed);

  const summary = graph.startId
    ? `${graph.reachable.size} reachable · ${graph.endings.length} ${graph.endings.length === 1 ? 'ending' : 'endings'} · ${graph.deadEnds.length} dead ${graph.deadEnds.length === 1 ? 'end' : 'ends'} · ${graph.backEdges.size} ${graph.backEdges.size === 1 ? 'loop' : 'loops'}`
    : undefined;

  const legend = (
    <>
      {graph.branchRoots.slice(0, 8).map((root, i) => (
        <LegendItem key={root.target} swatch={<><circle cx="7" cy="7" r="6" fill={branchColor(i)} /><text x="7" y="10.5" textAnchor="middle" fontSize="9" fontWeight="700" fill="oklch(var(--nt-bg))">{branchMark(i)}</text></>}>
          {truncate(root.label, 18)}
        </LegendItem>
      ))}
      {graph.backEdges.size > 0 && <LegendItem swatch={<path d="M1 4 C1 12 13 12 13 4" fill="none" stroke="oklch(var(--nt-ink-2))" strokeDasharray="3 2" />}>loops back</LegendItem>}
      <LegendItem swatch={<rect x="1" y="3" width="12" height="8" rx="2" fill="none" stroke="oklch(var(--nt-danger))" strokeDasharray="3 2" />}>dead end</LegendItem>
      {collapsed.size > 0 && (
        <button type="button" onClick={() => { morph(); setCollapsed(new Set()); }} className={`rounded-md border border-nt-line px-2 py-1 text-nt-ink-2 hover:bg-nt-raised hover:text-nt-ink ${focusOutline}`}>
          Expand all ({collapsed.size} folded)
        </button>
      )}
    </>
  );

  const aside = (
    <div className="space-y-5">
      {graph.deadEnds.length > 0 && (
        <div>
          <h3 className="mb-2 font-semibold text-nt-ink">Dead ends</h3>
          <ul className="space-y-1">
            {graph.deadEnds.map((d) => (
              <li key={`${d.nodeId}:${d.what}`}>
                <button type="button" onClick={() => onFocusNode(d.nodeId)} className={`w-full rounded px-2 py-1 text-left text-nt-ink-2 hover:bg-nt-raised ${focusOutline}`}>
                  {graph.nodes.get(d.nodeId)?.label} <span className="text-nt-ink-3">· {d.what === 'jump' ? 'jump has no target' : `“${d.what}” goes nowhere`}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div>
        <h3 className="mb-2 font-semibold text-nt-ink">Not reachable from Start ({graph.unreachable.length})</h3>
        {graph.unreachable.length === 0 ? (
          <p className="text-nt-ink-3">Every scene can be reached.</p>
        ) : (
          <ul className="space-y-1">
            {graph.unreachable.map((id) => {
              const node = graph.nodes.get(id)!;
              return (
                <li key={id}>
                  <button type="button" onClick={() => onFocusNode(id)} className={`w-full rounded px-2 py-1 text-left text-nt-ink-2 hover:bg-nt-raised ${focusOutline}`}>
                    {node.label} <span className="text-nt-ink-3">· {node.boardName}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );

  if (!layout) {
    return (
      <ViewFrame title="Branches">
        <EmptyView title="No Start node yet">
          Name a scene “Start” and the branch map will draw every path from it: where choices split, where they rejoin, and where they end.
        </EmptyView>
      </ViewFrame>
    );
  }

  const nodes = layout.descendants();
  const placed = new Map(nodes.map((n) => [n.data.nodeId, n]));
  /** Where a scene is drawn: itself, or the folded scene it is inside. */
  const shownAt = (id: string) => {
    let at: string | undefined = id;
    while (at && !placed.has(at)) at = built?.parent.get(at)?.source;
    return at ? placed.get(at) : undefined;
  };
  const drawnPairs = new Set<string>();
  const lineLook = (source: string, target: string, branch = target) => {
    const on = hot === source || hot === target;
    return { className: 'transition-[stroke,stroke-opacity,stroke-width] duration-200', fill: 'none', stroke: on ? 'oklch(var(--nt-accent))' : branchColor(graph.branchOf.get(branch)), strokeWidth: on ? 2.25 : 1.5, strokeOpacity: on ? 1 : hot ? 0.2 : 0.7 };
  };

  return (
    <ViewFrame title="Branches" summary={summary} legend={legend} onFit={fitReadable} onZoom={zoomBy} aside={aside} frameRef={frameRef}>
      <svg ref={svgRef} className="h-full w-full cursor-grab active:cursor-grabbing" role="group" aria-label="Branch map">
        <defs>
          <marker id="nt-branch-arrow" viewBox="0 0 8 8" refX="5" refY="4" markerWidth="9" markerHeight="9" markerUnits="userSpaceOnUse" orient="auto">
            <path d="M0 0 L8 4 L0 8 Z" fill="oklch(var(--nt-ink-2))" />
          </marker>
        </defs>
        <g ref={contentRef}>
          {layout.links().map((link) => {
            const t = link.target.data;
            const d = linkPath({ source: [link.source.y + BOX_W / 2, link.source.x], target: [link.target.y - BOX_W / 2, link.target.x] }) ?? '';
            return <path key={`${link.source.data.key}->${t.key}`} data-morph={`${link.source.data.key}->${t.key}`} data-from={link.source.data.key} data-at={d} d={d} {...lineLook(link.source.data.nodeId, t.nodeId)} />;
          })}
          {(built?.extras ?? []).map((x) => {
            const from = shownAt(x.source), to = shownAt(x.target);
            // Folded away together, or already joined by a line.
            if (!from || !to || from === to || (!x.loop && to.parent === from)) return null;
            const pair = `${from.data.key}${x.loop ? '~>' : '=>'}${to.data.key}`;
            if (drawnPairs.has(pair)) return null;
            drawnPairs.add(pair);
            const inside = to.data.nodeId !== x.target && `Leads to ${graph.nodes.get(x.target)?.label}, folded here`;
            const step = to.depth - from.depth;
            // Loops go round underneath, and a path that skips ahead goes over the
            // scenes between; only a step to the next column runs straight there.
            const side = x.loop ? 1 : -1;
            const bend = (x.loop ? Math.max(from.x, to.x) : Math.min(from.x, to.x)) + side * (BOX_H / 2 + 40);
            const edge = from.y - BOX_W / 2;
            const d = !x.loop && step === 0
              ? `M${edge},${from.x}C${edge - 46},${from.x},${edge - 46},${to.x},${edge - 3},${to.x}`
              : x.loop || step !== 1
              ? `M${from.y},${from.x + (side * BOX_H) / 2}C${from.y},${bend},${to.y},${bend},${to.y},${to.x + side * (BOX_H / 2 + 5)}`
              : linkPath({ source: [from.y + BOX_W / 2, from.x], target: [to.y - BOX_W / 2, to.x] }) ?? '';
            const key = `${x.source}${x.loop ? '~>' : '=>'}${x.target}`;
            return (
              <path key={key} data-extra={x.loop ? 'loop' : 'join'} data-morph={key} data-from={from.data.key} data-to={to.data.key} data-at={d} d={d} {...lineLook(from.data.nodeId, to.data.nodeId, x.target)} strokeDasharray={x.loop ? '5 4' : undefined} markerEnd="url(#nt-branch-arrow)">
                {(inside || x.label) && <title>{inside || x.label}</title>}
              </path>
            );
          })}
          {nodes.map((n) => {
            const d = n.data;
            const node = graph.nodes.get(d.nodeId)!;
            const x = n.y - BOX_W / 2;
            const y = n.x - BOX_H / 2;
            const tag = graph.branchOf.get(d.nodeId);
            const dead = deadEndsByNode.get(d.nodeId);
            // Condition branch that leads here, as a caption above the box (the link gap is too short for it).
            const caption = d.linkLabel && <text x={2} y={-5} fontSize="10.5" fill="oklch(var(--nt-ink-3))">{truncate(d.linkLabel, 34)}</text>;
            const isEnding = endingSet.has(d.nodeId);
            const isStart = d.nodeId === graph.startId;
            const hasChildren = d.children.length > 0;
            const isCollapsed = collapsed.has(d.key);
            const color = branchColor(tag);
            return (
              <g key={d.key} transform={`translate(${x},${y})`} data-morph={d.key} data-from={n.parent?.data.key} data-at={`translate(${x},${y})`}>
                {caption}
                <g {...itemProps(`${node.label}, ${branchName(tag, graph.branchRoots)}${isEnding ? ', ending' : ''}${dead ? ', dead end' : ''}. Open on canvas`, () => onFocusNode(d.nodeId))}
                  onMouseEnter={() => setHot(d.nodeId)} onFocus={() => setHot(d.nodeId)} onBlur={() => setHot(null)}
                  onMouseMove={(e) => show(e, <NodeTooltip node={node} extra={<span>{branchName(tag, graph.branchRoots)}{isEnding ? ' · Ending' : ''}{dead ? ` · Dead end (${dead.join(', ')})` : ''}</span>} />)}
                  onMouseLeave={() => { hide(); setHot(null); }}>
                  <rect className="nt-focus-ring" x={-3} y={-3} width={BOX_W + 6} height={BOX_H + 6} rx={9} fill="none" stroke="oklch(var(--nt-focus))" strokeWidth={2} />
                  <rect width={BOX_W} height={BOX_H} rx={7} fill="oklch(var(--nt-surface))"
                    stroke={dead ? 'oklch(var(--nt-danger))' : isStart ? 'oklch(var(--nt-accent))' : 'oklch(var(--nt-line))'}
                    strokeWidth={dead || isStart ? 1.5 : 1} strokeDasharray={dead ? '4 3' : undefined} />
                  {node.type === 'conditionNode' ? (
                    <path d="M17 7 L27 17 L17 27 L7 17 Z" fill={color} />
                  ) : node.type === 'jumpNode' ? (
                    <path d="M8 9 L26 17 L8 25 Z" fill={color} />
                  ) : (
                    <circle cx={17} cy={17} r={9.5} fill={color} />
                  )}
                  <text x={17} y={20.5} textAnchor="middle" fontSize="10" fontWeight="700" fill="oklch(var(--nt-bg))">{branchMark(tag)}</text>
                  <text x={34} y={21} fontSize="12.5" fontWeight={isStart ? 600 : 500} fill="oklch(var(--nt-ink))">{truncate(node.label, isEnding ? 15 : 21)}</text>
                  {isEnding && (
                    <g transform={`translate(${BOX_W - 42},9)`}>
                      <rect width={34} height={16} rx={8} fill="oklch(var(--nt-raised))" stroke="oklch(var(--nt-line-strong))" />
                      <text x={17} y={11.5} textAnchor="middle" fontSize="9.5" fontWeight="600" fill="oklch(var(--nt-ink-2))">END</text>
                    </g>
                  )}
                </g>
                {hasChildren && (
                  <FoldButton x={BOX_W + 10} y={BOX_H / 2} folded={isCollapsed} count={d.descendants} what="scenes" after={node.label} onToggle={() => toggle(d.key)} />
                )}
              </g>
            );
          })}
        </g>
      </svg>
      <Tooltip tooltip={tooltip} />
    </ViewFrame>
  );
}
