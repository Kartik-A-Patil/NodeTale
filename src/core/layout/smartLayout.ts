// "Auto" direction: lay the board out both ways and keep the one that reads better.
import { footprint, layoutBoard } from './boardLayout';
import { intersects } from './clear';
import { BoardOptions, Box, Direction, Item, LayoutResult, Link } from './types';

export type DirectionChoice = Direction | 'auto';
export const WEIGHTS = { overlap: 1_000_000, crossing: 100, length: 0.01, fit: 200 };
type Point = { x: number; y: number };

const turn = (a: Point, b: Point, c: Point) => Math.sign((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x));
const cross = (a: Point, b: Point, c: Point, d: Point) => turn(a, b, c) * turn(a, b, d) < 0 && turn(c, d, a) * turn(c, d, b) < 0;

/** Lower is better. */
export function scoreLayout(items: Item[], links: Link[], result: LayoutResult, screen: { width: number; height: number }): number {
  const byId = new Map(items.map((i) => [i.id, { ...i, ...result.positions.get(i.id), ...result.sizes.get(i.id) }]));
  const chainOf = (id: string) => {
    const chain: string[] = [];
    for (let p = byId.get(id)!.parentId; p && byId.has(p) && !chain.includes(p); p = byId.get(p)!.parentId) chain.push(p);
    return chain;
  };
  const rects = new Map<string, Box>();
  const chains = new Map<string, string[]>();
  for (const i of byId.values()) {
    const chain = chainOf(i.id);
    const box = footprint(i);
    for (const p of chain) {
      box.x += byId.get(p)!.x;
      box.y += byId.get(p)!.y;
    }
    rects.set(i.id, box);
    chains.set(i.id, chain);
  }
  const all = [...rects.values()];
  if (!all.length) return 0;

  let overlaps = 0;
  for (let a = 0; a < all.length; a++) {
    for (let b = a + 1; b < all.length; b++) {
      if (intersects(all[a], all[b]) && !chains.get(all[a].id)!.includes(all[b].id) && !chains.get(all[b].id)!.includes(all[a].id)) overlaps++;
    }
  }

  const segments = links.flatMap((l) => {
    const s = rects.get(l.source), t = rects.get(l.target);
    if (!s || !t) return [];
    // A branch leaves from its right side; everything else floats.
    const from = { x: s.x + s.width * (l.sourceType === 'conditionNode' ? 1 : 0.5), y: s.y + s.height / 2 };
    return [{ ...l, from, to: { x: t.x + t.width / 2, y: t.y + t.height / 2 } }];
  });
  let crossings = 0, length = 0;
  segments.forEach((a, i) => {
    length += Math.hypot(a.to.x - a.from.x, a.to.y - a.from.y);
    for (const b of segments.slice(i + 1)) {
      if (a.source === b.source || a.source === b.target || a.target === b.source || a.target === b.target) continue;
      if (cross(a.from, a.to, b.from, b.to)) crossings++;
    }
  });

  const width = Math.max(...all.map((r) => r.x + r.width)) - Math.min(...all.map((r) => r.x));
  const height = Math.max(...all.map((r) => r.y + r.height)) - Math.min(...all.map((r) => r.y));
  const fit = Math.abs(Math.log(width / height / (screen.width / screen.height)));

  return overlaps * WEIGHTS.overlap + crossings * WEIGHTS.crossing + length * WEIGHTS.length + fit * WEIGHTS.fit;
}

/** Above this many items, laying out both ways takes too long to be worth it. */
export const LARGE_BOARD = 250;

export function smartLayout(
  items: Item[],
  links: Link[],
  opts: Omit<BoardOptions, 'direction'> & { direction: DirectionChoice; screen: { width: number; height: number } },
): LayoutResult & { direction: Direction } {
  // A large board's Auto goes the way the screen is longest.
  const directions: Direction[] = opts.direction !== 'auto' ? [opts.direction]
    : items.length > LARGE_BOARD ? [opts.screen.width >= opts.screen.height ? 'LR' : 'TB'] : ['LR', 'TB'];
  const tried = directions.map((direction) => {
    const result = layoutBoard(items, links, { ...opts, direction });
    return { ...result, direction, score: scoreLayout(items, links, result, opts.screen) };
  });
  const { score: _score, ...best } = tried.reduce((a, b) => (b.score < a.score ? b : a));
  return best;
}
