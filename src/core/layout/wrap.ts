// "Wrap in a section": a frame around the selection that its nodes become members of.
import { footprint, SECTION_MIN, SECTION_PADDING } from './boardLayout';
import { Item, Positions } from './types';

export interface Wrap {
  /** The section the new one goes inside, if the members share one. */
  parentId?: string;
  members: string[];
  /** Relative to `parentId`, like any node. */
  frame: { x: number; y: number; width: number; height: number };
  /** Members' new positions, relative to the new section: unchanged on screen. */
  positions: Positions;
  /** Selected nodes left out, being in a different section. */
  skipped: number;
}

export function wrapSelection(items: Item[], selected: Set<string>): Wrap | null {
  const byId = new Map(items.map((i) => [i.id, i]));
  const insideSelected = (i: Item) => {
    const seen = new Set<string>();
    for (let p = i.parentId; p && !seen.has(p); p = byId.get(p)?.parentId) {
      if (selected.has(p)) return true;
      seen.add(p);
    }
    return false;
  };
  const groups = new Map<string | undefined, Item[]>();
  for (const i of items) if (selected.has(i.id) && !insideSelected(i)) groups.set(i.parentId, [...(groups.get(i.parentId) ?? []), i]);
  const all = [...groups.values()];
  const group = [...all].sort((a, b) => b.length - a.length)[0];
  if (!group) return null;

  const boxes = group.map(footprint);
  const x = Math.min(...boxes.map((b) => b.x)) - SECTION_PADDING;
  const y = Math.min(...boxes.map((b) => b.y)) - SECTION_PADDING;
  const frame = {
    x, y,
    width: Math.max(SECTION_MIN.width, Math.max(...boxes.map((b) => b.x + b.width)) + SECTION_PADDING - x),
    height: Math.max(SECTION_MIN.height, Math.max(...boxes.map((b) => b.y + b.height)) + SECTION_PADDING - y),
  };
  return {
    parentId: group[0].parentId,
    members: group.map((i) => i.id),
    frame,
    positions: new Map(group.map((i) => [i.id, { x: i.x - x, y: i.y - y }])),
    skipped: all.reduce((n, g) => n + g.length, 0) - group.length,
  };
}
