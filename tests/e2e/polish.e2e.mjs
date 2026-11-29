// Finding portals, and the smaller things around them.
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
      p.boards = [
        { id: 'one', name: 'Chapter 1', nodes: [scene('s', 'Start', 0, 0), scene('hall', 'Hall', 450, 0),
            { id: 'vals', type: 'setNode', position: { x: 0, y: 350 }, data: { label: 'Reward', changes: [] } },
            { id: 'open', type: 'jumpNode', position: { x: 900, y: 0 }, data: { label: 'Jump' } }],
          edges: [{ id: 'e1', source: 's', target: 'hall' }, { id: 'e2', source: 'hall', target: 'open' }] },
        { id: 'two', name: 'Chapter 2', folder: 'Later', nodes: [scene('cellar', 'Cellar', 0, 0)], edges: [{ id: 'e3', source: 'cellar', target: 's' }, { id: 'e4', source: 'cellar', target: 'gone' }] },
        { id: 'three', name: 'Chapter 3', nodes: [scene('aside', 'Aside', 0, 0)], edges: [] },
      ];
      p.activeBoardId = 'one';
      await s.saveProject(p);
      return p.id;
    })()`);
    await b.goto(`${base}/${pid}`);
    await sleep(2500);

    const q = (selector) => `document.querySelector('${selector}')`;
    const node = (id) => q(`.react-flow__node[data-id="${id}"]`);
    const click = async (selector) => { await b.until(`!!${selector}`); await b.click(selector); await sleep(500); };
    const saved = async () => { await sleep(AUTOSAVE_MS); return b.ev(`(async () => (await (await import('/src/services/storageService.ts')).loadProject('${pid}')))()`); };
    const notice = () => b.ev(`${q('[data-notice]')}?.dataset.notice ?? ''`);
    const fit = async () => { await click(q('button[aria-label="Fit the board"]')); await sleep(500); };
    const escape = async () => { await b.key('Escape', 'Escape'); await sleep(400); };
    const link = async (target) => { await b.until(`!!${q('[data-link-search]')}`); await click(q(`[data-link-target="${target}"]`)); };

    // A Portal button anyone can find.
    await fit();
    await click(q('[data-action="add-portal"]'));
    check('with nothing selected, the Portal button says what to do', (await notice()) === 'portal-help');
    await click(`${node('s')}.querySelector('.nt-node')`);
    await click(q('[data-action="add-portal"]'));
    check('with a scene selected, it searches every board', await b.ev(`!!${q('[data-link-target="aside"]')}`));
    await link('hall');
    check('linking twice says so instead of doing nothing', (await notice()) === 'already-linked');

    await b.ev(`${node('vals')}.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 300, clientY: 300 }))`);
    await sleep(500);
    check('a Set values node’s menu can link it', await b.ev(`!!${q('[data-context-menu] [data-action="menu-link"]')}`));
    await escape();

    // The board switcher groups boards like the Boards panel does.
    await click(q('button[aria-haspopup="menu"]'));
    const order = await b.ev(`[...document.querySelectorAll('[role="menuitemradio"]')].map((x) => x.dataset.board).join()`);
    check('boards are listed in the same order everywhere', order === 'one,three,two', order);
    await escape();

    // Problems on other boards are listed, and lead there.
    await click(q('button[aria-label^="Problems"]'));
    check('broken links on other boards are listed', await b.ev(`!!${q('[data-problem="broken-portal"][data-node="cellar"]')}`));
    await click(q('[data-problem="broken-portal"][data-node="cellar"]'));
    await sleep(1500);
    check('clicking one opens its board', await b.ev(`!!${node('cellar')}`));
    await click(q('[data-problem="unfinished-portal"][data-node="open"]'));
    await sleep(1500);
    await click(q('button[aria-label="Close Problems"]'));

    // An unfinished portal becomes a real one as soon as it has a target.
    await fit();
    await click(`${node('open')}.querySelector('[data-action="choose-target"]')`);
    await link('aside');
    let p = await saved();
    check('choosing a target turns an unfinished jump into a portal at once', p.boards[0].edges.find((x) => x.id === 'e2').target === 'aside' && !p.boards[0].nodes.some((n) => n.id === 'open'));
    await click(q('button[aria-label="Undo"]'));
    p = await saved();
    check('and one undo restores it', p.boards[0].edges.find((x) => x.id === 'e2').target === 'open' && p.boards[0].nodes.some((n) => n.id === 'open'));

    // Deleting something another board links to says so.
    await fit();
    await click(`${node('s')}.querySelector('.nt-node')`);
    await b.key('Delete', 'Delete');
    await sleep(800);
    check('deleting a node other boards link to warns', (await notice()) === 'broke-links');
    await click(q('button[aria-label="Undo"]'));

    // The minimap stays clear of the bar when it wraps.
    await b.send('Emulation.setDeviceMetricsOverride', { width: 520, height: 800, deviceScaleFactor: 1, mobile: false });
    await sleep(600);
    await b.key('m', 'KeyM');
    await sleep(800);
    const clear = await b.ev(`(() => { const m = ${q('.react-flow__minimap')}.getBoundingClientRect(); return [...document.querySelectorAll('[data-dock-group]')].every((g) => { const r = g.getBoundingClientRect(); return r.right <= m.x || m.right <= r.x || r.bottom <= m.y || m.bottom <= r.y; }); })()`);
    check('the minimap doesn’t cover the bar on a narrow window', clear);
    await b.shot('polish-narrow');
    check('no page errors', b.errors.length === 0, b.errors.join(' | '));
  } finally {
    await b.close();
  }
}
