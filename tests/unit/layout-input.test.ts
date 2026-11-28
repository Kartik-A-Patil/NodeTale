// What a layout is computed from: a change that can't alter the layout must not alter this.
import { it, expect } from 'vitest';
import { layoutInput } from '../../src/core/layout/layoutInput';

const nodes: any[] = [
  { id: 'a', type: 'elementNode', position: { x: 0, y: 0 }, width: 250, height: 150, data: { label: 'Start', content: 'one' } },
  { id: 'b', type: 'elementNode', position: { x: 400, y: 0 }, width: 250, height: 150, data: { label: 'Cellar', content: '' } },
  { id: 's', type: 'sectionNode', position: { x: 0, y: 400 }, width: 999, style: { width: 500, height: 320 }, height: 999, data: {} },
];
const edges: any[] = [{ id: 'e', source: 'a', target: 'b' }];
const key = (n: any[], e: any[] = edges) => JSON.stringify(layoutInput(n, e));
const change = (id: string, patch: object) => nodes.map((n) => (n.id === id ? { ...n, ...patch } : n));

it('is unchanged by selection and by text that keeps the size', () => {
  expect(key(change('a', { selected: true, data: { label: 'Start', content: 'two' } }))).toBe(key(nodes));
});

it('changes when a node moves, resizes, or a link or its label changes', () => {
  expect(key(change('a', { position: { x: 5, y: 0 } }))).not.toBe(key(nodes));
  expect(key(change('a', { height: 300 }))).not.toBe(key(nodes));
  expect(key(nodes, [])).not.toBe(key(nodes));
  expect(key(change('b', { data: { label: 'A much longer cellar title' } }))).not.toBe(key(nodes));
});

it('takes a section’s size from what it is set to', () => {
  expect(layoutInput(nodes, edges).items[2]).toMatchObject({ width: 500, height: 320 });
});
