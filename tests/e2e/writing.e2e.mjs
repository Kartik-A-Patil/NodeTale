// Sections that don't get in the way and fold up, values shown and changed where
// a variable is used, and the Branches view drawing where paths meet again.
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
      const n = (id, type, x, y, data, extra) => ({ id, type, position: { x, y }, data, ...extra });
      p.variables = [{ id: 'g', name: 'gold', type: 'number', value: 5 }, { id: 'k', name: 'has_key', type: 'boolean', value: false },
        { id: 'bag', name: 'bag', type: 'array', value: { elementType: 'string', elements: ['rope'] } }];
      p.boards = [{ id: 'b', name: 'Main', nodes: [
        n('sec', 'sectionNode', 330, -60, { label: 'Act one' }, { style: { width: 640, height: 330 } }),
        n('s', 'elementNode', 0, 0, { label: 'Start', content: '<p>You have {{ gold }} coins.</p><pre><code>bag += "map"</code></pre>' }),
        n('a', 'elementNode', 30, 60, { label: 'Hall', content: '<p>Hall.</p>' }, { parentNode: 'sec' }),
        n('v', 'setNode', 330, 60, { label: 'Reward', changes: [{ id: 'c', variable: 'has_key', op: 'set' }] }, { parentNode: 'sec' }),
        n('z', 'elementNode', 1060, 0, { label: 'Gate', content: '<p>Gate.</p>' }),
      ], edges: [{ id: 'e1', source: 's', target: 'a' }, { id: 'e2', source: 'a', target: 'v' }, { id: 'e3', source: 'v', target: 'z', sourceHandle: 'out' }, { id: 'e4', source: 's', target: 'z' }, { id: 'e5', source: 'z', target: 'a' }] }];
      p.activeBoardId = 'b';
      await s.saveProject(p);
      return p.id;
    })()`);
    await b.goto(`${base}/${pid}`);
    await sleep(2500);
    const q = (selector) => `document.querySelector(${JSON.stringify(selector)})`;
    const node = (id) => `.react-flow__node[data-id="${id}"]`;
    const saved = async (test) => {
      try { await b.until(`(async () => { const p = await (await import('/src/services/storageService.ts')).loadProject('${pid}'); return !!(${test}); })()`, 12000); return true; } catch { return false; }
    };
    const selected = (id) => b.ev(`${q(node(id))}.classList.contains('selected')`);

    // Inside a section.
    const frame = await b.ev(`(() => { const r = ${q(node('sec'))}.getBoundingClientRect(); return { x: r.right - 25, y: r.bottom - 25 }; })()`);
    await b.mouse('mousePressed', frame.x, frame.y, 1);
    await b.mouse('mouseReleased', frame.x, frame.y);
    await sleep(300);
    check('clicking inside a section doesn’t select the section', !(await selected('sec')));
    const r = await b.ev(`(() => { const a = ${q(node('a'))}.getBoundingClientRect(), v = ${q(node('v'))}.getBoundingClientRect(); return { x: a.left - 12, y: a.top - 12, x2: v.right + 8, y2: Math.max(a.bottom, v.bottom) + 8 }; })()`);
    await b.mouse('mousePressed', r.x, r.y, 1);
    for (let i = 1; i <= 6; i++) { await b.mouse('mouseMoved', r.x + ((r.x2 - r.x) * i) / 6, r.y + ((r.y2 - r.y) * i) / 6, 1); await sleep(30); }
    await b.mouse('mouseReleased', r.x2, r.y2);
    await sleep(300);
    check('dragging inside one selects the nodes in it', (await selected('a')) && (await selected('v')) && !(await selected('sec')));
    await b.key('Escape', 'Escape');
    await b.mouse('mousePressed', frame.x, frame.y + 120, 1); await b.mouse('mouseReleased', frame.x, frame.y + 120);
    await sleep(300);
    const title = await b.center(q(`${node('sec')} .nt-section-icon`));
    const left = () => b.ev(`${q(node('sec'))}.getBoundingClientRect().left`);
    const was = await left();
    await b.mouse('mousePressed', title.x, title.y, 1);
    for (let i = 1; i <= 5; i++) { await b.mouse('mouseMoved', title.x + i * 4, title.y, 1); await sleep(30); }
    await b.mouse('mouseReleased', title.x + 20, title.y);
    await sleep(400);
    check('its title still moves it', (await left()) > was + 8);
    await b.shot('section-open');

    await b.click(q(`${node('sec')} [data-action="fold-section"]`));
    await sleep(700);
    const drawn = () => b.ev(`JSON.stringify([...document.querySelectorAll('.react-flow__edge')].map((e) => e.dataset.testid.replace('rf__edge-', '')).sort())`);
    check('collapsing hides what it holds and keeps the ways in and out', await b.ev(`!${q(node('a'))} && !!${q(`${node('sec')} [data-collapsed]`)}`) && (await drawn()) === '["e1","e3","e4","e5"]', await drawn());
    check('a collapsed section is small', await b.ev(`${q(node('sec'))}.offsetHeight < 80`));
    await b.shot('section-collapsed');
    check('and it stays collapsed', await saved(`p.boards[0].nodes.find((n) => n.id === 'sec').data.collapsed`));
    await b.goto(`${base}/${pid}`);
    await sleep(2500);
    await b.click(q(`${node('sec')} [data-action="fold-section"]`));
    await sleep(700);
    check('opening it brings back its size and contents', await b.ev(`!!${q(node('a'))} && ${q(node('sec'))}.offsetWidth === 640 && ${q(node('sec'))}.offsetHeight === 330`), await b.ev(`${q(node('sec'))}.offsetWidth + 'x' + ${q(node('sec'))}.offsetHeight`));

    // A variable's value, where it is used.
    const token = await b.center(q(`${node('s')} .nt-variable-token`));
    await b.mouse('mouseMoved', token.x, token.y);
    await b.until(`!!${q('[data-variable-card] input')}`, 4000).catch(() => {});
    check('pointing at a variable shows its value', await b.ev(`${q('[data-variable-card] input')}?.value === '5'`));
    await b.shot('variable-card');
    const field = await b.center(q('[data-variable-card] input'));
    await b.mouse('mouseMoved', field.x, field.y);
    await b.click(q('[data-variable-card] input'));
    await b.ev(`${q('[data-variable-card] input')}.select()`);
    await b.type('42');
    check('and changes it there', await saved(`p.variables.find((v) => v.id === 'g').value === 42`));
    await b.key('Escape', 'Escape');
    await sleep(300);
    check('Escape closes it', await b.ev(`!${q('[data-variable-card]')}`));

    // True or false is a dropdown.
    await b.click(q(`${node('v')} button[aria-label="has_key value"]`));
    await sleep(400);
    await b.click(`[...document.querySelectorAll('[role="menuitem"]')].find((x) => x.textContent === 'true')`);
    check('true or false is picked from a dropdown', await saved(`p.boards[0].nodes.find((n) => n.id === 'v').data.changes[0].value === true`));
    await b.shot('set-node');

    // The story views.
    const view = async (key) => { for (const type of ['keyDown', 'keyUp']) await b.send('Input.dispatchKeyEvent', { type, key, code: `Digit${key}`, windowsVirtualKeyCode: 48 + Number(key), modifiers: 1 }); await sleep(2000); };
    await view('2');
    check('branches draws paths that meet again and loops, to the scene itself', await b.ev(`document.querySelectorAll('[data-extra="join"]').length === 1 && document.querySelectorAll('[data-extra="loop"]').length === 1 && document.querySelectorAll('[aria-label="Branch map"] text').length > 0 && !/joins|loops to/.test(${q('[aria-label="Branch map"]')}.textContent)`));
    await b.shot('branches');
    await view('4');
    const tree = await b.ev(`${q('[aria-label="Variable state tree"]')}?.textContent ?? ''`);
    check('lists in the state tree read as their items', tree.includes('map') && !tree.includes('[object'), tree.slice(0, 200));
    await b.shot('state-tree');
    await view('1');
    await b.click(`[...document.querySelectorAll('button')].find((x) => x.textContent.trim() === 'Share')`);
    await sleep(1500);
    await b.shot('share');
    check('no page errors', b.errors.length === 0, b.errors.join('; '));
  } finally {
    await b.close();
  }
}
