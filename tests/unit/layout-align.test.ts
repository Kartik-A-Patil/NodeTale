import { it, expect } from 'vitest';
import { align, distribute, AlignMode, MIN_GAP } from '../../src/core/layout/arrange';
import { box, overlapping, placed } from './layout-helpers';

const modes: AlignMode[] = ['left', 'center', 'right', 'top', 'middle', 'bottom'];

it('Left edges on a row stacks it without overlap, in left-to-right order', () => {
  const p = align([box('a', 0, 0), box('b', 300, 10), box('c', 600, 20)], 'left');
  expect([...p.values()].every((v) => v.x === 0)).toBe(true);
  expect(p.get('b')!.y).toBeGreaterThanOrEqual(p.get('a')!.y + 150 + MIN_GAP);
  expect(p.get('c')!.y).toBeGreaterThanOrEqual(p.get('b')!.y + 150 + MIN_GAP);
});

it.each(modes)('%s leaves no overlap', (mode) => {
  const boxes = [box('a', 0, 0), box('b', 40, 30, 400, 90), box('c', 500, 20, 180, 600), box('d', 90, 400), box('e', 90, 400)];
  expect(overlapping(placed(boxes, align(boxes, mode)))).toEqual([]);
});

it('keeps already-clear items where they are on the other axis', () => {
  const p = align([box('a', 0, 0), box('b', 70, 500), box('c', 30, 1200)], 'left');
  expect([...p.values()].map((v) => v.y)).toEqual([0, 500, 1200]);
});

it('does not align onto an unselected node', () => {
  const boxes = [box('a', 0, 0), box('b', 600, 600)];
  const wall = box('x', 0, 600);
  const p = align(boxes, 'left', [wall]);
  expect(overlapping([...placed(boxes, p), wall])).toEqual([]);
});

it('leaves room for a section title when it pushes a section', () => {
  const p = align([box('a', 0, 0), { ...box('s', 300, 10), headroom: 40 }], 'left');
  expect(p.get('s')!.y - 40).toBeGreaterThanOrEqual(150);
});

it('spaces evenly with at least the minimum gap when there is no room', () => {
  const boxes = [box('a', 0, 0), box('b', 100, 0), box('c', 200, 0)];
  const p = distribute(boxes, 'horizontal');
  expect(p.get('b')!.x - (p.get('a')!.x + 250)).toBeGreaterThanOrEqual(MIN_GAP);
  expect(p.get('c')!.x - (p.get('b')!.x + 250)).toBeGreaterThanOrEqual(MIN_GAP);
});

it('spaces around an unselected node', () => {
  const boxes = [box('a', 0, 0), box('b', 300, 0), box('c', 1500, 0)];
  const wall = box('x', 700, 0);
  expect(overlapping([...placed(boxes, distribute(boxes, 'horizontal', [wall])), wall])).toEqual([]);
});
