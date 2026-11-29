import { it, expect } from 'vitest';
import { tracePath } from '../../src/core/graph/pathTrace';
import { wrapSelection } from '../../src/core/layout/wrap';
import { wrapSectionCommand } from '../../src/editor/commands/wrapSectionCommand';
import { item } from './layout-helpers';

const link = (source: string, target: string) => ({ source, target });

it('traces everything that leads to a node and everything reachable from it', () => {
  const links = [link('a', 'b'), link('b', 'c'), link('c', 'd'), link('x', 'c'), link('b', 'e')];
  const t = tracePath(links, 'c');
  expect([...t.before].sort()).toEqual(['a', 'b', 'x']);
  expect([...t.after]).toEqual(['d']);
});

it('finishes on loops', () => {
  const t = tracePath([link('a', 'b'), link('b', 'c'), link('c', 'a')], 'a');
  expect([...t.before].sort()).toEqual(['b', 'c']);
  expect([...t.after].sort()).toEqual(['b', 'c']);
});

it('wraps nodes in a frame without moving them on screen', () => {
  const items = [item('a', 100, 200), item('b', 500, 260), item('c', 2000, 0)];
  const w = wrapSelection(items, new Set(['a', 'b']))!;
  expect(w.frame).toEqual({ x: 60, y: 160, width: 730, height: 300 });
  expect(w.positions.get('a')).toEqual({ x: 40, y: 40 });
  expect(w.positions.get('b')).toEqual({ x: 440, y: 100 });
  expect(w.parentId).toBeUndefined();
  expect(w.skipped).toBe(0);
});

it('wraps the largest same-parent group, inside that parent, and counts the rest', () => {
  const items = [
    item('s', 0, 0, { type: 'sectionNode', width: 900, height: 700 }),
    item('p', 40, 40, { parentId: 's' }), item('q', 400, 300, { parentId: 's' }), item('out', 3000, 0),
  ];
  const w = wrapSelection(items, new Set(['p', 'q', 'out']))!;
  expect(w.parentId).toBe('s');
  expect(w.members.sort()).toEqual(['p', 'q']);
  expect(w.skipped).toBe(1);
});

it('brings a selected section’s contents along rather than splitting them off', () => {
  const items = [item('s', 0, 0, { type: 'sectionNode', width: 500, height: 400 }), item('in', 40, 40, { parentId: 's' }), item('a', 700, 0)];
  expect(wrapSelection(items, new Set(['s', 'in', 'a']))!.members.sort()).toEqual(['a', 's']);
  expect(wrapSelection(items, new Set())).toBeNull();
});

it('adds the section and its members in one step, and undo puts them back', () => {
  const start: any[] = [{ id: 'a', type: 'elementNode', position: { x: 100, y: 200 }, data: {} }];
  let nodes = start;
  const ctx: any = { setNodes: (f: any) => { nodes = f(nodes); }, getNodes: () => nodes };
  const section: any = { id: 'new', type: 'sectionNode', position: { x: 60, y: 160 }, data: {} };
  const command = wrapSectionCommand(ctx, section, new Map([['a', { x: 40, y: 40 }]]));
  command.execute();
  expect(nodes.map((n) => n.id)).toEqual(['new', 'a']);
  expect(nodes[1]).toMatchObject({ parentNode: 'new', position: { x: 40, y: 40 } });
  command.undo();
  expect(nodes.map((n) => n.id)).toEqual(['a']);
  expect(nodes[0].parentNode).toBeUndefined();
  expect(nodes[0].position).toEqual({ x: 100, y: 200 });
});
