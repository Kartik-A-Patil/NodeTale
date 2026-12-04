// Canvas readability: detail by zoom, and dimming around what you're working with.
import { openBrowser, sleep } from './browser.mjs';

const AUTOSAVE_MS = 3500;

export async function run({ base, shots, check }) {
  const b = await openBrowser({ shots });
  try {
    await b.goto(base);
    await sleep(1000);
    // One of every node type, plus the example's picture on a scene.
    const pid = await b.ev(`(async () => {
      const m = await import('/src/services/projectImport.ts');
      const s = await import('/src/services/storageService.ts');
      const p = await m.createExampleProject();
      const picture = p.assets.find((a) => a.type === 'image')?.id;
      const node = (id, type, x, y, data, extra) => ({ id, type, position: { x, y }, data, ...extra });
      const scene = (id, label, x, y, data) => node(id, 'elementNode', x, y, { label, content: '<p>Some story text for this scene.</p>', ...data });
      p.boards = [{ id: 'board-1', name: 'All', nodes: [
        scene('s', 'Start', 0, 0, picture ? { assets: [picture] } : {}), scene('a', 'Power Control Room', 450, 0), scene('b', 'Archive', 900, 0), scene('x', 'Aside', 450, 450),
        node('cond', 'conditionNode', 0, 450, { branches: [{ id: 'if', label: 'If', condition: 'true' }, { id: 'else', label: 'Else', condition: '' }] }),
        node('vals', 'setNode', 900, 450, { label: 'Reward', changes: [] }),
        node('jump', 'jumpNode', 1300, 0, { label: 'Jump' }),
        node('note', 'commentNode', 1300, 250, { text: '<p>Remember this</p><p>and more</p>' }, { style: { width: 250, height: 200 } }),
        node('mark', 'annotationNode', 1300, 550, { label: 'Look here', content: 'A longer explanation' }),
        node('sec', 'sectionNode', -50, 700, { label: 'Act one' }, { style: { width: 600, height: 300 } }),
      ], edges: [{ id: 'e1', source: 's', target: 'a' }, { id: 'e2', source: 'a', target: 'b' }, { id: 'e3', source: 'cond', sourceHandle: 'if', target: 'x' }, { id: 'e4', source: 'x', target: 'vals' }] }];
      p.activeBoardId = 'board-1';
      await s.saveProject(p);
      return p.id;
    })()`);
    await b.goto(`${base}/${pid}`);
    await sleep(2500);

    const q = (selector) => `document.querySelector('${selector}')`;
    const node = (id) => q(`.react-flow__node[data-id="${id}"]`);
    const click = async (selector) => { await b.until(`!!${selector}`); await b.click(selector); await sleep(400); };
    const zoom = () => b.ev(`new DOMMatrix(getComputedStyle(${q('.react-flow__viewport')}).transform).a`);
    // Ctrl + wheel (a pinch), over the middle of the canvas.
    const zoomTo = async (z) => {
      const current = await zoom();
      await b.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: 650, y: 425, deltaX: 0, deltaY: -Math.log2(z / current) / 0.002, modifiers: 2 });
      await sleep(600);
    };
    const level = () => b.ev(`${q('.react-flow')}.dataset.zoomLevel`);
    const sizes = () => b.ev(`[...document.querySelectorAll('.react-flow__node')].map((n) => n.dataset.id + ':' + n.offsetWidth + 'x' + n.offsetHeight).sort().join()`);
    // The smallest title on screen, in px, and how many are showing.
    const titles = () => b.ev(`(() => { const z = new DOMMatrix(getComputedStyle(${q('.react-flow__viewport')}).transform).a;
      const on = ['s', 'a', 'b', 'x', 'cond', 'vals', 'note'].map((id) => document.querySelector('.react-flow__node[data-id="' + id + '"] .nt-lod-title')).filter((t) => t && t.getBoundingClientRect().height > 0);
      return { count: on.length, px: Math.min(...on.map((t) => parseFloat(getComputedStyle(t).fontSize) * z)), whole: on.every((t) => t.clientHeight >= parseFloat(getComputedStyle(t).lineHeight) - 1) }; })()`);
    const shown = (selector) => b.ev(`(() => { const el = ${selector}; if (!el) return false; for (let at = el; at; at = at.parentElement) { const c = getComputedStyle(at); if (c.display === 'none' || c.visibility === 'hidden' || c.opacity === '0') return false; } return true; })()`);
    const opacity = (selector) => b.ev(`Number(getComputedStyle(${selector}).opacity)`);
    const saved = async () => { await sleep(AUTOSAVE_MS); return b.ev(`(async () => JSON.stringify((await (await import('/src/services/storageService.ts')).loadProject('${pid}')).boards))()`); };
    const title = (id) => q(`.react-flow__node[data-id="${id}"] [title="Double click to rename"]`);

    await zoomTo(1);
    check('close up, the full card shows', (await level()) === 'full' && (await shown(title('a'))) && !(await shown(`${node('a')}.querySelector('.nt-lod-title')`)));
    const fullSizes = await sizes();
    const stored = await saved();

    // Unless asked for, nothing is hidden however far out you are.
    for (const z of [0.5, 0.25]) {
      await zoomTo(z);
      check(`by default the full cards and labels stay at ${z * 100}%`, (await shown(title('a'))) && (await shown(q('[data-edge-label="e1"]'))) && (await shown(`${node('a')}.querySelector('.nt-prose')`))
        && !(await shown(`${node('a')}.querySelector('.nt-lod-title')`)));
    }
    await zoomTo(1);
    await click(q('[data-action="view-menu"]'));
    await click(q('[data-action="toggle-simplify"]'));
    await b.key('Escape', 'Escape');
    await sleep(400);

    for (const z of [0.5, 0.25]) {
      await zoomTo(z);
      await b.shot(`readability-${z * 100}`);
      const name = `${z * 100}%`;
      check(`node sizes are the same at ${name}`, (await sizes()) === fullSizes, await sizes());
      const t = await titles();
      check(`titles are at least 12px on screen at ${name}`, t.count === 7 && t.px >= 12 && t.whole, JSON.stringify(t));
      // Words are never dropped silently: a title with text left over ends in an ellipsis.
      const silent = await b.ev(`[...document.querySelectorAll('.nt-lod-title')].filter((el) => el.getClientRects().length).filter((el) => {
        const style = getComputedStyle(el), line = parseFloat(style.lineHeight);
        const oneLine = style.whiteSpace === 'nowrap' && style.textOverflow === 'ellipsis';
        const cutDown = el.scrollHeight > el.clientHeight + 2 && !(style.webkitLineClamp === '2' && el.clientHeight >= 2 * line - 2) && !oneLine;
        const cutAcross = el.scrollWidth > el.clientWidth + 1 && style.textOverflow !== 'ellipsis';
        return cutDown || cutAcross;
      }).map((el) => el.textContent).join(' | ')`);
      check(`shortened titles show an ellipsis at ${name}`, silent === '', silent);
      check(`the card and connection labels are out of sight at ${name}`, !(await shown(title('a'))) && !(await shown(q('[data-edge-label="e1"]'))));
    }
    check('far out is titles only', (await level()) === 'far' && !(await shown(q('.nt-lod-picture'))));
    await zoomTo(0.5);
    check('further out shows the picture too', (await level()) === 'mid' && (await shown(q('.nt-lod-picture'))));
    await zoomTo(0.59);
    check('just past a threshold keeps the level', (await level()) === 'mid');
    await zoomTo(0.61);
    check('and does not flip back at once', (await level()) === 'mid');

    // An open editor is never swapped out.
    await zoomTo(1);
    await click(`${node('a')}.querySelector('.nt-node')`);
    await b.ev(`${title('a')}.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))`);
    await sleep(400);
    await zoomTo(0.4);
    check('a title being edited stays in view when zooming out', await shown(`${node('a')}.querySelector('input[aria-label="Title"]')`));
    await b.key('Escape', 'Escape');
    await sleep(300);

    // Double-clicking where the text is still starts editing, with the card shown.
    const text = await b.center(`${node('b')}.querySelector('.nt-prose')`);
    for (const clickCount of [1, 2]) {
      for (const type of ['mousePressed', 'mouseReleased']) await b.send('Input.dispatchMouseEvent', { type, ...text, button: 'left', clickCount });
    }
    await sleep(1200);
    check('editing can start from further out', (await shown(`${node('b')}.querySelector('.ProseMirror')`)) && !(await shown(`${node('b')}.querySelector('.nt-lod-title')`)));
    await b.ev(`document.activeElement?.blur()`);
    await zoomTo(1);

    // Follow your focus.
    await b.ev(`document.activeElement?.blur()`);
    await b.click(q('.react-flow__pane')).catch(() => {});
    await zoomTo(0.7);
    await b.click(q('button[aria-label="Fit the board"]'));
    await sleep(800);
    await b.key('Escape', 'Escape');
    await sleep(400);
    check('with nothing selected, nothing dims', (await opacity(node('b'))) === 1 && !(await b.ev(`!!${q('[data-focus-style]')}`)));
    await click(`${node('s')}.querySelector('.nt-node')`);
    await b.shot('readability-focus');
    const edgeOf = (id) => b.ev(`getComputedStyle(${node(id)}.querySelector('.nt-node')).borderLeftColor`);
    check('the selected card keeps its accent border', (await edgeOf('s')) !== (await edgeOf('a')));
    const dimmed = await opacity(node('x'));
    check('the selection and its connections stay bright', (await opacity(node('s'))) === 1 && (await opacity(node('a'))) === 1 && (await opacity(q('[data-testid="rf__edge-e1"]'))) === 1);
    check('the rest dims, but stays readable', dimmed < 1 && dimmed >= 0.8 && (await opacity(q('[data-testid="rf__edge-e2"]'))) < 1 && (await opacity(q('[data-edge-label="e2"]'))) >= 0.8, String(dimmed));

    const from = await b.center(`${node('s')}.querySelector('.nt-node')`);
    await b.mouse('mousePressed', from.x, from.y, 1);
    for (let i = 1; i <= 4; i++) await b.mouse('mouseMoved', from.x, from.y + i * 6, 1);
    await sleep(300);
    check('the dimming holds steady while dragging (no blink)', (await opacity(node('x'))) === dimmed);
    await b.mouse('mouseReleased', from.x, from.y + 24);
    await sleep(400);
    check('it comes back after the drag', (await opacity(node('x'))) < 1);
    await b.click(q('button[aria-label="Undo"]'));
    await sleep(500);
    check('focus is drawing only: nothing is saved', (await saved()) === stored);

    // Highlight path takes over.
    await click(q('[data-action="view-menu"]'));
    await click(q('[data-action="toggle-highlight"]'));
    await b.key('Escape', 'Escape');
    await sleep(400);
    if (!(await b.ev(`!!${q('.react-flow__node.selected[data-id="s"]')}`))) await click(`${node('s')}.querySelector('.nt-node')`);
    const marks = await b.ev(`['a', 'x'].map((id) => ${q('.react-flow')}.querySelector('.react-flow__node[data-id="' + id + '"]').classList.value.match(/nt-(dim|after|before)/)?.[0]).join()`);
    check('Highlight path still marks the path', marks === 'nt-after,nt-dim', marks);
    check('and focus dimming stands aside', !(await b.ev(`!!${q('[data-focus-style]')}`)) && (await opacity(node('a'))) === 1 && (await opacity(node('x'))) < 0.5);
    check('no page errors', b.errors.length === 0, b.errors.join(' | '));
  } finally {
    await b.close();
  }
}
