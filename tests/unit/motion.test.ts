import { it, expect } from 'vitest';
import { arrivals, changedIds, magnification, resolveMotion } from '../../src/core/motion/motion';

it('starts full, off when the device asks for less motion, and keeps the author’s choice', () => {
  expect(resolveMotion(null, false)).toBe('full');
  expect(resolveMotion(null, true)).toBe('off');
  expect(resolveMotion('calm', true)).toBe('calm');
  expect(resolveMotion('full', true)).toBe('full');
  expect(resolveMotion('nonsense' as never, false)).toBe('full');
});

const ids = (...x: string[]) => new Set(x);

it('counts only things just added as arrivals', () => {
  expect(arrivals(ids('a', 'b'), ids('a', 'b', 'c'))).toEqual(['c']);
  expect(arrivals(ids('a'), ids('a'))).toEqual([]);
});

it('does not animate a first load, a board swap or a bulk arrival', () => {
  expect(arrivals(null, ids('a'))).toEqual([]);
  expect(arrivals(ids(), ids('a', 'b', 'c'))).toEqual([]);
  expect(arrivals(ids(), ids('a'))).toEqual(['a']); // the first node on an empty board
  expect(arrivals(ids('a', 'b'), ids('x', 'y'))).toEqual([]);
  expect(arrivals(ids('a'), ids('a', ...Array.from({ length: 13 }, (_, i) => `n${i}`)))).toEqual([]);
});

it('finds what an undo or redo changed: moved, edited or brought back, not merely selected', () => {
  const data = { label: 'A' };
  const before = [
    { id: 'a', position: { x: 0, y: 0 }, data },
    { id: 'b', position: { x: 0, y: 0 }, data },
    { id: 'c', position: { x: 0, y: 0 }, data },
  ];
  const after = [
    { id: 'a', position: { x: 5, y: 0 }, data },
    { id: 'b', position: { x: 0, y: 0 }, data: { label: 'B' } },
    { id: 'c', position: { x: 0, y: 0 }, data, selected: true },
    { id: 'd', position: { x: 0, y: 0 }, data },
  ];
  expect(changedIds(before, after)).toEqual(['a', 'b', 'd']);
});

it('magnifies the bar gently and only near the pointer', () => {
  expect(magnification(0)).toBeCloseTo(1.1);
  expect(magnification(45)).toBeCloseTo(1.05);
  expect(magnification(90)).toBe(1);
  expect(magnification(500)).toBe(1);
});
