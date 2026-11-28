import { it, expect } from 'vitest';
import { scoreLayout, smartLayout } from '../../src/core/layout/smartLayout';
import { Item, LayoutResult } from '../../src/core/layout/types';
import { boardOverlaps, item } from './layout-helpers';

const wide = { width: 1600, height: 900 };
const tall = { width: 600, height: 1600 };
const link = (source: string, target: string) => ({ source, target });
const chain = (n: number) => ({
  items: Array.from({ length: n }, (_, i) => item(`n${i}`, i * 5, i * 5)),
  links: Array.from({ length: n - 1 }, (_, i) => link(`n${i}`, `n${i + 1}`)),
});
const apply = (items: Item[], r: LayoutResult) => items.map((i) => ({ ...i, ...r.positions.get(i.id), ...r.sizes.get(i.id) }));
const base = { spacing: 'normal' as const, startId: 'n0' };

it('uses the direction asked for', () => {
  const { items, links } = chain(4);
  const r = smartLayout(items, links, { ...base, direction: 'TB', screen: wide });
  expect(r.direction).toBe('TB');
  const ys = apply(items, r).map((i) => i.y);
  expect(ys).toEqual([...ys].sort((a, b) => a - b));
  expect(new Set(ys).size).toBe(4);
});

it('picks the direction that scores better, which follows the screen shape', () => {
  const { items, links } = chain(8);
  for (const [screen, expected] of [[wide, 'LR'], [tall, 'TB']] as const) {
    const run = (direction: 'auto' | 'LR' | 'TB') => smartLayout(items, links, { ...base, direction, screen });
    const score = (r: LayoutResult) => scoreLayout(items, links, r, screen);
    expect(run('auto').direction).toBe(expected);
    expect(score(run('auto'))).toBe(Math.min(score(run('LR')), score(run('TB'))));
  }
});

it.each(['auto', 'LR', 'TB'] as const)('moves nothing when tidying a tidied board (%s)', (direction) => {
  const items = [
    item('n0', 40, 90), item('n1', 0, 0), item('n2', 10, 10), item('n3', 20, 20), item('lone', 30, 30),
    item('s', 700, 700, { type: 'sectionNode', width: 400, height: 300 }),
    item('c1', 40, 40, { parentId: 's' }), item('c2', 60, 60, { parentId: 's' }),
    item('note', 40, -40, { type: 'commentNode', width: 250, height: 100 }),
  ];
  const links = [link('n0', 'n1'), link('n0', 'n2'), link('n1', 'n3'), link('n2', 'n3'), link('n3', 'n0'), link('n3', 'c1'), link('c1', 'c2')];
  const first = smartLayout(items, links, { ...base, direction, screen: wide });
  const tidied = apply(items, first);
  expect(boardOverlaps(items, first)).toEqual([]);
  const second = smartLayout(tidied, links, { ...base, direction, screen: wide });
  expect(apply(tidied, second)).toEqual(tidied);
});

it('handles 300 nodes quickly', () => {
  const items = Array.from({ length: 300 }, (_, i) => item(`n${i}`, (i % 20) * 30, Math.floor(i / 20) * 30));
  const links = items.slice(1).map((it_, i) => link(`n${Math.floor(i / 2)}`, it_.id));
  const started = performance.now();
  smartLayout(items, links, { ...base, direction: 'auto', screen: wide });
  expect(performance.now() - started).toBeLessThan(2000);
});
