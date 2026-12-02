import { useCallback, useRef } from 'react';

/**
 * A handler whose identity never changes but which always runs the latest `fn`.
 * For handlers given to the canvas and toolbars: a new one each render made
 * every connection and both bars redraw on every drag step. Call it from events
 * only, not while rendering.
 */
export function useStable<A extends unknown[], R>(fn: (...args: A) => R): (...args: A) => R {
  const latest = useRef(fn);
  latest.current = fn;
  return useCallback((...args: A) => latest.current(...args), []);
}
