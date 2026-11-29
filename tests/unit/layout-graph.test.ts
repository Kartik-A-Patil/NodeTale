import { it, expect } from 'vitest';
import { storyLinks } from '../../src/core/layout/storyLinks';
import { layoutGraph } from '../../src/core/layout/graphLayout';
import { box, overlapping, placed } from './layout-helpers';

const lr = { direction: 'LR' as const, spacing: 'normal' as const, startId: 'start' };

it('keeps story order through Set values and Jump nodes', () => {
  const nodes = [{ id: 'start', type: 'elementNode' }, { id: 'set', type: 'setNode' }, { id: 'jump', type: 'jumpNode', data: { jumpTargetId: 'end' } }, { id: 'end', type: 'elementNode' }];
  const links = storyLinks(nodes, [{ source: 'start', target: 'set' }, { source: 'set', target: 'jump' }]);
  const p = layoutGraph(nodes.map((n) => box(n.id)), links, lr);
  const xs = ['start', 'set', 'jump', 'end'].map((id) => p.get(id)!.x);
  expect(xs).toEqual([...xs].sort((a, b) => a - b));
  expect(new Set(xs).size).toBe(4);
});

it('ignores self-links and links to missing nodes', () => {
  expect(storyLinks([{ id: 'j', type: 'jumpNode', data: { jumpTargetId: 'gone' } }], [{ source: 'j', target: 'j' }, { source: 'j', target: 'nope' }])).toEqual([]);
});

it('never puts a loop ahead of Start', () => {
  const boxes = ['c', 'b', 'a', 'start'].map((id) => box(id));
  const links = [['c', 'start'], ['start', 'a'], ['a', 'b'], ['b', 'c']].map(([source, target]) => ({ source, target }));
  const p = layoutGraph(boxes, links, lr);
  for (const id of ['a', 'b', 'c']) expect(p.get('start')!.x).toBeLessThan(p.get(id)!.x);
});

it('places unconnected groups below the story, not in its first column', () => {
  const p = layoutGraph([box('lone', 0, -500), box('start'), box('a', 500)], [{ source: 'start', target: 'a' }], lr);
  expect(p.get('lone')!.y).toBeGreaterThanOrEqual(Math.max(p.get('start')!.y, p.get('a')!.y) + 150);
});

it.each(['LR', 'TB'] as const)('does not overlap mixed sizes and keeps the top-left corner (%s)', (direction) => {
  const boxes = [box('start', -400, 200), box('a', 0, 300, 250, 600), box('b', 10, 310), box('c', 20, 320, 400, 90), box('d', 30, 330)];
  const links = [['start', 'a'], ['start', 'b'], ['a', 'c'], ['b', 'c']].map(([source, target]) => ({ source, target }));
  const p = layoutGraph(boxes, links, { ...lr, direction });
  expect(overlapping(placed(boxes, p))).toEqual([]);
  expect(Math.min(...[...p.values()].map((v) => v.x))).toBe(-400);
  expect(Math.min(...[...p.values()].map((v) => v.y))).toBe(200);
});

it('leaves room for a wide connection label', () => {
  const p = layoutGraph([box('start'), box('a')], [{ source: 'start', target: 'a', labelWidth: 300 }], lr);
  expect(p.get('a')!.x - (p.get('start')!.x + 250)).toBeGreaterThanOrEqual(300);
});

it('gives the same output for the same input', () => {
  const run = () => [...layoutGraph([box('start'), box('a'), box('b')], [{ source: 'start', target: 'a' }, { source: 'start', target: 'b' }], lr)];
  expect(run()).toEqual(run());
});
