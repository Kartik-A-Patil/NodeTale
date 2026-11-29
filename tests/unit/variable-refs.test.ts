import { describe, expect, it, vi } from 'vitest';
import { findUses, nameProblem, renameInHtml, renameInSaves, renameProject } from '../../src/core/variables/projectRefs';
import { renameVariableCommand } from '../../src/core/variables/renameCommand';
import { StoryRuntime } from '../../src/core/runtime/StoryRuntime';
import { interpolateText, firstOutcomeRng } from '../../src/core/runtime/scriptInterpreter';
import { stripScriptBlocks } from '../../src/utils/html';
import { Project, VariableType } from '../../src/models/story';

vi.spyOn(console, 'warn').mockImplementation(() => {});

const scene = (id: string, label: string, content = '') =>
  ({ id, type: 'elementNode', position: { x: 0, y: 0 }, data: { label, content } }) as any;

/** One use of `gold` of every kind, over two boards. */
const story = (): Project =>
  ({
    id: 'p', name: 'p', activeBoardId: 'one', assets: [], folders: [],
    variables: [
      { id: 'g', name: 'gold', type: VariableType.NUMBER, value: 20 },
      { id: 'n', name: 'name', type: VariableType.STRING, value: 'gold' },
    ],
    simulationPresets: [{ id: 'rich', name: 'gold', values: { gold: 100, name: 'x' } }],
    boards: [
      {
        id: 'one', name: 'One',
        nodes: [
          scene('s', 'Start', '<p>You have {{ gold }} gold, {{gold &gt; 5 ? "rich" : "poor"}}.</p><pre><code>gold += 5\nif (gold &gt; 1) {\n  name = "gold"\n}</code></pre>'),
        ],
        edges: [{ id: 'e1', source: 's', target: 'k', data: { condition: 'gold >= 10', effect: 'gold -= 10' } }],
      },
      {
        id: 'two', name: 'Two',
        nodes: [
          { id: 'k', type: 'conditionNode', position: { x: 0, y: 0 }, data: { label: 'Rich?', branches: [{ id: 'y', label: 'If', condition: 'gold > 12' }, { id: 'no', label: 'Else', condition: '' }] } },
          { id: 'v', type: 'setNode', position: { x: 0, y: 0 }, data: { label: 'Pay', changes: [{ id: 'c1', variable: 'gold', op: 'add', value: 3 }, { id: 'c2', variable: 'name', op: 'set', value: 'gold' }] } },
          scene('r', 'Rich', '<p>{{gold}} {{ name }}</p>'),
          scene('q', 'Poor'),
        ],
        edges: [
          { id: 'e2', source: 'k', target: 'v', sourceHandle: 'y' },
          { id: 'e3', source: 'k', target: 'q', sourceHandle: 'no' },
          { id: 'e4', source: 'v', target: 'r' },
        ],
      },
    ],
  }) as any;

describe('renameInHtml', () => {
  const rename = (html: string) => renameInHtml(html, 'gold', 'coins');

  it('changes placeholders and logic blocks, never the story text', () => {
    expect(rename('<p>gold {{gold}}</p><pre><code>gold = 1</code></pre><p>gold</p>'))
      .toBe('<p>gold {{coins}}</p><pre><code>coins = 1</code></pre><p>gold</p>');
  });

  it('keeps entities and quoted strings exactly as written', () => {
    expect(rename('<pre><code>if (gold &lt; 2 &amp;&amp; name == &quot;gold&quot;) { gold = 3 }</code></pre>'))
      .toBe('<pre><code>if (coins &lt; 2 &amp;&amp; name == &quot;gold&quot;) { coins = 3 }</code></pre>');
    expect(rename('{{ gold&nbsp;&gt; 1 ? &#39;gold&#39; : gold }}')).toBe('{{ coins&nbsp;&gt; 1 ? &#39;gold&#39; : coins }}');
  });

  it('leaves highlight spans of older logic blocks in place', () => {
    expect(rename('<pre class="x"><span class="token">gold</span> <span>+=</span> 1</pre>'))
      .toBe('<pre class="x"><span class="token">coins</span> <span>+=</span> 1</pre>');
  });

  it('leaves tags, attributes and a broken placeholder alone', () => {
    const html = '<p data-gold="gold">{{ <b>gold</b> }}</p>';
    expect(rename(html)).toBe(html);
  });
});

describe('findUses', () => {
  it('lists each place a variable is used, on every board', () => {
    expect(findUses(story()).get('gold')!.map((u) => [u.boardId, u.nodeId, u.where])).toEqual([
      ['one', 's', 'text'], ['one', 's', 'script'], ['one', 's', 'choice-condition'], ['one', 's', 'choice-effect'],
      ['two', 'k', 'branch'], ['two', 'v', 'change'], ['two', 'r', 'text'],
    ]);
  });

  it('does not count strings, keys or the text around code', () => {
    expect(findUses(story()).get('name')!.map((u) => [u.nodeId, u.where])).toEqual([['s', 'script'], ['v', 'change'], ['r', 'text']]);
  });

  it('counts a place it cannot read when it mentions the name, and marks it', () => {
    const p = story();
    (p.boards[0].edges[0].data as any).condition = 'gold > "open';
    expect(findUses(p).get('gold')!.find((u) => u.where === 'choice-condition')?.unreadable).toBe(true);
  });
});

describe('nameProblem', () => {
  const p = story();
  const problem = (name: string) => nameProblem(p, 'g', name);

  it.each([
    ['', 'empty'], ['  ', 'empty'], ['2gold', 'invalid'], ['my gold', 'invalid'], ['a.b', 'invalid'],
    ['true', 'reserved'], ['if', 'reserved'], ['else', 'reserved'], ['random', 'reserved'], ['len', 'reserved'], ['constructor', 'reserved'], ['__proto__', 'reserved'],
    ['name', 'duplicate'],
  ])('refuses %j as %s', (name, expected) => expect(problem(name)).toBe(expected));

  it('accepts a free identifier, and the variable keeping its own name', () => {
    expect(problem('coins_2')).toBeNull();
    expect(problem('gold')).toBeNull();
  });

  it('refuses a name that a function parameter would capture', () => {
    const q = story();
    (q.boards[0].edges[0].data as any).effect = 'gold = arrayReduce(bag, (sum, x) => sum + gold, 0)';
    expect(nameProblem(q, 'g', 'sum')).toBe('captured');
  });
});

describe('renameProject', () => {
  const renamed = renameProject(story(), 'g', 'coins');

  it('leaves no use of the old name and keeps every use under the new one', () => {
    expect(findUses(renamed).get('gold')).toBeUndefined();
    expect(findUses(renamed).get('coins')).toHaveLength(7);
    expect(renamed.variables[0].name).toBe('coins');
    expect(renamed.simulationPresets![0]).toEqual({ id: 'rich', name: 'gold', values: { coins: 100, name: 'x' } });
    expect(renamed.variables[1].value).toBe('gold');
  });

  it('keeps unchanged things as the same objects', () => {
    const before = story();
    const after = renameProject(before, 'n', 'title');
    expect(after.boards[1].nodes[0]).toBe(before.boards[1].nodes[0]);
    expect(after.boards[0].edges).toBe(before.boards[0].edges);
  });

  it('leaves uses alone when another variable has the same old name', () => {
    const p = story();
    p.variables.push({ id: 'g2', name: 'gold', type: VariableType.NUMBER, value: 1 });
    const after = renameProject(p, 'g', 'coins');
    expect(after.boards).toEqual(p.boards);
    expect(after.variables[0].name).toBe('coins');
  });

  it('plays identically', () => {
    const play = (project: Project, name: string) => {
      const rt = new StoryRuntime(project, null, firstOutcomeRng);
      const seen: unknown[] = [];
      for (const choice of [null, 'e1']) {
        if (choice) rt.choose(choice);
        const { currentNode, values, errors, trace } = rt.getState();
        const { [name]: money, ...rest } = values;
        const text = interpolateText(stripScriptBlocks((currentNode!.data as any).content ?? ''), values);
        seen.push({ node: currentNode!.id, money, rest, errors, text, options: rt.getOptions().map((o) => [o.edgeId, o.label, o.locked]), steps: trace.map((t) => [t.source, t.nodeId, t.line]) });
      }
      return seen;
    };
    const before = play(story(), 'gold');
    expect(before.at(-1)).toMatchObject({ node: 'r', money: 18, errors: [] });
    expect(play(renamed, 'coins')).toEqual(before);
  });

  it('keeps saved playthroughs playable', () => {
    const rt = new StoryRuntime(story());
    rt.choose('e1');
    const slots = [null, { savedAt: 1, sceneLabel: 'Rich', snapshot: rt.snapshot()! }];
    const [empty, saved] = renameInSaves(slots, 'gold', 'coins');
    expect(empty).toBeNull();
    const after = new StoryRuntime(renamed);
    expect(after.restore(saved!.snapshot)).toBe(true);
    expect(after.getState().values).toEqual({ coins: 18, name: 'gold' });
    after.back();
    expect(after.getState().values.coins).toBe(25);
  });
});

describe('renameVariableCommand', () => {
  /** The editor: the open board's nodes live in canvas state, not in the project. */
  const editor = () => {
    let project = story();
    let nodes: any[] = project.boards[0].nodes;
    let edges: any[] = project.boards[0].edges;
    // The stored copy of the open board lags behind the canvas.
    project = { ...project, boards: [{ ...project.boards[0], nodes: [], edges: [] }, project.boards[1]] };
    const published: [string, string[]][] = [];
    const live = () => ({ ...project, boards: project.boards.map((b) => (b.id === project.activeBoardId ? { ...b, nodes, edges } : b)) });
    const env = {
      ctx: {
        setNodes: (u: any) => { nodes = typeof u === 'function' ? u(nodes) : u; },
        setEdges: (u: any) => { edges = typeof u === 'function' ? u(edges) : u; },
        getNodes: () => nodes,
        getEdges: () => edges,
      },
      setProject: (u: any) => { project = typeof u === 'function' ? u(project) : u; },
      getLiveProject: live,
      publishBoard: (id: string, n: { id: string }[], e: { id: string }[]) => { published.push([id, [...n, ...e].map((x) => x.id)]); },
    };
    return { env, live, published, edit: (fn: (p: Project) => Project) => { project = fn(project); } };
  };

  it('renames the open canvas and the other boards, and publishes only the closed ones', () => {
    const { env, live, published } = editor();
    renameVariableCommand(env, 'g', 'gold', 'coins').execute();
    expect(live()).toEqual(renameProject(story(), 'g', 'coins'));
    expect(published).toEqual([['two', ['k', 'v', 'r']]]);
  });

  it('undo restores everything exactly, including a stale use of the new name', () => {
    const { env, live, published, edit } = editor();
    const stale = scene('z', 'Old', '<p>{{ coins }}</p>');
    edit((p) => ({ ...p, boards: [p.boards[0], { ...p.boards[1], nodes: [...p.boards[1].nodes, stale] }] }));
    const before = structuredClone(live());
    const command = renameVariableCommand(env, 'g', 'gold', 'coins');
    command.execute();
    published.length = 0;
    command.undo();
    expect(live()).toEqual(before);
    expect(published).toEqual([['two', ['k', 'v', 'r']]]);
    command.execute();
    expect(live().variables[0].name).toBe('coins');
  });

  it('undo also renames back text edited since the rename', () => {
    const { env, live, edit } = editor();
    const command = renameVariableCommand(env, 'g', 'gold', 'coins');
    command.execute();
    edit((p) => ({ ...p, boards: p.boards.map((b) => ({ ...b, nodes: b.nodes.map((n: any) => (n.id === 'r' ? { ...n, data: { ...n.data, content: '<p>{{coins}} left</p>' } } : n)) })) }));
    command.undo();
    expect((live().boards[1].nodes.find((n) => n.id === 'r')!.data as any).content).toBe('<p>{{gold}} left</p>');
  });
});
