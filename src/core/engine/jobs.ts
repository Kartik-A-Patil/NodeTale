// The heavy, pure work that can run off the page's main thread.
import { analyzeStates, Values } from '../sim/simulate';
import { smartLayout } from '../layout/smartLayout';
import type { Project } from '../../models/story';
import type { Item, Link } from '../layout/types';

export const JOBS = {
  analysis: ({ project, overrides }: { project: Project; overrides?: Values }) => analyzeStates(project, overrides),
  layout: ({ items, links, options }: { items: Item[]; links: Link[]; options: Parameters<typeof smartLayout>[2] }) => smartLayout(items, links, options),
};

export type JobKind = keyof typeof JOBS;
export type JobInput<K extends JobKind> = Parameters<(typeof JOBS)[K]>[0];
export type JobOutput<K extends JobKind> = ReturnType<(typeof JOBS)[K]>;

export const runJob = <K extends JobKind>(kind: K, input: JobInput<K>): JobOutput<K> =>
  (JOBS[kind] as (i: JobInput<K>) => JobOutput<K>)(input);

/** Only what the engine reads, so media and covers aren't copied to the worker. */
export const engineProject = ({ variables, boards, activeBoardId }: Project): Project =>
  ({ variables, activeBoardId, boards: boards.map(({ id, name, nodes, edges }) => ({ id, name, nodes, edges })) }) as Project;
