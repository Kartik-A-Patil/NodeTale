import { it, expect } from 'vitest';
import { Position } from 'reactflow';
import { arrivalAngle, arrowPath, connectionCurve, curveBetween, linePath, middle, split, straightCurve } from '../../src/core/canvas/curve';
import { dotCentre } from '../../src/components/edge/handleDots';

const degrees = (r: number) => Math.round((r * 180) / Math.PI);

it('arrives square to the side even with no room to turn', () => {
  // The reported case: from the right, level with the top of the node it ends on.
  const c = curveBetween(1000, 100, Position.Left, 400, 102, Position.Top);
  expect(degrees(arrivalAngle(c))).toBe(90);
  // The turn is long enough to be seen, not squeezed into the last pixel.
  expect(c[7] - c[5]).toBeGreaterThanOrEqual(40);
});

it.each([
  [Position.Left, 0], [Position.Right, 180], [Position.Top, 90], [Position.Bottom, -90],
])('points into a %s side', (side, angle) => {
  const c = curveBetween(0, 0, Position.Right, 300, 200, side);
  expect(Math.abs(degrees(arrivalAngle(c)))).toBe(Math.abs(angle));
});

it('puts the arrow’s tip on the end and stops the line inside the arrowhead', () => {
  const c = curveBetween(0, 0, Position.Right, 300, 0, Position.Left);
  expect(arrowPath(c).startsWith('M300,0 ')).toBe(true);
  const end = linePath(c).split(' ').pop()!.split(',').map(Number);
  expect(end[0]).toBeLessThan(300);
  expect(end[0]).toBeGreaterThan(288);
});

it('puts the label halfway', () => {
  expect(middle(straightCurve(0, 0, 100, 50))).toEqual([50, 25]);
});

it('finds a dot by its connection point, or the first one when asked', () => {
  const dots = 'true:240,29;false:240,77';
  expect(dotCentre(dots, 'false', false)).toEqual({ id: 'false', x: 240, y: 77 });
  expect(dotCentre(dots, null, true)?.y).toBe(29);
  expect(dotCentre(dots, 'gone', false)).toBeUndefined();
  expect(dotCentre('', 'true', true)).toBeUndefined();
});

// Points all along a line of one or two curves.
const along = (c: number[]) => {
  const out: [number, number][] = [];
  for (let o = 0; o + 8 <= c.length; o += 6) {
    for (let i = 0; i <= 100; i++) {
      const t = i / 100, u = 1 - t;
      const at = (k: number) => u * u * u * c[o + k] + 3 * u * u * t * c[o + 2 + k] + 3 * u * t * t * c[o + 4 + k] + t * t * t * c[o + 6 + k];
      out.push([at(0), at(1)]);
    }
  }
  return out;
};

it.each([
  ['below', 80, 330], ['above', 100, -90],
])('goes round its own node to a target behind and %s', (_, tx, ty) => {
  // A node from x 0..240, y 0..140, leaving from a dot on its right edge.
  const node = { top: 0, bottom: 140 };
  const c = connectionCurve(240, ty > 0 ? 70 : 24, Position.Right, tx - 200, ty, ty > 0 ? Position.Top : Position.Bottom, node);
  const inside = along(c).filter(([x, y]) => x > 2 && x < 238 && y > -4 && y < 144);
  expect(inside).toEqual([]);
  expect(c.slice(-2)).toEqual([tx - 200, ty]);
  // The label sits clear of the node too.
  const [lx, ly] = middle(c);
  expect(lx > 240 || lx < 0 || ly < 0 || ly > 140).toBe(true);
});

it('takes the plain curve to a target ahead, or from a side that floats', () => {
  expect(connectionCurve(240, 24, Position.Right, 500, 200, Position.Left, { top: 0, bottom: 140 })).toHaveLength(8);
  expect(connectionCurve(240, 24, Position.Right, 0, 200, Position.Top)).toHaveLength(8);
});

it('splits a curve in two without changing its shape', () => {
  const c = curveBetween(0, 0, Position.Right, 300, 200, Position.Left);
  const two = split(c);
  expect(two).toHaveLength(14);
  expect(two.slice(6, 8)).toEqual(along(c)[50]);
  expect(middle(two)).toEqual(middle(c));
});

it('nests the loops of neighbouring dots so they stay apart', () => {
  const node = { top: 0, bottom: 140 };
  const lanes = [24, 70, 116].map((sy) => connectionCurve(240, sy, Position.Right, -200, 330, Position.Top, node));
  // The higher the dot, the further out it turns and the lower it passes.
  expect(lanes[0][7] - lanes[1][7]).toBeGreaterThanOrEqual(24);
  expect(lanes[1][7] - lanes[2][7]).toBeGreaterThanOrEqual(24);
  // So their labels stack without covering each other.
  expect(lanes.map(middle)).toEqual(lanes.map((c) => [c[6], c[7]]));
  expect(lanes[0][2]).toBeGreaterThan(lanes[2][2]);
});
