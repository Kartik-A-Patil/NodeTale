import { Board, Project, isConditionNode, isElementNode, isSetNode, NodeData } from '../../models/story';
import { VARIABLE_PATTERN, decodeEntities } from '../../utils/html';
import { makeFunctions } from '../runtime/scriptInterpreter';
import type { PlaySnapshot } from '../runtime/StoryRuntime';
import { CodeRef, capturesName, codeRefs, renameInCode } from './renameInCode';

// Everywhere a story refers to a variable by name. mapNodeFields and
// mapEdgeFields are the one list of those places: usage counts, renaming and
// the name check all walk them.

/** How a field names variables: story HTML, a script or expression, or the bare name. */
export type RefKind = 'html' | 'code' | 'name';
export type Where = 'text' | 'script' | 'branch' | 'change' | 'choice-condition' | 'choice-effect';
/** Returns the field's new value (or `value` itself). `key` identifies the field. */
export type Rewrite = (value: string, kind: RefKind, key: string, where: Where) => string;

// ---------- story HTML ----------

const PRE_BLOCK = /<pre\b[^>]*>([\s\S]*?)<\/pre>/gi;
const ENTITY_OR_TAG = /<[^>]*>|&(?:#x[0-9a-f]+|#\d+|[a-z]+);/gi;

/** A ref and where its characters are in the HTML. */
export interface HtmlRef extends CodeRef {
  where: 'text' | 'script';
  start: number;
  end: number;
}

/** Refs in code written as HTML at `offset`: tags are skipped and entities read,
 *  keeping where each character came from. */
function refsInMarkup(raw: string, offset: number, where: HtmlRef['where']): HtmlRef[] {
  let code = '';
  const starts: number[] = [];
  const ends: number[] = [];
  const add = (char: string, start: number, end: number) => {
    for (let i = 0; i < char.length; i++) { starts.push(start); ends.push(end); }
    code += char;
  };
  let last = 0;
  const plain = (to: number) => { for (let i = last; i < to; i++) add(raw[i], i, i + 1); };
  for (const m of raw.matchAll(ENTITY_OR_TAG)) {
    plain(m.index);
    last = m.index + m[0].length;
    if (m[0][0] === '&') add(decodeEntities(m[0]), m.index, last);
  }
  plain(raw.length);
  return codeRefs(code).map((r) => ({ ...r, where, start: offset + starts[r.pos], end: offset + ends[r.pos + r.name.length - 1] }));
}

/** Refs in a scene: its logic blocks and its `{{ }}` placeholders, in order. */
export function htmlRefs(html: string): HtmlRef[] {
  if (!html) return [];
  const refs: HtmlRef[] = [];
  // Logic blocks are blanked out, so placeholders keep their positions.
  const text = html.replace(PRE_BLOCK, (block: string, inner: string, at: number) => {
    refs.push(...refsInMarkup(inner, at + block.indexOf('>') + 1, 'script'));
    return ' '.repeat(block.length);
  });
  for (const m of text.matchAll(VARIABLE_PATTERN)) {
    // A tag inside the braces leaves the placeholder unreadable to the player too.
    if (!m[1].includes('<')) refs.push(...refsInMarkup(m[1], m.index + m[0].indexOf(m[1]), 'text'));
  }
  return refs.sort((a, b) => a.start - b.start);
}

export function renameInHtml(html: string, from: string, to: string): string {
  let result = html;
  for (const ref of htmlRefs(html).reverse()) {
    if (ref.name === from && !ref.unreadable) result = result.slice(0, ref.start) + to + result.slice(ref.end);
  }
  return result;
}

export const renameField = (value: string, kind: RefKind, from: string, to: string): string =>
  kind === 'html' ? renameInHtml(value, from, to) : kind === 'code' ? renameInCode(value, from, to) : value === from ? to : value;

// ---------- the story ----------

/** The same array when nothing in it changed. */
export const mapList = <T,>(list: T[], fn: (item: T) => T): T[] => {
  let changed = false;
  const next = list.map((item) => {
    const out = fn(item);
    changed ||= out !== item;
    return out;
  });
  return changed ? next : list;
};

// Stored and canvas nodes share this much.
type NodeLike = { id: string; type?: string; data: object };
type EdgeLike = { id: string; data?: Record<string, unknown> };

const withData = <N extends { data?: object }>(item: N, patch: object): N => ({ ...item, data: { ...item.data, ...patch } });

export function mapNodeFields<N extends NodeLike>(node: N, rewrite: Rewrite): N {
  const shape = node as unknown as { type?: string; data: NodeData };
  if (isElementNode(shape)) {
    const content = shape.data.content || '';
    const next = rewrite(content, 'html', `${node.id}:content`, 'script');
    return next === content ? node : withData(node, { content: next });
  }
  if (isConditionNode(shape) && shape.data.branches) {
    const branches = mapList(shape.data.branches, (b) => {
      const condition = b.condition ? rewrite(b.condition, 'code', `${node.id}:branch:${b.id}`, 'branch') : b.condition;
      return condition === b.condition ? b : { ...b, condition };
    });
    return branches === shape.data.branches ? node : withData(node, { branches });
  }
  if (isSetNode(shape) && shape.data.changes) {
    const changes = mapList(shape.data.changes, (c) => {
      const variable = c.variable ? rewrite(c.variable, 'name', `${node.id}:change:${c.id}`, 'change') : c.variable;
      return variable === c.variable ? c : { ...c, variable };
    });
    return changes === shape.data.changes ? node : withData(node, { changes });
  }
  return node;
}

const EDGE_FIELDS = [['condition', 'choice-condition'], ['effect', 'choice-effect']] as const;

export function mapEdgeFields<E extends EdgeLike>(edge: E, rewrite: Rewrite): E {
  let next = edge;
  for (const [field, where] of EDGE_FIELDS) {
    const value = edge.data?.[field];
    if (typeof value !== 'string' || !value) continue;
    const out = rewrite(value, 'code', `${edge.id}:${field}`, where);
    if (out !== value) next = withData(next, { [field]: out });
  }
  return next;
}

export function mapBoard(board: Board, rewrite: Rewrite): Board {
  const nodes = mapList(board.nodes, (n) => mapNodeFields(n, rewrite));
  const edges = mapList(board.edges, (e) => mapEdgeFields(e, rewrite));
  return nodes === board.nodes && edges === board.edges ? board : { ...board, nodes, edges };
}

const fieldRefs = (value: string, kind: RefKind, where: Where): (CodeRef & { where: Where })[] =>
  kind === 'html' ? htmlRefs(value) : kind === 'code' ? codeRefs(value).map((r) => ({ ...r, where })) : [{ name: value, pos: 0, params: [], where }];

// ---------- usage ----------

/** One place a variable is used: a node and what about it uses the variable. */
export interface Use {
  nodeId: string;
  boardId: string;
  boardName: string;
  label: string;
  where: Where;
  /** The code there doesn't parse: it can't be renamed automatically. */
  unreadable?: boolean;
}

/** Every use of every variable name, on every board. */
export function findUses(project: Project): Map<string, Use[]> {
  const uses = new Map<string, Use[]>();
  const seen = new Map<string, Use>();
  const labels = new Map(project.boards.flatMap((b) => b.nodes.map((n) => [n.id, n.data?.label || 'Untitled'] as const)));
  for (const board of project.boards) {
    const collect = (nodeId: string): Rewrite => (value, kind, _key, fieldWhere) => {
      for (const { name, where, unreadable } of fieldRefs(value, kind, fieldWhere)) {
        const id = JSON.stringify([name, board.id, nodeId, where]);
        let use = seen.get(id);
        if (!use) {
          seen.set(id, (use = { nodeId, boardId: board.id, boardName: board.name, label: labels.get(nodeId)!, where }));
          if (!uses.has(name)) uses.set(name, []);
          uses.get(name)!.push(use);
        }
        if (unreadable) use.unreadable = true;
      }
      return value;
    };
    for (const node of board.nodes) mapNodeFields(node, collect(node.id));
    // A choice's rules belong to the scene it leaves from.
    for (const edge of board.edges) if (labels.has(edge.source)) mapEdgeFields(edge, collect(edge.source));
  }
  return uses;
}

// ---------- renaming ----------

const RESERVED = new Set([
  'true', 'false', 'if', 'else', 'null', 'undefined',
  ...Object.keys(makeFunctions()),
  // Names every plain object already answers to.
  '__proto__', ...Object.getOwnPropertyNames(Object.prototype),
]);

export type NameProblem = 'empty' | 'invalid' | 'reserved' | 'duplicate' | 'captured';

/** Why variable `id` can't be called `name`, or null if it can. */
export function nameProblem(project: Project, id: string, name: string): NameProblem | null {
  const current = project.variables.find((v) => v.id === id)?.name ?? '';
  if (name === current && name) return null;
  if (!name.trim()) return 'empty';
  if (!/^[A-Za-z_$][\w$]*$/.test(name)) return 'invalid';
  if (RESERVED.has(name)) return 'reserved';
  if (project.variables.some((v) => v.id !== id && v.name === name)) return 'duplicate';
  let captured = false;
  const look: Rewrite = (value, kind) => {
    if (kind === 'code') captured ||= capturesName(value, current, name);
    if (kind === 'html') captured ||= htmlRefs(value).some((r) => r.name === current && r.params.includes(name));
    return value;
  };
  project.boards.forEach((b) => mapBoard(b, look));
  return captured ? 'captured' : null;
}

/** `values` with the key `from` renamed to `to`; the same object if it has none. */
export function rekey<V>(values: Record<string, V>, from: string, to: string): Record<string, V> {
  if (!Object.prototype.hasOwnProperty.call(values, from)) return values;
  return Object.fromEntries(Object.entries(values).filter(([k]) => k !== to).map(([k, v]) => [k === from ? to : k, v]));
}

/** Old saves had duplicate names: their uses can't be told apart, so they stay. */
export const isNameShared = (project: Project, id: string, name: string) => project.variables.some((v) => v.id !== id && v.name === name);

/** The story with variable `id` called `to`, everywhere it is used. */
export function renameProject(project: Project, id: string, to: string): Project {
  const from = project.variables.find((v) => v.id === id)?.name;
  if (from === undefined || from === to) return project;
  const variables = project.variables.map((v) => (v.id === id ? { ...v, name: to } : v));
  if (!from || isNameShared(project, id, from)) return { ...project, variables };
  return {
    ...project,
    variables,
    boards: mapList(project.boards, (b) => mapBoard(b, (value, kind) => renameField(value, kind, from, to))),
    ...(project.simulationPresets && {
      simulationPresets: project.simulationPresets.map((p) => ({ ...p, values: rekey(p.values, from, to) })),
    }),
  };
}

/** Play Mode's save slots (kept per device) hold values by name too. */
export function renameInSaves<S extends { snapshot: PlaySnapshot } | null>(slots: S[], from: string, to: string): S[] {
  const choices = (list: PlaySnapshot['choices']) => list.map((c) => (c.effect ? { ...c, effect: renameInCode(c.effect, from, to) } : c));
  return slots.map((slot) => slot && {
    ...slot,
    snapshot: {
      ...slot.snapshot,
      values: rekey(slot.snapshot.values, from, to),
      choices: choices(slot.snapshot.choices),
      history: slot.snapshot.history.map((h) => ({ ...h, values: rekey(h.values, from, to), choices: choices(h.choices) })),
    },
  });
}
