// The special moments: opening a story, Tidy flowing, a portal journey, the
// branch map assembling and a Play choice leading on. Each must arrive.
import { openBrowser, sleep } from './browser.mjs';

export async function run({ base, shots, check }) {
  const b = await openBrowser({ shots });
  try {
    await b.goto(base);
    await sleep(1000);
    const pid = await b.ev(`(async () => {
      const m = await import('/src/services/projectImport.ts');
      const s = await import('/src/services/storageService.ts');
      const p = await m.createExampleProject();
      p.name = 'Moments';
      const scene = (id, label, x, y) => ({ id, type: 'elementNode', position: { x, y }, data: { label, content: '<p>Some text.</p>' } });
      p.boards = [
        { id: 'one', name: 'One', nodes: [scene('s', 'Start', 0, 0), scene('a', 'Hall', 20, 30), scene('c', 'Attic', 40, 60)], edges: [{ id: 'e1', source: 's', target: 'a' }, { id: 'e2', source: 'a', target: 'c' }, { id: 'e3', source: 's', target: 'far' }] },
        { id: 'two', name: 'Two', nodes: [scene('far', 'Cellar', 0, 0)], edges: [] },
      ];
      p.activeBoardId = 'one';
      await s.saveProject(p);
      localStorage.removeItem('nodetale:motion');
      return p.id;
    })()`);
    const q = (selector) => `document.querySelector('${selector}')`;
    const node = (id) => q(`.react-flow__node[data-id="${id}"]`);
    const click = async (selector) => { await b.until(`!!${selector}`); await b.click(selector); await sleep(500); };
    const at = (id) => b.ev(`(() => { const m = new DOMMatrix(${node(id)}.style.transform); return Math.round(m.e) + ',' + Math.round(m.f); })()`);

    await b.goto(base);
    await sleep(2000);
    await b.ev(`${q(`[data-story-card="${pid}"]`)}.parentElement.querySelector('button[data-project-index]').click()`);
    await b.until(`!!${node('s')}`);
    await sleep(1200);
    check('opening a story from its card arrives in the editor', await b.ev(`location.pathname.includes('${pid}') && !document.documentElement.dataset.travel`));

    await click(q('[data-action="layout-menu"]'));
    const start = await at('c');
    await b.ev(`${q('[data-action="tidy-board"]')}.click()`);
    // Sample while it flows.
    const seen = [];
    for (let i = 0; i < 14; i++) { await sleep(60); seen.push(await at('c')); }
    await sleep(700);
    const end = await at('c');
    check('Tidy flows nodes through places in between', end !== start && seen.some((p) => p !== start && p !== end), `${start} → ${seen.join(' ')} → ${end}`);
    await click(q('[data-action="layout-cancel"]'));
    await sleep(900);
    check('and Cancel brings them back', (await at('c')) === start, `${await at('c')} / ${start}`);

    await click(q('button[aria-label="Fit the board"]'));
    await sleep(500);
    await b.ev(`${node('s')}.querySelector('[data-portal="out"] [data-action="portal-go"]').click()`);
    await b.until(`!!${node('far')}`);
    await sleep(900);
    check('a portal arrives on the other board, canvas back to normal', await b.ev(`(() => { const c = ${q('[data-story-canvas]')}; return !c.style.opacity && !c.style.transform; })()`));

    const key = async (digit) => { for (const type of ['keyDown', 'keyUp']) await b.send('Input.dispatchKeyEvent', { type, key: digit, code: 'Digit' + digit, windowsVirtualKeyCode: 48 + Number(digit), modifiers: 1 }); await sleep(1500); };
    await click(q('button[aria-haspopup="menu"]'));
    await b.ev(`[...document.querySelectorAll('[role="menuitemradio"]')][0].click()`);
    await sleep(1200);
    const opening = b.ev(`new Promise((resolve) => { const xs = []; const t0 = performance.now(); const tick = () => {
      const box = document.querySelectorAll('svg[aria-label="Branch map"] > g > g[data-at]')[1];
      if (box) xs.push(Number(/-?[0-9.]+/.exec(box.getAttribute('transform'))[0]));
      if (performance.now() - t0 < 3500) setTimeout(tick, 8); else resolve({ places: new Set(xs).size, least: Math.min(...xs), most: Math.max(...xs), last: xs.at(-1) }); }; tick(); })`);
    await sleep(100);
    await key('2');
    await b.until(`!!document.querySelector('svg[aria-label="Branch map"] g g')`);
    await sleep(1500);
    const sprung = await opening;
    check('its boxes spring into place', sprung.places > 5 && sprung.least < sprung.last - 20 && sprung.most > sprung.last + 2, JSON.stringify(sprung));
    check('the branch map assembles and ends fully shown', await b.ev(`[...document.querySelectorAll('svg[aria-label="Branch map"] > g > g')].every((g) => !g.style.opacity)`));
    await key('1');

    await b.ev(`[...document.querySelectorAll('button')].find((x) => x.textContent.trim() === 'Play').click()`);
    await b.until(`!!${q('[data-choice]')}`);
    await sleep(900);
    await b.ev(`(() => { window.__lead = false; new MutationObserver(() => { if (document.querySelector('[data-anim="lead"]')) window.__lead = true; }).observe(document.body, { childList: true }); })()`);
    await b.click(q('[data-choice]'));
    await sleep(900);
    check('a choice leads into the next scene and clears away', await b.ev(`window.__lead && !${q('[data-anim="lead"]')}`));
    await b.shot('moments-play');
    check('no page errors', b.errors.length === 0, b.errors.join(' | '));
  } finally {
    await b.close();
  }
}
