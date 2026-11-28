// Tidy up: a preview that changes nothing until Apply, then no overlaps and one undo.
import { openBrowser, sleep } from './browser.mjs';

const COUNT = 160; // above the size where off-screen nodes aren't drawn (or measured)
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
      const scene = (i, label) => ({ id: 'n' + i, type: 'elementNode', position: { x: (i % 5) * 60, y: (i % 7) * 40 },
        data: { label, content: '<p>' + 'Line of story text. '.repeat(1 + (i % 6) * 8) + '</p>' } });
      const nodes = Array.from({ length: ${COUNT} }, (_, i) => scene(i, i ? 'Scene ' + i : 'Start'));
      // Far apart, so some start off screen.
      nodes.slice(80).forEach((n, i) => { n.position = { x: 6000 + i * 10, y: 6000 }; });
      nodes[2] = { id: 'n2', type: 'setNode', position: { x: 0, y: 0 }, data: { label: 'Set values', changes: [] } };
      nodes.push({ id: 'sec', type: 'sectionNode', position: { x: 100, y: 100 }, style: { width: 400, height: 300 }, data: { label: 'Side path' } });
      for (const i of [10, 11]) { nodes[i].parentNode = 'sec'; nodes[i].position = { x: 30, y: 40 }; }
      nodes.push({ id: 'note', type: 'commentNode', position: { x: 40, y: 60 }, data: { label: '', text: '<p>A note</p>' } });
      const edges = Array.from({ length: ${COUNT} - 1 }, (_, i) => ({ id: 'e' + i, source: 'n' + (i < 20 ? i : Math.floor(i / 2)), target: 'n' + (i + 1) }));
      nodes.push({ id: 'jmp', type: 'jumpNode', position: { x: 200, y: 200 }, data: { label: 'Jump', jumpTargetId: 'n5', jumpTargetLabel: 'Scene 5' } });
      p.boards = [{ id: 'board-1', name: 'Big board', nodes, edges }];
      p.activeBoardId = 'board-1';
      await s.saveProject(p);
      return p.id;
    })()`);
    await b.goto(`${base}/${pid}`);
    await b.until(`!!document.querySelector('.react-flow__viewport')`);
    await sleep(1500);

    const stored = () => b.ev(`(async () => {
      const s = await import('/src/services/storageService.ts');
      const p = await s.loadProject('${pid}');
      return p.boards[0].nodes.map((n) => [n.id, Math.round(n.position.x), Math.round(n.position.y), n.parentNode ?? null]).sort((a, c) => a[0].localeCompare(c[0]));
    })()`);
    const onScreen = () => b.ev(`Object.fromEntries([...document.querySelectorAll('.react-flow__node')].map((n) => { const m = new DOMMatrix(n.style.transform); return [n.dataset.id, [Math.round(m.e), Math.round(m.f)]]; }))`);
    /** Drawn nodes (outside sections) that aren't where `positions` puts them. */
    const displaced = async (positions) => {
      const drawn = await onScreen();
      return positions.filter(([id, x, y, parent]) => !parent && drawn[id] && (drawn[id][0] !== x || drawn[id][1] !== y)).map(([id]) => id);
    };
    const click = async (action) => {
      await b.until(`!!document.querySelector('[data-action="${action}"]')`);
      await b.click(`document.querySelector('[data-action="${action}"]')`);
      await sleep(400);
    };
    const tidy = async () => {
      await click('layout-menu');
      await click('tidy-board');
      await b.until(`document.querySelector('[data-layout-preview]')?.dataset.layoutPreview === 'ready'`);
      await sleep(800);
    };

    const view = () => b.ev(`document.querySelector('.react-flow__viewport').style.transform`);
    await sleep(AUTOSAVE_MS);
    const before = await stored();
    const viewBefore = await view();

    await tidy();
    const screenPreview = await onScreen();
    check('the preview moves nodes on screen', (await displaced(before)).length > 0);
    check('every node is drawn and measured while previewing', Object.keys(screenPreview).length === before.length, `${Object.keys(screenPreview).length} of ${before.length}`);
    await b.shot('layout-preview');
    await sleep(AUTOSAVE_MS);
    check('the preview saves nothing', JSON.stringify(await stored()) === JSON.stringify(before));

    // Nothing else may write the previewed layout: not a node's own buttons,
    await b.ev(`document.querySelector('[data-action="go-to-target"]').click()`);
    await sleep(AUTOSAVE_MS);
    check('a node button during the preview saves nothing', JSON.stringify(await stored()) === JSON.stringify(before));
    // and editing waits: no side panels, no editing commands.
    await b.ev(`document.querySelector('button[aria-label^="Variables"]').click()`);
    await sleep(300);
    check('side panels stay closed while previewing', await b.ev(`!document.querySelector('[data-side-panel]')`));
    await b.click(`document.querySelector('button[aria-label="More"]')`);
    await click('palette');
    const commands = await b.ev(`[...document.querySelectorAll('[data-command]')].map((x) => x.dataset.command)`);
    check('the command palette offers no editing while previewing', commands.length > 0 && !commands.some((c) => ['delete', 'undo', 'paste', 'cut'].includes(c)), commands.slice(0, 8).join(' '));
    await b.ev(`document.querySelector('[role="dialog"][aria-label="Command palette"]').click()`);
    await sleep(300);
    // Esc works from the options too.
    await b.ev(`document.querySelector('[data-layout-preview] input[type="radio"]:checked').focus()`);
    await b.key('Escape', 'Escape');
    await sleep(600);
    check('Escape cancels from a focused option', await b.ev(`!document.querySelector('[data-layout-preview]')`));
    await tidy();

    await click('layout-cancel');
    await sleep(600);
    check('cancel returns to the same view', (await view()) === viewBefore);
    await b.click(`document.querySelector('button[aria-label="Fit the board"]')`);
    await sleep(800);
    const moved = await displaced(before);
    check('cancel puts the board back', Object.keys(await onScreen()).length > 0 && moved.length === 0, moved.slice(0, 5).join(' '));

    await tidy();
    // Real sizes, while everything is drawn.
    const sizes = await b.ev(`Object.fromEntries([...document.querySelectorAll('.react-flow__node')].map((n) => [n.dataset.id, [n.offsetWidth, n.offsetHeight]]))`);
    await click('layout-apply');
    await sleep(AUTOSAVE_MS);
    const after = await stored();
    check('apply saves the new layout', JSON.stringify(after) !== JSON.stringify(before));
    const sectionSize = await b.ev(`(async () => { const s = await import('/src/services/storageService.ts'); const n = (await s.loadProject('${pid}')).boards[0].nodes.find((x) => x.id === 'sec'); return [n.style?.width ?? n.width, n.style?.height ?? n.height]; })()`);
    sizes.sec = sectionSize;
    const at = new Map(after.map(([id, x, y, parent]) => [id, { id, x, y, parent }]));
    const rects = [...at.values()].map((n) => {
      const p = n.parent ? at.get(n.parent) : { x: 0, y: 0 };
      return { id: n.id, parent: n.parent, x: n.x + p.x, y: n.y + p.y, w: sizes[n.id][0], h: sizes[n.id][1] };
    });
    const hits = rects.flatMap((r, i) => rects.slice(i + 1)
      .filter((o) => r.x < o.x + o.w && o.x < r.x + r.w && r.y < o.y + o.h && o.y < r.y + r.h && r.parent !== o.id && o.parent !== r.id)
      .map((o) => `${r.id}/${o.id}`));
    check('no two nodes overlap after apply', hits.length === 0, hits.slice(0, 5).join(' '));
    await b.shot('layout-applied');

    await b.click(`document.querySelector('button[aria-label="Undo"]')`);
    await sleep(AUTOSAVE_MS);
    check('one undo restores the old layout', JSON.stringify(await stored()) === JSON.stringify(before));
    check('no page errors', b.errors.length === 0, b.errors.join(' | '));
  } finally {
    await b.close();
  }
}
