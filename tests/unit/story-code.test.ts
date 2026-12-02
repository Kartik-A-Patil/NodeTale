import { it, expect } from 'vitest';
import { edgeCode, nodeCode } from '../../src/core/graph/storyCode';
import { buildStoryGraph } from '../../src/core/graph/storyGraph';

const node = (id: string, type: string, data: object) => ({ id, type, position: { x: 0, y: 0 }, data }) as never;

it('lists every piece of code a node or connection can hold', () => {
  const scene = node('s', 'elementNode', { content: '<p>{{ gold &gt; 1 }}</p><pre><code>gold += 1</code></pre>' });
  expect(nodeCode(scene).map((c) => c.kind)).toEqual(['script', 'text']);
  expect(nodeCode(scene)[1]).toEqual({ kind: 'text', source: 'gold > 1', written: 'gold &gt; 1' });
  expect(nodeCode(node('c', 'conditionNode', { branches: [{ id: 'a', condition: 'x' }, { id: 'e', condition: '' }] }))).toEqual([{ kind: 'branch', source: 'x' }]);
  expect(nodeCode(node('v', 'setNode', { changes: [{ variable: 'x', op: 'add' }, { variable: '', op: 'set' }] }))).toEqual([{ kind: 'change', variable: 'x', op: 'add' }]);
  expect(nodeCode(node('j', 'jumpNode', {}))).toEqual([]);
  expect(edgeCode({ id: 'e', source: 's', target: 'v', data: { condition: 'x', effect: '  ' } } as never)).toEqual([{ kind: 'choice-condition', source: 'x' }]);
});

it('lists every scene in the variable uses, even one that uses nothing', () => {
  const project = { id: 'p', name: 'p', variables: [], assets: [], activeBoardId: 'b', boards: [{ id: 'b', name: 'B', nodes: [node('s', 'elementNode', { label: 'Start', content: '' })], edges: [] }] } as never;
  expect([...buildStoryGraph(project).variableUse.keys()]).toEqual(['s']);
});
