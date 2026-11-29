// Moving one box out of others' way.
import { Box } from './types';

export const intersects = (a: Box, b: Box) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

export type Side = 'left' | 'right' | 'up' | 'down';

/** `box` pushed toward `side` until it touches none of `obstacles`. */
export function slide(box: Box, obstacles: Box[], side: Side, gap: number): Box {
  let moved = box;
  for (let hit = obstacles.find((o) => intersects(moved, o)); hit; hit = obstacles.find((o) => intersects(moved, o))) {
    moved = side === 'left' ? { ...moved, x: hit.x - gap - moved.width }
      : side === 'right' ? { ...moved, x: hit.x + hit.width + gap }
      : side === 'up' ? { ...moved, y: hit.y - gap - moved.height }
      : { ...moved, y: hit.y + hit.height + gap };
  }
  return moved;
}

const travel = (a: Box, b: Box) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

/** The shortest way out, of the sides allowed. */
export const clearest = (box: Box, obstacles: Box[], gap: number, sides: readonly Side[] = ['right', 'down', 'left', 'up']): Box =>
  sides
    .map((side) => slide(box, obstacles, side, gap))
    .reduce((best, next) => (travel(next, box) < travel(best, box) ? next : best));
