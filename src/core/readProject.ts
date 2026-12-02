// A story from outside the app (an imported file, a share link) is checked here
// before anything uses or saves it. What older files leave out is filled in; a
// file that is damaged is refused, never partly kept.
import type { Project } from '../models/story';

type Bag = Record<string, unknown>;

const isBag = (v: unknown): v is Bag => !!v && typeof v === 'object' && !Array.isArray(v);

const refuse = (why: string): never => {
  throw new Error(`This isn’t a NodeTale project that can be opened: ${why}.`);
};

const bag = (v: unknown, what: string): Bag => (isBag(v) ? v : refuse(`${what} is damaged`));

/** A list that may be left out, but must be a list if it is there. */
const list = (v: unknown, what: string): unknown[] =>
  v === undefined || v === null ? [] : Array.isArray(v) ? v : refuse(`${what} is not a list`);

const text = (v: unknown, what: string): string => (typeof v === 'string' && v ? v : refuse(`${what} is missing`));

/** `value` as a Project, completed in place. Throws with a readable reason. */
export function readProject(value: unknown): Project {
  const project = bag(value, 'the file');
  text(project.name, 'the story’s name');
  const boards = list(project.boards, 'the boards').map((b) => {
    const board = bag(b, 'a board');
    text(board.id, 'a board’s id');
    board.name = typeof board.name === 'string' ? board.name : 'Board';
    board.nodes = list(board.nodes, 'a board’s scenes').map((n) => {
      const node = bag(n, 'a scene');
      text(node.id, 'a scene’s id');
      text(node.type, 'a scene’s kind');
      node.position = isBag(node.position) ? node.position : { x: 0, y: 0 };
      node.data = isBag(node.data) ? node.data : {};
      return node;
    });
    board.edges = list(board.edges, 'a board’s connections').map((e) => {
      const edge = bag(e, 'a connection');
      for (const end of ['id', 'source', 'target']) text(edge[end], `a connection’s ${end}`);
      return edge;
    });
    return board;
  });
  if (!boards.length) refuse('it has no boards');
  project.boards = boards;
  for (const key of ['variables', 'assets', 'folders']) project[key] = list(project[key], `the ${key}`).map((x) => bag(x, `one of the ${key}`));
  if (!boards.some((b) => b.id === project.activeBoardId)) project.activeBoardId = boards[0].id;
  return project as unknown as Project;
}
