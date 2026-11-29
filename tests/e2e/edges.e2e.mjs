// Connections: arrows that match their line, lines that start on the dots,
// a loose line that snaps into place, and jumps that flow.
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
      const n = (id, type, x, y, data) => ({ id, type, position: { x, y }, data });
      const scene = (id, label, x, y) => n(id, 'elementNode', x, y, { label, content: '<p>Some text.</p>' });
      p.boards = [{ id: 'one', name: 'Edges', nodes: [
        n('c', 'conditionNode', 0, 0, { branches: [{ id: 'x', label: 'If', condition: 'true' }, { id: 'y', label: 'Else If', condition: 'false' }, { id: 'z', label: 'Else', condition: '' }] }),
        n('v', 'setNode', 0, 320, { label: 'Reward', changes: [] }),
        scene('a', 'Start', 520, -60), scene('b', 'Below', 520, 240), scene('free', 'Free', 520, 560),
      ], edges: [{ id: 'e1', source: 'c', sourceHandle: 'x', target: 'a' }, { id: 'e2', source: 'c', sourceHandle: 'y', target: 'b' }, { id: 'e3', source: 'c', sourceHandle: 'z', target: 'v' }, { id: 'e4', source: 'v', target: 'b' }] }];
      p.activeBoardId = 'one';
      await s.saveProject(p);
      localStorage.removeItem('nodetale:motion');
      return p.id;
    })()`);
    await b.goto(`${base}/${pid}`);
    await sleep(2800);

    const q = (selector) => `document.querySelector('${selector}')`;
    const node = (id) => q(`.react-flow__node[data-id="${id}"]`);
    const path = (id) => `document.querySelector('[data-testid="rf__edge-${id}"] .react-flow__edge-path')`;
    // How far each line's start is from the middle of its dot, in screen pixels.
    const misses = () => b.ev(`JSON.stringify([['e1','c','x'],['e2','c','y'],['e3','c','z'],['e4','v','out']].map(([edge, from, handle]) => {
      const p = document.querySelector('[data-testid="rf__edge-' + edge + '"] .react-flow__edge-path'); const m = p.getScreenCTM(); const s = p.getPointAtLength(0);
      const start = { x: s.x * m.a + m.e, y: s.y * m.d + m.f };
      const r = document.querySelector('.react-flow__node[data-id="' + from + '"] .react-flow__handle[data-handleid="' + handle + '"]').getBoundingClientRect();
      return Math.round(Math.hypot(start.x - r.x - r.width / 2, start.y - r.y - r.height / 2) * 10) / 10; }))`);
    await b.shot('edges');
    const off = JSON.parse(await misses());
    check('every branch and Set values line starts in the middle of its dot', off.every((d) => d <= 1), off.join());
    const under = await b.ev(`(() => { const g = document.querySelector('[data-testid="rf__edge-e3"] .react-flow__edge-path'); const m = g.getScreenCTM(); const r = ${node('c')}.getBoundingClientRect(); const all = g.getTotalLength();
      return Array.from({ length: 200 }, (_, i) => { const p = g.getPointAtLength(all * i / 199); return [p.x * m.a + m.e, p.y * m.d + m.f]; }).filter(([x, y]) => x > r.left + 3 && x < r.right - 3 && y > r.top + 3 && y < r.bottom - 3).length; })()`);
    check('a branch to a node behind it goes round, not under', under === 0, `${under} points under the node`);
    check('and has no second dot beside it', await b.ev(`!document.querySelector('[data-edge-dot]')`));
    // Arrowheads: one each, in the line's colour, tip on the node's edge.
    const arrows = await b.ev(`JSON.stringify(['e1','e2','e3','e4'].map((id) => { const g = document.querySelector('[data-testid="rf__edge-' + id + '"]'); const line = g.querySelector('.react-flow__edge-path'), arrow = g.querySelector('.nt-arrow');
      return [!!arrow, getComputedStyle(arrow).fill === getComputedStyle(line).stroke, !line.getAttribute('marker-end')]; }))`);
    check('each line draws its own arrowhead in its own colour', JSON.parse(arrows).every((a) => a.every(Boolean)), arrows);

    // Drag a new connection: loose, then snapped onto a node, then made.
    const from = await b.center(`${node('a')}.querySelector('.react-flow__handle[data-handleid="source-bottom"]')`);
    const to = await b.center(`${node('free')}.querySelector('.nt-node')`);
    await b.mouse('mouseMoved', from.x, from.y);
    await b.mouse('mousePressed', from.x, from.y, 1);
    for (let i = 1; i <= 6; i++) { await b.mouse('mouseMoved', from.x - i * 40, from.y + i * 14, 1); await sleep(30); }
    await sleep(250);
    check('the loose line follows the pointer', await b.ev(`!!${q('.nt-connection')} && !${q('.nt-connection[data-snapped]')}`));
    for (let i = 1; i <= 6; i++) { await b.mouse('mouseMoved', to.x + 6 - i, to.y - 20 + i * 3, 1); await sleep(40); }
    await sleep(450);
    await b.shot('edges-snap');
    check('over a node it snaps', await b.ev(`!!${q('.nt-connection[data-snapped]')}`));
    // Points along a drawn line: the same shape can be written as one curve or two.
    const trace = (el) => b.ev(`(() => { const p = ${el}; if (!p) return ''; const all = p.getTotalLength(); return [0, 0.25, 0.5, 0.75, 1].map((k) => { const at = p.getPointAtLength(all * k); return Math.round(at.x) + ',' + Math.round(at.y); }).join(' '); })()`);
    const preview = await trace(q('.nt-connection path'));
    await b.ev(`(() => { window.__fx = []; new MutationObserver((l) => { for (const m of l) if (m.target.dataset?.anim) window.__fx.push(m.target.dataset.anim); }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['data-anim'] }); })()`);
    await b.mouse('mouseReleased', to.x, to.y);
    await sleep(900);
    const made = await trace(`[...document.querySelectorAll('.react-flow__edge')].find((x) => !['e1','e2','e3','e4'].some((id) => x.dataset.testid === 'rf__edge-' + id))?.querySelector('.react-flow__edge-path')`);
    const numbers = (d) => d.match(/-?\d+/g)?.map(Number) ?? [];
    check('the finished line is the one that was previewed', numbers(made).length === 10 && numbers(made).every((v, i) => Math.abs(v - numbers(preview)[i]) <= 2), `${preview} / ${made}`);
    check('and it clicks into place', await b.ev(`window.__fx.includes('snap') && !window.__fx.includes('draw')`), await b.ev(`window.__fx.join()`));

    // Move a node so a line changes sides: it flows there rather than jumping.
    // Move a node across the Set values node so its line has to change side.
    await b.key('Escape', 'Escape');
    await b.click(`document.querySelector('button[aria-label="Fit the board"]')`);
    await sleep(900);
    const grab = await b.center(`${node('b')}.querySelector('.nt-node')`);
    const dest = await b.center(`${node('v')}.querySelector('.nt-node')`);
    const flowing = b.ev(`new Promise((resolve) => { const p = ${path('e4')}; const seen = []; const t0 = performance.now(); const tick = () => { const d = p.getAttribute('d'); if (seen.at(-1)?.[1] !== d) seen.push([Math.round(performance.now() - t0), d, document.querySelector('.react-flow__node[data-id="b"]').style.transform]); if (performance.now() - t0 < 2600) setTimeout(tick, 8); else resolve(JSON.stringify(seen)); }; tick(); })`);
    await sleep(200);
    await b.mouse('mouseMoved', grab.x, grab.y - 30);
    await b.mouse('mousePressed', grab.x, grab.y - 30, 1);
    await sleep(60);
    await b.mouse('mouseMoved', grab.x - 12, grab.y - 30, 1);
    await sleep(60);
    await b.mouse('mouseMoved', dest.x - 330, dest.y + 150, 1);
    await sleep(900);
    await b.mouse('mouseReleased', dest.x - 330, dest.y + 150);
    const seen = JSON.parse(await flowing);
    const steps = seen.length;
    check('a line that changes sides passes through shapes in between', steps >= 5, `${steps} shapes`);
    await sleep(600);
    const after = JSON.parse(await misses());
    check('and ends exactly on its dot', after.every((d) => d <= 1), after.join());
    check('no page errors', b.errors.length === 0, b.errors.join(' | '));
  } finally {
    await b.close();
  }
}
