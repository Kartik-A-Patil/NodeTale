// The Variables panel: compact rows, adding, inline lists and objects, safe
// rename across boards with undo, where used, delete, search and groups.
// Found by data-* hooks, not by wording.
import { openBrowser, sleep } from './browser.mjs';

const KEYS = { Enter: [13, '\r'], Escape: [27], ArrowDown: [40], Space: [32, ' '] };

export async function run({ base, shots, check }) {
  const b = await openBrowser({ shots });
  try {
    await b.goto(base);
    await sleep(1000);
    const pid = await b.ev(`(async () => {
      const m = await import('/src/services/projectImport.ts');
      const s = await import('/src/services/storageService.ts');
      const p = await m.createExampleProject();
      const scene = (id, label, x, content) => ({ id, type: 'elementNode', position: { x, y: 0 }, data: { label, content } });
      p.variables = [
        { id: 'g', name: 'gold', type: 'number', value: 20 },
        { id: 'u', name: 'a_very_long_variable_name_that_cannot_fit', type: 'boolean', value: false },
        { id: 'bag', name: 'bag', type: 'array', value: { elementType: 'string', elements: ['rope'] } },
        { id: 'st', name: 'stats', type: 'object', value: { keys: { hp: { type: 'number', value: 3 } } } },
      ];
      p.simulationPresets = [{ id: 'rich', name: 'Rich', values: { gold: 100 } }];
      p.boards = [
        { id: 'board-1', name: 'First', nodes: [scene('s', 'Start', 0, '<p>You have {{ gold }}</p><pre><code>gold += 1</code></pre>'), scene('a', 'Hall', 450, '<p>gold</p>')],
          edges: [{ id: 'e1', source: 's', target: 'a', data: { condition: 'gold >= 1', effect: 'gold -= 1' } }] },
        { id: 'board-2', name: 'Second', nodes: [
          { id: 'k', type: 'conditionNode', position: { x: 0, y: 0 }, data: { label: 'Rich?', branches: [{ id: 'y', label: 'If', condition: 'gold > 5' }, { id: 'n', label: 'Else', condition: '' }] } },
          { id: 'v', type: 'setNode', position: { x: 450, y: 0 }, data: { label: 'Pay', changes: [{ id: 'c1', variable: 'gold', op: 'add', value: 2 }] } },
        ], edges: [] },
      ];
      p.activeBoardId = 'board-1';
      await s.saveProject(p);
      return p.id;
    })()`);
    await b.goto(`${base}/${pid}`);
    await sleep(2500);

    const q = (selector) => `document.querySelector(${JSON.stringify(selector)})`;
    const has = (selector) => `!!${q(selector)}`;
    const row = (name, inside = '') => `[data-variable-row="${name}"] ${inside}`.trim();
    const click = async (selector) => {
      await b.until(has(selector));
      await b.ev(`${q(selector)}.scrollIntoView({ block: 'nearest' })`);
      await b.click(q(selector));
      await sleep(350);
    };
    const press = async (key) => {
      const [windowsVirtualKeyCode, text] = KEYS[key];
      const event = { key: key === 'Space' ? ' ' : key, code: key, windowsVirtualKeyCode };
      await b.send('Input.dispatchKeyEvent', { type: 'keyDown', ...event, ...(text ? { text } : {}) });
      await b.send('Input.dispatchKeyEvent', { type: 'keyUp', ...event });
      await sleep(350);
    };
    const fill = async (selector, text) => {
      await b.until(has(selector));
      await b.ev(`(() => { const el = ${q(selector)}; el.focus(); el.select(); })()`);
      await b.type(text);
      await sleep(200);
    };
    const rows = () => b.ev(`[...document.querySelectorAll('[data-variable-row]')].map((x) => x.dataset.variableRow)`);
    const load = `(async () => (await (await import('/src/services/storageService.ts')).loadProject('${pid}')))()`;
    /** The saved story, once `test` (an expression over `p`) holds. */
    const saved = async (test) => {
      try {
        await b.until(`(async () => { const p = await ${load}; return !!(${test}); })()`, 12000);
        return true;
      } catch {
        return false;
      }
    };
    // At desktop width an ordinary name has room to be read.
    await click('button[aria-label^="Variables"]');
    const room = await b.ev(`${q(row('gold', '[data-name-input]'))}.clientWidth`);
    check('a name has room for about eighteen characters', room >= 140, `${room}px`);
    await click('button[aria-label^="Variables"]');
    // Everything that names variables, as saved.
    const references = () => b.ev(`(async () => { const p = await ${load}; const [one, two] = p.boards; return JSON.stringify([
      p.variables.map((v) => v.name), p.simulationPresets[0].values, one.nodes.map((n) => n.data.content), one.edges[0].data,
      two.nodes.map((n) => n.data.branches ?? n.data.changes)]); })()`);

    await click('[data-dock-group] button[aria-label="Fit the board"]');
    await b.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'v', code: 'KeyV', windowsVirtualKeyCode: 86, modifiers: 1 });
    await b.until(has('[data-variables]'));
    await sleep(300);

    const layout = await b.ev(`[...document.querySelectorAll('[data-variable-row]')].map((x) => { const r = x.getBoundingClientRect(); const name = x.querySelector('[data-name-input]');
      return { height: r.height, inside: [...x.querySelectorAll('button, input')].every((c) => { const k = c.getBoundingClientRect(); return k.left >= r.left - 1 && k.right <= r.right + 1; }), name: name.clientWidth, ellipsis: getComputedStyle(name).textOverflow, title: name.title === x.dataset.variableRow }; })`);
    check('each variable is one compact line, nothing spilling out', layout.every((r) => r.height <= 40 && r.inside && r.name >= 60), JSON.stringify(layout));
    check('long names are cut off with the full name in a tooltip', layout[1].ellipsis === 'ellipsis' && layout[1].title);
    const tags = await b.ev(`[...document.querySelectorAll('[data-variable-row] [data-type-button] span')].map((x) => [x.textContent, x.scrollWidth <= x.clientWidth])`);
    check('every type tag shows its type’s whole name', tags.length === 4 && tags.every(([text, whole]) => text && whole), JSON.stringify(tags));
    await b.until(`${q(row('gold', '[data-uses]'))}?.dataset.uses === '6'`, 5000).catch(() => {});
    check('the usage count covers every board', (await b.ev(`${q(row('gold', '[data-uses]'))}.dataset.uses`)) === '6');
    await b.shot('variables');

    // ---------- rename ----------
    const before = await references();
    await fill(row('gold', '[data-name-input]'), 'coins');
    await sleep(3200);
    check('typing a new name changes nothing yet', (await references()) === before);
    await press('Enter');
    check('Enter renames every use on every board', await saved(`!JSON.stringify([p.variables, p.simulationPresets, p.boards[0].edges, p.boards[1]]).includes('gold') && p.boards[0].nodes[0].data.content === '<p>You have {{ coins }}</p><pre><code>coins += 1</code></pre>' && p.boards[0].nodes[1].data.content === '<p>gold</p>'`), await references());
    check('the open canvas shows the new name', await b.ev(`document.querySelector('.react-flow__node[data-id="s"]').textContent.includes('coins += 1')`));
    await click('button[aria-label="Undo"]');
    check('one editor Undo restores the whole story', await saved(`p.variables[0].name === 'gold' && p.boards[1].nodes[1].data.changes[0].variable === 'gold'`) && (await references()) === before, await references());
    check('the rename notice goes with it', await b.ev(`!${q('[data-renamed]')}`));

    await fill(row('gold', '[data-name-input]'), 'true');
    await press('Enter');
    check('a reserved name is refused with a message', await b.ev(has('[data-name-error]')) && (await rows()).includes('gold'));
    await fill(row('gold', '[data-name-input]'), 'bag');
    await b.ev(`${q(row('gold', '[data-name-input]'))}.blur()`);
    await sleep(300);
    check('a duplicate name is refused on leaving, and the old one put back', await b.ev(`!!${q('[data-name-error]')} && ${q(row('gold', '[data-name-input]'))}.value === 'gold'`));
    await fill(row('gold', '[data-name-input]'), 'half');
    await press('Escape');
    check('Escape drops the typed name and keeps the panel', await b.ev(`${q(row('gold', '[data-name-input]'))}?.value === 'gold'`));

    // ---------- where used ----------
    await fill(row('gold', '[data-name-input]'), 'coins');
    await b.ev(`${q(row('gold', '[data-name-input]'))}.blur()`);
    await sleep(400);
    check('leaving the field renames', (await rows()).includes('coins'));
    await click(row('coins', '[data-uses]'));
    const places = await b.ev(`[...document.querySelectorAll('[data-use-node]')].map((x) => x.dataset.useNode + ':' + x.dataset.useWhere)`);
    check('where used lists each place', places.join() === 's:text,s:script,s:choice-condition,s:choice-effect,k:branch,v:change', places.join());
    await click('[data-use-node="v"]');
    const jumped = await b.until(`document.querySelector('.react-flow__node[data-id="v"]')?.classList.contains('selected')`, 8000).catch(() => false);
    check('choosing a place goes to its node on the other board', !!jumped);
    await click('[data-action="undo-rename"]');
    check('the panel’s Undo works after switching boards', await saved(`p.variables[0].name === 'gold' && p.boards[1].nodes[1].data.changes[0].variable === 'gold' && p.boards[0].edges[0].data.effect === 'gold -= 1'`), await references());
    check('that undo restores everything', (await references()) === before, await references());

    // ---------- add, with the keyboard ----------
    await b.ev(`${q('[data-action="add-variable"]')}.focus()`);
    await press('Enter');
    check('adding asks for the type first', await b.ev(`document.querySelectorAll('[data-type-option]').length === 5`) && (await rows()).length === 4);
    await press('ArrowDown');
    await press('Enter');
    check('the new variable has that type and its name is ready to type', await b.ev(`document.querySelectorAll('[data-variable-row]').length === 5 && document.activeElement?.matches('[data-name-input]') && document.activeElement.closest('[data-variable-row]').dataset.type === 'number'`));
    await b.type('score');
    await press('Enter');
    check('typing names it, with no rename notice for an unused one', (await rows()).includes('score') && (await b.ev(`!${q('[data-renamed]')}`)));

    await b.ev(`${q(row('score', '[data-type-button]'))}.focus()`);
    await press('Enter');
    await press('Escape');
    check('Escape closes the type menu, not the panel', await b.ev(`!${q('[data-type-option]')} && !!${q('[data-variables]')}`));

    // ---------- type change ----------
    await fill(row('score', '[data-value]'), '7');
    await click(row('score', '[data-type-button]'));
    await click('[data-type-option="string"]');
    check('changing the type of a set value asks first', await b.ev(has('dialog[open][data-status="change-type"]')));
    await click('[data-action="confirm-type"]');
    check('and then clears it', await saved(`p.variables.find((v) => v.name === 'score')?.type === 'string' && p.variables.find((v) => v.name === 'score').value === ''`));

    // ---------- lists and objects ----------
    const items = (id) => `JSON.stringify(p.variables.find((v) => v.id === '${id}').value)`;
    await click(row('bag', '[data-expand]'));
    await click(row('bag', '[data-add-entry]'));
    check('a new item is focused', await b.ev(`document.activeElement?.closest('[data-entry]')?.dataset.entry === '1'`));
    await b.type('map');
    await sleep(200);
    await click(row('bag', '[data-entry="1"] [data-move="-1"]'));
    check('items are added and reordered in the panel', await saved(`${items('bag')}.includes('["map","rope"]')`));
    await click(row('bag', '[data-entry="1"] [data-remove]'));
    check('and removed', await saved(`${items('bag')}.includes('["map"]')`));
    await click(row('bag', '[data-open-window]'));
    // A modal covers the page, so a dropdown opened in one must be drawn inside it.
    await click('dialog[open] button[aria-haspopup="menu"]');
    check('a dropdown in a dialog opens on top of it', await b.ev(`(() => {
      const item = document.querySelector('[role="menuitem"]'); if (!item) return false;
      const r = item.getBoundingClientRect();
      return item.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
    })()`));
    await press('Escape');
    check('Escape closes the dropdown, not the dialog', await b.ev(`!document.querySelector('[role="menuitem"]') && ${has('dialog[open]')}`));
    check('the larger editor opens', await b.ev(has('dialog[open] [data-collection="list"]')));
    await b.shot('variables-window');
    await click('dialog[open] [data-add-entry]');
    await b.type('key');
    await press('Escape');
    check('changes made in it are kept', await saved(`${items('bag')}.includes('["map","key"]')`) && (await b.ev(`!${q('dialog[open]')} && !!${q('[data-variables]')}`)));

    await click(row('stats', '[data-expand]'));
    await click(row('stats', '[data-add-entry]'));
    await b.type('mp');
    await press('Enter');
    await click(row('stats', '[data-entry="1"] [data-move="-1"]'));
    check('object keys are added, named and reordered', await saved(`Object.keys(p.variables.find((v) => v.id === 'st').value.keys).join() === 'mp,hp'`));
    await fill(row('stats', '[data-entry="0"] [data-key]'), 'hp');
    await press('Enter');
    check('a key already there is refused', await b.ev(has('[data-name-error]')));
    await press('Escape');
    await b.shot('variables-open');

    // ---------- more menu, groups, search ----------
    await click(row('stats', '[data-more]'));
    await click('[data-action="show-to-players"]');
    check('showing to players is marked on the row', await b.ev(has(row('stats', '[data-shown]'))));
    await click(row('stats', '[data-more]'));
    await click('[data-action="set-group"]');
    await click('[data-action="new-group"]');
    await fill('dialog[open] [data-group-input]', 'Hero');
    await press('Enter');
    check('a variable can be grouped', await b.ev(has('[data-group="Hero"] [data-variable-row="stats"]')) && await saved(`p.variables.find((v) => v.id === 'st').group === 'Hero'`));
    await b.ev(`(async () => {
      const dt = new DataTransfer(), fire = (el, type) => el.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt }));
      fire(${q(row('gold', '[data-grip]'))}, 'dragstart');
      await new Promise((r) => setTimeout(r, 200));
      const group = ${q('[data-group="Hero"]')};
      fire(group, 'dragover'); fire(group, 'drop');
    })()`);
    check('one can be dragged into a group', await saved(`p.variables.find((v) => v.name === 'gold')?.group === 'Hero'`));
    await fill('[data-group-name]', 'Party');
    await press('Enter');
    check('renaming a group keeps what is in it', await saved(`p.variables.filter((v) => v.group === 'Party').length === 2`));
    await click(row('gold', '[data-more]'));
    await click('[data-action="set-group"]');
    await click('[data-group-option=""]');
    check('and one can be taken out', await saved(`!p.variables.find((v) => v.name === 'gold').group`));
    await fill('[data-variable-search]', 'ba');
    check('search narrows the list', (await rows()).join() === 'bag');
    await fill('[data-variable-search]', 'party');
    check('search finds a group', (await rows()).join() === 'stats');
    await fill('[data-variable-search]', 'zzz');
    check('no match is said', await b.ev(has('[data-no-match]')) && (await rows()).length === 0);
    await b.ev(`(() => { const el = ${q('[data-variable-search]')}; const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(el, ''); el.dispatchEvent(new Event('input', { bubbles: true })); })()`);
    await sleep(300);

    // ---------- delete ----------
    await click(row('score', '[data-more]'));
    await click('[data-action="delete-variable"]');
    check('an unused variable goes at once', !(await rows()).includes('score') && (await b.ev(`!${q('dialog[open]')}`)));
    await click(row('gold', '[data-more]'));
    await click('[data-action="delete-variable"]');
    check('deleting one in use warns first', await b.ev(has('dialog[open][data-status="delete-variable"]')) && (await rows()).includes('gold'));
    await press('Escape');
    check('cancelling keeps it', (await rows()).includes('gold') && (await b.ev(`!${q('dialog[open]')}`)));
    await click(row('gold', '[data-more]'));
    await click('[data-action="delete-variable"]');
    await click('[data-action="confirm-delete"]');
    check('confirming deletes it', !(await rows()).includes('gold') && await saved(`!p.variables.some((v) => v.name === 'gold')`));

    check('no page errors', b.errors.length === 0, b.errors.join(' | '));
  } finally {
    await b.close();
  }
}
