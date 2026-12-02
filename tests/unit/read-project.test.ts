// Imported and received stories are outside data: checked before they are saved.
import { it, expect } from 'vitest';
import fs from 'node:fs';
import { readProject } from '../../src/core/readProject';

const good = () => ({ name: 'S', boards: [{ id: 'b', name: 'B', nodes: [{ id: 'n', type: 'elementNode', position: { x: 1, y: 2 }, data: { label: 'Start' } }], edges: [] as unknown[] }] });

it('accepts the example story unchanged', () => {
  const example = JSON.parse(fs.readFileSync('public/assets/Example_Project/Project.json', 'utf8'));
  expect(readProject(structuredClone(example))).toEqual(example);
});

it('fills in what older or hand-written files leave out', () => {
  const read = readProject(good());
  expect([read.variables, read.assets, read.folders, read.activeBoardId]).toEqual([[], [], [], 'b']);
  const bare = readProject({ name: 'S', boards: [{ id: 'b', nodes: [{ id: 'n', type: 'elementNode' }] }] });
  expect(bare.boards[0]).toMatchObject({ name: 'Board', edges: [], nodes: [{ position: { x: 0, y: 0 }, data: {} }] });
});

it.each<[string, unknown]>([
  ['not an object', 'hello'],
  ['a list', []],
  ['no name', { boards: good().boards }],
  ['no boards', { name: 'S', boards: [] }],
  ['boards that are not a list', { name: 'S', boards: 'x' }],
  ['a board without an id', { name: 'S', boards: [{ nodes: [] }] }],
  ['nodes that are not a list', { name: 'S', boards: [{ id: 'b', nodes: {} }] }],
  ['a node without an id', { name: 'S', boards: [{ id: 'b', nodes: [{ type: 'elementNode' }] }] }],
  ['a node of no kind', { name: 'S', boards: [{ id: 'b', nodes: [{ id: 'n' }] }] }],
  ['a connection with no end', { name: 'S', boards: [{ id: 'b', nodes: [], edges: [{ id: 'e', source: 'n' }] }] }],
  ['variables that are not a list', { ...good(), variables: {} }],
])('refuses a file with %s', (_, value) => {
  expect(() => readProject(value)).toThrow(/NodeTale project/);
});
