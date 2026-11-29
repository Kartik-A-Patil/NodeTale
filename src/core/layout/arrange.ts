// Align and Space evenly. Pure: they take node boxes
// and edges and return new top-left positions; the caller applies them through
// the (undoable) move command.

import { slide } from './clear';
import { Box, Positions } from './types';

export type { Box, Positions };

export type AlignMode = 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom';

export const MIN_GAP = 24;

const room = (b: Box): Box => ({ ...b, y: b.y - (b.headroom ?? 0), height: b.height + (b.headroom ?? 0) });

/** Moves `box` forward along `axis` until it covers none of `obstacles`. */
const pushClear = (box: Box, obstacles: Box[], axis: 'x' | 'y'): Box => {
  const clear = slide(room(box), obstacles.map(room), axis === 'x' ? 'right' : 'down', MIN_GAP);
  return { ...box, x: clear.x, y: clear.y + (box.headroom ?? 0) };
};

/** Lines the boxes up, then separates any that would collide, keeping their order. */
export function align(boxes: Box[], mode: AlignMode, obstacles: Box[] = []): Positions {
  const result: Positions = new Map();
  if (boxes.length < 2) return result;
  const left = Math.min(...boxes.map((b) => b.x));
  const right = Math.max(...boxes.map((b) => b.x + b.width));
  const top = Math.min(...boxes.map((b) => b.y));
  const bottom = Math.max(...boxes.map((b) => b.y + b.height));
  const column = mode === 'left' || mode === 'center' || mode === 'right';
  const axis = column ? 'y' : 'x';
  const other = column ? 'x' : 'y';
  const placed: Box[] = [...obstacles];
  for (const b of [...boxes].sort((p, q) => p[axis] - q[axis] || p[other] - q[other])) {
    const x = mode === 'left' ? left : mode === 'right' ? right - b.width : mode === 'center' ? (left + right) / 2 - b.width / 2 : b.x;
    const y = mode === 'top' ? top : mode === 'bottom' ? bottom - b.height : mode === 'middle' ? (top + bottom) / 2 - b.height / 2 : b.y;
    const to = pushClear({ ...b, x: Math.round(x), y: Math.round(y) }, placed, axis);
    placed.push(to);
    result.set(b.id, { x: Math.round(to.x), y: Math.round(to.y) });
  }
  return result;
}

/** Equal gaps along one axis. The outermost two stay put unless there isn't room. */
export function distribute(boxes: Box[], axis: 'horizontal' | 'vertical', obstacles: Box[] = []): Positions {
  const result: Positions = new Map();
  if (boxes.length < 3) return result;
  const h = axis === 'horizontal';
  const sorted = [...boxes].sort((a, b) => (h ? a.x - b.x : a.y - b.y));
  // Down the page, a section's title counts as part of it.
  const lead = (b: Box) => (h ? 0 : b.headroom ?? 0);
  const length = (b: Box) => (h ? b.width : b.height) + lead(b);
  const start = h ? sorted[0].x : sorted[0].y - lead(sorted[0]);
  const end = Math.max(...sorted.map((b) => (h ? b.x + b.width : b.y + b.height)));
  const total = sorted.reduce((sum, b) => sum + length(b), 0);
  const gap = Math.max(MIN_GAP, (end - start - total) / (sorted.length - 1));
  let cursor = start;
  for (const b of sorted) {
    const to = pushClear(h ? { ...b, x: cursor } : { ...b, y: cursor + lead(b) }, obstacles, h ? 'x' : 'y');
    result.set(b.id, { x: Math.round(to.x), y: Math.round(to.y) });
    cursor = (h ? to.x + to.width : to.y + to.height) + gap;
  }
  return result;
}
