// Every piece of code a node or connection holds, for the tools that read it
// (the story graph and the problem checker). A new place that can hold code is
// added here, and both see it. Renaming has its own walk, which also writes
// back: core/variables/projectRefs.ts.
import { StoryEdge, StoryNode, isConditionNode, isElementNode, isSetNode } from '../../models/story';
import { choiceRulesOf } from '../../utils/edgeLabel';
import { decodeEntities, extractScriptCode, VARIABLE_PATTERN } from '../../utils/html';

export type Code =
  /** A scene's logic blocks, joined. */
  | { kind: 'script'; source: string }
  /** A `{{ }}` placeholder in a scene's text; `written` is as typed. */
  | { kind: 'text'; source: string; written: string }
  /** A condition node's case. */
  | { kind: 'branch'; source: string }
  /** A "Set values" row: it names a variable rather than holding code. */
  | { kind: 'change'; variable: string; op: string }
  | { kind: 'choice-condition' | 'choice-effect'; source: string };

export function nodeCode(node: StoryNode): Code[] {
  if (isElementNode(node)) {
    const content = node.data.content || '';
    const script = content.includes('<pre') ? extractScriptCode(content) : '';
    return [
      ...(script ? [{ kind: 'script' as const, source: script }] : []),
      ...Array.from(content.matchAll(VARIABLE_PATTERN), (m) => ({ kind: 'text' as const, source: decodeEntities(m[1]), written: m[1].trim() })),
    ];
  }
  if (isConditionNode(node)) {
    // A node with no cases yet has the default If/Else, which names no variable.
    return (node.data.branches ?? []).flatMap((b) => (b.condition ? [{ kind: 'branch' as const, source: b.condition }] : []));
  }
  if (isSetNode(node)) {
    return (node.data.changes ?? []).flatMap((c) => (c.variable ? [{ kind: 'change' as const, variable: c.variable, op: c.op }] : []));
  }
  return [];
}

/** A choice's own rules. They belong to the scene the connection leaves. */
export function edgeCode(edge: StoryEdge): Code[] {
  const { condition, effect } = choiceRulesOf(edge);
  return [
    ...(condition?.trim() ? [{ kind: 'choice-condition' as const, source: condition }] : []),
    ...(effect?.trim() ? [{ kind: 'choice-effect' as const, source: effect }] : []),
  ];
}
