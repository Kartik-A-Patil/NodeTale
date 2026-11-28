import { it, expect } from 'vitest';
import { layoutBoard, SECTION_PADDING } from '../../src/core/layout/boardLayout';
import { Item, LayoutResult } from '../../src/core/layout/types';
import { boardOverlaps, item } from './layout-helpers';

const opts = { direction: 'LR' as const, spacing: 'normal' as const, startId: 'a' };
const link = (source: string, target: string) => ({ source, target });
const section = (id: string, x = 0, y = 0, extra: Partial<Item> = {}) => item(id, x, y, { type: 'sectionNode', width: 400, height: 300, ...extra });
const note = (id: string, x: number, y: number, extra: Partial<Item> = {}) => item(id, x, y, { type: 'commentNode', width: 250, height: 100, ...extra });
const at = (i: Item, r: LayoutResult) => ({ ...i, ...r.positions.get(i.id), ...r.sizes.get(i.id) });

const fits = (parent: Item, child: Item, r: LayoutResult) => {
  const p = at(parent, r), c = at(child, r);
  expect(c.x).toBeGreaterThanOrEqual(SECTION_PADDING);
  expect(c.y).toBeGreaterThanOrEqual(SECTION_PADDING);
  expect(c.x + c.width).toBeLessThanOrEqual(p.width - SECTION_PADDING);
  expect(c.y + c.height).toBeLessThanOrEqual(p.height - SECTION_PADDING);
};

it('tidies inside a section, fits the frame, and keeps others out of it', () => {
  const items = [section('s', 600, 0), item('c1', 20, 40, { parentId: 's' }), item('c2', 30, 50, { parentId: 's' }), item('a', 0, 0), item('b', 650, 60)];
  const r = layoutBoard(items, [link('a', 'c1'), link('c1', 'c2')], opts);
  expect(boardOverlaps(items, r)).toEqual([]);
  fits(items[0], items[1], r);
  fits(items[0], items[2], r);
  expect(at(items[3], r).x + 250).toBeLessThanOrEqual(at(items[0], r).x);
});

it('handles nested sections innermost first', () => {
  const items = [section('outer'), section('inner', 40, 60, { parentId: 'outer' }), item('x', 10, 10, { parentId: 'inner' }), item('y', 20, 20, { parentId: 'inner' })];
  const r = layoutBoard(items, [link('x', 'y')], opts);
  expect(boardOverlaps(items, r)).toEqual([]);
  fits(items[0], items[1], r);
  fits(items[1], items[2], r);
});

it('keeps an empty section its size', () => {
  const r = layoutBoard([section('s', 0, 0, { width: 700, height: 500 }), item('a', 100, 100)], [], opts);
  expect(r.sizes.has('s')).toBe(false);
});

it('moves a note with its nearest node, on the same side, covering nothing', () => {
  const items = [item('a', 0, 0), item('b', 20, 130), note('n', 20, 10)];
  items[1].y = 600;
  items[2].y = 480;
  const r = layoutBoard(items, [link('a', 'b')], opts);
  const b = at(items[1], r), n = at(items[2], r);
  expect(n.y + n.height).toBeLessThanOrEqual(b.y);
  expect(n.x - b.x).toBe(0);
  expect(b.y - n.y).toBe(120);
  expect(boardOverlaps(items, r)).toEqual([]);
});

it.each([
  ['above-left', -270, -120, 'bottom-right'],
  ['below-right', 270, 170, 'top-left'],
])('turns an annotation arrow toward its node (%s)', (_name, dx, dy, arrow) => {
  const r = layoutBoard([item('a', 500, 500), note('n', 500 + (dx as number), 500 + (dy as number), { type: 'annotationNode' })], [], opts);
  expect(r.arrows.get('n')).toBe(arrow);
});

it('leaves a far note where it is unless something would cover it', () => {
  const clear = layoutBoard([item('a', 0, 0), note('far', 0, 900)], [], opts);
  expect(clear.positions.has('far')).toBe(false);
  // 'b' is laid out to the right of 'a', exactly where this note sits.
  const items = [item('a', 0, 0), item('b', 0, 2000), note('far', 600, 0)];
  const covered = layoutBoard(items, [link('a', 'b')], opts);
  expect(covered.positions.has('far')).toBe(true);
  expect(boardOverlaps(items, covered)).toEqual([]);
});

it('handles empty, single-node and notes-only boards', () => {
  for (const items of [[], [item('a', 5, 5)], [note('m', 0, 0), note('n', 600, 0)]]) {
    expect(layoutBoard(items, [], opts).positions.size).toBe(0);
  }
});

it('treats a missing parent as no parent', () => {
  const items = [item('a', 0, 0, { parentId: 'gone' }), item('b', 10, 10)];
  const r = layoutBoard(items, [link('a', 'b')], opts);
  expect(at(items[1], r).x).toBeGreaterThan(at(items[0], r).x);
});

it('tidies only the selection and does not cover the rest', () => {
  const items = [item('a', 0, 0), item('b', 20, 20), item('x', 380, 0), note('n', 0, -120)];
  const r = layoutBoard(items, [link('a', 'b')], { ...opts, only: new Set(['a', 'b']) });
  expect(r.positions.has('x')).toBe(false);
  expect(r.positions.has('n')).toBe(true);
  expect(boardOverlaps(items, r)).toEqual([]);
});

it('arranges only the largest same-parent group of a mixed selection', () => {
  const items = [section('s', 2000, 0), item('in', 50, 50, { parentId: 's' }), item('a', 0, 0), item('b', 10, 10), item('c', 20, 20)];
  const r = layoutBoard(items, [], { ...opts, only: new Set(['in', 'a', 'b', 'c']) });
  expect(r.positions.has('in')).toBe(false);
  expect(r.positions.size).toBeGreaterThan(0);
});

it('grows a section around a tidied selection and pushes what it would cover', () => {
  const items = [section('s', 0, 0), item('a', 40, 40, { parentId: 's' }), item('b', 50, 50, { parentId: 's' }), item('x', 450, 40)];
  const r = layoutBoard(items, [link('a', 'b')], { ...opts, only: new Set(['a', 'b']) });
  fits(items[0], items[2], r);
  expect(boardOverlaps(items, r)).toEqual([]);
});

it('tidies a selection clear of a node sticking out of its section', () => {
  const items = [
    item('s', 400, 0, { type: 'sectionNode', width: 400, height: 200 }),
    item('out', 40, 106, { parentId: 's' }),
    item('a', 0, 150), item('b', 20, 170), item('c', 40, 190),
  ];
  const links = [link('a', 'b'), link('b', 'c')];
  const r = layoutBoard(items, links, { ...opts, only: new Set(['a', 'b', 'c']) });
  expect(boardOverlaps(items, r)).toEqual([]);
});
