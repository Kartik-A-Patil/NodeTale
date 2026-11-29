// A connection's shape as numbers: the start, then two control points and an end
// for each of its one or two curves. One shape for drawing the line, its
// arrowhead and label, and for morphing.
import { Position } from 'reactflow';

export type Curve = number[];

/** The way out of each side. */
export const OUT: Record<Position, [number, number]> = {
  [Position.Left]: [-1, 0],
  [Position.Right]: [1, 0],
  [Position.Top]: [0, -1],
  [Position.Bottom]: [0, 1],
};

export const ARROW = { length: 11, width: 11 };

/**
 * How far a control point sits out from its side. Always far enough that the
 * line visibly leaves and arrives square to the side: with a tiny offset the
 * curve looks flat while the arrowhead points down.
 */
function reach(from: [number, number], to: [number, number], side: [number, number]): number {
  const along = (to[0] - from[0]) * side[0] + (to[1] - from[1]) * side[1];
  const apart = Math.hypot(to[0] - from[0], to[1] - from[1]);
  // Doubling back needs a wide enough turn to go round the node, not through its corner.
  const natural = along >= 0 ? along * 0.5 : Math.max(6.25 * Math.sqrt(-along), Math.min(150, 50 + -along * 0.4));
  return Math.max(natural, Math.min(90, 24 + apart * 0.18));
}

export function curveBetween(sx: number, sy: number, sourceSide: Position, tx: number, ty: number, targetSide: Position): Curve {
  const s = OUT[sourceSide], t = OUT[targetSide];
  const a = reach([sx, sy], [tx, ty], s), b = reach([tx, ty], [sx, sy], t);
  return [sx, sy, sx + s[0] * a, sy + s[1] * a, tx + t[0] * b, ty + t[1] * b, tx, ty];
}

/** How far outside its own node a line passes on its way back. */
const CLEAR = 28;

/**
 * Like curveBetween, but a line leaving rightwards from a fixed dot for a target
 * behind it goes over or under its own node instead of through it.
 */
export function connectionCurve(sx: number, sy: number, sourceSide: Position, tx: number, ty: number, targetSide: Position,
  around?: { top: number; bottom: number }): Curve {
  if (!around || sourceSide !== Position.Right || tx >= sx + 16) return curveBetween(sx, sy, sourceSide, tx, ty, targetSide);
  const up = ty < sy;
  // A dot further from the side being passed takes the wider loop, so neighbours don't share one.
  const extra = Math.max(0, (up ? sy - around.top : around.bottom - sy) - 22) * 0.55;
  const lane = up ? around.top - CLEAR - extra : around.bottom + CLEAR + extra;
  const x = sx - 20, out = sx + 60 + extra;
  return [sx, sy, out, sy, out, lane, x, lane, ...curveBetween(x, lane, Position.Left, tx, ty, targetSide).slice(2)];
}

/** The same shape as two curves, so that any two connections can morph. */
export function split(c: Curve): Curve {
  if (c.length > 8) return c;
  const mid = (a: number[], b: number[]) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const [p0, p1, p2, p3] = [0, 2, 4, 6].map((i) => c.slice(i, i + 2));
  const a = mid(p0, p1), b = mid(p1, p2), d = mid(p2, p3);
  const e = mid(a, b), f = mid(b, d);
  return [...p0, ...a, ...e, ...mid(e, f), ...f, ...d, ...p3];
}

export const straightCurve = (sx: number, sy: number, tx: number, ty: number): Curve =>
  [sx, sy, sx + (tx - sx) / 3, sy + (ty - sy) / 3, sx + ((tx - sx) * 2) / 3, sy + ((ty - sy) * 2) / 3, tx, ty];

/** The direction the line is going as it arrives, in radians. */
export function arrivalAngle(c: Curve): number {
  const [c2x, c2y, tx, ty] = c.slice(-4);
  const dx = tx - c2x, dy = ty - c2y;
  return Math.hypot(dx, dy) > 0.5 ? Math.atan2(dy, dx) : Math.atan2(ty - c[1], tx - c[0]);
}

/** The line itself, stopped inside the arrowhead so it never pokes past the tip. */
export function linePath(c: Curve): string {
  const angle = arrivalAngle(c), cut = ARROW.length * 0.7;
  const back = [Math.cos(angle) * cut, Math.sin(angle) * cut];
  // The last control point and the end move back together.
  const p = c.map((v, i) => (i >= c.length - 4 ? v - back[i % 2] : v));
  let d = `M${p[0]},${p[1]}`;
  for (let i = 2; i + 6 <= p.length; i += 6) d += ` C${p[i]},${p[i + 1]} ${p[i + 2]},${p[i + 3]} ${p[i + 4]},${p[i + 5]}`;
  return d;
}

/** A triangle with its tip exactly on the end, pointing the way the line arrives. */
export function arrowPath(c: Curve): string {
  const angle = arrivalAngle(c);
  const [tx, ty] = c.slice(-2);
  const at = (back: number, side: number) =>
    `${tx - Math.cos(angle) * back - Math.sin(angle) * side},${ty - Math.sin(angle) * back + Math.cos(angle) * side}`;
  return `M${tx},${ty} L${at(ARROW.length, ARROW.width / 2)} L${at(ARROW.length, -ARROW.width / 2)} Z`;
}

/**
 * Where the label sits: halfway along one curve; where the two meet on a looped
 * line, which is clear of its node (and, split, the same halfway point).
 */
export const middle = (c: Curve): [number, number] => {
  if (c.length > 8) return [c[6], c[7]];
  const at = (i: number) => (c[i] + 3 * c[2 + i] + 3 * c[4 + i] + c[6 + i]) / 8;
  return [at(0), at(1)];
};
