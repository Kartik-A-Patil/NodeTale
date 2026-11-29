// A connection's shape as eight numbers: start, two control points, end. One
// shape for drawing the line, its arrowhead and label, and for morphing.
import { Position } from 'reactflow';

export type Curve = [sx: number, sy: number, c1x: number, c1y: number, c2x: number, c2y: number, tx: number, ty: number];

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

export const straightCurve = (sx: number, sy: number, tx: number, ty: number): Curve =>
  [sx, sy, sx + (tx - sx) / 3, sy + (ty - sy) / 3, sx + ((tx - sx) * 2) / 3, sy + ((ty - sy) * 2) / 3, tx, ty];

/** The direction the line is going as it arrives, in radians. */
export function arrivalAngle([sx, sy, , , c2x, c2y, tx, ty]: Curve): number {
  const dx = tx - c2x, dy = ty - c2y;
  return Math.hypot(dx, dy) > 0.5 ? Math.atan2(dy, dx) : Math.atan2(ty - sy, tx - sx);
}

/** The line itself, stopped inside the arrowhead so it never pokes past the tip. */
export function linePath(c: Curve): string {
  const angle = arrivalAngle(c), cut = ARROW.length * 0.7;
  const dx = Math.cos(angle) * cut, dy = Math.sin(angle) * cut;
  return `M${c[0]},${c[1]} C${c[2]},${c[3]} ${c[4] - dx},${c[5] - dy} ${c[6] - dx},${c[7] - dy}`;
}

/** A triangle with its tip exactly on the end, pointing the way the line arrives. */
export function arrowPath(c: Curve): string {
  const angle = arrivalAngle(c);
  const at = (back: number, side: number) =>
    `${c[6] - Math.cos(angle) * back - Math.sin(angle) * side},${c[7] - Math.sin(angle) * back + Math.cos(angle) * side}`;
  return `M${c[6]},${c[7]} L${at(ARROW.length, ARROW.width / 2)} L${at(ARROW.length, -ARROW.width / 2)} Z`;
}

/** Halfway along, where the label sits. */
export const middle = (c: Curve): [number, number] => [(c[0] + 3 * c[2] + 3 * c[4] + c[6]) / 8, (c[1] + 3 * c[3] + 3 * c[5] + c[7]) / 8];
