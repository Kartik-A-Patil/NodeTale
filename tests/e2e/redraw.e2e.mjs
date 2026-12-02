// Dragging one node redraws what moved with it: not the toolbars, and not every
// connection on the board.
import { openBrowser, sleep } from './browser.mjs';

// Watches React's commits the way its developer tools do, and counts the
// components drawn again, recognised by their props.
const HOOK = `window.__drawn = null; window.__names = null;
window.__REACT_DEVTOOLS_GLOBAL_HOOK__ = { supportsFiber: true, renderers: new Map(), inject() { return 1; }, checkDCE() {}, onCommitFiberUnmount() {}, onPostCommitFiberRoot() {}, onScheduleFiberRoot() {},
  onCommitFiberRoot(_, root) {
    const drawn = window.__drawn; if (!drawn) return;
    const named = (f) => f.type?.name || f.type?.type?.name || f.elementType?.type?.name;
    const walk = (f) => {
      for (; f; f = f.sibling) {
        const old = f.alternate, p = f.memoizedProps;
        if ([0, 11, 15].includes(f.tag) && (!old || old.memoizedProps !== p || old.memoizedState !== f.memoizedState)) {
          if (['CommandPalette', 'HelpModal', 'ShareDialog', 'ExportProjectModal', 'SharePanel'].includes(named(f))) drawn.popups++;
          if (p && p.data && p.id && typeof p.selected === 'boolean') drawn.cards++;
        }
        if ([0, 11, 15].includes(f.tag) && p && (!old || old.memoizedProps !== p || old.memoizedState !== f.memoizedState)) {
          if (p.onFindOpen && p.onPanMode) drawn.dock++;
          if (p.onSwitchBoard && p.onPlay) drawn.topbar++;
        }
        if (p && p.onReconnect && p.source && p.target && (!old || old.memoizedProps !== p)) drawn.edges++;
        if (!old || f.child !== old.child) walk(f.child);
      }
    };
    walk(root.current);
  } };`;

export async function run({ base, shots, check }) {
  const b = await openBrowser({ shots });
  try {
    await b.send('Page.addScriptToEvaluateOnNewDocument', { source: HOOK });
    await b.goto(base);
    await sleep(1000);
    const pid = await b.ev(`(async () => {
      const m = await import('/src/services/projectImport.ts');
      const s = await import('/src/services/storageService.ts');
      const p = await m.createExampleProject();
      const nodes = Array.from({ length: 12 }, (_, i) => ({ id: 'n' + i, type: 'elementNode', position: { x: (i % 4) * 320, y: Math.floor(i / 4) * 220 }, data: { label: i ? 'Scene ' + i : 'Start', content: '<p>Text</p>' } }));
      p.boards = [{ id: 'b', name: 'Main', nodes, edges: nodes.slice(1).map((n, i) => ({ id: 'e' + i, source: 'n' + i, target: n.id })) }];
      p.activeBoardId = 'b';
      await s.saveProject(p);
      return p.id;
    })()`);
    await b.goto(`${base}/${pid}`);
    await sleep(2800);

    // Pointing at a scene's edge lights it, without redrawing anything.
    await b.ev(`window.__drawn = { dock: 0, topbar: 0, edges: 0, popups: 0, cards: 0 }`);
    const side = await b.center(`document.querySelector('.react-flow__node[data-id="n3"] [data-handleid="source-right"]')`);
    await b.mouse('mouseMoved', side.x, side.y);
    await sleep(500);
    const lit = await b.ev(`getComputedStyle(document.querySelector('.react-flow__node[data-id="n3"] .nt-side-hint[data-side="right"]')).backgroundColor`);
    const hovered = await b.ev(`window.__drawn`);
    check('a scene’s edge lights up under the pointer without redrawing it', !/rgba\(0, 0, 0, 0\)|transparent/.test(lit) && hovered.cards === 0, `${lit} ${JSON.stringify(hovered)}`);

    const pick = await b.center(`document.querySelector('.react-flow__node[data-id="n2"] .nt-node')`);
    await b.ev(`window.__drawn = { dock: 0, topbar: 0, edges: 0, popups: 0, cards: 0 }`);
    await b.mouse('mousePressed', pick.x, pick.y, 1);
    await b.mouse('mouseReleased', pick.x, pick.y);
    await sleep(500);
    const selected = await b.ev(`window.__drawn`);
    check('selecting a scene doesn’t redraw closed popups', selected.cards > 0 && selected.popups === 0, JSON.stringify(selected));

    const at = await b.center(`document.querySelector('.react-flow__node[data-id="n5"] .nt-node')`);
    await b.mouse('mouseMoved', at.x, at.y);
    await b.mouse('mousePressed', at.x, at.y, 1);
    await b.mouse('mouseMoved', at.x + 20, at.y + 10, 1);
    await sleep(500);
    await b.ev(`window.__drawn = { dock: 0, topbar: 0, edges: 0, popups: 0, cards: 0 }`);
    const steps = 30;
    for (let i = 1; i <= steps; i++) { await b.mouse('mouseMoved', at.x + 20 + i * 3, at.y + 10 + i * 2, 1); await sleep(30); }
    const drawn = await b.ev(`window.__drawn`);
    await b.mouse('mouseReleased', at.x + 110, at.y + 70);

    // n5 has two of the eleven connections.
    check('dragging a node redraws only its own connections', drawn.edges > 0 && drawn.edges <= steps * 3, JSON.stringify(drawn));
    check('and leaves the toolbars alone', drawn.dock <= 2 && drawn.topbar <= 2, JSON.stringify(drawn));
    check('no page errors', b.errors.length === 0, b.errors.join(' | '));
  } finally {
    await b.close();
  }
}
