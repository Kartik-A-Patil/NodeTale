// Motion away from the canvas: the dashboard, folding the branch map, and
// Play's notes and panels.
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
      // A side story whose branches branch again: folding one moves its neighbours.
      const start = p.boards[0].nodes.find((n) => n.data.label === 'Start') ?? p.boards[0].nodes[0];
      const add = (id, from) => {
        p.boards[0].nodes.push({ id, type: 'elementNode', position: { x: 0, y: 2000 }, data: { label: id, content: '' } });
        p.boards[0].edges.push({ id: 'to-' + id, source: from, target: id });
      };
      for (const side of ['Left', 'Right']) { add(side, start.id); for (const n of [1, 2, 3]) add(side + n, side); }
      // Right2 hangs from the other tree, and Right leads there too.
      p.boards[0].edges.push({ id: 'cross', source: 'Left1', target: 'Right2' });
      await s.saveProject(p);
      for (let i = 0; i < 20; i++) await s.saveProject({ ...p, id: 'extra' + i, name: 'Story ' + i });
      localStorage.removeItem('nodetale:motion');
      return p.id;
    })()`);
    await b.goto(base);
    await sleep(2000);

    const count = (selector) => b.ev(`document.querySelectorAll('${selector}').length`);
    const style = (selector, property) => b.ev(`getComputedStyle(document.querySelector('${selector}')).${property}`);
    const lastOpacity = () => b.ev(`getComputedStyle([...document.querySelectorAll('.nt-card')].at(-1)).opacity`);
    check('stories settle in', await style('.nt-card', 'animationName') === 'nt-settle');
    const waiting = await count('.nt-card[data-below]');
    check('stories below the fold wait to be seen', waiting > 0, `${waiting}`);
    await b.ev(`window.scrollTo(0, document.body.scrollHeight)`);
    await sleep(700);
    check('and rise when scrolled to', await count('.nt-card[data-revealed]') > 0 && await lastOpacity() === '1');
    await b.ev(`window.scrollTo(0, 0)`);
    await sleep(300);
    check('and stay there', await lastOpacity() === '1');

    // The branch map: folding a branch moves what stays through the places between.
    await b.goto(`${base}/${pid}`);
    await sleep(2800);
    for (const type of ['keyDown', 'keyUp']) await b.send('Input.dispatchKeyEvent', { type, key: '2', code: 'Digit2', windowsVirtualKeyCode: 50, modifiers: 1 });
    await sleep(1800);
    const folds = `[...document.querySelectorAll('[aria-label="Branch map"] [aria-label^="Collapse "]')]`;
    const cross = `document.querySelector('[data-extra][data-from="Right"]')`;
    check('a line to another tree is drawn', await b.ev(`${cross}?.dataset.to === 'Right2'`));
    await b.shot('branches-cross');
    const fold = () => b.ev(`document.querySelector('[aria-label="Branch map"] [aria-label$="after Left"]').dispatchEvent(new MouseEvent('click', { bubbles: true }))`);
    await fold();
    await sleep(900);
    check('folding that tree keeps the line, to the folded scene', await b.ev(`${cross}?.dataset.to === 'Left'`));
    await b.shot('branches-cross-folded');
    await fold();
    const path = await b.ev(`new Promise((resolve) => { const el = document.querySelector('[data-morph="Left1"]'); const xs = []; const t0 = performance.now(); const tick = () => { xs.push(Number(/-?[0-9.]+/.exec(el.getAttribute('transform'))[0])); if (performance.now() - t0 < 900) setTimeout(tick, 8); else resolve({ first: xs[0], most: Math.max(...xs), last: xs.at(-1) }); }; tick(); })`);
    check('what unfolds springs out past its place and settles', path.first < path.last - 20 && path.most > path.last + 3, JSON.stringify(path));
    check('the branch map can fold', await b.ev(`${folds}.length > 1`));
    const watch = () => b.ev(`new Promise((resolve) => { let ghosts = 0, faded = 0; const seen = new Map(); const t0 = performance.now();
      const shown = (el) => (el.getAttribute(el.tagName === 'path' ? 'd' : 'transform') || '');
      const tick = () => { const map = document.querySelector('[aria-label="Branch map"] > g');
        ghosts = Math.max(ghosts, map.querySelectorAll(':scope > [aria-hidden="true"]').length);
        for (const el of map.querySelectorAll('[data-morph]')) { const k = el.dataset.morph; if (!seen.has(k)) seen.set(k, new Set()); seen.get(k).add(shown(el)); if (Number(el.style.opacity || 1) < 1) faded++; }
        if (performance.now() - t0 < 1000) return setTimeout(tick, 8);
        const numbers = (text) => (text.match(/-?[0-9.]+/g) || []).map((v) => Math.round(Number(v))).join();
        resolve({ ghosts, faded, most: Math.max(...[...seen.values()].map((v) => v.size)), stray: map.querySelectorAll(':scope > [aria-hidden="true"]').length,
          astray: [...map.querySelectorAll('[data-morph]')].filter((el) => numbers(shown(el)) !== numbers(el.dataset.at)).length }); };
      tick(); })`);
    let result = watch();
    await sleep(100);
    await b.click(`${folds}[1]`);
    const folded = await result;
    check('what is folded away fades out', folded.ghosts > 0 && folded.stray === 0, JSON.stringify(folded));
    check('and everything ends where it belongs', folded.astray === 0, JSON.stringify(folded));
    const expandAll = `[...document.querySelectorAll('button')].find((x) => x.textContent.startsWith('Expand all'))`;
    result = watch();
    await sleep(100);
    await b.click(expandAll);
    const unfolded = await result;
    check('what comes back fades in', unfolded.faded > 0 && unfolded.astray === 0, JSON.stringify(unfolded));

    // Not every fold moves its neighbours: try each until one does.
    let moved = { most: 0 };
    const total = await b.ev(`${folds}.length`);
    for (let i = 0; i < total && moved.most < 3; i++) {
      result = watch();
      await sleep(100);
      // Some are off to the side of a long story.
      await b.ev(`${folds}[${i}].dispatchEvent(new MouseEvent('click', { bubbles: true }))`);
      moved = await result;
      if (await b.ev(`!!${expandAll}`)) { await b.click(expandAll); await sleep(600); }
    }
    check('what stays moves through the places between', moved.most >= 3 && moved.astray === 0, JSON.stringify(moved));
    await b.shot('screens-branches');

    // The variable tree folds the same way.
    for (const type of ['keyDown', 'keyUp']) await b.send('Input.dispatchKeyEvent', { type, key: '4', code: 'Digit4', windowsVirtualKeyCode: 52, modifiers: 1 });
    await sleep(1800);
    const tree = `document.querySelector('[aria-label="Variable state tree"]')`;
    await b.click(`${tree}.querySelectorAll('[aria-label^="Collapse "]')[1]`);
    await sleep(900);
    const left = await b.ev(`(() => { const numbers = (t) => (t.match(/-?[0-9.]+/g) || []).map((v) => Math.round(Number(v))).join();
      return { astray: [...${tree}.querySelectorAll('[data-morph]')].filter((el) => numbers(el.getAttribute(el.tagName === 'path' ? 'd' : 'transform')) !== numbers(el.dataset.at)).length,
        stray: ${tree}.querySelectorAll(':scope > g > [aria-hidden="true"]').length }; })()`);
    check('the variable tree folds and settles', left.astray === 0 && left.stray === 0, JSON.stringify(left));
    await b.shot('screens-state-tree');

    // Play: a note about a changed value waits while the pointer rests on it.
    await b.goto(`${base}/${pid}`);
    await sleep(2500);
    await b.ev(`[...document.querySelectorAll('button')].find((x) => x.textContent.trim() === 'Play').click()`);
    await sleep(1800);
    const choose = async (text) => {
      const found = await b.ev(`(() => { const c = [...document.querySelectorAll('button')].find((x) => x.textContent.includes('${text}')); c?.click(); return !!c; })()`);
      if (!found) console.log('    no choice', text);
    };
    await choose('The Signal');
    await sleep(1500);
    await choose('Decoding the Signal');
    await sleep(900);
    check('a changed value is announced', await count('[data-toast]') > 0);
    await b.shot('screens-toast');
    if (await count('[data-toast]')) {
      const note = await b.center(`document.querySelector('[data-toast]')`);
      await b.mouse('mouseMoved', note.x, note.y);
      await sleep(3400);
      check('and waits while the pointer is on it', await count('[data-toast]') > 0);
      await b.mouse('mouseMoved', 40, 700);
      await sleep(3200);
      check('then leaves', await count('[data-toast]') === 0);
    }

    await b.click(`document.querySelector('button[aria-label*="ave"]')`);
    await sleep(500);
    check('a Play panel slides in', await style('[data-play-panel]', 'animationName') === 'nt-from-right');
    check('no page errors', b.errors.length === 0, b.errors.join(' | '));
  } finally {
    await b.close();
  }
}
