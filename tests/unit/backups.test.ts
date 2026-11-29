import { it, expect, vi, beforeEach } from 'vitest';

const saved = new Map<string, any>();
vi.mock('../../src/services/storageService', async (original) => ({
  ...(await original<typeof import('../../src/services/storageService')>()),
  saveProject: async (p: any) => { saved.set(p.id, p); },
  deleteProject: async (id: string) => { saved.delete(id); },
}));
const { backUp, markSynced, editedSinceSession, upgradeToPortals } = await import('../../src/services/backups');

const story = (label = 'Start'): any => ({
  id: 'story1', name: 'Mystery', activeBoardId: 'b', variables: [], assets: [], folders: [],
  boards: [{ id: 'b', name: 'Main', edges: [], nodes: [{ id: 's', type: 'elementNode', position: { x: 0, y: 0 }, data: { label, content: '' } }] }],
});

beforeEach(() => { saved.clear(); localStorage.clear(); });

it('keeps one backup per story, replacing the previous one', async () => {
  const first = await backUp(story(), 'before live session');
  expect(first.name.startsWith('Mystery (')).toBe(true); // named after the story, with when/why
  expect(first.id).not.toBe('story1');
  const second = await backUp(story('Changed'), 'before live session');
  expect([...saved.keys()]).toEqual([second.id]);
});

it('spots edits made alone since the last session, ignoring where you were looking', () => {
  expect(editedSinceSession(story())).toBe(true); // no session on record yet: be safe
  markSynced(story());
  expect(editedSinceSession({ ...story(), activeBoardId: 'other', modifiedAt: 99 })).toBe(false);
  expect(editedSinceSession(story('Edited alone'))).toBe(true);
});

const withJump = (): any => ({
  ...story(),
  boards: [{ id: 'b', name: 'Main', edges: [{ id: 'e', source: 's', target: 'j' }], nodes: [
    ...story().boards[0].nodes,
    { id: 't', type: 'elementNode', position: { x: 0, y: 0 }, data: { label: 'T', content: '' } },
    { id: 'j', type: 'jumpNode', position: { x: 0, y: 0 }, data: { label: 'Jump', jumpTargetId: 't' } },
  ] }],
});

it('converting once at a time saves one backup, which stays as it was when opened', async () => {
  const [first, second] = await Promise.all([upgradeToPortals(withJump()), upgradeToPortals(withJump())]);
  expect(second).toBe(first);
  expect(saved.size).toBe(2); // the converted story and one backup
  const backup = [...saved.values()].find((p) => p.id !== 'story1');
  expect(backup.boards[0].nodes.map((n: any) => n.id)).toContain('j');
  expect(await upgradeToPortals(backup)).toBeNull();
  expect(saved.size).toBe(2);
});
