// The editor at several window widths: nothing overlaps or is clipped, and
// every action can still be reached, directly or through a menu.
import { openBrowser, sleep } from './browser.mjs';

const WIDTHS = [1300, 800, 520, 420, 360];
const HEIGHT = 780;
const PANELS = { boards: 'KeyB', variables: 'KeyV', assets: 'KeyA', problems: 'KeyP' };

const action = (...names) => names.map((n) => `[data-action="${n}"]`);
/** Everything the top bar and the bottom bar can do. */
const ACTIONS = [
  ...action('back', 'save', 'switch-board', 'add-board', 'manage-boards', 'share', 'export', 'palette', 'help', 'play',
    'panel-variables', 'panel-assets', 'panel-problems',
    'tool-select', 'tool-pan', 'undo', 'redo', 'add-portal', 'find', 'zoom-out', 'zoom-reset', 'zoom-in', 'fit-view',
    'tidy-board', 'tidy-selection', 'wrap-section', 'toggle-minimap', 'toggle-snap', 'toggle-lock', 'toggle-highlight', 'zoom-selection', 'go-to-start',
    'align-left', 'align-center', 'align-right', 'align-top', 'align-middle', 'align-bottom', 'distribute-horizontal', 'distribute-vertical'),
  ...['elementNode', 'conditionNode', 'setNode', 'sectionNode', 'commentNode', 'annotationNode'].map((t) => `[data-add="${t}"]`),
  ...['compact', 'normal', 'roomy'].map((s) => `[data-spacing="${s}"]`),
  ...['auto', 'LR', 'TB'].map((d) => `[data-direction="${d}"]`),
  ...['flow', 'branches', 'timeline', 'variables', 'boards'].map((v) => `[data-view="${v}"]`),
];

/** In the page: which boxes collide, leave the window, or hold a covered control. */
const GEOMETRY = `(() => {
  const shown = (el) => el.getClientRects().length > 0;
  const boxes = [...document.querySelectorAll('[data-topbar], [data-dock-group], [data-side-panel], [data-layout-preview], .react-flow__minimap, [aria-label="Sharing"]')].filter(shown)
    .map((el) => ({ el, name: el.dataset.topbar ?? el.dataset.dockGroup ?? el.dataset.sidePanel ?? el.getAttribute('aria-label') ?? el.classList[0], r: el.getBoundingClientRect() }));
  const problems = [];
  boxes.forEach((a, i) => {
    if (a.r.left < -0.5 || a.r.top < -0.5 || a.r.right > innerWidth + 0.5 || a.r.bottom > innerHeight + 0.5) problems.push(a.name + ' leaves the window');
    for (const b of boxes.slice(i + 1)) {
      if (a.r.left < b.r.right - 0.5 && b.r.left < a.r.right - 0.5 && a.r.top < b.r.bottom - 0.5 && b.r.top < a.r.bottom - 0.5) problems.push(a.name + ' overlaps ' + b.name);
    }
    if (a.el.matches('.react-flow__minimap')) return;
    const controls = [...a.el.matches('button') ? [a.el] : a.el.querySelectorAll('button')].filter((c) => shown(c) && !c.closest('[data-side-panel] > div'));
    for (const c of controls) {
      const r = c.getBoundingClientRect();
      const name = a.name + ': ' + (c.getAttribute('aria-label') || c.textContent.trim());
      if (r.left < a.r.left - 0.5 || r.right > a.r.right + 0.5 || r.width < 24) problems.push(name + ' is clipped');
      else if (!c.disabled) { const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); if (!c.contains(hit)) problems.push(name + ' is covered'); }
    }
    if (a.el.scrollWidth > a.el.clientWidth + 1 && !a.el.matches('button')) problems.push(a.name + ' content is wider than its box');
  });
  const title = document.querySelector('[data-action="save"]');
  if (!title || title.getBoundingClientRect().width < 56) problems.push('the story title is unreadable');
  if (document.documentElement.scrollWidth > innerWidth) problems.push('the page scrolls sideways');
  return problems;
})()`;

export async function run({ base, shots, check }) {
  const b = await openBrowser({ shots });
  try {
    await b.goto(base);
    await sleep(1000);
    const pid = await b.ev(`(async () => {
      const m = await import('/src/services/projectImport.ts');
      const s = await import('/src/services/storageService.ts');
      const p = await m.createExampleProject();
      p.name = 'The Lighthouse Keeper’s Daughter';
      p.assets = [{ id: 'a1', name: 'storm-over-the-harbour-at-night-final-version.png', type: 'image', url: '', parentId: null }];
      p.folders = [{ id: 'f1', name: 'Sound effects', parentId: null }];
      p.boards.push({ id: 'second', name: 'Chapter two: the very long night', folder: 'Later', nodes: [], edges: [] });
      await s.saveProject(p);
      localStorage.setItem('nodetale:board:minimap', 'true');
      return p.id;
    })()`);
    await b.goto(`${base}/${pid}`);
    await sleep(2500);

    const present = () => b.ev(`${JSON.stringify(ACTIONS)}.filter((s) => [...document.querySelectorAll(s)].some((el) => el.getClientRects().length))`);
    const press = async (key, code, modifiers = 0) => {
      for (const type of ['keyDown', 'keyUp']) await b.send('Input.dispatchKeyEvent', { type, key, code, modifiers, windowsVirtualKeyCode: { ArrowRight: 39, ArrowLeft: 37, Escape: 27 }[key] ?? key.toUpperCase().charCodeAt(0) });
      await sleep(250);
    };
    const menusFit = () => b.ev(`[...document.querySelectorAll('[role="menu"], [data-radix-popper-content-wrapper] [role="dialog"]')].every((m) => { const r = m.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight && m.scrollWidth <= m.clientWidth + 1; })`);

    for (const width of WIDTHS) {
      await b.send('Emulation.setDeviceMetricsOverride', { width, height: HEIGHT, deviceScaleFactor: 1, mobile: false });
      await sleep(700);
      const found = new Set(await present());
      let problems = await b.ev(GEOMETRY);
      check(`${width}px: nothing overlaps or is clipped`, !problems.length, problems.join('; '));
      await b.shot(`responsive-${width}`);

      // Open every menu in the two bars, and its submenus. With everything
      // selected, so that aligning and spacing are on offer.
      await press('a', 'KeyA', 2);
      const triggers = await b.ev(`[...document.querySelectorAll('[data-topbar] [aria-haspopup="menu"], [data-dock-group] [aria-haspopup="menu"]')].filter((el) => el.getClientRects().length && !el.disabled).map((el, i) => { el.dataset.testMenu = i; return i; })`);
      const spilled = [];
      for (const i of triggers) {
        const trigger = `document.querySelector('[data-test-menu="${i}"]')`;
        await b.click(trigger);
        await sleep(350);
        for (const s of await present()) found.add(s);
        if (!(await menusFit())) spilled.push(await b.ev(`${trigger}.getAttribute('aria-label') ?? ${trigger}.textContent`));
        const subs = await b.ev(`document.querySelectorAll('[role="menu"] [role="menuitem"][aria-haspopup="menu"]:not([data-disabled])').length`);
        for (let n = 0; n < subs; n++) {
          await b.ev(`document.querySelectorAll('[role="menu"] [role="menuitem"][aria-haspopup="menu"]:not([data-disabled])')[${n}].focus()`);
          await press('ArrowRight', 'ArrowRight');
          for (const s of await present()) found.add(s);
          if (!(await menusFit())) spilled.push(`submenu ${n}`);
          await press('ArrowLeft', 'ArrowLeft');
        }
        await press('Escape', 'Escape');
        await sleep(200);
      }
      const missing = ACTIONS.filter((s) => !found.has(s));
      check(`${width}px: every action can be reached`, !missing.length, missing.join(' '));
      check(`${width}px: menus stay inside the window`, !spilled.length, spilled.join(', '));

      problems = [];
      for (const [panel, code] of Object.entries(PANELS)) {
        await press(code.slice(3).toLowerCase(), code, 1);
        await sleep(400);
        if (!(await b.ev(`!!document.querySelector('[data-side-panel="${panel}"]')`))) problems.push(`${panel} didn’t open`);
        problems.push(...(await b.ev(GEOMETRY)).map((p) => `${panel}: ${p}`));
        await b.shot(`responsive-${width}-${panel}`);
        await b.ev(`document.querySelector('[data-side-panel] header button')?.click()`);
        await sleep(300);
      }
      check(`${width}px: open panels overlap nothing`, !problems.length, problems.join('; '));

      // The bar that replaces the bottom bar during a Tidy up preview.
      await press('a', 'KeyA', 8);
      await b.until(`document.querySelector('[data-layout-preview]')?.dataset.layoutPreview === 'ready'`);
      await sleep(500);
      problems = await b.ev(GEOMETRY);
      check(`${width}px: the layout preview bar fits`, !problems.length, problems.join('; '));
      await b.ev(`document.querySelector('[data-action="layout-cancel"]').click()`);
      await sleep(500);
    }
    check('no page errors', b.errors.length === 0, b.errors.join(' | '));
  } finally {
    await b.send('Emulation.clearDeviceMetricsOverride');
    await b.close();
  }
}
