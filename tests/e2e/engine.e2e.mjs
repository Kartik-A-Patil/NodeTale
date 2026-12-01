// The story check and Tidy up are computed in a worker, not on the page.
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
      await s.saveProject(p);
      return p.id;
    })()`);
    await b.goto(`${base}/${pid}`);
    await sleep(2800);
    // Counts what workers answer, so doing it on the page instead can't pass.
    await b.ev(`(() => { window.__answers = []; const Real = window.Worker;
      window.Worker = class extends Real { constructor(...args) { super(...args); this.addEventListener('message', (e) => window.__answers.push(e.data.error ? 'error' : 'output')); } }; })()`);
    const answers = () => b.ev(`window.__answers.join()`);
    const press = async (key, code, vk, modifiers) => {
      for (const type of ['keyDown', 'keyUp']) await b.send('Input.dispatchKeyEvent', { type, key, code, windowsVirtualKeyCode: vk, modifiers });
    };

    await press('4', 'Digit4', 52, 1);
    await sleep(2500);
    check('the story is checked in a worker', await answers() === 'output', await answers());
    await b.click(`[...document.querySelectorAll('[role="tab"]')].find((t) => t.textContent.startsWith('Problems'))`);
    await sleep(400);
    check('and its findings are shown', await b.ev(`document.body.textContent.includes('scene visits across every route')`));

    await press('1', 'Digit1', 49, 1);
    await sleep(1500);
    await b.ev(`window.__answers.length = 0`);
    await b.click(`document.querySelector('[data-action="layout-menu"]')`);
    await sleep(500);
    await b.click(`document.querySelector('[data-action="tidy-board"]')`);
    await sleep(2500);
    check('Tidy up is laid out in a worker', await answers() === 'output', await answers());
    check('and the preview is ready', await b.ev(`document.querySelector('[data-layout-preview]')?.dataset.layoutPreview === 'ready'`));
    check('no page errors', b.errors.length === 0, b.errors.join(' | '));
  } finally {
    await b.close();
  }
}
