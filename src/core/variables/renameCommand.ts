import type { Command, CommandContext } from '../../editor/commands/types';
import type { Project, SimulationPreset, StoryEdge, StoryNode } from '../../models/story';
import { readPref, writePref } from '../../utils/localPrefs';
import { Rewrite, isNameShared, mapBoard, mapEdgeFields, mapList, mapNodeFields, rekey, renameField, renameInSaves } from './projectRefs';

export interface RenameEnv {
  /** The open board's canvas. */
  ctx: CommandContext;
  setProject: (update: (project: Project) => Project) => void;
  /** The project with the open board as it is on the canvas. */
  getLiveProject: () => Project;
  /** Tell a live session about a board that isn't open. */
  publishBoard: (boardId: string, nodes: StoryNode[], edges: StoryEdge[]) => void;
}

/**
 * Rename a variable and every use of it, as one undo step. Undo gives each
 * field back exactly what it held (a use of the new name that was already
 * there is left alone); a field edited since is renamed back instead.
 */
export function renameVariableCommand(env: RenameEnv, id: string, from: string, to: string): Command {
  // What the rename did, field by field.
  const touched = new Set<string>();
  const originals = new Map<string, string>();
  const presets = new Map<string, { before: SimulationPreset['values']; after: string }>();
  let uses = true;

  const apply = (nameFrom: string, nameTo: string, back: boolean) => {
    const rewrite: Rewrite = (value, kind, key) => {
      if (!uses) return value;
      if (back) {
        return touched.has(key) ? originals.get(`${key}\n${value}`) ?? renameField(value, kind, nameFrom, nameTo) : value;
      }
      const next = renameField(value, kind, nameFrom, nameTo);
      if (next !== value) {
        touched.add(key);
        originals.set(`${key}\n${next}`, value);
      }
      return next;
    };
    const preset = (p: SimulationPreset): SimulationPreset => {
      if (!uses) return p;
      if (back) {
        const done = presets.get(p.id);
        if (!done) return p;
        return { ...p, values: JSON.stringify(p.values) === done.after ? done.before : rekey(p.values, nameFrom, nameTo) };
      }
      const values = rekey(p.values, nameFrom, nameTo);
      if (values === p.values) return p;
      presets.set(p.id, { before: p.values, after: JSON.stringify(values) });
      return { ...p, values };
    };

    const live = env.getLiveProject();
    for (const board of live.boards) {
      const next = mapBoard(board, rewrite);
      if (next === board || board.id === live.activeBoardId) continue;
      env.publishBoard(board.id, next.nodes.filter((n, i) => n !== board.nodes[i]), next.edges.filter((e, i) => e !== board.edges[i]));
    }
    env.ctx.setNodes((nodes) => mapList(nodes, (n) => mapNodeFields(n, rewrite)));
    env.ctx.setEdges((edges) => mapList(edges, (e) => mapEdgeFields(e, rewrite)));
    env.setProject((p) => ({
      ...p,
      variables: p.variables.map((v) => (v.id === id ? { ...v, name: nameTo } : v)),
      boards: mapList(p.boards, (b) => mapBoard(b, rewrite)),
      ...(p.simulationPresets && { simulationPresets: p.simulationPresets.map(preset) }),
    }));

    const key = `nodetale:saves:${live.id}`;
    const slots = uses ? readPref<Parameters<typeof renameInSaves>[0]>(key, []) : [];
    if (slots.length) writePref(key, renameInSaves(slots, nameFrom, nameTo));
  };

  return {
    execute() {
      uses = !!from && !isNameShared(env.getLiveProject(), id, from);
      apply(from, to, false);
    },
    undo() {
      apply(to, from, true);
    },
  };
}
