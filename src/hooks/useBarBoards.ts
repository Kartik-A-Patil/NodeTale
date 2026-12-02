import { useMemo } from 'react';
import { Board } from '../models/story';

/**
 * The boards for the top bar's menu, the same array until something it shows
 * changes: saving makes new board objects every few seconds.
 */
export function useBarBoards(boards: Board[]): Board[] {
  const shown = JSON.stringify(boards.map(({ nodes, edges: _edges, ...board }) => [board, nodes.length]));
  return useMemo(() => boards, [shown]); // eslint-disable-line react-hooks/exhaustive-deps
}
