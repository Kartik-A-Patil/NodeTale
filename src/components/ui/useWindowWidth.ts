import { useSyncExternalStore } from 'react';

const subscribe = (changed: () => void) => {
  window.addEventListener('resize', changed);
  return () => window.removeEventListener('resize', changed);
};

export const useWindowWidth = () => useSyncExternalStore(subscribe, () => window.innerWidth, () => 1280);

/** Below this the editor is narrow: panels are bottom sheets, submenus open in place. */
export const NARROW = 700;
export const useNarrow = () => useWindowWidth() < NARROW;
/** The room a side panel takes from the left edge (12px margin + w-80). */
export const SIDE_PANEL_SPACE = 332;
/** A bottom sheet's height; the bottom bar sits above it. */
export const SHEET_HEIGHT = '55%';
