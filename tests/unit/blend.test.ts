import { it, expect } from 'vitest';
import { blend } from '../../src/core/canvas/blend';

it('moves each point of one line toward the other’s', () => {
  const from = [[0, 0], [10, 0]], to = [[0, 20], [10, 40]];
  expect(blend(from, to, 0)).toBe('M0,0 L10,0');
  expect(blend(from, to, 0.5)).toBe('M0,10 L10,20');
  expect(blend(from, to, 1)).toBe('M0,20 L10,40');
});
