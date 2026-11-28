// Everyday motion: what runs in Full, Calm and Off, and that it only decorates.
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
      p.boards = [{ id: 'one', name: 'Motion', nodes: [scene('s', 'Start', 0, 0), scene('a', 'Hall', 500, 0), scene('c', 'Cellar', 500, 320)], edges: [{ id: 'e1', source: 's', target: 'a' }] }];
      p.activeBoardId = 'one';
      await s.saveProject(p);
      localStorage.removeItem('nodetale:motion');
      return p.id;
    })()`);

    const q = (selector) => `document.querySelector('${selector}')`;
    const node = (id) => q(`.react-flow__node[data-id="${id}"]`);
    const click = async (selector) => { await b.until(`!!${selector}`); await b.click(selector); await sleep(450); };
    const stored = () => b.ev(`(async () => JSON.stringify((await (await import('/src/services/storageService.ts')).loadProject('${pid}')).boards))()`);
    // Every effect that starts is noted, however briefly it runs.
    const watch = () => b.ev(`(() => { window.__effects = []; new MutationObserver((list) => { for (const m of list) {
      if (m.type === 'attributes' && m.target.dataset?.anim) window.__effects.push(m.target.dataset.anim);
      for (const el of m.addedNodes) if (el.dataset?.anim) window.__effects.push(el.dataset.anim);
    } }).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-anim'] }); })()`);
    const effects = async () => { const list = await b.ev(`window.__effects.splice(0)`); return [...new Set(list)].sort().join(); };
    const animationOf = (selector) => b.ev(`getComputedStyle(${selector}).animationName`);
    const open = async () => {
      await b.goto(`${base}/${pid}`);
      await sleep(2500);
      await watch();
      await click(q('button[aria-label="Fit the board"]'));
      await sleep(600);
      await effects();
    };
    const link = async (from, to) => {
      await click(`${node(from)}.querySelector('.nt-node')`);
      await b.key('j', 'KeyJ');
      await b.until(`!!${q('[data-link-search]')}`);
      await click(q(`[data-link-target="${to}"]`));
      await sleep(700);
    };
    const chooseMotion = async (level) => {
      await click(q('[data-action="view-menu"]'));
      await click(q('[data-action="motion-menu"]'));
      await click(q(`[data-motion-choice="${level}"]`));
      for (let i = 0; i < 2; i++) { await b.key('Escape', 'Escape'); await sleep(300); }
    };
    // Where the Scene button and its neighbour are, and how big the Scene button's icon is drawn.
    const hoverBar = async () => {
      const at = await b.center(q('[data-add="elementNode"]'));
      const boxes = () => b.ev(`JSON.stringify(['elementNode', 'conditionNode'].map((t) => { const r = document.querySelector('[data-add="' + t + '"]').getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; }))`);
      await b.mouse('mouseMoved', 5, 300);
      await sleep(250);
      const rest = await boxes();
      await b.mouse('mouseMoved', at.x, at.y);
      await sleep(350);
      const icon = await b.ev(`Number(getComputedStyle(${q('[data-add="elementNode"] > *')}).scale.split(' ')[0]) || 1`);
      const moved = (await boxes()) !== rest;
      await b.mouse('mouseMoved', 5, 300);
      await sleep(300);
      return { icon, moved };
    };

    await open();
    check('motion starts as Full', (await b.ev(`document.documentElement.dataset.motion`)) === 'full');
    check('opening a board animates nothing', await b.ev(`!${q('[data-anim]')}`));

    await sleep(AUTOSAVE_MS);
    const before = await stored();
    await click(`${node('s')}.querySelector('.nt-node')`);
    await sleep(300);
    check('selecting a node sends a thread along its connections', (await effects()).includes('pulse'));
    await sleep(1300);
    check('the thread goes away afterwards', await b.ev(`!${q('.nt-pulse')}`));
    await sleep(AUTOSAVE_MS);
    check('effects save nothing', (await stored()) === before);

    await b.key('Escape', 'Escape');
    await effects();
    await click(q('[data-add="elementNode"]'));
    await sleep(600);
    check('a new node grows in', (await effects()).includes('grow'));
    await link('s', 'c');
    check('a new connection draws itself', (await effects()).includes('draw'));
    await click(q('button[aria-label="Undo"]'));
    await click(q('button[aria-label="Undo"]'));
    await click(q('button[aria-label="Redo"]'));
    await sleep(600);
    await effects();
    await b.key('Escape', 'Escape');
    // Move a node, then undo: the one that moves back is pointed out.
    const from = await b.center(`${node('a')}.querySelector('.nt-node')`);
    await b.mouse('mousePressed', from.x, from.y, 1);
    for (let i = 1; i <= 5; i++) await b.mouse('mouseMoved', from.x + i * 12, from.y + i * 8, 1);
    check('nothing animates while dragging', await b.ev(`!${q('[data-anim]')}`));
    await b.mouse('mouseReleased', from.x + 60, from.y + 40);
    await sleep(500);
    await effects();
    await click(q('button[aria-label="Undo"]'));
    await sleep(300);
    check('undo flashes what it changed', (await effects()).includes('flash'));
    check('and the flash removes itself', await b.until(`!${q('.nt-flash')}`, 4000).then(() => true, () => false));

    await b.click(q('[data-action="view-menu"]'));
    await b.until(`!!${q('[role="menu"]')}`);
    check('a menu grows from its button', (await animationOf(q('[role="menu"]'))) === 'nt-grow-in');
    await b.key('Escape', 'Escape');
    await sleep(450);
    check('and is gone after closing', await b.ev(`!${q('[role="menu"]')}`));

    await b.click(q('button[aria-label^="Variables"]'));
    await b.until(`!!${q('[data-side-panel]')}`);
    check('a side panel slides in', (await animationOf(q('[data-side-panel]'))) === 'nt-panel-in');
    await sleep(400);
    await b.ev(`${q('button[aria-label="Close Variables"]')}.click()`);
    await sleep(40);
    check('and slides out', await b.ev(`!!${q('[data-side-panel][data-closing]')}`));
    await sleep(500);
    check('then is removed', await b.ev(`!${q('[data-side-panel]')}`));

    let bar = await hoverBar();
    check('bar buttons swell toward the pointer without moving', bar.icon > 1.05 && bar.icon <= 1.101 && !bar.moved, JSON.stringify(bar));

    await chooseMotion('calm');
    await effects();
    await click(`${node('s')}.querySelector('.nt-node')`);
    await sleep(400);
    check('Calm sends no thread', !(await effects()).includes('pulse'));
    bar = await hoverBar();
    check('and the bar stays still', bar.icon === 1, JSON.stringify(bar));

    await chooseMotion('off');
    await open();
    check('the choice is remembered', (await b.ev(`document.documentElement.dataset.motion`)) === 'off');
    await click(q('[data-add="elementNode"]'));
    await sleep(500);
    await link('a', 'c');
    check('Off runs no canvas effects', (await effects()) === '');
    await b.click(q('[data-action="view-menu"]'));
    await b.until(`!!${q('[role="menu"]')}`);
    check('and menus appear at once', (await animationOf(q('[role="menu"]'))) === 'none');
    await b.key('Escape', 'Escape');
    await sleep(200);
    await b.ev(`localStorage.removeItem('nodetale:motion')`);
    check('no page errors', b.errors.length === 0, b.errors.join(' | '));
  } finally {
    await b.close();
  }
}
