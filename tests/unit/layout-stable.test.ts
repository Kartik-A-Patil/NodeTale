// Random boards, seeded so a failure repeats.
import { it, expect } from 'vitest';
import { layoutBoard, SECTION_PADDING } from '../../src/core/layout/boardLayout';
import { distribute } from '../../src/core/layout/arrange';
import { Direction, Item, LayoutResult, Link, Spacing } from '../../src/core/layout/types';
import { boardOverlaps, box, item } from './layout-helpers';

function board(seed: number) {
  let s = seed + 1;
  const rand = (n: number) => { s = (s * 48271) % 2147483647; return s % n; };
  const items: Item[] = [item('s', rand(1500), rand(1000), { type: 'sectionNode', width: 400 + rand(600), height: 300 + rand(500) })];
  for (let i = 0; i < 7; i++) items.push(item(`n${i}`, rand(1800), rand(1200), { width: 150 + rand(250), height: 80 + rand(300) }));
  for (let i = 0; i < 3; i++) items.push(item(`c${i}`, rand(600), rand(500), { parentId: 's', width: 200, height: 100 }));
  for (let i = 0; i < 3; i++) items.push(item(`m${i}`, rand(2200), rand(1500), { type: 'commentNode', width: 250, height: 100 }));
  items.push(item('inner-note', rand(600), rand(500), { parentId: 's', type: 'commentNode', width: 200, height: 80 }));
  const ids = ['n0', 'n1', 'n2', 'n3', 'n4', 'c0', 'c1', 'c2'];
  const links: Link[] = Array.from({ length: 8 }, () => ({ source: ids[rand(ids.length)], target: ids[rand(ids.length)] }));
  return { items, links };
}
const apply = (items: Item[], r: LayoutResult) => items.map((i) => ({ ...i, ...r.positions.get(i.id), ...r.sizes.get(i.id) }));
const seeds = Array.from({ length: 120 }, (_, i) => i);
const variants: [Direction, Spacing][] = [['LR', 'normal'], ['TB', 'compact']];

it.each(variants)('tidying twice moves nothing (%s, %s)', (direction, spacing) => {
  const unsettled = seeds.filter((seed) => {
    const { items, links } = board(seed);
    const opts = { direction, spacing, startId: 'n0' };
    const tidied = apply(items, layoutBoard(items, links, opts));
    return layoutBoard(tidied, links, opts).positions.size > 0;
  });
  expect(unsettled).toEqual([]);
});

it.each(variants)('nothing overlaps and everything stays inside its section (%s, %s)', (direction, spacing) => {
  const broken = seeds.filter((seed) => {
    const { items, links } = board(seed);
    const r = layoutBoard(items, links, { direction, spacing, startId: 'n0' });
    const after = apply(items, r);
    const frame = after[0];
    const outside = after.some((i) => i.parentId === 's' && (i.x < SECTION_PADDING || i.y < SECTION_PADDING || i.x + i.width > frame.width || i.y + i.height > frame.height));
    return outside || boardOverlaps(items, r).length > 0;
  });
  expect(broken).toEqual([]);
});

it('spacing evenly leaves room for section titles', () => {
  const boxes = [box('a', 0, 0), { ...box('s', 0, 100), headroom: 40 }, box('c', 0, 200)];
  const p = distribute(boxes, 'vertical');
  expect(p.get('s')!.y - 40).toBeGreaterThanOrEqual(p.get('a')!.y + 150);
});

it('keeps a loose note inside its section when the frame shrinks', () => {
  const items = [
    item('s', 0, 0, { type: 'sectionNode', width: 1000, height: 800 }),
    item('a', 40, 500, { parentId: 's' }), item('b', 700, 600, { parentId: 's' }),
    item('n', 300, 60, { parentId: 's', type: 'commentNode', width: 250, height: 100 }),
  ];
  const r = layoutBoard(items, [{ source: 'a', target: 'b' }], { direction: 'LR', spacing: 'normal' });
  const [frame, , , n] = apply(items, r);
  expect(n.x).toBeGreaterThanOrEqual(SECTION_PADDING);
  expect(n.y).toBeGreaterThanOrEqual(SECTION_PADDING);
  expect(n.y + n.height).toBeLessThanOrEqual(frame.height);
});

it('tidying the same selection twice moves nothing', () => {
  const unsettled = seeds.filter((seed) => {
    const { items, links } = board(seed);
    const opts = { direction: 'LR' as const, spacing: 'normal' as const, only: new Set(['n0', 'n1', 'n2', 'n3']) };
    const tidied = apply(items, layoutBoard(items, links, opts));
    return layoutBoard(tidied, links, opts).positions.size > 0;
  });
  expect(unsettled).toEqual([]);
});

it.each([[-420, 0], [0, -330], [270, 170], [-260, -105]])('leaves room for an annotation arrow beside its node (%i, %i)', (dx, dy) => {
  const items = [item('a', 1000, 1000), item('n', 1000 + dx, 1000 + dy, { type: 'annotationNode', width: 250, height: 100 })];
  const [a, n] = apply(items, layoutBoard(items, [], { direction: 'LR', spacing: 'compact' }));
  // The arrow reaches 45px past the annotation's corner.
  const apart = Math.max(a.x - n.x - n.width, n.x - a.x - a.width, a.y - n.y - n.height, n.y - a.y - a.height);
  expect(apart).toBeGreaterThanOrEqual(45);
});
