import { it, expect } from 'vitest';
import { Position } from 'reactflow';
import { arrivalAngle, arrowPath, curveBetween, linePath, middle, straightCurve } from '../../src/core/canvas/curve';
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
