// A board with damaged data still opens, a locked board can't be edited, and
// sizes that changed during a layout preview are picked up afterwards.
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
      const scene = (id, label, x, y, extra = {}) => ({ id, type: 'elementNode', position: { x, y }, data: { label, content: '<p>Text</p>' }, ...extra });
      p.boards = [{ id: 'board-1', name: 'Small', nodes: [
        scene('s', 'Start', 0, 0), scene('a', 'A', 400, -150), scene('b', 'B', 400, 150),
        scene('orphan', 'Orphan', 0, 400, { parentNode: 'gone', extent: 'parent' }),
      ], edges: [{ id: 'e1', source: 's', target: 'a' }, { id: 'e2', source: 's', target: 'b' }] }];
      p.activeBoardId = 'board-1';
      await s.saveProject(p);
      return p.id;
    })()`);
    await b.goto(`${base}/${pid}`);
    await sleep(2500);
    const node = (id) => `document.querySelector('.react-flow__node[data-id="${id}"]')`;
    check('a node whose section is missing doesn’t break the board', await b.ev(`document.querySelectorAll('.react-flow__node').length === 4`));
    if (!(await b.ev(`!!${node('a')}`))) return;

    const stored = () => b.ev(`(async () => { const s = await import('/src/services/storageService.ts'); return (await s.loadProject('${pid}')).boards[0].nodes.map((n) => n.id).sort().join(); })()`);
    const click = async (selector) => { await b.until(`!!${selector}`); await b.click(selector); await sleep(400); };
    const tidy = async () => {
      await click(`document.querySelector('[data-action="layout-menu"]')`);
      await click(`document.querySelector('[data-action="tidy-board"]')`);
      await b.until(`document.querySelector('[data-layout-preview]')?.dataset.layoutPreview === 'ready'`);
      await sleep(800);
    };

    // A node grows while the preview is up (media loading, say).
    await tidy();
    await b.ev(`${node('a')}.firstElementChild.style.minHeight = '700px'`);
    await sleep(600);
    await click(`document.querySelector('[data-action="layout-cancel"]')`);
    await sleep(800);
    await tidy();
    const overlap = await b.ev(`(() => { const a = ${node('a')}.getBoundingClientRect(), c = ${node('b')}.getBoundingClientRect(); return a.x < c.right && c.x < a.right && a.y < c.bottom && c.y < a.bottom; })()`);
    const height = await b.ev(`${node('a')}.offsetHeight`);
    check('the node is still its new size', height >= 700, `height ${height}`);
    check('the next tidy uses the new size', !overlap);
    await click(`document.querySelector('[data-action="layout-cancel"]')`);
    await sleep(600);

    // Locked: select, copy, then try every way of editing.
    await click(`document.querySelector('button[aria-label="Fit the board"]')`);
    await click(`${node('s')}.querySelector('.nt-node')`);
    await sleep(AUTOSAVE_MS);
    const before = await stored();
    await click(`document.querySelector('[data-action="view-menu"]')`);
    await click(`document.querySelector('[data-action="toggle-lock"]')`);
    await click(`document.querySelector('button[aria-label="More"]')`);
    await click(`document.querySelector('[data-action="palette"]')`);
    const commands = await b.ev(`[...document.querySelectorAll('[data-command]')].map((x) => x.dataset.command)`);
    check('a locked board offers no delete, cut or paste', commands.length > 0 && !commands.some((c) => ['delete', 'cut', 'paste'].includes(c)), commands.slice(0, 8).join(' '));
    await b.ev(`document.querySelector('[role="dialog"][aria-label="Command palette"]').click()`);
    await sleep(300);
    await click(`${node('s')}.querySelector('.nt-node')`);
    await b.key('Delete', 'Delete');
    await sleep(AUTOSAVE_MS);
    check('the Delete key leaves a locked board alone', (await stored()) === before);
    await b.ev(`${node('s')}.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 400, clientY: 300 }))`);
    await sleep(500);
    check('a locked node’s menu offers nothing destructive', await b.ev(`!!document.querySelector('[data-context-menu]') && !document.querySelector('[data-context-menu] [data-danger]')`));
    check('no page errors', b.errors.length === 0, b.errors.join(' | '));
  } finally {
    await b.close();
  }
}
