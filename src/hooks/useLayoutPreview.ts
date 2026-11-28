import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Edge } from 'reactflow';
import { CanvasNode } from '../adapters/reactFlow';
import { DirectionChoice, smartLayout } from '../core/layout/smartLayout';
import { storyLinks } from '../core/layout/storyLinks';
import { Direction, Item, Spacing } from '../core/layout/types';
import { applyLayoutCommand, withLayout } from '../editor/commands/applyLayoutCommand';
import { Command, CommandContext } from '../editor/commands/types';
import { autoEdgeLabel, edgeLabelWidth, manualEdgeLabel } from '../utils/edgeLabel';

interface Args {
  nodes: CanvasNode[];
  /** The edges as drawn, so label room matches what's on screen. */
  edges: Edge[];
  startId: string | null;
  /** Which board and view is open; a change cancels the preview. */
  boardKey: string;
  screen: () => { width: number; height: number };
  execute: (command: Command) => void;
  ctx: CommandContext;
  /** The author cancelled (not: the board changed under the preview). */
  onCancel?: () => void;
}

const px = (v: unknown) => (typeof v === 'number' ? v : undefined);
// A section's size is what it's set to; anything else is as big as it's drawn.
const sizeOf = (n: CanvasNode) =>
  n.type === 'sectionNode'
    ? { width: px(n.style?.width) ?? n.width, height: px(n.style?.height) ?? n.height }
    : { width: n.width, height: n.height };

/** How many of the selected nodes Tidy leaves out, being in another section. */
function skippedIn(nodes: CanvasNode[], only: Set<string>): number {
  const parentOf = new Map(nodes.map((n) => [n.id, n.parentNode]));
  const groups = new Map<string | undefined, number>();
  for (const n of nodes) {
    if (!only.has(n.id)) continue;
    let inside = false;
    for (let p = n.parentNode, hops = 0; p && hops < nodes.length; p = parentOf.get(p), hops++) inside ||= only.has(p);
    if (!inside) groups.set(n.parentNode, (groups.get(n.parentNode) ?? 0) + 1);
  }
  const sizes = [...groups.values()];
  return sizes.reduce((sum, s) => sum + s, 0) - Math.max(0, ...sizes);
}

/** Tidy up, previewed: computed from the live board, drawn but not stored until Apply. */
export function useLayoutPreview({ nodes, edges, startId, boardKey, screen, execute, ctx, onCancel }: Args) {
  const [request, setRequest] = useState<{ key: string; only: Set<string> | null } | null>(null);
  const [direction, setDirection] = useState<DirectionChoice>('auto');
  const [spacing, setSpacing] = useState<Spacing>('normal');
  const screenRef = useRef(screen);
  screenRef.current = screen;

  // The tidied nodes can disappear while previewing (a live peer deleting them).
  const gone = !!request && !nodes.some((n) => !request.only || request.only.has(n.id));
  const active = !!request && request.key === boardKey && !gone;
  useEffect(() => { if (request && !active) setRequest(null); }, [request, active]);

  // Off-screen nodes may never have been drawn: wait for real sizes, never guess.
  const measuring = active && nodes.some((n) => !sizeOf(n).width || !sizeOf(n).height);

  const result = useMemo(() => {
    if (!active || measuring) return null;
    const items: Item[] = nodes.map((n) => ({
      id: n.id, type: n.type ?? '', parentId: n.parentNode, x: n.position.x, y: n.position.y,
      ...(sizeOf(n) as { width: number; height: number }),
    }));
    const byId = new Map(nodes.map((n) => [n.id, n]));
    const labelled = edges.map((e) => {
      const source = byId.get(e.source), target = byId.get(e.target);
      const resolved: unknown = e.data?.autoResolvedLabel;
      const text = e.data?.manualLabel
        ? manualEdgeLabel(e as Parameters<typeof manualEdgeLabel>[0]) ?? ''
        : typeof resolved === 'string' ? resolved
        : autoEdgeLabel(source && { type: source.type, branches: (source.data as { branches?: never }).branches }, target?.data as { label?: string }, e.sourceHandle);
      return { source: e.source, target: e.target, labelWidth: edgeLabelWidth(text) };
    });
    return smartLayout(items, storyLinks(nodes, labelled), {
      direction, spacing, startId, screen: screenRef.current(), only: request!.only ?? undefined,
    });
  }, [active, measuring, nodes, edges, direction, spacing, startId, request]);

  const displayNodes = useMemo(() => (result ? withLayout(nodes, result) : nodes), [nodes, result]);
  const changed = displayNodes !== nodes;

  const latest = useRef({ nodes, boardKey, result, changed, onCancel });
  latest.current = { nodes, boardKey, result, changed, onCancel };

  const start = useCallback((scope: 'board' | 'selection') => {
    const { nodes, boardKey } = latest.current;
    const only = scope === 'selection' ? new Set(nodes.filter((n) => n.selected).map((n) => n.id)) : null;
    if (only ? only.size < 2 : !nodes.length) return;
    setRequest({ key: boardKey, only });
  }, []);
  const cancel = useCallback(() => {
    setRequest(null);
    latest.current.onCancel?.();
  }, []);
  const apply = useCallback(() => {
    const { result, changed } = latest.current;
    if (!result) return;
    if (changed) execute(applyLayoutCommand(ctx, result));
    setRequest(null);
  }, [execute, ctx]);

  const skipped = request?.only ? skippedIn(nodes, request.only) : 0;
  const chosen: Direction | null = result?.direction ?? null;

  return { active, measuring, ready: !!result, displayNodes, direction, setDirection, spacing, setSpacing, chosen, changed, skipped, start, apply, cancel };
}

export type LayoutPreview = ReturnType<typeof useLayoutPreview>;
