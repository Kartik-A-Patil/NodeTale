// Working with several boards: the map, board tools, and moving nodes between boards.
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
        { id: 'one', name: 'Chapter 1', nodes: [scene('s', 'Start', 0, 0), scene('hall', 'Hall', 450, 0)], edges: [{ id: 'e1', source: 's', target: 'hall' }, { id: 'e2', source: 'hall', target: 'cellar' }] },
        { id: 'two', name: 'Chapter 2', nodes: [scene('cellar', 'Cellar', 0, 0)], edges: [{ id: 'e3', source: 'cellar', target: 's' }] },
        { id: 'three', name: 'Side story', nodes: [scene('aside', 'Aside', 0, 0)], edges: [] },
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
    const summary = (p) => JSON.stringify(p.boards.map((x) => [x.name, x.folder ?? '', x.nodes.map((n) => n.id).sort()]));
    const altKey = async (digit) => {
      for (const type of ['keyDown', 'keyUp']) await b.send('Input.dispatchKeyEvent', { type, key: digit, code: `Digit${digit}`, windowsVirtualKeyCode: 48 + Number(digit), modifiers: 1 });
      await sleep(1200);
    };

    await altKey('5');
    check('the board map shows every board', await b.ev(`document.querySelectorAll('[data-map-board]').length === 3`));
    check('with the links between them', await b.ev(`!!${q('[data-map-link="one>two"]')} && !!${q('[data-map-link="two>one"]')}`));
    await b.shot('board-map');
    await click(q('[data-map-board="two"]'));
    await sleep(800);
    check('a card opens its board', await b.ev(`!!${node('cellar')}`));
    await click(q('button[aria-haspopup="menu"][aria-label^="View:"]'));
    await b.ev(`[...document.querySelectorAll('[role="menuitemradio"]')][0].click()`);
    await sleep(500);

    // The Boards panel.
    await b.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'b', code: 'KeyB', windowsVirtualKeyCode: 66, modifiers: 1 });
    await b.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'b', code: 'KeyB', windowsVirtualKeyCode: 66, modifiers: 1 });
    await sleep(600);
    const boardAction = async (id, action) => { await click(q(`[data-board-row="${id}"] [data-action="board-menu"]`)); await click(q(`[data-action="${action}"]`)); };
    await boardAction('three', 'board-up');
    let p = await saved();
    check('reordering boards is saved', p.boards.map((x) => x.id).join() === 'one,three,two', summary(p));
    await boardAction('three', 'board-folder');
    await b.type('Extras');
    await b.key('Enter', 'Enter');
    p = await saved();
    check('a board goes into a folder', p.boards.find((x) => x.id === 'three').folder === 'Extras' && (await b.ev(`!!${q('[data-board-folder="Extras"]')}`)), summary(p));
    await boardAction('three', 'board-duplicate');
    p = await saved();
    const copy = p.boards.find((x) => !['one', 'two', 'three'].includes(x.id));
    check('duplicating copies the board with new ids', !!copy && copy.nodes.length === 1 && copy.nodes[0].id !== 'aside', summary(p));
    await boardAction('one', 'board-delete');
    check('deleting says what would break', await b.ev(`${q('dialog[open] [data-breaking]')}?.dataset.breaking === '1'`));
    await b.ev(`[...document.querySelectorAll('dialog[open] button')][0].click()`);
    await sleep(400);
    await boardAction(copy.id, 'board-delete');
    await click(q('[data-action="confirm-delete-board"]'));
    p = await saved();
    check('confirming deletes only that board', p.boards.length === 3 && !p.boards.some((x) => x.id === copy.id), summary(p));

    // Move a scene to another board; its links turn into portals.
    await click(q('[data-board-row="one"] button[aria-current], [data-board-row="one"] button'));
    await sleep(1200);
    await b.ev(`document.querySelector('button[aria-label="Close Boards"]').click()`);
    await sleep(600);
    await click(q('button[aria-label="Fit the board"]'));
    const before = await saved();
    await click(`${node('hall')}.querySelector('.nt-node')`);
    await click(q('button[aria-label="More"]'));
    await click(q('[data-action="palette"]'));
    await b.until(`!!${q('[data-command="move-to-two"]')}`, 4000);
    await b.ev(`${q('[data-command="move-to-two"]')}.scrollIntoView({ block: 'center' })`);
    await click(q('[data-command="move-to-two"]'));
    p = await saved();
    const [one, , two] = [p.boards.find((x) => x.id === 'one'), null, p.boards.find((x) => x.id === 'two')];
    check('moving takes the node to the other board', !one.nodes.some((n) => n.id === 'hall') && two.nodes.some((n) => n.id === 'hall'), summary(p));
    check('its connections stay, now as portals', one.edges.some((e) => e.target === 'hall') && two.edges.some((e) => e.source === 'hall') && (await b.ev(`!!${node('s')}.querySelector('[data-portal="out"][data-to="hall"]')`)));
    await b.shot('board-moved');
    await click(q('button[aria-label="Undo"]'));
    p = await saved();
    check('one undo moves it back', summary(p) === summary(before), `${summary(p)} / ${summary(before)}`);
    // Deleting the board you're on sticks, with no other edit after it.
    await sleep(1200);
    await b.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'b', code: 'KeyB', windowsVirtualKeyCode: 66, modifiers: 1 });
    await b.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'b', code: 'KeyB', windowsVirtualKeyCode: 66, modifiers: 1 });
    await sleep(AUTOSAVE_MS);
    await click(q('[data-board-row="three"] button'));
    await sleep(AUTOSAVE_MS);
    await boardAction('three', 'board-delete');
    await click(q('[data-action="confirm-delete-board"]'));
    p = await saved();
    check('deleting the open board is saved', !p.boards.some((x) => x.id === 'three'), summary(p));

    check('no page errors', b.errors.length === 0, b.errors.join(' | '));
  } finally {
    await b.close();
  }
}
