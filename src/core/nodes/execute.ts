// What entering a node does, per kind. Kept free of React and the node
// components, so the simulator can also run in a Web Worker.
import type { ConditionNodeData, ElementNodeData, JumpNodeData, SetNodeData, StoryEdge, StoryNode, Variable } from '../../models/story';
import { evaluateCondition, Rng, TraceLine } from '../runtime/scriptInterpreter';
import { DEFAULT_BRANCHES } from '../branch';
import { compileChanges } from '../valueChanges';

export interface NodeExecutionContext {
  /** The connections leaving this node, in board order. */
  outgoing: StoryEdge[];
  /** Variable values by name. */
  values: Record<string, unknown>;
  /** Luck for chance()/random() in branch conditions. */
  rng?: Rng;
  onError?: (message: string) => void;
  /** Collects what was evaluated and why, for the Play Mode debugger. */
  trace?: TraceLine[];
  /** The project's variables (types for "Set values"). */
  variables?: Variable[];
  /** "Set values": the player's answers, by change id. */
  answers?: Record<string, unknown>;
}

export interface NodeExecutionResult {
  // HTML content to run as a script on entering this node, if any.
  scriptContent?: string;
  // Plain script to run on entering this node (no HTML around it).
  script?: string;
  // Auto-advance to this node id. Undefined/null means stay and wait for interaction.
  nextNodeId?: string | null;
}

// ponytail: each entry narrows `node` to its own type; the table can't express that per key.
type Execute = (node: any, ctx: NodeExecutionContext) => NodeExecutionResult;

const EXECUTE: Record<string, Execute> = {
  elementNode: (node: StoryNode & { data: ElementNodeData }) => ({ scriptContent: node.data.content }),

  conditionNode: (node: StoryNode & { data: ConditionNodeData }, ctx) => {
    // Same fallback as everywhere else a condition node's branches are read
    // (ConditionNode's own UI, storyGraph, the simulator) — a node that
    // hasn't been edited yet still has real If/Else handles to route to.
    const branches = node.data.branches || DEFAULT_BRANCHES;
    // null, not the string 'else': that never matches a real branch id
    // (ids are 'true'/'false' by default, or whatever the user set), so a
    // condition node with no Else branch at all correctly finds no edge
    // and stops, instead of silently looking for a branch named "else".
    let targetHandleId: string | null = null;

    let elseId: string | null = null;
    for (const branch of branches) {
      if (branch.label === 'Else') {
        elseId = branch.id;
        targetHandleId = branch.id;
        continue;
      }
      let failure: string | undefined;
      const pass = evaluateCondition(branch.condition, ctx.values, {
        rng: ctx.rng,
        onError: (m) => { failure = m; ctx.onError?.(m); },
      });
      ctx.trace?.push({
        source: 'branch',
        text: `If ${branch.condition?.trim() || '(empty: always true)'}`,
        note: failure ?? (pass ? 'true → taken' : 'false'),
        ...(failure ? { error: true } : {}),
      });
      if (pass) {
        targetHandleId = branch.id;
        break;
      }
    }
    if (ctx.trace && targetHandleId !== null && targetHandleId === elseId) ctx.trace.push({ source: 'branch', text: 'Else', note: 'taken' });

    const edge = targetHandleId ? ctx.outgoing.find((e) => e.sourceHandle === targetHandleId) : undefined;

    return { nextNodeId: edge?.target ?? null };
  },

  jumpNode: (node: StoryNode & { data: JumpNodeData }) => ({ nextNodeId: node.data.jumpTargetId || null }),

  // Its changes run, then the story moves on along its one connection.
  setNode: (node: StoryNode & { data: SetNodeData }, ctx) => ({
    script: compileChanges(node.data.changes, ctx.variables ?? [], ctx.answers),
    nextNodeId: ctx.outgoing[0]?.target ?? null,
  }),
};

export const executeNode = (node: StoryNode, ctx: NodeExecutionContext): NodeExecutionResult =>
  EXECUTE[node.type as string]?.(node, ctx) ?? {};
