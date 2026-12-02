// What can be done to whole boards: switch, add, duplicate, and move or copy
// nodes between them.
import { useCallback } from 'react';
import { Board, Project, StoryEdge, StoryNode } from '../models/story';
import { duplicateBoard, transferNodes } from '../core/boards/boardOps';
import { transferNodesCommand } from '../editor/commands/transferNodesCommand';
import { Command, CommandContext } from '../editor/commands/types';
import { createId } from '../utils/id';

interface Args {
  setProject: React.Dispatch<React.SetStateAction<Project>>;
  getLiveProject: () => Project;
  publish: (changes: { key: string; value: unknown }[]) => void;
  ctx: CommandContext;
  executeCommand: (command: Command) => void;
  setNotice: (notice: { kind: string; text: string } | null) => void;
}

export function useBoardActions({ setProject, getLiveProject, publish, ctx, executeCommand, setNotice }: Args) {
  const switchBoard = useCallback((id: string) => setProject((p) => ({ ...p, activeBoardId: id })), [setProject]);
  const addBoard = useCallback(() => {
    const board: Board = { id: createId('board'), name: 'New board', nodes: [], edges: [] };
    setProject((p) => ({ ...p, boards: [...p.boards, board], activeBoardId: board.id }));
  }, [setProject]);

  /** Everyone else gets the contents of a board changed from outside it. */
  const publishBoard = useCallback((boardId: string, nodes: StoryNode[], edges: StoryEdge[], removed = false) => {
    publish([
      ...nodes.map((n) => ({ key: `node:${boardId}:${n.id}`, value: removed ? null : n })),
      ...edges.map((e) => ({ key: `edge:${boardId}:${e.id}`, value: removed ? null : e })),
    ]);
  }, [publish]);

  const duplicate = useCallback((boardId: string) => {
    const next = duplicateBoard(getLiveProject(), boardId, createId);
    const copy = next.boards[next.boards.findIndex((b) => b.id === boardId) + 1];
    // Inserted into the stored boards: the open one is saved by autosave.
    setProject((p) => {
      const at = p.boards.findIndex((b) => b.id === boardId) + 1;
      return { ...p, boards: [...p.boards.slice(0, at), copy, ...p.boards.slice(at)] };
    });
    publishBoard(copy.id, copy.nodes, copy.edges);
  }, [getLiveProject, setProject, publishBoard]);

  /** Move or copy nodes from the open board to another one (a new one if `toId` is null). */
  const transfer = useCallback((ids: string[], toId: string | null, copy: boolean) => {
    const live = getLiveProject();
    const target: Board = live.boards.find((b) => b.id === toId) ?? { id: createId('board'), name: 'New board', nodes: [], edges: [] };
    const isNew = !live.boards.some((b) => b.id === target.id);
    const from = live.boards.find((b) => b.id === live.activeBoardId)!;
    const moved = transferNodes(isNew ? { ...live, boards: [...live.boards, target] } : live, from.id, new Set(ids), target.id, { copy, newId: createId });
    if (!moved.ids.length) return;
    const after = moved.project.boards.find((b) => b.id === target.id)!;
    const had = new Set([...target.nodes, ...target.edges].map((x) => x.id));
    const arriving = { ...after, nodes: after.nodes.filter((n) => !had.has(n.id)), edges: after.edges.filter((e) => !had.has(e.id)) };
    const leaving = copy ? new Set<string>() : new Set(moved.ids);
    const command = transferNodesCommand(ctx, setProject, {
      arriving, isNew, leavingNodes: leaving,
      leavingEdges: new Set(from.edges.filter((e) => leaving.has(e.source)).map((e) => e.id)),
    });
    executeCommand({
      execute: () => { command.execute(); publishBoard(target.id, arriving.nodes, arriving.edges); },
      undo: () => { command.undo(); publishBoard(target.id, arriving.nodes, arriving.edges, true); },
    });
    const count = moved.ids.length === 1 ? '1 node' : `${moved.ids.length} nodes`;
    setNotice({ kind: 'transferred', text: `${copy ? 'Copied' : 'Moved'} ${count} to “${target.name}”. Undo reverses it.` });
  }, [ctx, executeCommand, getLiveProject, setProject, publishBoard, setNotice]);

  return { switchBoard, addBoard, publishBoard, duplicate, transfer };
}
