// How much room things take on a board. Kept apart from the layout engine so the
// editor can use these without downloading the layout library.
import { Box, Item } from './types';

export const SECTION_PADDING = 40;
/** A section's title sits above its frame. */
export const SECTION_TITLE = 40;
export const SECTION_MIN = { width: 400, height: 300 };
/** Kept around an annotation: with the note gap, room for its 45px arrow. */
const ARROW_ROOM = 32;

/** The room an item takes up: a section's includes its title, an annotation's its arrow. */
export const footprint = (i: Item): Box => {
  const side = i.type === 'annotationNode' ? ARROW_ROOM : 0;
  const top = i.type === 'sectionNode' ? SECTION_TITLE : side;
  return { id: i.id, x: i.x - side, y: i.y - top, width: i.width + 2 * side, height: i.height + top + side };
};
