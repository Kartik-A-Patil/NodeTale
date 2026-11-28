// Portal chips per node, kept outside React state (like node statuses) so a
// node re-renders only when its own chips change.
import { createContext, useContext, useSyncExternalStore } from 'react';
import type { PortalChip } from '../core/boards/portals';

const NONE: PortalChip[] = [];

export function createPortalStore() {
  let chips = new Map<string, PortalChip[]>();
  const listeners = new Set<() => void>();
  return {
    get: (id: string) => chips.get(id) ?? NONE,
    set: (next: Map<string, PortalChip[]>) => {
      // An unchanged list keeps its identity, so its node stays still.
      for (const [id, list] of next) {
        const old = chips.get(id);
        if (old && JSON.stringify(old) === JSON.stringify(list)) next.set(id, old);
      }
      chips = next;
      listeners.forEach((listener) => listener());
    },
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
  };
}

export interface PortalActions {
  /** Go to a node, switching boards if needed. */
  go: (nodeId: string) => void;
  remove: (edgeId: string) => void;
  showAsLine: (edgeId: string) => void;
  /** Choose where an unfinished jump leads. */
  pickJumpTarget: (jumpId: string) => void;
}

export interface Portals {
  store: ReturnType<typeof createPortalStore>;
  actions: PortalActions;
  /** What a connection on this board carries (its choice rules). */
  edgeData: (edgeId: string) => Record<string, unknown> | undefined;
  edgeLabel: (edgeId: string) => string;
}

export const PortalContext = createContext<Portals | null>(null);

export const usePortalContext = () => useContext(PortalContext);

const noSubscribe = () => () => {};

export function useNodeChips(nodeId: string): PortalChip[] {
  const portals = usePortalContext();
  return useSyncExternalStore(portals?.store.subscribe ?? noSubscribe, () => portals?.store.get(nodeId) ?? NONE);
}

export const CHIP_ROW = 30;
/** Room a node's chips take below it. */
export const chipsHeight = (count: number) => (count ? count * CHIP_ROW + 6 : 0);
