// Headless check of docs/hud-home/hud-home-editor.html, opened from disk.
// Usage: node scripts/check-hud-home-editor.mjs [--previews]
//   --previews  also writes docs/hud-home/previews/*.png (tracked) and an editor screenshot to
//               .local/hud-home-editor/editor.png (untracked).
// Browser: CHROME_PATH, else Playwright's headless shell under %LOCALAPPDATA%\ms-playwright, else
// Chrome's default install. The browser runs with every host name mapped to nothing, so the page
// cannot reach any network: the check also proves the page needs none.
// Talks to the browser over the DevTools protocol with the repo's own `ws` package. Keyboard checks
// send real key events (Input.dispatchKeyEvent), not synthetic DOM events.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import WebSocket from 'ws';

const previews = process.argv.includes('--previews');
const page = resolve('docs/hud-home/hud-home-editor.html');
const v1Text = readFileSync(resolve('tests/fixtures/hud-home-design-v1.jsonc'), 'utf8');
// Eugene's chosen designs (design format version 2): must import as they are.
const chosenV1 = readFileSync(resolve('docs/hud-home/designs/v1-investor.json'), 'utf8');
const chosenV11 = readFileSync(resolve('docs/hud-home/designs/v1.1-investor.json'), 'utf8');

function findBrowser() {
  if (process.env.CHROME_PATH && existsSync(process.env.CHROME_PATH)) return process.env.CHROME_PATH;
  const pw = join(process.env.LOCALAPPDATA || '', 'ms-playwright');
  if (existsSync(pw)) {
    for (const d of readdirSync(pw).filter((n) => n.startsWith('chromium_headless_shell-')).sort().reverse()) {
      for (const sub of ['chrome-headless-shell-win64', 'chrome-win']) {
        const exe = join(pw, d, sub, 'chrome-headless-shell.exe');
        if (existsSync(exe)) return exe;
      }
    }
  }
  for (const p of ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome']) if (existsSync(p)) return p;
  throw new Error('No Chromium found: set CHROME_PATH');
}

const profile = mkdtempSync(join(tmpdir(), 'hud-home-check-'));
const browser = spawn(findBrowser(), [
  '--headless', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run',
  '--disable-extensions', '--host-resolver-rules=MAP * ~NOTFOUND', '--window-size=1600,1000', 'about:blank',
], { stdio: ['ignore', 'ignore', 'pipe'] });

const wsUrl = await new Promise((ok, fail) => {
  let buf = '';
  const t = setTimeout(() => fail(new Error('browser did not start')), 20000);
  browser.stderr.on('data', (c) => { buf += c; const m = /DevTools listening on (ws:\/\/\S+)/.exec(buf); if (m) { clearTimeout(t); ok(m[1]); } });
  browser.on('exit', (code) => fail(new Error(`browser exited ${code}`)));
});
const port = new URL(wsUrl).port;
const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
const ws = new WebSocket(targets.find((t) => t.type === 'page').webSocketDebuggerUrl, { perMessageDeflate: false });
await new Promise((ok) => ws.once('open', ok));

let nextId = 1;
const pending = new Map();
const events = [];
ws.on('message', (raw) => {
  const m = JSON.parse(raw);
  if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.fail(new Error(m.error.message)) : p.ok(m.result); }
  else if (m.method) events.push(m);
});
const send = (method, params = {}) => new Promise((ok, fail) => { const id = nextId++; pending.set(id, { ok, fail }); ws.send(JSON.stringify({ id, method, params })); });
async function evaluate(fn, ...args) {
  const r = await send('Runtime.evaluate', { expression: `(${fn})(...${JSON.stringify(args)})`, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  return r.result.value;
}

// Real key presses. Printable keys carry their text so the page sees e.key as typed.
const KEYS = {
  Tab: [9, 'Tab'], Enter: [13, 'Enter'], ' ': [32, 'Space'], End: [35, 'End'], Home: [36, 'Home'], Backspace: [8, 'Backspace'],
  ArrowLeft: [37, 'ArrowLeft'], ArrowUp: [38, 'ArrowUp'], ArrowRight: [39, 'ArrowRight'], ArrowDown: [40, 'ArrowDown'],
  '?': [191, 'Slash'], ',': [188, 'Comma'], '.': [190, 'Period'], '[': [219, 'BracketLeft'], ']': [221, 'BracketRight'],
};
async function press(key, { shift = false } = {}) {
  const [vk, code] = KEYS[key];
  const printable = key.length === 1;
  const base = { key, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk, modifiers: shift || key === '?' ? 8 : 0 };
  await send('Input.dispatchKeyEvent', { type: printable ? 'keyDown' : 'rawKeyDown', ...base, ...(printable ? { text: key, unmodifiedText: key } : {}) });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', ...base });
}

const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` - ${detail}` : ''}`); };

// Every keyboard-operable control on the page, by a stable name (data-k, id, or group).
const controlNames = () => evaluate(() => {
  const vis = (el) => el.getClientRects().length > 0 && !el.disabled;
  const out = [];
  for (const el of document.querySelectorAll('input, select, textarea, button, summary, canvas[tabindex]')) {
    if (el.type === 'file' || !vis(el)) continue;
    const group = el.getAttribute('role') === 'radio' ? el.parentElement.id : null;
    out.push(group ? `group:${group}` : el.dataset.k || el.id || `${el.tagName}:${el.textContent.trim().slice(0, 20)}`);
  }
  return [...new Set(out)];
});
const focusedName = () => evaluate(() => {
  const el = document.activeElement;
  if (!el || el === document.body) return 'body';
  if (el.getAttribute('role') === 'radio') return `group:${el.parentElement.id}`;
  return el.dataset.k || el.id || `${el.tagName}:${el.textContent.trim().slice(0, 20)}`;
});

try {
  await send('Runtime.enable'); await send('Log.enable'); await send('Page.enable'); await send('Network.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1600, height: 1000, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: pathToFileURL(page).href });
  for (let i = 0; i < 100 && !(await evaluate(() => document.readyState === 'complete' && !!window.HUDEDITOR).catch(() => false)); i++) await new Promise((r) => setTimeout(r, 100));
  await evaluate(() => window.HUDEDITOR.ready);

  // 1. Loads with no console errors and no network requests beyond the page itself.
  await new Promise((r) => setTimeout(r, 300));
  const errors = events.filter((e) => e.method === 'Runtime.exceptionThrown' || (e.method === 'Runtime.consoleAPICalled' && ['error', 'assert'].includes(e.params.type)) || (e.method === 'Log.entryAdded' && e.params.entry.level === 'error'));
  check('loads with no console errors', errors.length === 0, errors.map((e) => JSON.stringify(e.params).slice(0, 200)).join(' | '));
  const requests = events.filter((e) => e.method === 'Network.requestWillBeSent').map((e) => e.params.request.url).filter((u) => !u.startsWith('file:') && !u.startsWith('data:') && !u.startsWith('blob:'));
  check('makes no network requests', requests.length === 0, requests.join(', '));

  const reload = async (hash = '') => {
    // Mark the old page, so the wait below cannot mistake it for the reloaded one.
    await evaluate((hash) => { window.__old = true; localStorage.clear(); setTimeout(() => { location.hash = hash; location.reload(); }, 0); }, hash).catch(() => {});
    for (let i = 0; i < 100 && !(await evaluate(() => !window.__old && document.readyState === 'complete' && !!window.HUDEDITOR).catch(() => false)); i++) await new Promise((r) => setTimeout(r, 100));
    await evaluate(() => window.HUDEDITOR.ready);
  };

  // 2. Every control is reachable with Tab (one stop per radio group), and Shift+Tab goes back.
  await reload();
  await evaluate(() => { document.activeElement.blur(); window.scrollTo(0, 0); });
  const expected = await controlNames();
  const reached = [];
  for (let i = 0; i < 600; i++) {
    await press('Tab');
    const n = await focusedName();
    if (reached.length && n === reached[0]) break;
    reached.push(n);
  }
  const missing = expected.filter((n) => !reached.includes(n));
  check(`Tab reaches every control (${expected.length} controls, ${reached.length} Tab stops)`, missing.length === 0, missing.join(', '));
  await press('Tab');
  await press('Tab');
  const before = await focusedName();
  await press('Tab', { shift: true });
  const back = await focusedName();
  check('Shift+Tab goes back one control', before === reached[2] && back === reached[1], `${before} -> ${back}`);

  // 3. Every control changes the preview from the keyboard alone, and keeps the focus.
  // Each control is focused, a key is pressed (arrows, Space, typing), the canvas hash compared;
  // if the first key cannot move it (at the end of a range), the opposite and the Shift steps
  // are tried. The value is then put back so the next control starts from the same design.
  const keyRun = async (root) => {
    const names = await evaluate((root) => [...document.querySelectorAll(`${root} input, ${root} select`)].filter((el) => el.type !== 'file' && el.getClientRects().length).map((el) => el.dataset.k), root);
    const out = [];
    for (const k of names) {
      const info = await evaluate((k) => {
        const el = document.querySelector(`[data-k="${CSS.escape(k)}"]`);
        if (!el) return null;
        el.focus(); window.HUDEDITOR.renderUi();
        // Snapshot the design, the sample data and the slot, to put them back afterwards.
        window.__snap = { design: window.HUDEDITOR.exportText(), sample: structuredClone(window.HUDEDITOR.sample), sel: window.HUDEDITOR.sel };
        return { type: el.type, tag: el.tagName, hash: window.HUDEDITOR.hash(), old: el.type === 'checkbox' ? el.checked : el.value };
      }, k);
      if (!info) continue;
      // A drop-down's next option can draw the same (Global (1 px) -> 1 px), so it tries two steps each way.
      const tries = info.tag === 'SELECT' ? [['ArrowDown'], ['ArrowDown'], ['ArrowUp'], ['ArrowUp'], ['ArrowUp']]
        : info.type === 'range' ? [['ArrowRight'], ['ArrowLeft'], ['ArrowRight', true], ['ArrowLeft', true]]
        : info.type === 'number' ? [['ArrowUp'], ['ArrowDown'], ['ArrowUp', true], ['ArrowDown', true]]
        : info.type === 'checkbox' ? [[' ']]
        : [['text']];
      let changed = false, kept = true;
      for (const [key, shift] of tries) {
        if (key === 'text') { await press('End'); await press('Backspace'); await send('Input.insertText', { text: '7' }); }
        else await press(key, { shift });
        const after = await evaluate(() => { window.HUDEDITOR.renderUi(); return window.HUDEDITOR.hash(); });
        kept = kept && (await focusedName()) === k;
        if (after !== info.hash) { changed = true; break; }
      }
      out.push({ k, changed, kept });
      await evaluate((k, old) => {
        const el = document.querySelector(`[data-k="${CSS.escape(k)}"]`);
        if (el && k.startsWith('view.')) { if (el.type === 'checkbox') { if (el.checked !== old) el.click(); } else { el.value = old; el.dispatchEvent(new Event('change', { bubbles: true })); } }
        const E = window.HUDEDITOR, snap = window.__snap;
        E.importText(snap.design); E.setSample(snap.sample); E.selectSlot(snap.sel); E.rebuildForms();
      }, k, info.old);
    }
    return out;
  };
  await reload();
  let controls = [...(await keyRun('#stage .bar')).map((c) => ({ ...c, k: `view ${c.k}` })), ...(await keyRun('#globalForm'))];
  // Slot controls: every slot of the first starting design, one by one.
  const slotCount = await evaluate(() => window.HUDEDITOR.design.slots.length);
  for (let i = 0; i < slotCount; i++) {
    await reload();
    const id = await evaluate((i) => { window.HUDEDITOR.selectSlot(i); return window.HUDEDITOR.design.slots[i].id; }, i);
    controls.push(...(await keyRun('#slotForm')).map((c) => ({ ...c, k: `slot ${id} ${c.k}` })));
  }
  // Sample-data controls on a design that shows every field at once (one readout per field),
  // so a value that the starting design does not draw still has to reach the canvas.
  await reload();
  await evaluate(() => {
    const E = window.HUDEDITOR, H = HUD, S = E.sample, slots = [];
    let n = 0;
    const put = (kind, field, params = {}, extra = {}) => { const i = n++; slots.push({ id: `t${i}`, kind, field, params, x: 36 + (i % 8) * 72, y: 40 + Math.floor(i / 8) * 20, w: 70, style: 'plain', label: false, labelFont: 'scientifica', font: 'scientifica', ...extra }); };
    for (const f of H.FIELDS) {
      if (['list', 'rose', 'modules'].includes(f.type)) continue;
      const p = f.params?.[0];
      if (p) for (const o of H.paramOptions(p, S)) put('readout', f.id, { [p.key]: o }); else put('readout', f.id);
    }
    slots.push({ id: 'L1', kind: 'list', field: 'feed.messages', x: 100, y: 240, w: 190, lines: 6, font: 'scientifica' });
    slots.push({ id: 'L2', kind: 'list', field: 'feed.coding', x: 290, y: 240, w: 190, lines: 6, font: 'scientifica' });
    slots.push({ id: 'L3', kind: 'list', field: 'feed.agenda', x: 480, y: 240, w: 190, lines: 6, font: 'scientifica' });
    slots.push({ id: 'R', kind: 'arc', field: 'day.rose', x: 288, y: 150, r: 60, span: 360 });
    slots.push({ id: 'M', kind: 'modules', field: 'modules', x: 288, y: 10, w: 400, font: 'scientifica' });
    E.importText(JSON.stringify({ version: 2, slots }));
    E.rebuildForms();
  });
  controls.push(...(await keyRun('#sampleForm')).map((c) => ({ ...c, k: `sample ${c.k}` })));
  // Snap and 'pushes slots' change behaviour; 'Lists full' changes nothing where every list is already
  // full (as in Coder with Busy day). Each is checked on its own.
  const BEHAVIOUR = ['view view.snap', 'global.push', 'view view.full'];
  const dead = controls.filter((c) => !c.changed && !BEHAVIOUR.includes(c.k)), lost = controls.filter((c) => !c.kept);
  check(`every control changes the preview from the keyboard (${controls.length} controls)`, dead.length === 0, dead.map((c) => c.k).join('; '));
  check('the focus stays on the control after a key changes it (forms rebuild around it)', lost.length === 0, lost.map((c) => c.k).join('; '));

  // 4. One click focuses a drop-down without opening it; then the arrows change it.
  await reload();
  await evaluate(() => window.HUDEDITOR.selectSlot(1));
  const box = await evaluate(() => { const r = document.querySelector('[data-k="slot.field"]').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, v: document.querySelector('[data-k="slot.field"]').value }; });
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: box.x, y: box.y, button: 'left', clickCount: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: box.x, y: box.y, button: 'left', clickCount: 1 });
  const clicked = await focusedName();
  await press('ArrowDown');
  const fieldAfter = await evaluate(() => window.HUDEDITOR.design.slots[1].field);
  check('one click focuses a drop-down; ArrowDown then changes it at once', clicked === 'slot.field' && fieldAfter !== box.v, `focused ${clicked}, field ${box.v} -> ${fieldAfter}`);

  // 5. Canvas keys: arrows move the selected slot (Shift = 10 px), [ and ] change the slot.
  await reload();
  const canvasKeys = [];
  await evaluate(() => { window.HUDEDITOR.selectSlot(1); document.getElementById('view').focus(); });
  const x0 = await evaluate(() => window.HUDEDITOR.design.slots[1].x);
  await press('ArrowRight');
  canvasKeys.push(['ArrowRight +1', (await evaluate(() => window.HUDEDITOR.design.slots[1].x)) === x0 + 1]);
  await press('ArrowRight', { shift: true });
  canvasKeys.push(['Shift+ArrowRight +10', (await evaluate(() => window.HUDEDITOR.design.slots[1].x)) === x0 + 11]);
  const y0 = await evaluate(() => window.HUDEDITOR.design.slots[1].y);
  await press('ArrowUp');
  canvasKeys.push(['ArrowUp -1', (await evaluate(() => window.HUDEDITOR.design.slots[1].y)) === y0 - 1]);
  await press(']');
  canvasKeys.push([']', (await evaluate(() => window.HUDEDITOR.sel)) === 2]);
  await press('[');
  canvasKeys.push(['[', (await evaluate(() => window.HUDEDITOR.sel)) === 1]);
  canvasKeys.push(['canvas keeps the focus', (await focusedName()) === 'view']);
  check('canvas: arrows move the slot, Shift moves 10 px, [ ] select slots', canvasKeys.every((c) => c[1]), canvasKeys.filter((c) => !c[1]).map((c) => c[0]).join(', '));

  // 5b. Mirror pairs: moving the left ring moves its partner, mirrored across the centre line.
  await reload();
  const mir = await evaluate(() => { const E = window.HUDEDITOR, i = E.design.slots.findIndex((s) => s.id === 'd1'); E.selectSlot(i); document.getElementById('view').focus(); return E.design.slots[i].mirror; });
  await press('ArrowRight'); await press('ArrowDown', { shift: true });
  const pair = await evaluate(() => { const S = window.HUDEDITOR.design.slots, a = S.find((s) => s.id === 'd1'), b = S.find((s) => s.id === 'd4'); return { a: [a.x, a.y], b: [b.x, b.y] }; });
  check('mirror pairs: moving d1 moves d4 to its mirror image', mir === 'd4' && pair.a[0] + pair.b[0] === 576 && pair.a[1] === pair.b[1] && pair.a[0] === 83, JSON.stringify(pair));

  // 5c. Snapping: a drag near another slot's centre line lands on it and shows the guide; Alt moves freely.
  await reload();
  const drag = async (id, dx, alt) => {
    const p = await evaluate((id) => {
      const E = window.HUDEDITOR, v = document.getElementById('view');
      const b = E.render({ zoom: E.view.zoom }).report.slots.find((x) => x.id === id).box;
      E.renderUi();
      const r = v.getBoundingClientRect(), k = r.width / 576; // measured after the redraw sets the canvas size
      return { x: r.x + (b[0] + b[2]) / 2 * k, y: r.y + (b[1] + b[3]) / 2 * k, k };
    }, id);
    const mods = alt ? 1 : 0;
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: p.x, y: p.y, button: 'left', clickCount: 1, modifiers: mods });
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: p.x + dx * p.k / 2, y: p.y, button: 'left', buttons: 1, modifiers: mods });
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: p.x + dx * p.k, y: p.y, button: 'left', buttons: 1, modifiers: mods });
    const during = await evaluate(() => window.HUDEDITOR.guides.slice());
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: p.x + dx * p.k, y: p.y, button: 'left', clickCount: 1, modifiers: mods });
    return { during, x: await evaluate((id) => window.HUDEDITOR.design.slots.find((s) => s.id === id).x, id) };
  };
  const snapped = await drag('wait', 2, false);
  const lined = await evaluate((g) => { const b = window.HUDEDITOR.render({ zoom: 1 }).report.slots.find((x) => x.id === 'wait').box; return g.some((l) => l.x != null && [b[0], (b[0] + b[2]) / 2, b[2]].some((e) => Math.abs(e - l.x) <= 0.5)); }, snapped.during);
  check('snapping: a 2 px drag snaps the box onto a line (edge or centre) and shows its guide', snapped.during.length > 0 && lined && snapped.x !== 458, JSON.stringify(snapped));
  const free = await drag('wait', 2, true);
  check('snapping: with Alt the drag moves freely (exactly 2 px)', free.x === snapped.x + 2 && free.during.length === 0, JSON.stringify(free));
  await evaluate(() => { const E = window.HUDEDITOR; E.selectSlot(E.design.slots.findIndex((s) => s.id === 'wait')); document.getElementById('view').focus(); });
  const x0w = await evaluate(() => window.HUDEDITOR.design.slots.find((s) => s.id === 'wait').x);
  await press('ArrowLeft', { shift: true });
  const step = await evaluate(() => ({ x: window.HUDEDITOR.design.slots.find((s) => s.id === 'wait').x, g: window.HUDEDITOR.guides.length }));
  check('snapping: Shift+arrow stops at the first line on its way (guide shown)', x0w - step.x >= 1 && x0w - step.x <= 10 && step.g > 0, `${x0w} -> ${step.x}`);

  // 5d. The keep-clear force, by keyboard: push on, the width 20 px up, then back.
  await reload();
  await evaluate(() => document.querySelector('[data-k="global.push"]').focus());
  await press(' ');
  await evaluate(() => document.querySelector('[data-k="global.keepW"]').focus());
  await press('ArrowRight', { shift: true });
  await new Promise((r) => setTimeout(r, 2500));
  const pushed = await evaluate(() => {
    const E = window.HUDEDITOR, D = E.design, kc = D.global.keepClear, kb = [288 - kc.w / 2, 144 - kc.h / 2, 288 + kc.w / 2, 144 + kc.h / 2];
    const R = E.render({ zoom: 1 }).report, inBox = R.slots.filter((r) => r.box[0] < kb[2] && r.box[2] > kb[0] && r.box[1] < kb[3] && r.box[3] > kb[1]).map((r) => r.id);
    const moved = D.slots.filter((s) => E.homes[s.id] && (E.homes[s.id].x !== s.x || E.homes[s.id].y !== s.y)).map((s) => s.id);
    const asym = D.slots.filter((s) => s.mirror && s.x + D.slots.find((m) => m.id === s.mirror).x !== 576).map((s) => s.id);
    return { w: kc.w, inBox, moved, asym, whole: D.slots.every((s) => Number.isInteger(s.x) && Number.isInteger(s.y)) };
  });
  check('keep-clear force: 20 px wider pushes slots out (whole pixels, pairs symmetric)', pushed.w === 200 && !pushed.inBox.length && pushed.moved.length > 0 && !pushed.asym.length && pushed.whole, JSON.stringify(pushed));
  await press('ArrowLeft', { shift: true });
  await new Promise((r) => setTimeout(r, 2500));
  const homeAgain = await evaluate(() => { const E = window.HUDEDITOR; return E.design.slots.filter((s) => Math.abs(E.homes[s.id].x - s.x) > 1 || Math.abs(E.homes[s.id].y - s.y) > 1).map((s) => s.id); });
  check('keep-clear force: back to 180 px, every slot returns home', homeAgain.length === 0, homeAgain.join(', '));

  // 6. Radio groups: arrows move and pick (starting designs, sample presets).
  await reload();
  await evaluate(() => document.querySelector('#designBar [role=radio]').focus());
  const h0 = await evaluate(() => window.HUDEDITOR.hash());
  await press('ArrowRight');
  const picked = await evaluate(() => ({ name: window.HUDEDITOR.design.name, want: window.HUDEDITOR.DEFAULTS[1].name, hash: window.HUDEDITOR.hash() }));
  check('starting designs: ArrowRight picks the next design', picked.name === picked.want && picked.hash !== h0, `${picked.name}`);
  await evaluate(() => document.querySelector('#presetBar [role=radio]').focus());
  const t0 = await evaluate(() => window.HUDEDITOR.sample.time);
  await press('ArrowRight');
  const t1 = await evaluate(() => window.HUDEDITOR.sample.time);
  check('sample presets: ArrowRight picks the next preset', t0 !== t1, `${t0} -> ${t1}`);
  const undo = await evaluate(() => { document.getElementById('designUndo').click(); return window.HUDEDITOR.design.name; });
  check('Undo the pick restores the previous design', undo === 'Coder', undo);

  // 7. Ball and help keys (focus on the page, not in a box).
  await reload();
  await evaluate(() => document.activeElement.blur());
  await press('.');
  await new Promise((r) => setTimeout(r, 900));
  check('"." moves the ball (as a swipe)', (await evaluate(() => window.HUDEDITOR.sample.module)) === 1);
  await press('ArrowRight');
  await new Promise((r) => setTimeout(r, 900));
  check('ArrowRight with nothing focused moves the ball', (await evaluate(() => window.HUDEDITOR.sample.module)) === 2);
  await press('?');
  check('"?" shows the key list', await evaluate(() => !document.getElementById('help').hidden));
  await evaluate(() => document.querySelector('[data-k="slot.x"]').focus());
  await press('?');
  check('"?" in a number box does not toggle the list', await evaluate(() => !document.getElementById('help').hidden));

  // 8. Buttons: ball, add, duplicate, remove.
  await reload();
  const buttons = await evaluate(async () => {
    const E = window.HUDEDITOR, out = [];
    const pressB = async (sel, name) => { E.renderUi(); const a = E.hash(); document.querySelector(sel).click(); await new Promise((r) => setTimeout(r, 900)); E.renderUi(); out.push({ name, changed: a !== E.hash() }); };
    await pressB('#ballRight', 'ball right');
    const ballAt = E.ball;
    await pressB('#ballLeft', 'ball left');
    await pressB('#slotAdd', 'add slot');
    await pressB('#slotDup', 'duplicate slot');
    await pressB('#slotDel', 'remove slot');
    return { out, ballAt };
  });
  const deadButtons = buttons.out.filter((b) => !b.changed);
  check('ball, add, duplicate and remove buttons change the preview', deadButtons.length === 0, deadButtons.map((b) => b.name).join(', '));
  check('the ball slides to the next module', buttons.ballAt === 1, `ball at ${buttons.ballAt}`);

  // 9. Export -> import round-trips each starting design (with comments); v1 imports upgraded.
  const rt = await evaluate(() => {
    const E = window.HUDEDITOR, out = [];
    E.DEFAULTS.forEach((d, i) => {
      E.applyDefault(i);
      const a = E.exportText();
      E.importText('// a comment\n' + a.replace('"version": 2,', '"version": 2, /* inline */'));
      const b = E.exportText();
      out.push({ name: d.name, same: a === b });
    });
    return out;
  });
  check(`export -> import round-trips every starting design (${rt.length})`, rt.every((r) => r.same), rt.filter((r) => !r.same).map((r) => r.name).join(', '));
  const up = await evaluate((txt) => { const notes = window.HUDEDITOR.importText(txt); const D = window.HUDEDITOR.design; return { version: D.version, slots: D.slots.length, ladder: D.slots.some((s) => s.kind === 'ladder'), notes }; }, v1Text);
  check('a version 1 design file imports, upgraded to version 2', up.version === 2 && !up.ladder && up.slots === 15 && up.notes.length >= 2, `${up.slots} slots; ${up.notes.join('; ')}`);
  // The chosen designs in the editor, lists full: v1 shows exactly its known errors (its lists run off the
  // bottom of the screen, found on the G2); v1.1 has no errors or warnings. Both export the same text.
  const importChosen = (txt) => evaluate((txt) => {
    const E = window.HUDEDITOR, notes = E.importText(txt), cr = (t) => t.split(String.fromCharCode(13)).join('');
    E.view.full = true;
    const r = E.render({ zoom: 1 });
    return { notes, errors: [...new Set(r.errors.map((w) => w.replace(/text ".*" leaves/, 'text leaves')))].sort(), warnings: r.warnings.length - r.errors.length, same: cr(E.exportText()) === cr(txt) };
  }, txt);
  const v1 = await importChosen(chosenV1);
  const known = ['agenda: crosses the screen edge', 'agenda: text leaves the canvas', 'msgs: crosses the screen edge', 'msgs: text leaves the canvas'];
  check('the chosen v1 design imports unchanged and shows exactly its known errors (lists off the bottom edge)', !v1.notes.length && v1.same && JSON.stringify(v1.errors) === JSON.stringify(known), JSON.stringify(v1));
  const v11 = await importChosen(chosenV11);
  check('v1.1 imports unchanged with no errors and no warnings (lists full)', !v11.notes.length && v11.same && !v11.errors.length && !v11.warnings, JSON.stringify(v11));
  const fullToggle = await evaluate(() => {
    const E = window.HUDEDITOR;
    E.applyDefault(0); E.applyPreset('quiet-morning');
    const box = document.getElementById('vFull');
    if (!box.checked) box.click();
    const a = E.hash(); box.click(); const b = E.hash(); box.click();
    return { changed: a !== b, back: E.hash() === a };
  });
  check('"Lists full" draws every list to its maximum (Quiet morning has one message)', fullToggle.changed && fullToggle.back, JSON.stringify(fullToggle));
  const bad = await evaluate(() => { try { window.HUDEDITOR.importText('{"version":3,"slots":[]}'); return 'accepted'; } catch (e) { return e.message; } });
  check('import refuses an unknown version', /version/.test(bad), bad);

  // 10. Every starting design with every preset: no text off the canvas, centre clear, safe edge.
  await reload();
  const grid = await evaluate(() => {
    const E = window.HUDEDITOR, out = {};
    E.DEFAULTS.forEach((d, i) => {
      E.applyDefault(i);
      for (const p of document.querySelectorAll('#presetBar button')) { p.click(); out[`${d.name}/${p.dataset.id}`] = E.render({ zoom: 1 }).warnings; }
    });
    return out;
  });
  check(`all ${Object.keys(grid).length} design x preset pictures were checked`, Object.keys(grid).length >= 24);
  for (const [id, w] of Object.entries(grid)) if (w.length) check(`${id}: no text off the canvas, centre clear, inside the safe edge`, false, w.join('; '));
  check('every design x preset: no warnings', Object.values(grid).every((w) => !w.length));

  // 10b. No two slots touch: each slot is drawn alone into a recording context (pixel mode draws
  // with fillRect only), and no lit pixel of one may lie within 4 px of another's, labels included.
  const touching = await evaluate(() => {
    const E = window.HUDEDITOR, out = [];
    const mask = (D, slot, data) => {
      const m = new Uint8Array(576 * 288);
      let style = '';
      const ctx = new Proxy({ fillRect(x, y, w, h) { if (style === '#000') return; for (let j = Math.max(0, y); j < Math.min(288, y + h); j++) for (let i = Math.max(0, x); i < Math.min(576, x + w); i++) m[j * 576 + i] = 1; } },
        { get: (t, k) => (k in t ? t[k] : () => {}), set: (t, k, v) => { if (k === 'fillStyle') style = v; return true; } });
      HUD.drawHud(ctx, data, Object.assign({}, D, { slots: [slot] }));
      return m;
    };
    const near = (A, B, g) => {
      for (let y = 0; y < 288; y++) for (let x = 0; x < 576; x++) {
        if (!A[y * 576 + x]) continue;
        for (let dy = -g; dy <= g; dy++) for (let dx = -g; dx <= g; dx++) { const X = x + dx, Y = y + dy; if (X >= 0 && X < 576 && Y >= 0 && Y < 288 && B[Y * 576 + X]) return `${x},${y}`; }
      }
      return null;
    };
    for (const D of E.DEFAULTS) for (const p of HUD_SAMPLES.PRESETS) {
      const data = HUD_SAMPLES.presetData(p.id), ms = D.slots.map((s) => mask(D, s, data));
      for (let a = 0; a < ms.length; a++) for (let b = a + 1; b < ms.length; b++) { const h = near(ms[a], ms[b], 4); if (h) out.push(`${D.name}/${p.id}: ${D.slots[a].id} and ${D.slots[b].id} near ${h}`); }
    }
    return out;
  });
  check('no two slots of a starting design draw within 4 px of each other (labels included), any preset', touching.length === 0, touching.join('; '));

  // 11. Exact G2 pixels: at most 16 brightness levels; smooth mode adds anti-aliased levels.
  const levels = await evaluate(() => {
    const count = (exact) => {
      window.HUDEDITOR.render({ zoom: 1, exact, guides: false, backdrop: false });
      const c = document.getElementById('view'), p = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, s = new Set();
      for (let i = 0; i < p.length; i += 4) s.add(p[i + 1]);
      return s.size;
    };
    return { exact: count(true), smooth: count(false) };
  });
  check('exact mode shows at most 16 levels (plus black); smooth mode shows more', levels.exact <= 16 && levels.smooth > levels.exact, `exact ${levels.exact}, smooth ${levels.smooth}`);

  // Errors raised during the whole run.
  const late = events.filter((e) => e.method === 'Runtime.exceptionThrown');
  check('no exceptions during the checks', late.length === 0, late.map((e) => e.params.exceptionDetails.exception?.description?.slice(0, 200)).join(' | '));

  if (previews) {
    const dir = resolve('docs/hud-home/previews');
    mkdirSync(dir, { recursive: true });
    // Each starting design with the sample day that suits it, then the first design at its limits.
    const shots = [[0, 'coding-day', 'design-coder.png'], [1, 'investor-morning', 'design-investor.png'], [2, 'quiet-morning', 'design-minimal.png'],
      [3, 'busy-day', 'design-day-planner.png'], [4, 'busy-day', 'design-everything.png'], [0, 'near-limits', 'coder-near-limits.png'], [0, 'long-text', 'coder-long-text.png']];
    for (const [i, preset, file] of shots) {
      const url = await evaluate((i, preset) => { localStorage.clear(); window.HUDEDITOR.applyDefault(i); window.HUDEDITOR.applyPreset(preset); return window.HUDEDITOR.snapshot({ zoom: 2 }); }, i, preset);
      writeFileSync(join(dir, file), Buffer.from(url.split(',')[1], 'base64'));
      console.log('wrote', `docs/hud-home/previews/${file}`);
    }
    await evaluate(() => { window.HUDEDITOR.applyDefault(4); window.HUDEDITOR.applyPreset('busy-day'); window.HUDEDITOR.view.backdrop = 'sky'; window.HUDEDITOR.renderUi(); document.getElementById('help').hidden = false; });
    const shot = await send('Page.captureScreenshot', { format: 'png' });
    mkdirSync(resolve('.local/hud-home-editor'), { recursive: true });
    writeFileSync(resolve('.local/hud-home-editor/editor.png'), Buffer.from(shot.data, 'base64'));
    console.log('wrote .local/hud-home-editor/editor.png');
  }
} finally {
  ws.close();
  browser.kill();
  await new Promise((r) => setTimeout(r, 300));
  try { rmSync(profile, { recursive: true, force: true }); } catch { /* the browser may still hold a file */ }
}

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);
