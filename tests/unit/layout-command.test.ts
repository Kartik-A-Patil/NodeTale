import { it, expect } from 'vitest';
import { applyLayoutCommand, withLayout } from '../../src/editor/commands/applyLayoutCommand';
import { LayoutResult } from '../../src/core/layout/types';

const board = (): any[] => [
  { id: 's', type: 'sectionNode', position: { x: 0, y: 0 }, width: 400, height: 300, style: { width: 400, height: 300 }, data: {} },
  { id: 'n', type: 'annotationNode', position: { x: 10, y: 10 }, data: { label: 'note' } },
  { id: 'still', type: 'elementNode', position: { x: 900, y: 900 }, data: {} },
];
const result: LayoutResult = {
  positions: new Map([['s', { x: 100, y: 50 }], ['n', { x: -200, y: 0 }]]),
  sizes: new Map([['s', { width: 800, height: 500 }]]),
  arrows: new Map([['n', 'bottom-right']]),
};
const context = (start: any[]) => {
  let nodes = start;
  const ctx: any = { setNodes: (u: any) => { nodes = typeof u === 'function' ? u(nodes) : u; }, getNodes: () => nodes };
  return { ctx, nodes: () => nodes };
};

it('applies positions, section size and arrow direction in one step, and undo restores them', () => {
  const before = board();
  const { ctx, nodes } = context(before);
  const command = applyLayoutCommand(ctx, result);
  command.execute();
  expect(nodes()[0]).toMatchObject({ position: { x: 100, y: 50 }, width: 800, height: 500, style: { width: 800, height: 500 } });
  expect(nodes()[1]).toMatchObject({ position: { x: -200, y: 0 }, data: { arrowDirection: 'bottom-right', label: 'note' } });
  command.undo();
  expect(nodes()).toEqual(before);
});

it('undo keeps edits made to the same node after apply', () => {
  const { ctx, nodes } = context(board());
  const command = applyLayoutCommand(ctx, result);
  command.execute();
  ctx.setNodes((all: any[]) => all.map((n) => (n.id === 'n' ? { ...n, data: { ...n.data, label: 'renamed' } } : n)));
  command.undo();
  expect(nodes()[1].position).toEqual({ x: 10, y: 10 });
  expect(nodes()[1].data.label).toBe('renamed');
  expect(nodes()[1].data.arrowDirection).toBeUndefined();
});

it('does not replace nodes the layout leaves alone', () => {
  const before = board();
  expect(withLayout(before, result)[2]).toBe(before[2]);
  expect(withLayout(before, { positions: new Map(), sizes: new Map(), arrows: new Map() })).toBe(before);
});
