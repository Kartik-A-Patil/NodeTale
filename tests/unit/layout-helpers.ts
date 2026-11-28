import { Box, Positions } from '../../src/core/layout/types';

export const box = (id: string, x = 0, y = 0, width = 250, height = 150): Box => ({ id, x, y, width, height });

export const intersects = (a: Box, b: Box) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

export const placed = (boxes: Box[], p: Positions): Box[] => boxes.map((b) => ({ ...b, ...p.get(b.id) }));

export const overlapping = (boxes: Box[]): string[] =>
  boxes.flatMap((a, i) => boxes.slice(i + 1).filter((b) => intersects(a, b)).map((b) => `${a.id}/${b.id}`));
