import type { Project } from '../../models/story';

/** Only what the engine reads, so media and covers aren't copied to the worker. */
export const engineProject = ({ variables, boards, activeBoardId }: Project): Project =>
  ({ variables, activeBoardId, boards: boards.map(({ id, name, nodes, edges }) => ({ id, name, nodes, edges })) }) as Project;
