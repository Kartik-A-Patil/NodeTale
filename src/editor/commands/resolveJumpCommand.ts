import type { Edge } from 'reactflow';
import { CanvasNode, toCanvasEdge } from '../../adapters/reactFlow';
import { StoryEdge } from '../../models/story';
import { Command, CommandContext } from './types';

/** An unfinished jump got a target: send what led into it straight there, as one undo step. */
export function resolveJumpCommand(ctx: CommandContext, jumpId: string, edges: StoryEdge[]): Command {
  const next = new Map(edges.map((e) => [e.id, toCanvasEdge(e)]));
  let jump: CanvasNode | undefined;
  let before = new Map<string, Edge>();
  return {
    execute() {
      jump = ctx.getNodes().find((n) => n.id === jumpId);
      before = new Map(ctx.getEdges().filter((e) => next.has(e.id)).map((e) => [e.id, e]));
      ctx.setNodes((all) => all.filter((n) => n.id !== jumpId));
      ctx.setEdges((all) => all.map((e) => next.get(e.id) ?? e));
    },
    undo() {
      ctx.setNodes((all) => (jump && !all.some((n) => n.id === jumpId) ? [...all, jump] : all));
      ctx.setEdges((all) => all.map((e) => before.get(e.id) ?? e));
    },
  };
}
