import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Edge } from 'reactflow';
import { CanvasNode } from '../adapters/reactFlow';
import { DirectionChoice } from '../core/layout/smartLayout';
import { useEngine } from './useEngine';
import { layoutInput, sizeOf } from '../core/layout/layoutInput';
import { Direction, Spacing } from '../core/layout/types';
import { applyLayoutCommand, withLayout } from '../editor/commands/applyLayoutCommand';
import { Command, CommandContext } from '../editor/commands/types';
import { useLocalPref } from '../utils/localPrefs';
import { chipsHeight } from '../editor/portalStore';

interface Args {
  nodes: CanvasNode[];
  /** The edges as drawn, so label room matches what's on screen. */
  edges: Edge[];
  /** Portal chips hang below nodes; the layout leaves room for them. */
  chips: Map<string, unknown[]>;
  startId: string | null;
  /** Which board and view is open; a change cancels the preview. */
  boardKey: string;
  screen: () => { width: number; height: number };
  execute: (command: Command) => void;
  ctx: CommandContext;
  /** The author cancelled (not: the board changed under the preview). */
  onCancel?: () => void;
}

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
export function useLayoutPreview({ nodes, edges, chips, startId, boardKey, screen, execute, ctx, onCancel }: Args) {
  const [request, setRequest] = useState<{ key: string; only: Set<string> | null } | null>(null);
  // Remembered on this device; the dock's Layout menu and the preview share them.
  const [direction, setDirection] = useLocalPref<DirectionChoice>('nodetale:board:layoutDirection', 'auto');
  const [spacing, setSpacing] = useLocalPref<Spacing>('nodetale:board:layoutSpacing', 'normal');
  const screenRef = useRef(screen);
  screenRef.current = screen;

  // The tidied nodes can disappear while previewing (a live peer deleting them).
  const gone = !!request && !nodes.some((n) => !request.only || request.only.has(n.id));
  const active = !!request && request.key === boardKey && !gone;
  useEffect(() => { if (request && !active) setRequest(null); }, [request, active]);

  // Off-screen nodes may never have been drawn: wait for real sizes, never guess.
  const measuring = active && nodes.some((n) => !sizeOf(n).width || !sizeOf(n).height);

  // As a string, so only a change that can alter the layout recomputes it.
  const input = active && !measuring ? JSON.stringify(layoutInput(nodes, edges, (id) => chipsHeight(chips.get(id)?.length ?? 0))) : null;
  const job = useMemo(() => {
    if (!input) return null;
    const { items, links } = JSON.parse(input) as ReturnType<typeof layoutInput>;
    return { items, links, options: { direction, spacing, startId, screen: screenRef.current(), only: request!.only ?? undefined } };
  }, [input, direction, spacing, startId, request]);
  // While a changed option is worked out, the previous preview stays drawn.
  const { output: result, pending } = useEngine('layout', job);

  const displayNodes = useMemo(() => (result ? withLayout(nodes, result) : nodes), [nodes, result]);
  const changed = displayNodes !== nodes;

  const latest = useRef({ nodes, boardKey, result, pending, changed, onCancel });
  latest.current = { nodes, boardKey, result, pending, changed, onCancel };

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
    const { result, pending, changed } = latest.current;
    // Only what is on screen can be applied.
    if (!result || pending) return;
    if (changed) execute(applyLayoutCommand(ctx, result));
    setRequest(null);
  }, [execute, ctx]);

  const skipped = request?.only ? skippedIn(nodes, request.only) : 0;
  const chosen: Direction | null = result?.direction ?? null;

  return { active, measuring, ready: !!result && !pending, displayNodes, direction, setDirection, spacing, setSpacing, chosen, changed, skipped, start, apply, cancel };
}

export type LayoutPreview = ReturnType<typeof useLayoutPreview>;
