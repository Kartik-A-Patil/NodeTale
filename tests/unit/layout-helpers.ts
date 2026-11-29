import { Box, Item, LayoutResult, Positions } from '../../src/core/layout/types';
import { SECTION_TITLE } from '../../src/core/layout/boardLayout';

export const box = (id: string, x = 0, y = 0, width = 250, height = 150): Box => ({ id, x, y, width, height });

import { intersects } from '../../src/core/layout/clear';

export const placed = (boxes: Box[], p: Positions): Box[] => boxes.map((b) => ({ ...b, ...p.get(b.id) }));

export const overlapping = (boxes: Box[]): string[] =>
  boxes.flatMap((a, i) => boxes.slice(i + 1).filter((b) => intersects(a, b)).map((b) => `${a.id}/${b.id}`));

/** Boxes as they'd sit on the canvas once `result` is applied: absolute, a
 *  section's including the title above it. Returns overlapping pairs, a
 *  section and what's inside it excluded. */
export function boardOverlaps(items: Item[], result: LayoutResult): string[] {
  const byId = new Map(items.map((i) => [i.id, { ...i, ...result.positions.get(i.id), ...result.sizes.get(i.id) }]));
  const ancestors = (id: string): string[] => {
    const p = byId.get(id)!.parentId;
    return p && byId.has(p) ? [p, ...ancestors(p)] : [];
  };
  const boxes = [...byId.values()].map((i) => {
    const chain = ancestors(i.id).map((a) => byId.get(a)!);
    const title = i.type === 'sectionNode' ? SECTION_TITLE : 0;
    return {
      id: i.id,
      x: i.x + chain.reduce((s, a) => s + a.x, 0),
      y: i.y + chain.reduce((s, a) => s + a.y, 0) - title,
      width: i.width,
      height: i.height + title,
    };
  });
  return boxes.flatMap((a, n) => boxes.slice(n + 1)
    .filter((b) => intersects(a, b) && !ancestors(a.id).includes(b.id) && !ancestors(b.id).includes(a.id))
    .map((b) => `${a.id}/${b.id}`));
}

export const item = (id: string, x = 0, y = 0, extra: Partial<Item> = {}): Item => ({ ...box(id, x, y), type: 'elementNode', ...extra });
