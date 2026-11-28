// The bottom bar: three groups and their menus, wrap in a section, path highlight.
import { openBrowser, sleep } from './browser.mjs';

const AUTOSAVE_MS = 3500;

export async function run({ base, shots, check }) {
  const b = await openBrowser({ shots });
  try {
    await b.goto(base);
    await sleep(1000);
    const pid = await b.ev(`(async () => {
      const m = await import('/src/services/projectImport.ts');
      const s = await import('/src/services/storageService.ts');
      const p = await m.createExampleProject();
      const scene = (id, label, x, y) => ({ id, type: 'elementNode', position: { x, y }, data: { label, content: '<p>Text</p>' } });
      p.boards = [{ id: 'board-1', name: 'Small', nodes: [scene('s', 'Start', 0, 0), scene('a', 'A', 450, 0), scene('b', 'B', 900, 0), scene('x', 'Aside', 450, 350)],
        edges: [{ id: 'e1', source: 's', target: 'a' }, { id: 'e2', source: 'a', target: 'b' }, { id: 'e3', source: 's', target: 'x' }] }];
      p.activeBoardId = 'board-1';
      await s.saveProject(p);
      return p.id;
    })()`);
    await b.goto(`${base}/${pid}`);
    await sleep(2500);

    const q = (selector) => `document.querySelector('${selector}')`;
    const node = (id) => q(`.react-flow__node[data-id="${id}"]`);
    const click = async (selector) => { await b.until(`!!${selector}`); await b.click(selector); await sleep(400); };
    const menu = async (trigger, item) => { await click(q(`[data-action="${trigger}"]`)); if (item) await click(q(item)); };
    const escape = async () => { await b.key('Escape', 'Escape'); await sleep(300); };
    const stored = () => b.ev(`(async () => { const s = await import('/src/services/storageService.ts'); return JSON.stringify((await s.loadProject('${pid}')).boards[0].nodes.map((n) => [n.id, n.type, Math.round(n.position.x), Math.round(n.position.y), n.parentNode ?? null]).sort()); })()`);
    const rects = () => b.ev(`['s','a','b','x'].map((id) => { const r = document.querySelector('.react-flow__node[data-id="' + id + '"]').getBoundingClientRect(); return [Math.round(r.x), Math.round(r.y)]; })`);
    const groupLayout = () => b.ev(`(() => { const g = [...document.querySelectorAll('[data-dock-group]')].map((x) => x.getBoundingClientRect());
      const hit = g.some((a, i) => g.slice(i + 1).some((c) => a.x < c.right && c.x < a.right && a.y < c.bottom && c.y < a.bottom));
      return { count: g.length, hit, inside: g.every((r) => r.x >= 0 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1) }; })()`);

    let g = await groupLayout();
    check('the bar is three separate groups', g.count === 3 && !g.hit && g.inside, JSON.stringify(g));
    await b.shot('dock');
    await b.send('Emulation.setDeviceMetricsOverride', { width: 520, height: 800, deviceScaleFactor: 1, mobile: false });
    await sleep(600);
    g = await groupLayout();
    check('on a narrow window the groups wrap without overlapping', g.count === 3 && !g.hit && g.inside, JSON.stringify(g));
    await b.shot('dock-narrow');
    await b.send('Emulation.clearDeviceMetricsOverride');
    await sleep(600);

    // Wrap two nodes: they join the section and stay where they are on screen.
    await click(q('button[aria-label="Fit the board"]'));
    await sleep(500);
    await sleep(AUTOSAVE_MS);
    const before = await stored();
    await click(`${node('a')}.querySelector('.nt-node')`);
    await b.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Control', code: 'ControlLeft', windowsVirtualKeyCode: 17, modifiers: 2 });
    await click(`${node('b')}.querySelector('.nt-node')`);
    await b.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Control', code: 'ControlLeft', windowsVirtualKeyCode: 17 });
    const screen = await rects();
    await menu('layout-menu', '[data-action="wrap-section"]');
    await sleep(AUTOSAVE_MS);
    const wrapped = JSON.parse(await stored());
    const section = wrapped.find((n) => n[1] === 'sectionNode');
    check('wrapping makes the selected nodes members', !!section && ['a', 'b'].every((id) => wrapped.find((n) => n[0] === id)[4] === section[0]), JSON.stringify(wrapped));
    check('wrapping moves nothing on screen', JSON.stringify(await rects()) === JSON.stringify(screen));
    await click(q('button[aria-label="Undo"]'));
    await sleep(AUTOSAVE_MS);
    check('one undo unwraps', (await stored()) === before);

    // Path highlight draws only.
    await menu('view-menu', '[data-action="toggle-highlight"]');
    await click(q('button[aria-label="Fit the board"]'));
    await sleep(500);
    await escape(); // clear the two still selected from wrapping
    await click(`${node('a')}.querySelector('.nt-node')`);
    const classes = await b.ev(`Object.fromEntries(['s','a','b','x'].map((id) => [id, ['nt-before','nt-after','nt-dim'].find((c) => document.querySelector('.react-flow__node[data-id="' + id + '"]').classList.contains(c)) ?? '']))`);
    check('the path in and out is marked and the rest dimmed', classes.s === 'nt-before' && classes.b === 'nt-after' && classes.x === 'nt-dim' && classes.a === '', JSON.stringify(classes));
    check('connections off the path are dimmed', await b.ev(`document.querySelectorAll('.react-flow__edge.nt-dim').length === 1`));
    await b.shot('dock-highlight');
    await sleep(AUTOSAVE_MS);
    check('highlighting saves nothing', (await stored()) === before);
    await menu('view-menu', '[data-action="toggle-highlight"]');
    check('turning it off clears it', await b.ev(`!document.querySelector('.nt-dim, .nt-before, .nt-after')`));

    // The Add menu reaches every other node type.
    await menu('add-menu');
    const types = await b.ev(`[...document.querySelectorAll('[data-add]')].map((x) => x.dataset.add).sort().join()`);
    check('every node type can be added from the bar', types === 'annotationNode,commentNode,conditionNode,elementNode,jumpNode,sectionNode,setNode', types);
    await click(q('[data-add="annotationNode"]'));
    await sleep(AUTOSAVE_MS);
    check('adding from the menu adds a node', JSON.parse(await stored()).some((n) => n[1] === 'annotationNode'));

    // Spacing chosen in the menu is what the preview starts with, and is remembered.
    await menu('layout-menu', '[data-action="layout-spacing"]');
    await click(q('[data-spacing="roomy"]'));
    await escape();
    await b.goto(`${base}/${pid}`);
    await sleep(2500);
    await menu('layout-menu', '[data-action="tidy-board"]');
    await b.until(`document.querySelector('[data-layout-preview]')?.dataset.layoutPreview === 'ready'`);
    check('the chosen spacing is remembered', await b.ev(`document.querySelector('[data-layout-preview] input[value="roomy"]').checked`));
    await click(q('[data-action="layout-cancel"]'));
    check('no page errors', b.errors.length === 0, b.errors.join(' | '));
  } finally {
    await b.close();
  }
}
