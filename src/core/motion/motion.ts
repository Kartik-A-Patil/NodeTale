// The rules of "story threads" motion, apart from how it's drawn.

export type MotionLevel = 'full' | 'calm' | 'off';
export const MOTION_LEVELS: MotionLevel[] = ['full', 'calm', 'off'];

/** The author's choice wins; without one, a device asking for less motion gets none. */
export const resolveMotion = (stored: MotionLevel | null, reducedMotion: boolean): MotionLevel =>
  stored && MOTION_LEVELS.includes(stored) ? stored : reducedMotion ? 'off' : 'full';

/** More than this at once (a paste, someone joining) is shown without ceremony. */
const MANY = 12;

/** What has just been added: not a first load, a swapped board or a bulk arrival. */
export function arrivals(before: Set<string> | null, now: Set<string>): string[] {
  if (!before) return [];
  const added = [...now].filter((id) => !before.has(id));
  const swapped = before.size > 0 && ![...before].some((id) => now.has(id));
  const filled = before.size === 0 && added.length > 1;
  return swapped || filled || added.length > MANY ? [] : added;
}

interface Placed { id: string; position: { x: number; y: number }; data: unknown }

/** Nodes an undo or redo moved, edited or brought back. */
export function changedIds(before: Placed[], now: Placed[]): string[] {
  const old = new Map(before.map((n) => [n.id, n]));
  const changed = now.filter((n) => {
    const was = old.get(n.id);
    return !was || was.data !== n.data || was.position.x !== n.position.x || was.position.y !== n.position.y;
  }).map((n) => n.id);
  return changed.length > MANY ? [] : changed;
}

export const MAGNIFY = { most: 0.1, reach: 90 };

/** How much a bar button grows with the pointer this far from its middle. */
export const magnification = (distance: number) => 1 + MAGNIFY.most * Math.max(0, 1 - Math.abs(distance) / MAGNIFY.reach);
