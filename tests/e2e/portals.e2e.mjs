// Portals: old jumps are converted (after a backup), boards link through chips,
// and a link to another board is made by searching.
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
      p.name = 'Portal check';
      const scene = (id, label, x, y) => ({ id, type: 'elementNode', position: { x, y }, data: { label, content: '<p>Text</p>' } });
      const jump = (id, to, x, y) => ({ id, type: 'jumpNode', position: { x, y }, data: { label: 'Jump', ...(to ? { jumpTargetId: to } : {}) } });
      p.boards = [
        { id: 'one', name: 'Chapter 1', nodes: [scene('s', 'Start', 0, 0), scene('hall', 'Hall', 450, 0), jump('j1', 'cellar', 900, 0), jump('j2', null, 900, 300)],
          edges: [{ id: 'e1', source: 's', target: 'hall' }, { id: 'e2', source: 'hall', target: 'j1' }, { id: 'e3', source: 'hall', target: 'j2' }] },
        { id: 'two', name: 'Chapter 2', nodes: [scene('cellar', 'Cellar', 0, 0), scene('attic', 'Attic', 500, 300)], edges: [] },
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
    const story = (name = 'Portal check') => b.ev(`(async () => { const s = await import('/src/services/storageService.ts');
      const all = await s.getProjectSummaries();
      const hit = all.find((x) => x.name.startsWith(${JSON.stringify(name)}));
      return hit ? await s.loadProject(hit.id) : null; })()`);
    const current = async () => (await b.ev(`(async () => (await (await import('/src/services/storageService.ts')).loadProject('${pid}')))()`));

    let p = await current();
    check('jumps are converted when the story opens', p.boards[0].edges.find((x) => x.id === 'e2').target === 'cellar' && !p.boards[0].nodes.some((n) => n.id === 'j1'));
    check('an unfinished jump is kept', p.boards[0].nodes.some((n) => n.id === 'j2'));
    const backup = await story('Portal check (before portals');
    check('the story as it was is saved first', !!backup && backup.boards[0].nodes.some((n) => n.id === 'j1'));
    check('both ends show a portal', await b.ev(`!!${node('hall')}.querySelector('[data-portal="out"][data-to="cellar"]')`));
    await b.shot('portals');

    await click(`${node('hall')}.querySelector('[data-portal="out"] [data-action="portal-go"]')`);
    await sleep(1200);
    check('clicking a portal travels to the other board', await b.ev(`!!${node('cellar')}`));
    check('and the other end leads back', await b.ev(`!!${node('cellar')}?.querySelector('[data-portal="in"][data-to="hall"]')`));
    await b.shot('portals-arrive');
    await click(`${node('cellar')}.querySelector('[data-portal="in"] [data-action="portal-go"]')`);
    await sleep(1200);
    check('going back works', await b.ev(`!!${node('hall')}`));

    // Select a scene and press J: search all boards.
    await click(q('button[aria-label="Fit the board"]'));
    await click(`${node('s')}.querySelector('.nt-node')`);
    await b.key('j', 'KeyJ');
    await b.until(`!!document.querySelector('[data-link-search]')`);
    await b.ev(`document.querySelector('[data-link-search]').focus()`);
    await b.type('attic');
    await sleep(300);
    await click(q('[data-link-target="attic"]'));
    await sleep(AUTOSAVE_MS);
    p = await current();
    check('linking to another board adds a connection on this one', p.boards[0].edges.some((x) => x.source === 's' && x.target === 'attic'));
    check('and shows its portal', await b.ev(`!!${node('s')}.querySelector('[data-portal="out"][data-to="attic"]')`));
    await click(q('button[aria-label="Undo"]'));
    await sleep(600);
    check('undo removes the link', await b.ev(`!${node('s')}.querySelector('[data-portal="out"]')`));
    // Dragging a connection from a scene onto empty canvas offers every board.
    await click(q('button[aria-label="Fit the board"]'));
    const from = await b.center(`${node('s')}.querySelector('[data-handleid="source-bottom"]')`);
    await b.mouse('mouseMoved', from.x, from.y);
    await b.mouse('mousePressed', from.x, from.y, 1);
    for (let i = 1; i <= 12; i++) { await b.mouse('mouseMoved', from.x, from.y + i * 18, 1); await sleep(20); }
    await b.mouse('mouseReleased', from.x, from.y + 216);
    await sleep(600);
    check('dropping a connection on empty canvas offers scenes to link', await b.ev('!!document.querySelector("[data-link-search]")'), await b.ev('document.elementFromPoint(' + from.x + ',' + (from.y + 216) + ').className.toString()'));
    await b.ev('[...document.querySelectorAll("dialog[open] button")].find((x) => !x.dataset.linkTarget)?.click()');
    await sleep(400);
    check('no page errors', b.errors.length === 0, b.errors.join(' | '));
  } finally {
    await b.close();
  }
}
