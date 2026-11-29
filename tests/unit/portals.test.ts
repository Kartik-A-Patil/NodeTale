// Portals are ordinary connections whose target may be on another board.
import { it, expect } from 'vitest';
import { convertJumps, resolveJump } from '../../src/core/boards/convertJumps';
import { portalChips, isChipEdge, sameBoardPortals } from '../../src/core/boards/portals';
import { boardMap, duplicateBoard, fileBoard, folderGroups, incomingLinks, placeBoard, transferNodes } from '../../src/core/boards/boardOps';
import { StoryRuntime } from '../../src/core/runtime/StoryRuntime';
import { buildStoryGraph } from '../../src/core/graph/storyGraph';
import { linkProblems, validateProject } from '../../src/core/validation/Validator';
import { Project, VariableType } from '../../src/models/story';

const n = (id: string, type = 'elementNode', data: object = {}, x = 0, y = 0): any =>
  ({ id, type, position: { x, y }, data: { label: id, content: `<p>${id}</p>`, ...data } });
const jump = (id: string, to?: string) => n(id, 'jumpNode', to ? { jumpTargetId: to } : {});
const e = (id: string, source: string, target: string, extra: object = {}): any => ({ id, source, target, ...extra });

/** Jumps of every kind: across boards, same board, chained, after a branch and a Set values node, and unfinished. */
const story = (): Project => ({
  id: 'p', name: 'P', assets: [], folders: [], activeBoardId: 'one',
  variables: [{ id: 'v', name: 'gold', type: VariableType.NUMBER, value: 0 }],
  boards: [
    { id: 'one', name: 'One', nodes: [
      n('Start'), n('hall'), jump('j-cross', 'cellar'), jump('j-chain', 'j-chain2'), n('set', 'setNode', { changes: [{ id: 'c', variable: 'gold', op: 'add', value: 5 }] }),
      jump('j-back', 'hall'), n('check', 'conditionNode', { branches: [{ id: 'true', label: 'If', condition: 'gold > 3' }, { id: 'false', label: 'Else', condition: '' }] }),
      jump('j-rich', 'vault'), jump('j-dead'),
    ], edges: [
      e('1', 'Start', 'hall'), e('2', 'hall', 'j-cross'), e('3', 'hall', 'set'), e('4', 'set', 'check'),
      e('5', 'check', 'j-rich', { sourceHandle: 'true' }), e('6', 'check', 'j-back', { sourceHandle: 'false' }),
      e('7', 'hall', 'j-chain', { label: 'My own words', data: { manualLabel: true, effect: 'gold += 1' } }), e('8', 'hall', 'j-dead'),
    ] },
    { id: 'two', name: 'Two', nodes: [n('cellar'), jump('j-chain2', 'vault'), n('vault'), jump('j-home', 'hall')],
      edges: [e('9', 'cellar', 'j-home')] },
  ],
});

/** Every path to a fixed depth: scenes, the choices offered, and gold. */
function transcript(project: Project, path: number[] = [], out: string[] = []): string[] {
  const runtime = new StoryRuntime(project);
  for (const i of path) runtime.choose(runtime.getOptions()[i].edgeId);
  const options = runtime.getOptions();
  out.push(`${path.join('')}|${runtime.getState().currentNode?.id}|${runtime.getState().values.gold}|${options.map((o) => o.label).join()}`);
  // The unfinished jump is a dead end both before and after.
  if (path.length < 4) options.forEach((_, i) => transcript(project, [...path, i], out));
  return out;
}

it('converted stories play exactly as before', () => {
  const { project, converted } = convertJumps(story());
  expect(converted).toBe(6);
  expect(transcript(project)).toEqual(transcript(story()));
});

it('reconnects incoming lines, keeps their rules, and keeps unfinished jumps', () => {
  const { project, unfinished } = convertJumps(story());
  const [one, two] = project.boards;
  const edge = (id: string) => [...one.edges, ...two.edges].find((x) => x.id === id)!;
  expect([edge('2').target, edge('7').target, edge('5').target, edge('6').target, edge('9').target]).toEqual(['cellar', 'vault', 'vault', 'hall', 'hall']);
  expect(edge('5').sourceHandle).toBe('true');
  expect(edge('7').data).toMatchObject({ manualLabel: true, effect: 'gold += 1' });
  expect(edge('6').data).toMatchObject({ portal: 'auto' }); // same board
  expect(edge('2').data?.portal).toBeUndefined();            // another board: always a portal
  expect(unfinished).toBe(1);
  expect(one.nodes.filter((x) => x.type === 'jumpNode').map((x) => x.id)).toEqual(['j-dead']);
  expect(two.nodes.map((x) => x.id)).toEqual(['cellar', 'vault']);
});

it('leaves jumps that loop only through jumps, or that nothing leads into, and changes nothing twice', () => {
  const p = story();
  p.boards[0].nodes.push(jump('loop-a', 'loop-b'), jump('loop-b', 'loop-a'), jump('orphan', 'hall'));
  const first = convertJumps(p).project;
  expect(first.boards[0].nodes.filter((x) => x.type === 'jumpNode').map((x) => x.id).sort()).toEqual(['j-dead', 'loop-a', 'loop-b', 'orphan']);
  const again = convertJumps(first);
  expect(again.converted).toBe(0);
  expect(again.project).toBe(first);
});

it('story analysis follows portals and reports broken and unfinished ones', () => {
  const { project } = convertJumps(story());
  const graph = buildStoryGraph(project);
  expect(graph.reachable.has('vault')).toBe(true);
  expect(graph.unreachable).toEqual([]);
  expect(validateProject(project).map((d) => d.code)).toEqual(['unfinished-portal']);
  project.boards[1].nodes = project.boards[1].nodes.filter((x) => x.id !== 'vault');
  const broken = validateProject(project, { boardIds: ['one'] }).filter((d) => d.code === 'broken-portal');
  expect(broken.map((d) => d.nodeId).sort()).toEqual(['check', 'hall']);
});

it('lists portal chips at both ends', () => {
  const { project } = convertJumps(story());
  const one = portalChips(project, 'one', new Set());
  expect(one.get('hall')!.filter((c) => c.out).map((c) => [c.otherId, c.boardName])).toEqual([['cellar', 'Two'], ['vault', 'Two']]);
  expect(one.get('hall')!.filter((c) => !c.out).map((c) => c.otherId)).toEqual(['cellar']);
  // A same-board connection shown as a portal gets a chip at each end.
  const shown = portalChips(project, 'one', new Set(['6']));
  expect(shown.get('check')!.some((c) => c.out && c.otherId === 'hall')).toBe(true);
  expect(shown.get('hall')!.some((c) => !c.out && c.otherId === 'check')).toBe(true);
});

it('draws a same-board link as a line only while that stays clear', () => {
  const box = (x: number, y = 0) => ({ x, y, width: 250, height: 150 });
  expect(isChipEdge('auto', box(0), box(370), [])).toBe(false);
  expect(isChipEdge('auto', box(0), box(2000), [])).toBe(true);        // far
  expect(isChipEdge('auto', box(900), box(0), [])).toBe(true);         // backwards
  expect(isChipEdge('auto', box(0), box(740), [box(370)])).toBe(true); // crosses a node
  expect(isChipEdge(true, box(0), box(370), [])).toBe(true);
  expect(isChipEdge(undefined, box(0), box(2000), [])).toBe(false);    // ordinary connections stay lines
});

it('moving nodes keeps every connection, turning crossing ones into portals', () => {
  const { project } = convertJumps(story());
  const moved = transferNodes(project, 'one', new Set(['hall', 'set']), 'two', { copy: false, newId: (k) => `${k}-new` });
  const [one, two] = moved.project.boards;
  expect(one.nodes.map((x) => x.id)).toEqual(['Start', 'check', 'j-dead']);
  expect(two.nodes.map((x) => x.id)).toContain('hall');
  // A connection is stored with its source.
  expect(one.edges.map((x) => x.id).sort()).toEqual(['1', '5', '6']);
  expect(two.edges.map((x) => x.id).sort()).toEqual(['2', '3', '4', '7', '8', '9']);
  expect(transcript(moved.project)).toEqual(transcript(project));
});

it('copying nodes gives new ids and leaves the originals alone', () => {
  let i = 0;
  const p = convertJumps(story()).project;
  const { project, ids } = transferNodes(p, 'one', new Set(['hall', 'set']), 'two', { copy: true, newId: (k) => `${k}-${++i}` });
  expect(project.boards[0]).toEqual(p.boards[0]);
  expect(ids).toHaveLength(2);
  const all = project.boards.flatMap((b) => [...b.nodes, ...b.edges]).map((x) => x.id);
  expect(new Set(all).size).toBe(all.length);
});

it('brings a section’s contents when it moves, and places arrivals clear of what is there', () => {
  const p = story();
  p.boards[0].nodes.push({ ...n('sec', 'sectionNode', {}, 0, 0), style: { width: 500, height: 400 } }, { ...n('inside', 'elementNode', {}, 40, 40), parentNode: 'sec' });
  const { project } = transferNodes(p, 'one', new Set(['sec']), 'two', { copy: false, newId: (k) => k });
  const two = project.boards[1];
  expect(two.nodes.find((x) => x.id === 'inside')!.parentNode).toBe('sec');
  expect(two.nodes.find((x) => x.id === 'sec')!.position.x).toBeGreaterThanOrEqual(250);
});

it('duplicates a board with its own ids', () => {
  let i = 0;
  const p = convertJumps(story()).project;
  const out = duplicateBoard(p, 'one', (k) => `${k}-copy${++i}`);
  expect(out.boards).toHaveLength(3);
  const copy = out.boards[1];
  expect(copy.name).toBe('One copy');
  expect(copy.nodes).toHaveLength(p.boards[0].nodes.length);
  const ids = new Set(out.boards.flatMap((b) => b.nodes.map((x) => x.id)));
  expect(ids.size).toBe(out.boards.reduce((s, b) => s + b.nodes.length, 0));
  // Links inside the board point at the copies; links to other boards stay.
  expect(copy.edges.every((x) => copy.nodes.some((m) => m.id === x.source))).toBe(true);
  expect(copy.edges.some((x) => x.target === 'cellar')).toBe(true);
});

it('maps links between boards and what deleting one would break', () => {
  const { project } = convertJumps(story());
  expect(boardMap(project).links.map((l) => [l.from, l.to, l.items.length])).toEqual([['one', 'two', 3], ['two', 'one', 1]]);
  expect(incomingLinks(project, 'two').map((l) => l.sourceId)).toEqual(['check', 'hall', 'hall']);
  project.boards[1].nodes = [];
  expect(boardMap(project).broken.get('one')).toBe(3);
});

it('the play comparison really goes through the converted links', () => {
  const lines = transcript(story());
  for (const scene of ['cellar', 'vault', 'hall']) expect(lines.some((l) => l.includes(`|${scene}|`))).toBe(true);
});

it('keeps a leftover jump working when the jump it pointed at is converted', () => {
  const p = story();
  p.boards[0].nodes.push(jump('orphan', 'j-cross'));
  const out = convertJumps(p).project.boards[0].nodes.find((x) => x.id === 'orphan')!;
  expect((out.data as { jumpTargetId: string }).jumpTargetId).toBe('cellar');
});

it('converts a whole chain whatever order its jumps are stored in', () => {
  const p = story();
  p.boards[0].nodes.push(jump('k3', 'hall'), jump('k2', 'k3'), jump('k1', 'k2'));
  p.boards[0].edges.push(e('10', 'Start', 'k1'));
  const ids = convertJumps(p).project.boards[0].nodes.map((x) => x.id);
  expect(ids.filter((x) => x.startsWith('k'))).toEqual([]);
});

it('reorders boards and files them in folders', () => {
  const p = duplicateBoard(story(), 'two', (k) => `${k}-z`);
  const [a, b, c] = p.boards.map((x) => x.id);
  expect(placeBoard(p, c, a).boards.map((x) => x.id)).toEqual([c, a, b]);
  expect(placeBoard(p, a, null).boards.map((x) => x.id)).toEqual([b, c, a]);
  const filed = fileBoard(p, b, '  Act 1  ');
  expect(filed.boards[1].folder).toBe('Act 1');
  expect('folder' in fileBoard(filed, b, '').boards[1]).toBe(false);
  expect(folderGroups(fileBoard(filed, c, 'Act 1').boards).map((g) => [g.folder, g.boards.map((x) => x.id)])).toEqual([[undefined, [a]], ['Act 1', [b, c]]]);
});

it('loads a play save made before the jumps were converted', () => {
  const before = new StoryRuntime(story());
  const pick = (r: StoryRuntime, edge: string) => expect(r.choose(edge)).not.toBe(false);
  pick(before, '1'); // at hall: its choices lead into jumps
  const atHall = JSON.parse(JSON.stringify(before.snapshot()));
  pick(before, '2'); // through a jump, to the cellar: history now holds jumps
  const atCellar = JSON.parse(JSON.stringify(before.snapshot()));
  const converted = convertJumps(story()).project;

  const resumed = new StoryRuntime(converted);
  expect(resumed.restore(atHall)).toBe(true);
  pick(resumed, '2');
  expect(resumed.getState().currentNode?.id).toBe('cellar');

  const later = new StoryRuntime(converted);
  expect(later.restore(atCellar)).toBe(true);
  expect(later.getState().currentNode?.id).toBe('cellar');
  later.back();
  expect(later.getState().currentNode?.id).toBe('hall');
  pick(later, '2');
  expect(later.getState().currentNode?.id).toBe('cellar');
});

it('stays quick on a big board full of converted jumps', () => {
  const nodes = Array.from({ length: 1500 }, (_, i) => ({ id: `n${i}`, type: 'elementNode', position: { x: (i % 40) * 370, y: Math.floor(i / 40) * 200 }, width: 250, height: 150, data: {} }));
  const edges = Array.from({ length: 300 }, (_, i) => ({ id: `e${i}`, source: `n${i * 3}`, target: `n${i * 3 + 1}`, data: { portal: 'auto' } }));
  sameBoardPortals(nodes, edges);
  // The best of several: a busy machine slows some runs, not the code.
  const times = Array.from({ length: 8 }, () => {
    const started = performance.now();
    sameBoardPortals(nodes, edges);
    return performance.now() - started;
  });
  expect(Math.min(...times)).toBeLessThan(30);
});

it('shows a jump that led back to its own scene as a portal, not an invisible line', () => {
  const p = story();
  p.boards[0].nodes.push(jump('again', 'Start'));
  p.boards[0].edges.push(e('11', 'Start', 'again'));
  expect(convertJumps(p).project.boards[0].edges.find((x) => x.id === '11')!.data).toMatchObject({ portal: true });
});

it('lists link problems from every board, and jumps that only loop among themselves', () => {
  const p = story();
  p.boards[1].nodes.push(jump('loop-a', 'loop-b'), jump('loop-b', 'loop-a'));
  p.boards[1].edges.push(e('12', 'cellar', 'nowhere'));
  const found = linkProblems(convertJumps(p).project).map((d) => `${d.code}:${d.nodeId}:${d.boardId}`).sort();
  expect(found).toEqual(['broken-portal:cellar:two', 'looping-portal:loop-a:two', 'looping-portal:loop-b:two', 'unfinished-portal:j-dead:one']);
});

it('finishes an unfinished portal at once, reconnecting what led into it', () => {
  const p = convertJumps(story()).project;
  const done = resolveJump(p, 'j-dead', 'vault')!;
  expect(done.edges.map((x) => [x.id, x.target])).toEqual([['8', 'vault']]);
  expect(resolveJump(p, 'j-dead', 'Start')!.edges[0].data).toMatchObject({ portal: 'auto' });
  // Nothing leads in: it stays a card with a target.
  p.boards[0].edges = p.boards[0].edges.filter((x) => x.id !== '8');
  expect(resolveJump(p, 'j-dead', 'vault')).toBeNull();
});
