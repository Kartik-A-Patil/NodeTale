import { it, expect } from 'vitest';
import { TauriStorageAdapter } from '../../src/services/storage/TauriStorageAdapter';

// Stands in for the Rust side, which has its own tests (cargo test).
const desktop = () => {
  const projects = new Map<string, string>();
  const state = { list: '[]', saved: [] as Record<string, string>[] };
  const call = (async (command: string, args: any, options?: { headers: Record<string, string> }) => {
    await Promise.resolve();
    if (command === 'save_project') projects.set(args.id, args.json);
    if (command === 'load_project') return projects.get(args.id) ?? null;
    if (command === 'all_projects') return [...projects.values(), 'not json'];
    if (command === 'delete_project') projects.delete(args.id);
    if (command === 'load_summaries') return state.list;
    if (command === 'save_summaries') state.list = args.json;
    if (command === 'save_asset') state.saved.push(options!.headers);
  }) as never;
  return { adapter: new TauriStorageAdapter(call), projects, state };
};
const story = (id: string, name = id) => ({ id, name, boards: [], variables: [], assets: [] }) as never;
const listed = async (a: TauriStorageAdapter) => (await a.getProjectSummaries()).map((s) => s.name).sort();

it('saves, lists, loads and deletes stories', async () => {
  const { adapter } = desktop();
  // Both at once: neither may drop the other from the list.
  await Promise.all([adapter.saveProject(story('a', 'One')), adapter.saveProject(story('b', 'Two'))]);
  expect(await listed(adapter)).toEqual(['One', 'Two']);
  expect((await adapter.loadProject('a'))?.modifiedAt).toBeGreaterThan(0);
  expect(await adapter.loadProject('nothing')).toBeNull();
  await adapter.deleteProject('a');
  expect(await listed(adapter)).toEqual(['Two']);
});

it('builds the list from the stories when there is none, skipping unreadable ones', async () => {
  const { adapter, projects, state } = desktop();
  projects.set('a', JSON.stringify(story('a', 'Old')));
  expect(await listed(adapter)).toEqual(['Old']);
  expect(JSON.parse(state.list)).toHaveLength(1);
});

it('records a media file’s type, from its name if the browser gave none', async () => {
  const { adapter, state } = desktop();
  await adapter.saveAsset(new File(['x'], 'rain loop.MP3'), 'id 1');
  await adapter.saveAsset(new Blob(['x'], { type: 'image/png' }), 'two');
  expect(state.saved).toEqual([{ id: 'id%201', mime: 'audio%2Fmpeg' }, { id: 'two', mime: 'image%2Fpng' }]);
});
