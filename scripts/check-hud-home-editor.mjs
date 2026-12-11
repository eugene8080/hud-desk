// Headless check of docs/hud-home/hud-home-editor.html, opened from disk.
// Usage: node scripts/check-hud-home-editor.mjs [--previews]
//   --previews  also writes docs/hud-home/previews/*.png (tracked) and an editor screenshot to
//               .local/hud-home-editor/editor.png (untracked).
// Browser: CHROME_PATH, else Playwright's headless shell under %LOCALAPPDATA%\ms-playwright, else
// Chrome's default install. The browser runs with every host name mapped to nothing, so the page
// cannot reach any network: the check also proves the page needs none.
// Talks to the browser over the DevTools protocol with the repo's own `ws` package.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import WebSocket from 'ws';

const previews = process.argv.includes('--previews');
const page = resolve('docs/hud-home/hud-home-editor.html');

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

const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` - ${detail}` : ''}`); };

try {
  await send('Runtime.enable'); await send('Log.enable'); await send('Page.enable'); await send('Network.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1600, height: 1000, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: pathToFileURL(page).href });
  for (let i = 0; i < 100 && !(await evaluate(() => document.readyState === 'complete' && !!window.HUDEDITOR).catch(() => false)); i++) await new Promise((r) => setTimeout(r, 100));

  // 1. Loads with no console errors and no network requests beyond the page itself.
  await new Promise((r) => setTimeout(r, 300));
  const errors = events.filter((e) => e.method === 'Runtime.exceptionThrown' || (e.method === 'Runtime.consoleAPICalled' && ['error', 'assert'].includes(e.params.type)) || (e.method === 'Log.entryAdded' && e.params.entry.level === 'error'));
  check('loads with no console errors', errors.length === 0, errors.map((e) => JSON.stringify(e.params).slice(0, 200)).join(' | '));
  const requests = events.filter((e) => e.method === 'Network.requestWillBeSent').map((e) => e.params.request.url).filter((u) => !u.startsWith('file:') && !u.startsWith('data:') && !u.startsWith('blob:'));
  check('makes no network requests', requests.length === 0, requests.join(', '));

  // 2. Every control changes the preview. Each control is changed, the canvas hash compared, and
  // the page reloaded to defaults between groups so one change does not hide another.
  const controlRun = async (group) => evaluate(async (group) => {
    const E = window.HUDEDITOR, out = [];
    const tick = () => new Promise((r) => setTimeout(r, 30));
    const roots = { view: ['#stage .bar'], global: ['#globalForm'], sample: ['#sampleForm'], slot: ['#slotForm'] }[group];
    const els = roots.flatMap((sel) => [...document.querySelectorAll(`${sel} input, ${sel} select`)]).filter((el) => el.type !== 'file');
    for (let idx = 0; idx < els.length; idx++) {
      const el = els[idx];
      if (!el.isConnected) continue;
      const label = el.closest('label')?.querySelector('span')?.textContent || el.closest('label')?.textContent?.trim().slice(0, 30) || el.id;
      E.renderUi(); const before = E.hash();
      const old = el.type === 'checkbox' ? el.checked : el.value;
      if (el.type === 'checkbox') el.checked = !el.checked;
      else if (el.tagName === 'SELECT') { const opts = [...el.options].map((o) => o.value); el.value = opts[(opts.indexOf(el.value) + 1) % opts.length]; }
      else if (el.type === 'color') el.value = el.value === '#ffffff' ? '#ff8800' : '#ffffff';
      else if (el.type === 'range') { const lo = +el.min, hi = +el.max, v = +el.value; el.value = String(v + (hi - lo) / 3 > hi ? v - (hi - lo) / 3 : v + (hi - lo) / 3); }
      else if (el.type === 'number') el.value = el.value === '' ? '50' : String(Number(el.value) + (Number(el.value) > 5 ? -3 : 3));
      else if (el.type === 'text') el.value = /^\d{1,2}:\d{2}$/.test(el.value) ? (el.value === '09:15' ? '16:45' : '09:15') : /^\d{4}-/.test(el.value) ? '2026-12-14' : 'Changed text here';
      el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true }));
      await tick(); E.renderUi();
      const after = E.hash();
      out.push({ group, label, changed: before !== after, value: String(el.type === 'checkbox' ? el.checked : el.value) });
      // Put it back so the next control starts from the same design.
      if (el.isConnected) {
        if (el.type === 'checkbox') el.checked = old; else el.value = old;
        el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true }));
        await tick();
      }
    }
    return out;
  }, group);
  const reload = async () => {
    // Mark the old page, so the wait below cannot mistake it for the reloaded one.
    await evaluate(() => { window.__old = true; localStorage.clear(); setTimeout(() => location.reload(), 0); }).catch(() => {});
    for (let i = 0; i < 100 && !(await evaluate(() => !window.__old && document.readyState === 'complete' && !!window.HUDEDITOR).catch(() => false)); i++) await new Promise((r) => setTimeout(r, 100));
  };
  await reload();
  // Turn slot outlines on first so the outline checkbox itself is tested in its own pass.
  let controls = [...await controlRun('view'), ...await controlRun('global')];
  // Slot controls: every slot of the default design, one by one.
  const slotCount = await evaluate(() => window.HUDEDITOR.design.slots.length);
  for (let i = 0; i < slotCount; i++) {
    await reload();
    await evaluate((i) => window.HUDEDITOR.selectSlot(i), i);
    controls.push(...(await controlRun('slot')).map((c) => ({ ...c, label: `slot ${i} ${c.label}` })));
  }
  // Sample-data controls on a design that shows every field at once (one readout per field),
  // so a value that the default design does not draw still has to reach the canvas.
  await reload();
  await evaluate(() => {
    const E = window.HUDEDITOR, H = HUD, S = E.sample, slots = [];
    let n = 0;
    const put = (kind, field, params = {}, extra = {}) => { const i = n++; slots.push({ id: `t${i}`, kind, field, params, x: 30 + (i % 8) * 70, y: 40 + Math.floor(i / 8) * 26, w: 68, scale: 0.6, style: 'plain', label: false, ...extra }); };
    for (const f of H.FIELDS) {
      if (['list', 'rose', 'modules', 'none'].includes(f.type)) continue;
      const p = f.params?.[0];
      if (p) for (const o of H.paramOptions(p, S)) put('readout', f.id, { [p.key]: o }); else put('readout', f.id);
    }
    slots.push({ id: 'L1', kind: 'list', field: 'feed.messages', x: 100, y: 250, w: 190, lines: 6, scale: 0.6 });
    slots.push({ id: 'L2', kind: 'list', field: 'feed.coding', x: 290, y: 250, w: 190, lines: 6, scale: 0.6 });
    slots.push({ id: 'L3', kind: 'list', field: 'feed.agenda', x: 480, y: 250, w: 190, lines: 6, scale: 0.6 });
    slots.push({ id: 'R', kind: 'arc', field: 'day.rose', x: 288, y: 120, r: 80, span: 360, scale: 1 });
    slots.push({ id: 'M', kind: 'modules', field: 'modules', x: 288, y: 10, w: 400 });
    E.importText(JSON.stringify({ version: 1, slots }));
    E.rebuildForms();
  });
  controls.push(...await controlRun('sample'));
  const dead = controls.filter((c) => !c.changed);
  check(`every control changes the preview (${controls.length} control changes)`, dead.length === 0, dead.map((c) => `${c.group}: ${c.label} -> ${c.value}`).join('; '));

  // Buttons: presets, ball, add/duplicate/remove.
  await reload();
  const buttons = await evaluate(async () => {
    const E = window.HUDEDITOR, out = [];
    const press = async (sel, name) => { E.renderUi(); const a = E.hash(); document.querySelector(sel).click(); await new Promise((r) => setTimeout(r, 900)); E.renderUi(); out.push({ name, changed: a !== E.hash() }); };
    for (const b of document.querySelectorAll('#presetBar button')) { const a = E.hash(); b.click(); await new Promise((r) => setTimeout(r, 50)); out.push({ name: `preset ${b.textContent}`, changed: true, hash: E.hash(), before: a }); }
    await press('#presetBar button', 'preset Busy day again');
    await press('#ballRight', 'ball right');
    const ballAt = E.ball;
    await press('#ballLeft', 'ball left');
    await press('#slotAdd', 'add slot');
    await press('#slotDup', 'duplicate slot');
    await press('#slotDel', 'remove slot');
    return { out, ballAt };
  });
  const presetHashes = new Set(buttons.out.filter((b) => b.hash).map((b) => b.hash));
  check('each preset draws a different picture', presetHashes.size === buttons.out.filter((b) => b.hash).length, `${presetHashes.size} distinct`);
  const deadButtons = buttons.out.filter((b) => !b.changed);
  check('ball, add, duplicate and remove buttons change the preview', deadButtons.length === 0, deadButtons.map((b) => b.name).join(', '));
  check('the ball slides to the next module', buttons.ballAt === 1, `ball at ${buttons.ballAt}`);

  // Keyboard: ArrowRight moves the ball as a swipe will.
  await reload();
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'ArrowRight', code: 'ArrowRight', windowsVirtualKeyCode: 39 });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'ArrowRight', code: 'ArrowRight', windowsVirtualKeyCode: 39 });
  await new Promise((r) => setTimeout(r, 900));
  check('ArrowRight moves the ball', (await evaluate(() => window.HUDEDITOR.sample.module)) === 1);

  // 3. Export -> import round-trips the design (also after edits and with comments).
  const rt = await evaluate(() => {
    const E = window.HUDEDITOR;
    E.applyPreset('investor-morning');
    const a = E.exportText();
    E.importText('// a comment\n' + a.replace('"version": 1,', '"version": 1, /* inline */'));
    const b = E.exportText();
    E.importText(b);
    return { same: a === b && b === E.exportText(), slots: JSON.parse(a).slots.length };
  });
  check('export -> import round-trips the design', rt.same, `${rt.slots} slots`);
  const bad = await evaluate(() => { try { window.HUDEDITOR.importText('{"version":2,"slots":[]}'); return 'accepted'; } catch (e) { return e.message; } });
  check('import refuses a wrong version', /version/.test(bad), bad);

  // 4. Presets render without text leaving the canvas, and with the centre clear.
  await reload();
  const presetWarn = await evaluate(() => {
    const out = {};
    for (const b of document.querySelectorAll('#presetBar button')) { b.click(); out[b.dataset.id] = window.HUDEDITOR.render({ zoom: 1 }).warnings; }
    return out;
  });
  check('all six presets were checked', Object.keys(presetWarn).length === 6, Object.keys(presetWarn).join(', '));
  for (const [id, w] of Object.entries(presetWarn)) check(`preset ${id}: no text off the canvas, centre clear`, w.length === 0, w.join('; '));

  // Errors raised during the whole run.
  const late = events.filter((e) => e.method === 'Runtime.exceptionThrown');
  check('no exceptions during the checks', late.length === 0, late.map((e) => e.params.exceptionDetails.exception?.description?.slice(0, 200)).join(' | '));

  if (previews) {
    const dir = resolve('docs/hud-home/previews');
    mkdirSync(dir, { recursive: true });
    for (const [id, file] of [['busy-day', 'default.png'], ['investor-morning', 'preset-investor-morning.png'], ['long-text', 'preset-long-text.png'], ['near-limits', 'preset-near-limits.png']]) {
      const url = await evaluate((id) => { localStorage.clear(); window.HUDEDITOR.applyPreset(id); return window.HUDEDITOR.snapshot({ zoom: 2 }); }, id);
      writeFileSync(join(dir, file), Buffer.from(url.split(',')[1], 'base64'));
      console.log('wrote', join('docs/hud-home/previews', file));
    }
    await evaluate(() => { window.HUDEDITOR.applyPreset('busy-day'); window.HUDEDITOR.view.backdrop = 'sky'; window.HUDEDITOR.renderUi(); });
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
