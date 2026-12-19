// The phone page and the keyboard that follows the glasses (2026-12-03), on the real app/index.html in linkedom with
// app/src/phone.ts: the page stays on Settings while the glasses' module changes, a module page follows it, and a
// draft's key brings the module page back (showModulePage). Also Eugene's two layout fixes of the same day: Usage's
// refresh button left of its fold chevron, and no Black screen button in Settings > Bluetooth keyboard. Stubbed deps,
// no bridge.
import test from 'node:test';
import * as cachePolicy from '../app/src/markets-cache-policy.mjs';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import ts from '../app/node_modules/typescript/lib/typescript.js';
import { loadI18n } from './load-i18n.mjs';
import { pasteModules } from './load-paste.mjs';
import { BRIDGE_VERSION } from '../bridge/version.mjs';
import * as chatLang from '../app/src/chat-lang.mjs';

const { parseHTML } = createRequire(import.meta.url)('linkedom');
const { exports: i18n } = loadI18n();
const INDEX = readFileSync(new URL('../app/index.html', import.meta.url), 'utf8');
const transpile = name => ts.transpileModule(readFileSync(new URL(`../app/src/${name}`, import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const load = (name, context) => { const exports = {}; vm.runInNewContext(transpile(name), { exports, ...context }); return exports; };

const { LATEST_BRIDGE_VERSION, compareBridgeVersions, bridgeUpdateAvailable } = load('bridge-version.ts', {});

test('the phone and bridge use the same version and compare each component numerically', () => {
  assert.equal(LATEST_BRIDGE_VERSION, BRIDGE_VERSION);
  assert.ok(compareBridgeVersions('1.0.99', '1.0.100') < 0);
  assert.ok(compareBridgeVersions('1.10.0', '1.2.999') > 0);
  assert.ok(compareBridgeVersions('2.0.0', '1.99.99') > 0);
  assert.equal(compareBridgeVersions('1.0.100', '1.0.100'), 0);
});

// The phone page's modules, each with its own imports (as tests/reader-card.test.mjs loads them).
function phoneModule(document, usage) {
  const canvas = { createElement: () => ({ getContext: () => ({ font: '', measureText: value => ({ width: value.length * 10 }) }) }) };
  const text = load('text.ts', { TextEncoder });
  const list = load('session-list.ts', { __APP_VERSION__: '1.0.162', TextEncoder, document: canvas, require: name => (name === './i18n' ? i18n : text) });
  // The Coding page reads the sessions, workspaces and usage at once: empty answers.
  const api = { api: { threads: async () => [], workspaces: async () => [], usage: async () => usage } };
  const mail = load('mail.ts', { require: name => ({ './i18n': i18n, './session-list': list, './api': api })[name] });
  const sort = load('sort.ts', { require: () => i18n });
  const chat = load('chat.ts', { require: name => ({ './i18n': i18n, './mail': mail, './api': api, './session-list': list, './sort': sort, './chat-lang.mjs': chatLang })[name] });
  const modules = {
    './markets-cache-policy.mjs': cachePolicy, './api': api, './i18n': i18n, './session-list': list, './mail': mail, './chat': chat, './sort': sort,
    './filters': load('filters.ts', { require: () => i18n }),
    './usage-reset': load('usage-reset.ts', { require: () => i18n }),
    './reader-module': load('reader-module.ts', { TextEncoder, require: name => ({ './i18n': i18n, './api': api, './chat': chat, './session-list': list })[name] }),
    './reader-send': load('reader-send.ts', { document, navigator: {}, require: () => i18n }),
    './reader-folder': load('reader-folder.ts', { document, navigator: {}, require: () => i18n }),
    './share': load('share.ts', { require: () => i18n }),
    './ai-chat': load('ai-chat.ts', { require: name => name === './coding-read' ? load('coding-read.ts', {}) : i18n }),
    './pick-rows': load('pick-rows.ts', { document }),
  };
  modules['./phone-calendar'] = load('phone-calendar.ts', { document, navigator: {}, require: name => ({ './api': api, './i18n': i18n,
    './ai-calendar': load('ai-calendar.ts', { require: () => i18n }), './pick-rows': modules['./pick-rows'] })[name] });
  modules['./phone-local-cloud-ai'] = load('phone-local-cloud-ai.ts', { document, require: name => ({ './api': api, './i18n': i18n,
    './pick-rows': modules['./pick-rows'] })[name] });
  // Library folders (2026-12-05): app/src/phone-library.ts and its rows (app/src/reader-browse.ts).
  modules['./reader-browse'] = load('reader-browse.ts', { Intl, require: name => ({ './i18n': i18n, './reader-module': modules['./reader-module'] })[name] });
  modules['./phone-library'] = load('phone-library.ts', { document, require: name => ({ './api': api, './i18n': i18n, './reader-folder': modules['./reader-folder'],
    './reader-browse': modules['./reader-browse'], './reader-module': modules['./reader-module'] })[name] });
  // News feeds (2026-12-07): app/src/phone-news.ts and its rows (app/src/reader-news.ts).
  modules['./reader-news'] = load('reader-news.ts', { require: name => ({ './i18n': i18n })[name] });
  modules['./phone-news'] = load('phone-news.ts', { document, require: name => ({ './api': api, './i18n': i18n, './reader-news': modules['./reader-news'] })[name] });
  // Markets (2026-12-10): app/src/phone-markets.ts and its helpers (app/src/markets.ts).
  modules['./markets-read'] = load('markets-read.ts', { require: () => load('coding-read.ts', {}) });
  modules['./markets-chart-axes'] = load('markets-chart-axes.ts', { require: name => (name === './i18n' ? i18n : undefined) });
  modules['./markets-asset-class'] = load('markets-asset-class.ts', {});
  modules['./markets-intraday'] = load('markets-intraday.ts', { require: name => modules[name] });
  modules['./markets-twelve-data'] = load('markets-twelve-data.ts', { require: name => modules[name] });
  modules['./markets-fmp'] = load('markets-fmp.ts', { require: name => modules[name] });
  modules['./markets-combined'] = load('markets-combined.ts', { require: name => modules[name] });
  modules['./markets'] = load('markets.ts', { Intl, require: name => name === './i18n' ? i18n : modules[name] });
  modules['./phone-key-field'] = load('phone-key-field.ts', {});
  modules['./phone-card'] = load('phone-card.ts', { document });
  modules['./chesly'] = load('chesly.ts', { require: name => modules[name] });
  modules['./phone-chesly'] = load('phone-chesly.ts', { document, require: name => name === './i18n' ? i18n : modules[name] });
  modules['./phone-markets'] = load('phone-markets.ts', { document, require: name => name === './i18n' ? i18n : modules[name] });
  modules['./coding-board'] = load('coding-board.ts', { require: () => i18n });
  modules['./phone-coding-board'] = load('phone-coding-board.ts', { document, require: name => modules[name] });
  // Offline reading (2026-12-07): app/src/phone-offline.ts and the store it reads its constants from.
  modules['./offline-store'] = load('offline-store.ts', { TextEncoder, URL, Intl, require: () => ({}) });
  modules['./phone-offline'] = load('phone-offline.ts', { document, Intl, require: name => ({ './i18n': i18n, './offline-store': modules['./offline-store'] })[name] });
  // Save from Chrome (2026-12-19): app/src/phone-paste.ts and what it reads (tests/load-paste.mjs).
  Object.assign(modules, pasteModules(i18n));

  modules['./swipe-delete'] = load('swipe-delete.ts', {});
  return load('phone.ts', { document, navigator: {}, window: document.defaultView, TextEncoder,
    HTMLInputElement: document.defaultView.HTMLInputElement,
    setTimeout: () => 0, clearTimeout: () => {}, setInterval: () => 0,
    require: name => modules[name] });
}

function page(usage = {}, mode = 'computer') {
  const { document } = parseHTML(INDEX);
  for (const select of document.querySelectorAll('select')) {
    let value = '';
    Object.defineProperty(select, 'value', { get: () => value, set: next => { value = String(next); }, configurable: true });
  }
  const glasses = { selected: 'coding', switched: [] };
  const deps = new Proxy({
    modules: () => ({ offered: ['coding', 'email', 'chat'], selected: glasses.selected }),
    setModule: async module => { glasses.switched.push(module); glasses.selected = module; },
    agentName: id => ({ antigravity: 'Antigravity' }[id] ?? id),
    resetMode: () => mode,
    reader: () => ({ font: 'native', menuFont: 'native', fonts: [{ id: 'native', label: 'Native' }], background: 'none',
      backgrounds: [{ id: 'none', label: 'None' }], halo: true, ink: 15, inks: [15] }),
    filters: () => ({ origin: 'all', provider: '', orca: null, hermes: null }),
    mailLabels: async () => [], selectedMailLabels: () => new Set(), chatNetworks: async () => [], chatNetworkSelected: () => true,
    readerList: async () => ({ ok: true, items: [], hasMore: false, total: 0, unread: 0 }),
    readerChoices: () => [], readerLinkActions: () => [],
  }, { get: (target, key) => (key in target ? target[key] : () => undefined) });
  const phone = phoneModule(document, usage).createPhone(deps);
  phone.connection({ state: 'demo' });
  const click = node => node.dispatchEvent(new document.defaultView.Event('click'));
  const shown = id => !document.getElementById(id).hidden;
  return { document, phone, glasses, click, shown };
}

test('phone Usage renders both Antigravity pools and omits missing reset labels', async () => {
  const limit = (usedPercent, computerResetDescription) => ({ usedPercent, remainingPercent: 100 - usedPercent, computerResetDescription });
  const gemini = { session: limit(18, 'Fri 10:10 AM'), weekly: limit(42, 'Mon 9:45 AM') };
  const p = page({
    cursor: { provider: 'cursor', status: 'unavailable' },
    antigravity: { provider: 'antigravity', status: 'ok', ...gemini, groups: {
      gemini, claudeGpt: { session: limit(9, 'Fri 11:35 AM'), weekly: limit(27, '') },
    } },
  });
  await new Promise(resolve => setImmediate(resolve));
  const blocks = [...p.document.querySelectorAll('#usage-body .provider')];
  assert.equal(blocks.length, 2);
  assert.match(blocks[0].textContent, /Unavailable/);
  assert.equal(blocks[1].querySelector('.provider-name').textContent, 'Antigravity');
  const texts = selector => [...blocks[1].querySelectorAll(selector)].map(node => node.textContent);
  assert.deepEqual(texts('.provider-group'), ['Gemini (% left)', 'Claude + GPT (% left)']);
  assert.deepEqual(texts('.pct'), ['82%', '58%', '91%', '73%']);
  assert.deepEqual(texts('.meter-r'), ['Fri 10:10 AM', 'Mon 9:45 AM', 'Fri 11:35 AM']);
  assert.equal(blocks[1].querySelectorAll('.limit')[3].querySelector('.meter-r'), null);
});

test('phone Usage renders Fable and both Cursor rows with the monthly total in every reset mode', async () => {
  const resetsAt = Date.UTC(2026, 0, 18, 9, 30);
  const limit = usedPercent => ({ usedPercent, resetsAt, computerResetDescription: 'Sun 9:30 AM' });
  const usage = {
    claude: { provider: 'claude', status: 'ok', session: limit(12), weekly: limit(34), fable: limit(23) },
    codex: { provider: 'codex', status: 'ok', weekly: { usedPercent: 11 } },
    cursor: { provider: 'cursor', status: 'ok', monthly: limit(40.04), groups: {
      cursorModels: { monthly: limit(41.04) }, otherModels: { monthly: { usedPercent: 0 } },
    } },
  };
  for (const mode of ['computer', 'phone', 'absolute']) {
    const p = page(usage, mode);
    await new Promise(resolve => setImmediate(resolve));
    const rows = [...p.document.querySelectorAll('#usage-body .limit')];
    assert.deepEqual(rows.map(row => row.querySelector('.meter-l').textContent),
      ['5h', 'Weekly', 'Fable', 'Weekly', 'Cursor models', 'Other models', 'Monthly']);
    assert.deepEqual(rows.map(row => row.querySelector('.pct').textContent), ['12%', '34%', '23%', '11%', '41%', '0%', '40%']);
    const resets = rows.map(row => row.querySelector('.meter-r')?.textContent);
    const expected = mode === 'computer' ? 'Sun 9:30 AM' : mode === 'phone'
      ? new Intl.DateTimeFormat('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit', hour12: true }).format(resetsAt).replace(',', '')
      : '0m';
    assert.deepEqual(resets, [expected, expected, expected, undefined, expected, undefined, expected]);
  }
});

test('the Settings connection card shows the update notice only for an older connected bridge', () => {
  const p = page();
  const notice = p.document.querySelector('#conn-advanced #bridge-update-notice');
  const settings = p.document.getElementById('tab-settings');
  const dot = p.document.getElementById('settings-dot');
  assert.ok(notice.hidden, 'hidden at startup in Demo');
  p.phone.setBridgeUpdate(true);
  assert.ok(notice.hidden, 'Demo also masks a stale notice');
  assert.ok(dot.hidden, 'Demo never shows the warn dot');
  assert.equal(settings.getAttribute('aria-label'), i18n.t('tabSettings'));

  const connect = (capabilities, state = 'connected') => {
    p.phone.connection({ state: 'connecting' });
    p.phone.setBridgeUpdate(bridgeUpdateAvailable(capabilities, state === 'demo'));
    p.phone.connection({ state, ms: 1 });
  };
  connect({});
  assert.ok(!notice.hidden, 'missing version');
  assert.match(INDEX, /#bridge-update-notice\s*\{\s*color:\s*var\(--warn-text\)/, 'notice uses warning text colour');
  assert.match(INDEX, /\.mod \.bar-dot\.warn\s*\{\s*background:\s*var\(--warn\)/, 'update dot uses --warn');
  assert.ok(!dot.hidden, 'warn dot while update available');
  assert.ok(dot.classList.contains('warn'), 'update uses --warn, not red');
  assert.equal(settings.getAttribute('aria-label'), `${i18n.t('tabSettings')} · ${i18n.t('bridgeUpdateShort')}`);
  connect({ bridgeVersion: '1.0.99' });
  assert.ok(!notice.hidden, 'older version');
  assert.ok(!dot.hidden && dot.classList.contains('warn'));
  connect({ bridgeVersion: LATEST_BRIDGE_VERSION });
  assert.ok(notice.hidden, 'equal version');
  assert.ok(dot.hidden, 'no update: no dot');
  assert.equal(settings.getAttribute('aria-label'), i18n.t('tabSettings'));
  assert.equal(settings.title, i18n.t('tabSettings'), 'the long-press hint stays the short name');
  connect({ bridgeVersion: '2.0.0' });
  assert.ok(notice.hidden, 'newer version');
  assert.ok(dot.hidden);
  connect(null);
  assert.ok(notice.hidden, 'capabilities unavailable');
  assert.equal(bridgeUpdateAvailable({}, true), false);
  connect({}, 'demo');
  assert.ok(notice.hidden, 'Demo mode');
  assert.ok(dot.hidden, 'Demo: no update dot');
  // Red wins when the bridge is down (one dot).
  p.phone.setBridgeUpdate(true);
  p.phone.connection({ state: 'offline', error: 'timeout' });
  assert.ok(notice.hidden, 'offline hides the notice line');
  assert.ok(!dot.hidden);
  assert.ok(!dot.classList.contains('warn'), 'down uses red, not warn');
  assert.match(settings.getAttribute('aria-label') || '', /Offline/);
  for (const lang of i18n.LANGS) {
    assert.match(i18n.dictionaryFor(lang).bridgeUpdateAvailable, /npm run bridge:update/);
    assert.ok(i18n.dictionaryFor(lang).bridgeUpdateShort);
  }
});

test('the phone stays on Settings while the glasses change module; a module page follows them; a draft brings it back', () => {
  const p = page();
  assert.equal(p.phone.page(), 'home');
  assert.ok(p.shown('sessions-card') && p.shown('usage-card'), 'Coding cards on the module page');
  // The keyboard switches the glasses to Email (main.ts selectModule redraws the phone): the module page follows.
  p.glasses.selected = 'email';
  p.phone.render();
  assert.ok(p.shown('mail-list-card') && !p.shown('sessions-card'));
  assert.equal(p.document.querySelector('#module-switch > button.on')?.dataset.module, 'email');
  // Settings (the bar's button): the glasses stay where they are, and a module switch leaves the phone on Settings.
  p.click(p.document.getElementById('tab-settings'));
  assert.equal(p.phone.page(), 'settings');
  assert.deepEqual(p.glasses.switched, [], 'Settings changes nothing on the glasses');
  p.glasses.selected = 'chat';
  p.phone.render();
  assert.equal(p.phone.page(), 'settings');
  assert.ok(p.shown('page-settings') && !p.shown('page-home'));
  assert.ok(p.document.getElementById('tab-settings').classList.contains('on'));
  // A key for a draft open on the glasses: the module page of the glasses' module (Messaging), where the reply box is.
  assert.equal(p.phone.showModulePage(), true);
  assert.equal(p.phone.page(), 'home');
  assert.ok(p.shown('page-home') && !p.shown('page-settings'));
  assert.ok(p.shown('chat-list-card'));
  assert.equal(p.document.querySelector('#module-switch > button.on')?.dataset.module, 'chat');
  assert.equal(p.phone.showModulePage(), false, 'already there: nothing changes');
  assert.deepEqual(p.glasses.switched, [], 'the glasses were not switched by the phone');
  // Ctrl+6 is the bar's Settings button: Settings, then the module page again.
  p.phone.showSettings();
  assert.equal(p.phone.page(), 'settings');
  assert.ok(p.shown('page-settings') && !p.shown('page-home'));
  assert.deepEqual(p.glasses.switched, [], 'showSettings changes nothing on the glasses');
  assert.equal(p.phone.showModulePage(), true);
  assert.equal(p.phone.page(), 'home');
  // The draft boxes are on the module page.
  for (const id of ['composer', 'reply-text', 'mail-compose', 'compose-to', 'compose-body']) {
    assert.ok(p.document.getElementById('page-home').contains(p.document.getElementById(id)), id);
  }
});

test("Coding's Usage card: the refresh button sits left of the fold chevron, over a slot in the title button", () => {
  const { document } = parseHTML(INDEX);
  const header = document.getElementById('usage-toggle').closest('header');
  assert.ok(header.classList.contains('has-tool'));
  const toggle = document.getElementById('usage-toggle');
  // The title button: the title, then the slot, then the chevron (its right end).
  assert.deepEqual([...toggle.children].map(child => child.className), ['card-tt', 'tool-slot', 'chev']);
  assert.equal(toggle.querySelector('.tool-slot').getAttribute('aria-hidden'), 'true');
  // The refresh button: a sibling (not inside the title button), placed over the slot.
  const refresh = document.getElementById('usage-refresh');
  assert.equal(refresh.parentElement, header);
  assert.ok(refresh.classList.contains('card-tool'));
  assert.equal(refresh.closest('button.card-toggle'), null, 'not a button inside a button');
  const css = INDEX.slice(INDEX.indexOf('<style>'), INDEX.indexOf('</style>'));
  const rule = selector => { const at = css.indexOf(`${selector} {`); return css.slice(at, css.indexOf('}', at)); };
  // Its right edge: the chevron (20 px) and the title button's 8 px gap from the row's end; the slot is the tap size.
  assert.match(rule('.card-h.has-tool > .card-tool'), /position: absolute; top: 50%; right: calc\(20px \+ 8px\); transform: translateY\(-50%\); z-index: 1;/);
  assert.match(rule('.card-toggle .tool-slot'), /width: var\(--tap\); height: var\(--tap\);/);
  assert.match(rule('.card-toggle'), /gap: 8px;/);
  assert.match(rule('.chev'), /width: 20px; height: 20px;/);
  assert.match(rule('.icon-btn'), /width: var\(--tap\); height: var\(--tap\);/);
  // Refresh cards share the exact same .card-h.has-tool + .tool-slot + .card-tool pattern (Usage, Library, Documents/Feed, Markets).
  for (const id of ['usage-toggle', 'library-toggle', 'docs-toggle', 'markets-toggle']) {
    const t = document.getElementById(id);
    const h = t.closest('header');
    assert.ok(h.classList.contains('has-tool'), id);
    assert.deepEqual([...t.children].map(child => child.className), ['card-tt', 'tool-slot', 'chev'], id);
    const tool = h.querySelector('.icon-btn.card-tool');
    assert.ok(tool, id);
    assert.equal(tool.closest('button.card-toggle'), null, `${id}: not a button inside a button`);
  }
  for (const id of ['sessions-toggle', 'mail-toggle', 'chats-toggle', 'labels-toggle', 'networks-toggle', 'filters-toggle', 'mailbox-toggle', 'docs-add-toggle']) {
    assert.equal(document.getElementById(id).closest('header')?.querySelector('.icon-btn') ?? null, null, id);
  }
});

test('Settings > Bluetooth keyboard: the switch and its notes, no Black screen button (the header has it)', () => {
  const { document } = parseHTML(INDEX);
  const card = document.getElementById('keyboard-card');
  // The only button is the card's fold toggle (2026-12-07).
  assert.deepEqual([...card.querySelectorAll('button')].map(button => button.id), ['set-keyboard-toggle']);
  assert.equal(document.getElementById('black-screen-settings'), null);
  assert.deepEqual([...card.querySelectorAll('[data-i18n]')].map(el => el.getAttribute('data-i18n')),
    ['keyboardTitle', 'keyAwakeLabel', 'keyAwakeNote', 'settingsAdvanced']);
  assert.ok(document.getElementById('key-awake-status').closest('details.settings-advanced'));
  assert.equal(document.getElementById('key-warn'), null);
  assert.deepEqual([...card.querySelectorAll('input')].map(input => input.id), ['key-awake']);
  assert.ok(document.querySelector('header #black-screen'), 'the header button stays');
});
