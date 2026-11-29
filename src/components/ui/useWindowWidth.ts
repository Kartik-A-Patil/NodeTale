import { useSyncExternalStore } from 'react';

const subscribe = (changed: () => void) => {
  window.addEventListener('resize', changed);
  return () => window.removeEventListener('resize', changed);
};

export const useWindowWidth = () => useSyncExternalStore(subscribe, () => window.innerWidth, () => 1280);

/** Below this the editor is narrow: panels are bottom sheets, submenus open in place. */
export const NARROW = 700;
export const useNarrow = () => useWindowWidth() < NARROW;
/** A side panel's width: roomy on a desktop, less on a medium window so the
 *  bottom bar still fits beside it. */
export const sidePanelWidth = (windowWidth: number) => Math.round(Math.min(420, Math.max(320, windowWidth * 0.45)));
/** The room it takes from the left edge, margin included. */
export const sidePanelSpace = (windowWidth: number) => sidePanelWidth(windowWidth) + 12;
/** A bottom sheet's height; the bottom bar sits above it. */
export const SHEET_HEIGHT = '55%';
