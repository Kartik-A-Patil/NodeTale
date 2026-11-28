// A whole board: sections are tidied inside out and then move as one box each,
// and comments and annotations travel with the node they sit beside.
import { layoutGraph } from './graphLayout';
import { clearest, intersects, slide } from './clear';
import { ArrowDirection, BoardOptions, Box, Item, LayoutResult, Link, Positions } from './types';

export const NOTE_REACH = 300;
export const SECTION_PADDING = 40;
/** A section's title sits above its frame. */
export const SECTION_TITLE = 40;
export const SECTION_MIN = { width: 400, height: 300 };
const NOTE_GAP = 16;

export const isNote = (i: { type: string }) => i.type === 'commentNode' || i.type === 'annotationNode';

/** The room an item takes up: a section's includes its title. */
export const footprint = (i: Item): Box => {
  const title = i.type === 'sectionNode' ? SECTION_TITLE : 0;
  return { id: i.id, x: i.x, y: i.y - title, width: i.width, height: i.height + title };
};

const union = (boxes: Box[]) => {
  const x = Math.min(...boxes.map((b) => b.x));
  const y = Math.min(...boxes.map((b) => b.y));
  return { x, y, width: Math.max(...boxes.map((b) => b.x + b.width)) - x, height: Math.max(...boxes.map((b) => b.y + b.height)) - y };
};

const distance = (a: Box, b: Box) =>
  Math.hypot(Math.max(0, a.x - b.x - b.width, b.x - a.x - a.width), Math.max(0, a.y - b.y - b.height, b.y - a.y - a.height));

/** Each note's nearest neighbour, if one is close enough. */
function attachments(notes: Item[], hosts: Item[]): Map<string, string> {
  const result = new Map<string, string>();
  for (const note of notes) {
    let best: { id: string; d: number } | undefined;
    for (const host of hosts) {
      const d = distance(footprint(note), footprint(host));
      if (d <= NOTE_REACH && (!best || d < best.d)) best = { id: host.id, d };
    }
    if (best) result.set(note.id, best.id);
  }
  return result;
}

/** The note kept where it is beside its host, pushed outward only if it covers something. */
function besideHost(note: Item, host: Box, others: Box[]): Box {
  const box = footprint(note);
  const obstacles = [host, ...others];
  if (!obstacles.some((o) => intersects(box, o))) return box;
  const dx = (box.x + box.width / 2 - host.x - host.width / 2) / (box.width + host.width);
  const dy = (box.y + box.height / 2 - host.y - host.height / 2) / (box.height + host.height);
  const side = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : dy < 0 ? 'up' : 'down';
  return slide(box, obstacles, side, NOTE_GAP);
}

const arrowToward = (note: Box, host: Box): ArrowDirection =>
  `${note.y + note.height / 2 < host.y + host.height / 2 ? 'bottom' : 'top'}-${note.x + note.width / 2 < host.x + host.width / 2 ? 'right' : 'left'}`;

/**
 * Lays out `hosts` with their attached notes as one box each, which reserves the
 * notes' room. Returns new top-left positions for hosts and attached notes.
 */
function arrangeCluster(hosts: Item[], notes: Item[], attached: Map<string, string>, links: Link[], opts: BoardOptions) {
  const clusters = hosts.map((host) => {
    const base = footprint(host);
    const parts = [{ item: host, box: base }];
    for (const note of notes) {
      if (attached.get(note.id) !== host.id) continue;
      parts.push({ item: note, box: besideHost(note, base, parts.slice(1).map((p) => p.box)) });
    }
    return { id: host.id, parts, ...union(parts.map((p) => p.box)) };
  });
  const at = layoutGraph(clusters, links, opts);
  const positions: Positions = new Map();
  const arrows = new Map<string, ArrowDirection>();
  const boxes: Box[] = [];
  for (const cluster of clusters) {
    const to = at.get(cluster.id)!;
    const [host, ...rest] = cluster.parts.map(({ item, box }) => {
      const moved = { ...box, x: to.x + box.x - cluster.x, y: to.y + box.y - cluster.y };
      const title = item.type === 'sectionNode' ? SECTION_TITLE : 0;
      positions.set(item.id, { x: Math.round(moved.x), y: Math.round(moved.y + title) });
      boxes.push(moved);
      return { item, box: moved };
    });
    for (const { item, box } of rest) if (item.type === 'annotationNode') arrows.set(item.id, arrowToward(box, host.box));
  }
  return { positions, arrows, boxes };
}

export function layoutBoard(input: Item[], links: Link[], opts: BoardOptions): LayoutResult {
  // Working copies: positions and section sizes are updated level by level.
  const items = new Map(input.map((i) => [i.id, { ...i }]));
  const arrows = new Map<string, ArrowDirection>();
  for (const i of items.values()) {
    if (i.parentId && items.get(i.parentId)?.type !== 'sectionNode') i.parentId = undefined;
  }
  const depth = (id: string | undefined, seen = new Set<string>()): number => {
    if (!id || seen.has(id)) return 0;
    seen.add(id);
    return 1 + depth(items.get(id)?.parentId, seen);
  };
  const childrenOf = (parent: string | undefined) => [...items.values()].filter((i) => i.parentId === parent);

  /** A link's end as seen from one level: the item there that holds it. */
  const lift = (id: string, level: string | undefined): string | undefined => {
    const seen = new Set<string>();
    for (let i = items.get(id); i && !seen.has(i.id); i = i.parentId ? items.get(i.parentId) : undefined) {
      if (i.parentId === level) return i.id;
      seen.add(i.id);
    }
    return undefined;
  };
  const linksAt = (level: string | undefined) => links.flatMap((l) => {
    const source = lift(l.source, level), target = lift(l.target, level);
    return source && target && source !== target ? [{ ...l, source, target }] : [];
  });
  const startAt = (level: string | undefined) => (opts.startId ? lift(opts.startId, level) : undefined);

  const move = (positions: Positions) => {
    for (const [id, p] of positions) Object.assign(items.get(id)!, p);
  };
  /** Moves `item` to where `box` (its footprint) says. */
  const settle = (item: Item, box: Box) => Object.assign(item, { x: Math.round(box.x), y: Math.round(box.y + (item.y - footprint(item).y)) });
  const requiredSize = (section: Item) => {
    const inside = childrenOf(section.id).map(footprint);
    return {
      width: Math.max(SECTION_MIN.width, ...inside.map((b) => b.x + b.width + SECTION_PADDING)),
      height: Math.max(SECTION_MIN.height, ...inside.map((b) => b.y + b.height + SECTION_PADDING)),
    };
  };

  function tidyLevel(level: string | undefined) {
    const siblings = childrenOf(level);
    const hosts = siblings.filter((i) => !isNote(i));
    const notes = siblings.filter(isNote);
    const attached = attachments(notes, hosts);
    const taken: Box[] = [];
    if (hosts.length) {
      const arranged = arrangeCluster(hosts, notes, attached, linksAt(level), { ...opts, startId: startAt(level) });
      if (level) {
        // Inside a frame, the group starts at the padding.
        const bounds = union(arranged.boxes);
        const dx = SECTION_PADDING - bounds.x, dy = SECTION_PADDING - bounds.y;
        for (const p of arranged.positions.values()) { p.x = Math.round(p.x + dx); p.y = Math.round(p.y + dy); }
        for (const b of arranged.boxes) { b.x += dx; b.y += dy; }
      }
      move(arranged.positions);
      arranged.arrows.forEach((a, id) => arrows.set(id, a));
      taken.push(...arranged.boxes);
    }
    // Notes that belong to no node stay, unless something is now on them.
    for (const note of notes.filter((n) => !attached.has(n.id))) {
      if (level) Object.assign(note, { x: Math.max(note.x, SECTION_PADDING), y: Math.max(note.y, SECTION_PADDING) });
      const box = clearest(footprint(note), taken, NOTE_GAP);
      settle(note, box);
      taken.push(box);
    }
  }

  /** Grows the frames around `level`, moving whatever a grown frame would cover. */
  function growFrames(level: string | undefined) {
    const seen = new Set<string>();
    for (let section = level ? items.get(level) : undefined; section && !seen.has(section.id); section = section.parentId ? items.get(section.parentId) : undefined) {
      seen.add(section.id);
      const need = requiredSize(section);
      if (need.width <= section.width && need.height <= section.height) return;
      Object.assign(section, { width: Math.max(section.width, need.width), height: Math.max(section.height, need.height) });
      const frame = footprint(section);
      const others = childrenOf(section.parentId).filter((i) => i.id !== section!.id);
      const settled = [frame, ...others.filter((i) => !intersects(footprint(i), frame)).map(footprint)];
      for (const other of others.filter((i) => intersects(footprint(i), frame))) {
        const box = clearest(footprint(other), settled, NOTE_GAP);
        settle(other, box);
        settled.push(box);
      }
    }
  }

  function tidySelection(only: Set<string>) {
    const isInside = (i: Item) => {
      const seen = new Set<string>();
      for (let p = i.parentId; p && !seen.has(p); p = items.get(p)?.parentId) {
        if (only.has(p)) return true;
        seen.add(p);
      }
      return false;
    };
    // Items inside a selected section move with it. Of what's left, the largest group.
    const groups = new Map<string | undefined, Item[]>();
    for (const i of items.values()) if (only.has(i.id) && !isInside(i)) groups.set(i.parentId, [...(groups.get(i.parentId) ?? []), i]);
    const group = [...groups.values()].sort((a, b) => b.length - a.length)[0];
    if (!group) return;
    const level = group[0].parentId;
    const hosts = group.filter((i) => !isNote(i));
    if (!hosts.length) return;
    const siblings = childrenOf(level);
    const notes = siblings.filter(isNote);
    const attached = attachments(notes, siblings.filter((i) => !isNote(i)));
    const chosen = new Set(hosts.map((h) => h.id));
    const arranged = arrangeCluster(hosts, notes, new Map([...attached].filter(([, host]) => chosen.has(host))), linksAt(level), { ...opts, startId: startAt(level) });

    const still = siblings.filter((i) => !arranged.positions.has(i.id)).map(footprint);
    let down = 0;
    for (let again = true; again;) {
      again = false;
      for (const box of arranged.boxes) {
        const hit = still.find((o) => intersects({ ...box, y: box.y + down }, o));
        if (hit) {
          down = hit.y + hit.height + NOTE_GAP - box.y;
          again = true;
        }
      }
    }
    for (const p of arranged.positions.values()) p.y += Math.round(down);
    move(arranged.positions);
    arranged.arrows.forEach((a, id) => arrows.set(id, a));
    growFrames(level);
  }

  if (opts.only) tidySelection(opts.only);
  else {
    const sections = [...items.values()].filter((i) => i.type === 'sectionNode' && childrenOf(i.id).length > 0)
      .sort((a, b) => depth(b.id) - depth(a.id));
    for (const section of sections) {
      tidyLevel(section.id);
      Object.assign(section, requiredSize(section));
    }
    tidyLevel(undefined);
  }

  const result: LayoutResult = { positions: new Map(), sizes: new Map(), arrows };
  for (const before of input) {
    const after = items.get(before.id)!;
    if (after.x !== before.x || after.y !== before.y) result.positions.set(before.id, { x: after.x, y: after.y });
    if (after.width !== before.width || after.height !== before.height) result.sizes.set(before.id, { width: after.width, height: after.height });
  }
  return result;
}
