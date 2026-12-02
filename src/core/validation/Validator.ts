import { Project, Board, StoryNode, isStartNode, isJumpNode, isElementNode } from '../../models/story';
import { Diagnostic } from './types';
import { parseExpression, parseScript, ExpressionSyntaxError } from '../expression/parser';
import { collectExprIdentifiers, collectScriptIdentifiers } from './identifierCollector';
import { Code, edgeCode, nodeCode } from '../graph/storyCode';

// Story-flow node types — the ones reachability/graph rules care about.
// commentNode/sectionNode/annotationNode are editor-only decoration.
const FLOW_NODE_TYPES = new Set(['elementNode', 'conditionNode', 'jumpNode', 'setNode']);

function ruleDuplicateNodeIds(project: Project): Diagnostic[] {
  const diagnostics: Diagnostic[] = [];
  for (const board of project.boards) {
    const seen = new Set<string>();
    for (const node of board.nodes) {
      if (seen.has(node.id)) {
        diagnostics.push({
          severity: 'error',
          code: 'duplicate-node-id',
          message: `Duplicate node id "${node.id}" on board "${board.name}".`,
          boardId: board.id,
          nodeId: node.id,
        });
      }
      seen.add(node.id);
    }
  }
  return diagnostics;
}

/** Links that lead nowhere. Targets may be on any board, so `all` is the whole story. */
function ruleBrokenLinks(project: Project, all: Project): Diagnostic[] {
  const diagnostics: Diagnostic[] = [];
  const ids = new Set(all.boards.flatMap((b) => b.nodes.map((n) => n.id)));
  const jumps = new Map(all.boards.flatMap((b) => b.nodes.filter(isJumpNode).map((n) => [n.id, n.data.jumpTargetId] as const)));
  for (const board of project.boards) {
    const labels = new Map(board.nodes.map((n) => [n.id, n.data.label]));
    for (const edge of board.edges) {
      if (ids.has(edge.target) || !labels.has(edge.source)) continue;
      diagnostics.push({
        severity: 'error', code: 'broken-portal', boardId: board.id, nodeId: edge.source,
        message: `A connection from "${labels.get(edge.source) || 'Untitled'}" leads to a scene that no longer exists.`,
      });
    }
    for (const node of board.nodes) {
      if (!isJumpNode(node)) continue;
      const target = node.data.jumpTargetId;
      if (target && ids.has(target)) {
        // Jumps that only ever lead to each other never reach a scene.
        const seen = new Set<string>();
        let next: string | undefined = node.id;
        while (next && jumps.has(next) && !seen.has(next)) {
          seen.add(next);
          next = jumps.get(next);
        }
        if (next === node.id) diagnostics.push({ severity: 'error', code: 'looping-portal', boardId: board.id, nodeId: node.id, message: `Jump "${node.data.label}" only loops back to itself through other jumps.` });
        continue;
      }
      diagnostics.push(target
        ? { severity: 'error', code: 'broken-jump-target', boardId: board.id, nodeId: node.id, message: `Jump node "${node.data.label}" targets a node that no longer exists.` }
        : { severity: 'warning', code: 'unfinished-portal', boardId: board.id, nodeId: node.id, message: `Unfinished portal "${node.data.label}": choose where it leads.` });
    }
  }
  return diagnostics;
}

// BFS from every board's "Start"-labeled node, following connections (which may
// cross boards) plus jump targets. A board with no Start of its own isn't
// reported on: there's no telling where it is entered from.
function ruleUnreachableNodes(project: Project, all: Project): Diagnostic[] {
  const diagnostics: Diagnostic[] = [];
  const adjacency = new Map<string, string[]>();
  const addEdge = (from: string, to: string) => adjacency.set(from, [...(adjacency.get(from) ?? []), to]);
  for (const board of all.boards) {
    board.edges.forEach((e) => addEdge(e.source, e.target));
    for (const n of board.nodes) if (isJumpNode(n) && n.data.jumpTargetId) addEdge(n.id, n.data.jumpTargetId);
  }
  const queue = all.boards.flatMap((b) => b.nodes.find(isStartNode)?.id ?? []);
  const visited = new Set(queue);
  for (let i = 0; i < queue.length; i++) {
    for (const next of adjacency.get(queue[i]) ?? []) {
      if (!visited.has(next)) {
        visited.add(next);
        queue.push(next);
      }
    }
  }

  for (const board of project.boards) {
    if (!board.nodes.some(isStartNode)) continue;
    for (const node of board.nodes) {
      if (!FLOW_NODE_TYPES.has(node.type || '') || visited.has(node.id)) continue;
      diagnostics.push({
        severity: 'warning',
        code: 'unreachable-node',
        message: `Node "${node.data.label}" is not reachable from "Start".`,
        boardId: board.id,
        nodeId: node.id,
      });
    }
  }

  return diagnostics;
}

const SYNTAX_CODE = {
  branch: 'condition-syntax-error', script: 'script-syntax-error', 'choice-condition': 'choice-syntax-error', 'choice-effect': 'choice-syntax-error',
} as const;

/** How a message names the piece of code it is about. */
const codeName = (code: Code): string =>
  code.kind === 'branch' ? `Condition "${code.source}"`
    : code.kind === 'choice-condition' ? `Choice condition "${code.source}"`
    : code.kind === 'choice-effect' ? 'Choice effect'
    : code.kind === 'change' ? 'A change' : 'Script';

function ruleUnknownVariables(project: Project): Diagnostic[] {
  const diagnostics: Diagnostic[] = [];
  const known = new Set(project.variables.map((v) => v.name));

  const check = (code: Code, board: Board, node: StoryNode) => {
    const report = (severity: 'error' | 'warning', kind: string, message: string) =>
      diagnostics.push({ severity, code: kind, message, boardId: board.id, nodeId: node.id });
    try {
      const names = code.kind === 'change' ? [code.variable]
        : code.kind === 'script' || code.kind === 'choice-effect' ? collectScriptIdentifiers(parseScript(code.source))
        : collectExprIdentifiers(parseExpression(code.source));
      for (const name of names) {
        if (known.has(name)) continue;
        report('warning', 'unknown-variable', code.kind === 'text'
          ? `Undefined variable: ${name} on "${node.data.label}".`
          : `${codeName(code)} on "${node.data.label}" references undefined variable "${name}".`);
      }
    } catch (err) {
      // A broken placeholder only leaves text on screen, so it is a warning.
      if (code.kind === 'text') report('warning', 'unknown-variable', `Text expression {{${code.written}}} has a syntax error: ${(err as Error).message} on "${node.data.label}".`);
      else if (err instanceof ExpressionSyntaxError && code.kind !== 'change') {
        report('error', SYNTAX_CODE[code.kind], `${codeName(code)} on "${node.data.label}" has a syntax error: ${err.message}`);
      }
    }
  };

  for (const board of project.boards) {
    for (const node of board.nodes) {
      const own = nodeCode(node);
      // A scene reads: its script, its choices, then its text.
      const choices = isElementNode(node) ? board.edges.filter((e) => e.source === node.id).flatMap(edgeCode) : [];
      for (const code of [...own.filter((c) => c.kind !== 'text'), ...choices, ...own.filter((c) => c.kind === 'text')]) check(code, board, node);
    }
  }

  return diagnostics;
}

/** Broken, unfinished and looping links on every board. Cheap: no scripts are read. */
export const linkProblems = (project: Project): Diagnostic[] => ruleBrokenLinks(project, project);

export function validateProject(project: Project, options?: { boardIds?: string[] }): Diagnostic[] {
  // Rules report on the chosen boards only (the Problems panel shows the open
  // one); those about links also read the rest, since links cross boards.
  const scoped: Project = options?.boardIds
    ? { ...project, boards: project.boards.filter((b) => options.boardIds!.includes(b.id)) }
    : project;

  return [
    ...ruleDuplicateNodeIds(scoped),
    ...ruleBrokenLinks(scoped, project),
    ...ruleUnreachableNodes(scoped, project),
    ...ruleUnknownVariables(scoped),
  ];
}
