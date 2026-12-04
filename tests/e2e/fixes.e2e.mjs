// The toolbars through opening a story, line styles that morph, short menu
// labels, a scene's time, resizing on hover, themed selection, a still dock.
import { openBrowser, sleep } from './browser.mjs';

export async function run({ base, shots, check }) {
  const b = await openBrowser({ shots });
  try {
    await b.goto(base);
    await sleep(1000);
    await b.ev(`(async () => {
      const m = await import('/src/services/projectImport.ts');
      const s = await import('/src/services/storageService.ts');
      const p = await m.createExampleProject();
      const n = (id, type, x, y, data, extra) => ({ id, type, position: { x, y }, data, ...extra });
      p.boards = [{ id: 'b', name: 'Main', nodes: [
        n('sec', 'sectionNode', -40, -60, { label: 'Act one' }, { style: { width: 700, height: 360 } }),
        n('a', 'elementNode', 0, 0, { label: 'Start', content: '<p>Text.</p>', date: '2026-03-14T09:30:00.000Z' }),
        n('c', 'elementNode', 340, 40, { label: 'Second', content: '<p>Text.</p>' }),
        n('d', 'elementNode', 760, 220, { label: 'Third', content: '<p>Text.</p>' }),
      ], edges: [{ id: 'e1', source: 'a', target: 'c' }, { id: 'e2', source: 'c', target: 'd' }] }];
      p.activeBoardId = 'b';
      await s.saveProject(p);
      localStorage.removeItem('nodetale:motion');
    })()`);
    await b.goto(base);
    await sleep(2000);

    // Opening: the bars are on layers of their own, above the growing canvas.
    // Read the layers the moment the transition starts: it is over in half a second.
    await b.ev(`(() => { const real = document.startViewTransition.bind(document); document.startViewTransition = (update) => { const t = real(update);
      t.ready.then(() => { window.__layers = document.getAnimations().map((x) => x.effect?.pseudoElement ?? '').filter((n) => n.startsWith('::view-transition')).join(' '); }); return t; }; })()`);
    await b.ev(`document.querySelector('[data-project-index="0"]').click()`);
    await b.until(`typeof window.__layers === 'string'`);
    const groups = await b.ev(`window.__layers`);
    check('the toolbars are not covered while a story opens', ['nt-bar-story', 'nt-bar-actions', 'nt-bar-dock'].every((n) => groups.includes(n)), groups);
    await sleep(2500);

    const q = (selector) => `document.querySelector('${selector}')`;
    const node = (id) => `.react-flow__node[data-id="${id}"]`;
    const centre = (selector) => b.center(q(selector));
    const rightClick = async ({ x, y }) => {
      for (const type of ['mousePressed', 'mouseReleased']) await b.send('Input.dispatchMouseEvent', { type, x, y, button: 'right', clickCount: 1 });
      await sleep(600);
    };

    check('a node still starts with its card, which is what effects animate', await b.ev(`[...document.querySelectorAll('.react-flow__node')].every((n) => !n.firstElementChild.classList.contains('nt-resize'))`));
    check('a scene with a time shows it on its date icon', /14 Mar 2026 · \d\d:\d\d/.test(await b.ev(`${q(node('a') + ' [data-scene-time]')}?.getAttribute('data-scene-time') ?? ''`)));
    check('and one without shows nothing', await b.ev(`!${q(node('c') + ' [data-scene-time]')}`));

    // The grip comes with the pointer, and drags without selecting first.
    const grip = `${node('d')} .nt-resize`;
    const opacity = () => b.ev(`getComputedStyle(${q(grip)}).opacity`);
    await b.mouse('mouseMoved', 640, 680);
    await sleep(300);
    check('no resize grip until a node is pointed at', await opacity() === '0');
    const scene = await centre(node('d'));
    await b.mouse('mouseMoved', scene.x, scene.y);
    await sleep(300);
    check('it appears on hover', await opacity() === '1' && await b.ev(`!${q(node('d'))}.classList.contains('selected')`));
    const width = () => b.ev(`${q(node('d'))}.offsetWidth`);
    const was = await width();
    const corner = await centre(grip);
    await b.mouse('mouseMoved', corner.x, corner.y);
    await b.mouse('mousePressed', corner.x, corner.y, 1);
    for (let i = 1; i <= 5; i++) { await b.mouse('mouseMoved', corner.x + i * 16, corner.y + i * 10, 1); await sleep(40); }
    await b.mouse('mouseReleased', corner.x + 80, corner.y + 50);
    await sleep(500);
    check('and resizes straight away', await width() > was + 30, `${was} → ${await width()}`);

    // The section's menu says what it does in words that fit.
    await rightClick(await centre(`${node('sec')} .nt-section-icon`));
    const labels = await b.ev(`JSON.stringify([...document.querySelectorAll('[data-context-menu] [data-danger] span')].map((s) => [s.textContent, s.scrollWidth <= s.clientWidth]))`);
    check('the delete choices are short and shown whole', labels === JSON.stringify([['Delete frame', true], ['Delete with contents', true]]), labels);
    await b.key('Escape', 'Escape');
    await sleep(400);

    // Line styles morph into each other.
    const line = q('[data-testid="rf__edge-e2"] .react-flow__edge-path');
    for (const [style, ends] of [['Smooth Stepper', 'Q'], ['Straight', 'C'], ['Bezier', 'C']]) {
      await b.ev(`(() => { const p = ${line}; const m = p.getScreenCTM(), at = p.getPointAtLength(p.getTotalLength() * 0.25); p.parentNode.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: at.x * m.a + m.e, clientY: at.y * m.d + m.f })); })()`);
      await sleep(600);
      const seen = b.ev(`new Promise((resolve) => { const shapes = new Set(); const t0 = performance.now(); const tick = () => { shapes.add(${line}.getAttribute('d')); if (performance.now() - t0 < 1100) setTimeout(tick, 8); else resolve(JSON.stringify({ steps: shapes.size, last: ${line}.getAttribute('d') })); }; tick(); })`);
      await sleep(80);
      await b.click(`document.querySelector('[data-context-menu] [aria-label="${style}"]')`);
      const { steps, last } = JSON.parse(await seen);
      check(`changing to ${style} morphs the line`, steps >= 5 && last.includes(ends), `${steps} shapes, ${last.slice(0, 90)}`);
      await b.key('Escape', 'Escape');
      await sleep(500);
    }

    // The dock stays as it is under the pointer.
    const add = await centre('[data-action="add-portal"]');
    await b.mouse('mouseMoved', add.x, add.y);
    await sleep(300);
    check('the dock does not swell', await b.ev(`[...document.querySelectorAll('[data-dock-group] button > *')].every((el) => ['none', '1'].includes(getComputedStyle(el).scale))`));

    // Selecting several is drawn in the theme's colour.
    await b.mouse('mouseMoved', 30, 650);
    await b.mouse('mousePressed', 30, 650, 1);
    for (let i = 1; i <= 6; i++) { await b.mouse('mouseMoved', 30 + i * 180, 650 - i * 88, 1); await sleep(40); }
    const box = await b.ev(`(() => { const el = ${q('.react-flow__selection')}; if (!el) return ''; const probe = document.createElement('i'); probe.style.color = 'oklch(var(--nt-accent) / 0.08)'; document.body.append(probe); const want = getComputedStyle(probe).color; probe.remove(); return JSON.stringify([getComputedStyle(el).backgroundColor, want]); })()`);
    const [drawn, wanted] = box ? JSON.parse(box) : ['', 'x'];
    check('the selection box uses the accent colour', drawn === wanted, box);
    await b.shot('fixes-selection');
    await b.mouse('mouseReleased', 1110, 122);

    // As in the Linux desktop app, whose web engine has no WebRTC.
    await b.mouse('mouseMoved', 640, 700);
    await b.ev(`delete window.RTCPeerConnection; window.RTCPeerConnection = undefined`);
    await b.click(`[...document.querySelectorAll('button')].find((x) => x.textContent.trim() === 'Share')`);
    await sleep(600);
    check('without WebRTC, sharing says it isn’t available', await b.ev(`document.body.textContent.includes('Sharing isn’t available here')`));

    check('no page errors', b.errors.length === 0, b.errors.join(' | '));
  } finally {
    await b.close();
  }
}
