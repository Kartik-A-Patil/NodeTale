import { Project, Board, StoryNode, isStartNode, isSetNode, isConditionNode, isJumpNode, isElementNode } from '../../models/story';
import { Diagnostic } from './types';
import { parseExpression, parseScript, ExpressionSyntaxError } from '../expression/parser';
import { collectExprIdentifiers, collectScriptIdentifiers } from './identifierCollector';
import { extractScriptCode } from '../../utils/html';
import { validateVariableReferences } from '../../services/logicService';
import { choiceRulesOf } from '../../utils/edgeLabel';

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

function ruleUnknownVariables(project: Project): Diagnostic[] {
  const diagnostics: Diagnostic[] = [];
  const variableNames = new Set(project.variables.map((v) => v.name));

  const flagMissing = (names: Iterable<string>, board: Board, node: StoryNode, sourceLabel: string) => {
    for (const name of names) {
      if (!variableNames.has(name)) {
        diagnostics.push({
          severity: 'warning',
          code: 'unknown-variable',
          message: `${sourceLabel} on "${node.data.label}" references undefined variable "${name}".`,
          boardId: board.id,
          nodeId: node.id,
        });
      }
    }
  };

  for (const board of project.boards) {
    for (const node of board.nodes) {
      if (isConditionNode(node)) {
        for (const branch of node.data.branches || []) {
          if (!branch.condition) continue;
          try {
            flagMissing(collectExprIdentifiers(parseExpression(branch.condition)), board, node, `Condition "${branch.condition}"`);
          } catch (err) {
            if (err instanceof ExpressionSyntaxError) {
              diagnostics.push({
                severity: 'error',
                code: 'condition-syntax-error',
                message: `Condition "${branch.condition}" on "${node.data.label}" has a syntax error: ${err.message}`,
                boardId: board.id,
                nodeId: node.id,
              });
            }
          }
        }
      }

      if (isSetNode(node)) {
        flagMissing((node.data.changes ?? []).map((c) => c.variable).filter(Boolean), board, node, 'A change');
      }

      if (isElementNode(node)) {
        const code = extractScriptCode(node.data.content);
        if (code) {
          try {
            flagMissing(collectScriptIdentifiers(parseScript(code)), board, node, 'Script');
          } catch (err) {
            if (err instanceof ExpressionSyntaxError) {
              diagnostics.push({
                severity: 'error',
                code: 'script-syntax-error',
                message: `Script on "${node.data.label}" has a syntax error: ${err.message}`,
                boardId: board.id,
                nodeId: node.id,
              });
            }
          }
        }

        // A scene's choices: their conditions and effects.
        for (const edge of board.edges) {
          if (edge.source !== node.id) continue;
          const { condition, effect } = choiceRulesOf(edge);
          const check = (src: string | undefined, what: string, parse: (s: string) => Set<string>) => {
            if (!src?.trim()) return;
            try {
              flagMissing(parse(src), board, node, what);
            } catch (err) {
              if (!(err instanceof ExpressionSyntaxError)) return;
              diagnostics.push({
                severity: 'error',
                code: 'choice-syntax-error',
                message: `${what} on "${node.data.label}" has a syntax error: ${err.message}`,
                boardId: board.id,
                nodeId: node.id,
              });
            }
          };
          check(condition, `Choice condition "${condition}"`, (c) => collectExprIdentifiers(parseExpression(c)));
          check(effect, 'Choice effect', (e) => collectScriptIdentifiers(parseScript(e)));
        }

        const textResult = validateVariableReferences(node.data.content, project.variables);
        if (!textResult.valid) {
          textResult.errors.forEach((e) => {
            diagnostics.push({
              severity: 'warning',
              code: 'unknown-variable',
              message: `${e.message} on "${node.data.label}".`,
              boardId: board.id,
              nodeId: node.id,
            });
          });
        }
      }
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
