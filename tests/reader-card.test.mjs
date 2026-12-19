// The phone page's Reader card (app/src/phone.ts, 2026-11-30), on the real app/index.html in linkedom:
// Swipe left deletes with a five-second Undo, a tap on a title
// opens the document on the glasses, Refresh reads at once, and the card reads again every 20 s
// (3 s while one converts). Synthetic documents; the bridge and the glasses are stubbed deps.
import test from 'node:test';
import * as cachePolicy from '../app/src/markets-cache-policy.mjs';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import ts from '../app/node_modules/typescript/lib/typescript.js';
import { loadI18n } from './load-i18n.mjs';
import { pasteModules } from './load-paste.mjs';
import { appLoader } from './app-loader.mjs';
import * as chatLang from '../app/src/chat-lang.mjs';

const { parseHTML } = createRequire(import.meta.url)('linkedom');
const { exports: i18n, sandbox: i18nPage } = loadI18n();
const INDEX = readFileSync(new URL('../app/index.html', import.meta.url), 'utf8');
const transpile = name => ts.transpileModule(readFileSync(new URL(`../app/src/${name}`, import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const load = (name, context) => { const exports = {}; vm.runInNewContext(transpile(name), { exports, ...context }); return exports; };

// The phone page's modules, each with its own imports; the DOM ones on `document`.
function phoneModule(document, timers, fakeApi = {}, navigator = {}) {
  const canvas = { createElement: () => ({ getContext: () => ({ font: '', measureText: value => ({ width: value.length * 10 }) }) }) };
  const text = load('text.ts', { TextEncoder });
  const list = load('session-list.ts', { __APP_VERSION__: '1.0.126', TextEncoder, document: canvas, require: name => (name === './i18n' ? i18n : text) });
  const api = { api: fakeApi };
  const mail = load('mail.ts', { require: name => ({ './i18n': i18n, './session-list': list, './api': api })[name] });
  const sort = load('sort.ts', { require: () => i18n });
  const chat = load('chat.ts', { require: name => ({ './i18n': i18n, './mail': mail, './api': api, './session-list': list, './sort': sort, './chat-lang.mjs': chatLang })[name] });
  const modules = {
    './markets-cache-policy.mjs': cachePolicy, './api': api, './i18n': i18n, './session-list': list, './mail': mail, './chat': chat, './sort': sort,
    './filters': load('filters.ts', { require: () => i18n }),
    './usage-reset': load('usage-reset.ts', { require: () => i18n }),
    './reader-module': load('reader-module.ts', { TextEncoder, require: name => ({ './i18n': i18n, './api': api, './chat': chat, './session-list': list })[name] }),
    './reader-send': load('reader-send.ts', { document, navigator: {}, require: () => i18n }),
    './reader-folder': load('reader-folder.ts', { document, navigator, require: () => i18n }),
    './share': load('share.ts', { require: () => i18n }),
    './ai-chat': load('ai-chat.ts', { require: name => name === './coding-read' ? load('coding-read.ts', {}) : i18n }),
    './pick-rows': load('pick-rows.ts', { document }),
  };
  // Library folders (2026-12-05): app/src/phone-library.ts and its rows (app/src/reader-browse.ts).
  modules['./reader-browse'] = load('reader-browse.ts', { Intl, require: name => ({ './i18n': i18n, './reader-module': modules['./reader-module'] })[name] });
  modules['./phone-library'] = load('phone-library.ts', { document, require: name => ({ './api': api, './i18n': i18n, './reader-folder': modules['./reader-folder'],
    './reader-browse': modules['./reader-browse'], './reader-module': modules['./reader-module'] })[name] });
  // News feeds (2026-12-07): app/src/phone-news.ts and its rows (app/src/reader-news.ts).
  modules['./reader-news'] = load('reader-news.ts', { require: name => ({ './i18n': i18n })[name] });
  modules['./news-view'] = load('news-view.ts', { require: () => i18n });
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
  // Offline reading (2026-12-07): app/src/phone-offline.ts and the store it reads its constants from.
  modules['./offline-store'] = load('offline-store.ts', { TextEncoder, URL, Intl, require: () => ({}) });
  modules['./ai-phone'] = load('ai-phone.ts', { require: name => modules[name] });
  modules['./phone-offline'] = load('phone-offline.ts', { document, Intl, require: name => ({ './i18n': i18n, './offline-store': modules['./offline-store'] })[name] });
  // Save from Chrome (2026-12-19): app/src/phone-paste.ts and what it reads (tests/load-paste.mjs).
  Object.assign(modules, pasteModules(i18n));
  modules['./coding-board'] = load('coding-board.ts', { require: () => i18n });
  modules['./phone-coding-board'] = load('phone-coding-board.ts', { document, require: name => modules[name] });
  // Settings > Calendars and Add to calendar (2026-12-02): app/src/phone-calendar.ts.
  modules['./phone-calendar'] = load('phone-calendar.ts', { document, navigator, require: name => ({ './api': api, './i18n': i18n,
    './ai-calendar': load('ai-calendar.ts', { require: () => i18n }), './pick-rows': modules['./pick-rows'] })[name] });
  modules['./phone-local-cloud-ai'] = load('phone-local-cloud-ai.ts', { document, require: name => ({ './api': api, './i18n': i18n,
    './pick-rows': modules['./pick-rows'] })[name] });
  modules['./swipe-delete'] = load('swipe-delete.ts', {
    setTimeout: (fn, delay) => {
      const timer = { delay, active: true, fn: () => { if (timer.active) { timer.active = false; fn(); } } };
      timers.push(timer);
      return timer;
    },
    clearTimeout: timer => { if (timer) timer.active = false; },
  });
  return load('phone.ts', { document, navigator, window: document.defaultView, TextEncoder,
    HTMLInputElement: document.defaultView.HTMLInputElement,
    setTimeout: (fn, delay) => { timers.push({ fn, delay }); return timers.length; }, clearTimeout: () => {}, setInterval: () => 0,
    require: name => modules[name] });
}

const settle = async () => { for (let i = 0; i < 6; i++) await new Promise(resolve => setImmediate(resolve)); };
const doc = extra => ({ id: 'doc', title: 'Doc', kind: 'pdf', source: 'folder', addedAt: Date.parse('2026-11-30T01:00:00Z'), status: 'ready',
  engine: 'text', opened: true, position: 0, length: 100, ...extra });

// extra: more phone deps (2026-11-30: the 'PDF conversion' setting, the engines a document offers).
function card({ items = [doc({ id: 'doc-handbook', title: 'Trail handbook' }), doc({ id: 'doc-journal', title: 'Field journal', kind: 'article', source: 'link', engine: 'readability' })],
  files = false, uploadError = null, extra = {}, fakeApi = {}, navigator = {}, connection = { state: 'connected', ms: 10 } } = {}) {
  const { document } = parseHTML(INDEX);
  const sheet = document.getElementById('reader-folder-sheet');
  sheet.showModal = () => { sheet.open = true; };
  sheet.close = () => { sheet.open = false; };
  // linkedom's <select> has a read-only value; the Settings card writes it.
  const mockValue = select => {
    let value = '';
    Object.defineProperty(select, 'value', { get: () => value, set: next => { value = String(next); }, configurable: true });
  };
  for (const select of document.querySelectorAll('select')) mockValue(select);
  const make = document.createElement.bind(document);
  document.createElement = (tag, options) => {
    const element = make(tag, options);
    if (tag === 'select') mockValue(element);
    if (tag === 'dialog') {
      element.showModal = () => { element.open = true; };
      element.close = () => { element.open = false; element.dispatchEvent(new document.defaultView.Event('close')); };
    }
    return element;
  };
  const timers = [];
  const calls = { list: 0, delete: [], open: [], upload: [], convert: [], setting: [] };
  const deps = new Proxy({
    modules: () => ({ offered: ['coding', 'reader'], selected: 'reader' }),
    reader: () => ({ font: 'native', menuFont: 'native', fonts: [{ id: 'native', label: 'Native' }], background: 'none',
      backgrounds: [{ id: 'none', label: 'None' }], halo: true, ink: 15, inks: [15] }),
    readerList: async page => { calls.list++; return { ok: true, items: page === 0 ? items.map(item => ({ ...item })) : [], hasMore: false, total: items.length, unread: 0 }; },
    readerChoices: () => [], readerLinkActions: () => [], readerPagesOffered: () => false,
    readerBookmarklet: async () => 'javascript:void 0',
    deleteDocument: async item => { calls.delete.push(item.id); items.splice(items.findIndex(entry => entry.id === item.id), 1); },
    openOnGlasses: async item => { calls.open.push(item.id); },
    readerFilesOffered: () => files,
    aiSettings: existing => existing ?? fakeApi.ai?.settings?.(),
    aiEngineChoices: () => fakeApi.ai?.engines?.(),
    aiDetail: id => fakeApi.ai?.detail?.(id),
    uploadToReader: async file => {
      calls.upload.push(file.name);
      if (uploadError) throw new Error(uploadError);
      return { ok: true, id: 'doc-upload', status: 'converting', title: file.name, ...(calls.upload.length > 1 && { existing: true }) };
    },
    ...extra,
  }, { get: (target, key) => (key in target ? target[key] : () => undefined) });
  const phone = phoneModule(document, timers, fakeApi, navigator).createPhone(deps);
  phone.connection(connection);
  const rows = () => [...document.querySelectorAll('#docs-list .doc')];
  const row = title => rows().find(r => r.querySelector('.doc-title')?.textContent === title);
  // A button by its text, or by its accessible name (the trash icon, the short engine pills; 2026-12-01).
  const button = (r, label) => [...r.querySelectorAll('button')].find(b => b.textContent === label || b.getAttribute('aria-label') === label);
  const click = node => node.dispatchEvent(new document.defaultView.Event('click'));
  return { document, phone, timers, calls, items, rows, row, button, click, status: () => document.getElementById('docs-status').textContent };
}

test('unpaired phone can save and remove its own OpenRouter key without a bridge settings request', async () => {
  let key = '';
  let webEnabled = false;
  let newChats = 0;
  const id = 'openrouter-phone';
  const maskKey = load('phone-key-field.ts', {}).maskApiKey;
  const c = card({ connection: { state: 'unpaired' }, extra: {
    modules: () => ({ offered: key ? ['coding', 'ai'] : ['coding'], selected: 'ai' }),
    phoneAiSettings: () => true, phoneAiAvailable: () => !!key, phoneAiCanOpen: () => !!key,
    phoneAiKeyHint: () => maskKey(key),
    aiSettings: async () => ({ engines: [{ id, model: 'fixture/text', models: [], available: !!key, web: true, webEnabled }], keySources: {} }),
    setPhoneAiKey: async value => { key = value ?? ''; },
    setPhoneAiWeb: async value => { webEnabled = value; },
    phoneAiCatalog: async () => undefined,
    aiChats: async () => [],
    newAiChat: () => { newChats++; },
  } });
  await settle();
  const provider = () => c.document.querySelector(`[data-engine="${id}"]`);
  assert.equal(provider().querySelector('button[data-external-url]').dataset.externalUrl, 'https://openrouter.ai/keys');
  const field = provider().querySelector('input[type="password"]');
  field.value = 'sk-or-v1-0000111122223333abcd';
  c.click(provider().querySelector('.ai-key-row button'));
  await settle();
  c.phone.render();
  assert.equal(key, 'sk-or-v1-0000111122223333abcd');
  assert.equal(provider().querySelector('input[type="password"]'), null, 'saved state renders no password input');
  assert.match(provider().querySelector('.key-saved').textContent, /Key saved/);
  assert.equal(provider().querySelector('.key-saved-hint').textContent, 'sk-or-v1-****abcd');
  assert.doesNotMatch(provider().outerHTML, /0000111122223333/);
  assert.ok(c.document.querySelector('#module-switch [data-module="ai"]'));
  const webToggle = provider().querySelector('.ai-web-switch input');
  assert.ok(webToggle, 'phone card offers Web search switch');
  assert.equal(webToggle.checked, false, 'phone Web search defaults off');
  assert.match(provider().textContent, /OpenRouter web search costs extra\./);
  assert.match(provider().textContent, /Web search optional; Calendar needs the PC bridge\./);
  webToggle.checked = true;
  webToggle.dispatchEvent(new c.document.defaultView.Event('change'));
  await settle();
  assert.equal(webEnabled, true, 'toggling Web search saves phone setting');
  assert.equal(provider().querySelector('.ai-web-switch input').checked, true);
  const voiceSelect = () => provider().querySelector('select[aria-label="Transcription model"]');
  const modelRow = provider().querySelector(`#ai-model-${id}`).closest('.pick-row');
  assert.equal(modelRow.nextElementSibling, voiceSelect().closest('.pick-row'));
  assert.deepEqual([...voiceSelect().options].map(o => [o.value, o.textContent]), [
    ['bridge', 'PC bridge (local Whisper)'],
    [':default', 'Default: Whisper Large V3 Turbo (cloud)'],
    ['openai/whisper-large-v3-turbo', 'Whisper Large V3 Turbo (cloud)'],
    ['mistralai/voxtral-mini-transcribe-3-0', 'Mistral Voxtral Mini Transcribe 3 (cloud)'],
    ['qwen/qwen3-asr-1.7b', 'Qwen3 ASR 1.7B (cloud)'],
    ['audio', 'Chat model audio (when supported)'],
    ['off', 'Off'],
  ]);
  c.click(c.document.getElementById('ai-new-phone'));
  assert.equal(newChats, 1);
  // Replace opens an empty password input with Save and Cancel; Cancel returns to saved state.
  c.click(c.button(provider(), i18n.t('aiReplaceKey')));
  const replaceField = provider().querySelector('input[type="password"]');
  assert.ok(replaceField);
  assert.equal(replaceField.value, '');
  assert.ok(c.button(provider(), i18n.t('aiSave')));
  c.click(c.button(provider(), i18n.t('cancel')));
  assert.equal(provider().querySelector('input[type="password"]'), null);
  assert.equal(provider().querySelector('.key-saved-hint').textContent, 'sk-or-v1-****abcd');
  c.click(c.button(provider(), i18n.t('aiRemoveKey')));
  await settle();
  c.phone.render();
  assert.equal(key, '');
  assert.ok(provider().querySelector('input[type="password"]'), 'removing returns to empty input');
  assert.equal(c.document.querySelector('#module-switch [data-module="ai"]'), null);
});

test('OpenRouter (phone) Settings shows the default transcriber for audio chat models and skips marked defaults', async () => {
  const id = 'openrouter-phone';
  const catalog = {
    recommended: ['google/gemini-3.1-flash-lite', 'deepseek/v4-flash'],
    models: [
      { id: 'google/gemini-3.1-flash-lite', name: 'Gemini 3.1 Flash Lite', audio: true },
      { id: 'deepseek/v4-flash', name: 'DeepSeek V4 Flash', audio: false },
    ],
    transcribers: [
      { id: 'openai/whisper-large-v3-turbo', name: 'Whisper Large V3 Turbo (cloud)', mode: 'stt' },
      { id: 'mistralai/voxtral-mini-transcribe-3-0', name: 'Mistral Voxtral Mini Transcribe 3 (cloud)', mode: 'stt' },
      { id: 'openai/gpt-4o-mini-transcribe', name: 'OpenAI GPT-4o Mini Transcribe (cloud)', mode: 'stt' },
      { id: 'openai/whisper-1', name: 'OpenAI Whisper 1 (cloud)', mode: 'stt' },
    ],
  };
  let activeModel = 'google/gemini-3.1-flash-lite';
  let regionBlocked = [];
  const c = card({ connection: { state: 'unpaired' }, extra: {
    modules: () => ({ offered: ['coding', 'ai'], selected: 'ai' }),
    phoneAiSettings: () => true, phoneAiAvailable: () => true, phoneAiCanOpen: () => true,
    phoneAiKeyHint: () => 'sk-or-v1-****abcd',
    phoneAiCatalog: async () => catalog,
    aiSettings: async () => ({
      engines: [{
        id, model: activeModel, models: catalog.recommended, available: true, web: false,
        modelNames: Object.fromEntries(catalog.models.map(m => [m.id, m.name])),
        ...(regionBlocked.length && { regionBlocked }),
      }],
      keySources: {},
    }),
    aiChats: async () => [],
  } });
  await settle();
  const provider = () => c.document.querySelector(`[data-engine="${id}"]`);
  const voiceOptions = () => [...provider().querySelector('select[aria-label="Transcription model"]').options].map(o => [o.value, o.textContent]);
  const modelOptions = () => [...provider().querySelector(`#ai-model-${id}`).options].map(o => [o.value, o.textContent]);

  assert.deepEqual(voiceOptions()[0], ['bridge', 'PC bridge (local Whisper)']);
  assert.deepEqual(voiceOptions()[1], [':default', 'Default: Whisper Large V3 Turbo (cloud)']);
  assert.deepEqual(voiceOptions()[6], ['audio', 'Chat model audio (when supported)']);

  activeModel = 'deepseek/v4-flash';
  regionBlocked = ['google/gemini-3.1-flash-lite', 'openai/whisper-large-v3-turbo'];
  c.phone.connection({ state: 'unpaired' });
  await settle();
  assert.match(modelOptions().find(([v]) => v === 'google/gemini-3.1-flash-lite')[1], /Gemini 3\.1 Flash Lite · Not in your region/);
  assert.equal(voiceOptions()[1][1], 'Default: Mistral Voxtral Mini Transcribe 3 (cloud)');
  assert.equal(voiceOptions()[2][1], 'Whisper Large V3 Turbo (cloud) · Not in your region');
  assert.equal(voiceOptions()[3][1], 'Mistral Voxtral Mini Transcribe 3 (cloud)');
  assert.equal(voiceOptions()[4][1], 'OpenAI GPT-4o Mini Transcribe (cloud) · Blocked in some regions');
});

test('the phone Email filter displays and searches localized category names and toggles the saved ID', async () => {
  const account = { id: 'fixture', short: 'F', address: 'fixture@example.com', ok: true };
  const key = 'fixture:CATEGORY_SOCIAL';
  const toggled = [];
  let unreadPending = true;
  i18n.setLang('fr');
  try {
    const c = card({ extra: {
      modules: () => ({ offered: ['coding', 'email'], selected: 'email' }),
      mailLabels: async () => [{ account, labels: [{ id: 'INBOX', name: 'Inbox', unread: 4 },
        { id: 'CATEGORY_SOCIAL', name: 'Social', ...(unreadPending ? { unread: 0, unreadPending } : { unread: 5000, unreadExact: false }) },
        { id: 'Label_1', name: 'Field notes', unread: 0 }] }],
      mailAccount: () => account.id,
      selectedMailLabels: () => new Set([key]),
      toggleMailLabel: async id => { toggled.push(id); },
    } });
    await c.phone.refreshLabels();
    // A label row: its name, then its unread count on the right (style lab).
    const rows = () => [...c.document.querySelectorAll('#mail-label-list label')]
      .map(row => Object.assign(row, { shown: `${row.querySelector('span').textContent} (${row.querySelector('.check-n').textContent})` }));
    assert.deepEqual(rows().map(row => row.shown), ['Inbox (4)', 'Réseaux sociaux (—)', 'Field notes (0)']);
    unreadPending = false;
    c.timers.findLast(timer => timer.delay === 2000).fn();
    await settle();
    assert.deepEqual(rows().map(row => row.shown), ['Inbox (4)', 'Réseaux sociaux (5000+)', 'Field notes (0)']);
    const search = c.document.getElementById('mail-label-search');
    search.value = 'Réseaux';
    search.dispatchEvent(new c.document.defaultView.Event('input'));
    assert.deepEqual(rows().map(row => row.shown), ['Réseaux sociaux (5000+)']);
    const box = rows()[0].querySelector('input');
    assert.equal(box.checked, true);
    box.checked = false;
    box.dispatchEvent(new c.document.defaultView.Event('change'));
    assert.deepEqual(toggled, [key]);
  } finally { i18n.setLang('en'); }
});

// Eugene, 2026-12-01: "sometimes there are selection bubbles where there is no option". Android's picker
// in the Even WebView draws a radio button for every <option>: the Agent list's '──────────' divider
// (a disabled option between Hermes Agent and the other agents) and the AI model lists' 'Choose a model'
// / 'No matching models' placeholders read as choices. No select on the page has one now.
test('no phone select offers a divider, a disabled option or a placeholder as a choice', async () => {
  const thread = (handle, agent) => ({ handle, title: `Fixture ${handle}`, agent, state: 'idle', workspaceId: 'w1', workspaceName: 'sample-repo' });
  const threads = [thread('hermes:1', 'hermes'), thread('local:claude:1', 'claude'), thread('pane-1', 'codex')];
  const fakeApi = {
    threads: async () => threads, workspaces: async () => [], usage: async () => ({}),
    ai: {
      settings: async () => ({ engines: [{ id: 'local', model: '', models: ['fixture:8b'], available: true },
        { id: 'openrouter', model: '', models: [], available: true }], keySources: { openrouter: 'phone' } }),
      openRouterModels: async () => ({ recommended: ['fixture/one'], models: [{ id: 'fixture/one', name: 'Fixture One' }] }),
    },
  };
  const c = card({ fakeApi, extra: {
    modules: () => ({ offered: ['coding'], selected: 'coding' }),
    filters: () => ({ origin: 'all', provider: 'all', orca: null, hermes: null }),
    agentName: id => ({ claude: 'Claude', codex: 'Codex' })[id] ?? id,
    aiSupported: () => true,
  } });
  c.phone.connection({ state: 'connected', ms: 10 });
  await settle();
  // All agents counts Hermes too, and Hermes Agent comes last.
  const agents = [...c.document.getElementById('agent-filter').querySelectorAll('option')].map(o => o.textContent);
  assert.deepEqual(agents, ['All agents (3)', 'Claude (1)', 'Codex (1)', 'Hermes Agent (1)']);
  // The AI settings: a model list with no model saved, and OpenRouter's search with nothing found.
  c.click(c.document.getElementById('tab-settings'));
  await settle();
  const local = c.document.getElementById('ai-model-local');
  assert.ok(local, 'the AI settings are drawn');
  assert.equal(local.closest('.pick-row').querySelector('.row-v').textContent, 'Choose a model');
  const router = c.document.getElementById('ai-model-openrouter');
  router.value = ':more';
  router.dispatchEvent(new c.document.defaultView.Event('change'));
  const search = router.closest('.ai-model-row').querySelector('input[type=search]');
  search.value = 'nothing-matches-this';
  search.dispatchEvent(new c.document.defaultView.Event('input'));
  const placeholders = new Set([i18n.t('aiPickModel'), i18n.t('aiNoModels')]);
  const selects = [...c.document.querySelectorAll('select')];
  assert.ok(selects.length >= 8, `${selects.length} selects`);
  for (const select of selects) for (const option of select.querySelectorAll('option')) {
    const where = `#${select.id} option '${option.textContent}'`;
    assert.ok(!option.disabled && !option.hasAttribute('disabled'), `${where} is disabled`);
    assert.notEqual(option.value, '', `${where} has no value`);
    assert.doesNotMatch(option.textContent, /^[\s─━—–\-_=·.•]*$/, `${where} is a divider`);
    assert.ok(!placeholders.has(option.textContent.trim()), `${where} is a placeholder`);
  }
  // The page's own markup: no divider or disabled option either.
  assert.doesNotMatch(INDEX, /<option[^>]*\bdisabled\b/);
});

test('AI Chat Settings offers selects, honors saved and custom models, and masks API keys', async () => {
  const calls = [], available = [];
  const engines = [
    { id: 'local', model: 'fixture:32k', models: ['fixture:32k', 'fixture:64k'], available: true },
    { id: 'claude', model: 'sonnet', models: ['sonnet', 'opus', 'haiku'], available: true },
    { id: 'codex', model: 'fixture-codex', models: ['fixture-codex'], available: true, unavailableModels: ['fixture-codex'] },
    { id: 'cursor', model: 'auto', models: [], available: true },
    { id: 'openrouter', model: 'fixture/original', models: [], available: false },
    { id: 'gemini', model: 'gemini-flash-latest', models: [], available: true },
  ];
  const keySources = { openrouter: null, gemini: 'file', local: null };
  const answer = () => ({ engines, keySources });
  const fakeApi = { ai: {
    settings: async () => answer(),
    setSettings: async patch => {
      calls.push(JSON.parse(JSON.stringify(patch)));
      if ('openRouterKey' in patch) keySources.openrouter = patch.openRouterKey ? 'phone' : null;
      if ('geminiKey' in patch) keySources.gemini = patch.geminiKey ? 'phone' : 'file';
      if ('ollamaKey' in patch) keySources.local = patch.ollamaKey ? 'phone' : null;
      for (const [id, model] of Object.entries(patch.models ?? {})) engines.find(engine => engine.id === id).model = model;
      const routed = engines.find(engine => engine.id === 'openrouter');
      routed.available = !!keySources.openrouter && !!routed.model;
      return answer();
    },
    cursorModels: async () => { engines[3].models = ['auto', 'fixture-cursor']; return answer(); },
    geminiModels: async () => { engines[5].models = ['gemini-flash-latest', 'gemini-fixture']; return answer(); },
    openRouterModels: async () => ({ recommended: ['deepseek/deepseek-chat', 'meta/fixture:free'], models: [
      { id: 'deepseek/deepseek-chat', name: 'DeepSeek Chat', input: 0.25, output: 1 },
      { id: 'meta/fixture:free', name: 'Fixture Free' },
      { id: 'mistral/other', name: 'Mistral Sample', output: 2 },
    ] }),
  } };
  const c = card({ extra: { aiSupported: () => true, updateAiEngines: ids => available.push([...ids]) }, fakeApi });
  c.click(c.document.getElementById('tab-settings'));
  await settle();
  const panel = c.document.getElementById('ai-card');
  assert.equal(panel.hidden, false);
  const byEngine = id => c.document.getElementById('ai-model-' + id);
  const customField = id => c.document.getElementById('ai-model-' + id + '-custom');
  const options = id => [...byEngine(id).querySelectorAll('option')];
  const optionIds = id => options(id).map(option => option.value);
  const emit = (node, event) => node.dispatchEvent(new c.document.defaultView.Event(event));
  for (const { id } of engines) {
    assert.equal(byEngine(id).tagName, 'SELECT', id);
    assert.equal(options(id).at(-1).textContent, 'Other…', id);
  }
  assert.deepEqual(optionIds('local'), ['fixture:32k', 'fixture:64k', ':other']);
  assert.deepEqual(optionIds('claude'), ['sonnet', 'opus', 'haiku', ':other']);
  assert.deepEqual(optionIds('cursor'), ['auto', ':other']);
  assert.equal(options('codex')[0].textContent, 'Auto (Codex chooses)');
  assert.equal(options('codex')[1].textContent, 'fixture-codex · last attempt rejected');
  assert.equal(byEngine('codex').value, 'fixture-codex');
  assert.match(panel.textContent, /Codex account may not have access/);
  // A model from the list is saved at once (style lab row); Save shows only for Other… and More.
  assert.equal(c.button(byEngine('local').closest('.ai-model-row'), 'Save').hidden, true);
  byEngine('local').value = 'fixture:64k';
  emit(byEngine('local'), 'change');
  await settle();
  c.click(c.button(panel, 'Load Cursor models'));
  await settle();
  assert.deepEqual(optionIds('cursor'), ['auto', 'fixture-cursor', ':other']);
  assert.equal(byEngine('openrouter').value, ':other');
  assert.equal(customField('openrouter').hidden, false);
  assert.equal(customField('openrouter').value, 'fixture/original');
  assert.deepEqual(optionIds('openrouter'), ['deepseek/deepseek-chat', 'meta/fixture:free', ':more', ':other']);
  assert.match(options('openrouter')[0].textContent, /\$0\.25 in \/ \$1\.00 out per 1M tokens/);
  assert.equal(options('openrouter')[1].textContent, 'Fixture Free · Free');
  byEngine('openrouter').value = ':more';
  emit(byEngine('openrouter'), 'change');
  const search = panel.querySelector('input[type=search]');
  const matches = c.document.getElementById('ai-model-openrouter-matches');
  // No placeholder option (Android draws a radio button for every option): nothing chosen yet shows
  // 'Choose a model' in the row, and a search that finds nothing shows 'No matching models', no list.
  const matchRow = matches.closest('.pick-row');
  search.value = 'nothing-matches-this';
  emit(search, 'input');
  assert.equal(matches.querySelectorAll('option').length, 0);
  assert.equal(matchRow.hidden, true);
  assert.equal(matchRow.parentElement.querySelector('.note').hidden, false);
  assert.equal(matchRow.parentElement.querySelector('.note').textContent, 'No matching models');
  search.value = 'mistral';
  emit(search, 'input');
  assert.deepEqual([...matches.querySelectorAll('option')].map(option => option.value), ['mistral/other']);
  assert.equal(matchRow.hidden, false);
  assert.equal(matchRow.querySelector('.row-v').textContent, 'Choose a model');
  matches.value = 'mistral/other';
  emit(matches, 'change');
  c.click(c.button(byEngine('openrouter').closest('.ai-model-row'), 'Save'));
  await settle();
  assert.equal(byEngine('openrouter').value, 'mistral/other');
  byEngine('openrouter').value = ':other';
  emit(byEngine('openrouter'), 'change');
  customField('openrouter').value = 'fixture/model';
  emit(customField('openrouter'), 'input');
  c.click(c.button(byEngine('openrouter').closest('.ai-model-row'), 'Save'));
  await settle();
  assert.equal(byEngine('openrouter').value, ':other');
  assert.equal(customField('openrouter').value, 'fixture/model');
  const keyField = name => panel.querySelector(`input[type=password][aria-label="${name}"]`);
  const engineSection = id => panel.querySelector(`.ai-provider[data-engine="${id}"]`);
  const keyArea = id => engineSection(id).querySelector('.ai-key-row');
  let key = keyField('OpenRouter API key');
  assert.equal(key.placeholder, 'OpenRouter API key');
  assert.match(panel.textContent, /OpenRouter API key · no key/);
  assert.match(panel.textContent, /OpenRouter web search costs extra/);
  // Gemini starts stored on PC as a key file: read-only 'Saved on PC', no input, Replace only.
  assert.equal(keyField('Gemini API key'), null);
  assert.equal(keyArea('gemini').querySelector('.key-saved').textContent, 'Saved on PC');
  assert.ok(c.button(keyArea('gemini'), 'Replace'));
  assert.equal(c.button(keyArea('gemini'), 'Remove key'), undefined);
  assert.match(panel.textContent, /stored on PC as a key file.*delete \.local\/gemini-key\.txt on the PC/);
  key.value = 'fixture-secret';
  c.click(c.button(keyArea('openrouter'), 'Save'));
  assert.equal(key.value, '');
  await settle();
  assert.equal(keyField('OpenRouter API key'), null);
  assert.equal(keyArea('openrouter').querySelector('.key-saved').textContent, 'Saved on PC');
  assert.match(panel.textContent, /OpenRouter API key · saved from phone/);
  assert.doesNotMatch(panel.outerHTML, /fixture-secret/);
  assert.deepEqual(available.at(-1), ['local', 'claude', 'codex', 'cursor', 'openrouter', 'gemini']);
  c.click(c.button(keyArea('openrouter'), 'Remove key'));
  await settle();
  assert.equal(c.button(panel, 'Remove key'), undefined);
  assert.match(panel.textContent, /Gemini API key · stored on PC as a key file/);
  c.click(c.button(panel, 'Load Gemini models'));
  await settle();
  assert.deepEqual(optionIds('gemini'), ['gemini-flash-latest', 'gemini-fixture', ':other']);
  byEngine('gemini').value = 'gemini-fixture';
  emit(byEngine('gemini'), 'change');
  await settle();
  c.click(c.button(keyArea('gemini'), 'Replace'));
  key = keyField('Gemini API key');
  assert.ok(key);
  assert.equal(key.value, '');
  // Cancel returns to Saved on PC without calling the bridge.
  c.click(c.button(keyArea('gemini'), 'Cancel'));
  assert.equal(keyField('Gemini API key'), null);
  assert.equal(keyArea('gemini').querySelector('.key-saved').textContent, 'Saved on PC');
  c.click(c.button(keyArea('gemini'), 'Replace'));
  key = keyField('Gemini API key');
  key.value = 'fixture-gemini-secret';
  c.click(c.button(keyArea('gemini'), 'Save'));
  await settle();
  assert.equal(keyField('Gemini API key'), null);
  assert.equal(keyArea('gemini').querySelector('.key-saved').textContent, 'Saved on PC');
  assert.match(panel.textContent, /Gemini API key · saved from phone/);
  assert.doesNotMatch(panel.outerHTML, /fixture-gemini-secret/);
  c.click(c.button(keyArea('gemini'), 'Remove key'));
  await settle();
  assert.match(panel.textContent, /Gemini API key · stored on PC as a key file/);
  assert.equal(keyField('Gemini API key'), null);
  assert.equal(keyArea('gemini').querySelector('.key-saved').textContent, 'Saved on PC');
  key = keyField('Ollama web API key');
  assert.equal(key.placeholder, 'Ollama web API key');
  key.value = 'fixture-ollama-secret';
  c.click(c.button(keyArea('local'), 'Save'));
  await settle();
  assert.equal(keyField('Ollama web API key'), null);
  assert.equal(keyArea('local').querySelector('.key-saved').textContent, 'Saved on PC');
  assert.doesNotMatch(panel.outerHTML, /fixture-ollama-secret/);
  c.click(c.button(keyArea('local'), 'Remove key'));
  await settle();
  assert.equal(keyField('Ollama web API key').placeholder, 'Ollama web API key');
  assert.deepEqual(calls, [{ models: { local: 'fixture:64k' } }, { models: { openrouter: 'mistral/other' } }, { models: { openrouter: 'fixture/model' } },
    { openRouterKey: 'fixture-secret' }, { openRouterKey: null }, { models: { gemini: 'gemini-fixture' } },
    { geminiKey: 'fixture-gemini-secret' }, { geminiKey: null }, { ollamaKey: 'fixture-ollama-secret' }, { ollamaKey: null }]);
  assert.ok(!available.at(-1).includes('openrouter'));
});

test('AI Chat settings show Antigravity account models separately from their efforts', async () => {
  const group = { id: 'gemini-4-hydrogen-high', label: 'Gemini 4 Hydrogen', variants: {
    high: 'gemini-4-hydrogen-high', xhigh: 'gemini-4-hydrogen-xhigh', medium: 'gemini-4-hydrogen-medium', low: 'gemini-4-hydrogen-low',
  } };
  const calls = [];
  const engine = { id: 'antigravity', model: group.id, effort: 'medium', models: ['auto', ...Object.values(group.variants)],
    groups: [group], available: true };
  const settings = () => ({ engines: [engine], keySources: {} });
  const fakeApi = { ai: {
    settings: async () => settings(),
    setSettings: async patch => {
      calls.push(JSON.parse(JSON.stringify(patch)));
      Object.assign(engine, { model: patch.models.antigravity, effort: patch.efforts.antigravity });
      return settings();
    },
  } };
  const c = card({ extra: { aiSupported: () => true, updateAiEngines() {} }, fakeApi });
  c.click(c.document.getElementById('tab-settings'));
  await settle();
  const panel = c.document.querySelector('[data-engine=antigravity]');
  const model = c.document.getElementById('ai-model-antigravity');
  const effort = panel.querySelector('select[aria-label="Antigravity Effort"]');
  assert.deepEqual([...model.options].map(option => option.textContent), ['Auto', 'Gemini 4 Hydrogen', 'Other…']);
  assert.deepEqual([...effort.options].map(option => option.textContent), ['Default', 'Low', 'Medium', 'High', 'Extra high']);
  assert.equal(effort.value, 'medium');
  assert.match(panel.textContent, /For more Gemini models, choose Gemini or OpenRouter/);
  effort.value = 'xhigh';
  effort.dispatchEvent(new c.document.defaultView.Event('change'));
  await settle();
  assert.deepEqual(calls, [{ models: { antigravity: group.id }, efforts: { antigravity: 'xhigh' } }]);
  assert.match(c.document.querySelector('[data-engine=antigravity] .prov-m').textContent, /Gemini 4 Hydrogen · Extra high/);
});

test('AI Chat shows one saved web switch per cloud engine and one for tool-capable Ollama', async () => {
  const calls = [];
  const engines = ['local', 'claude', 'codex', 'cursor', 'openrouter', 'gemini']
    .map(id => ({ id, model: 'fixture', models: ['fixture'], available: true }));
  const settings = () => ({ engines, keySources: {} });
  const fakeApi = { ai: {
    settings: async () => settings(),
    setSettings: async ({ webSearch }) => {
      const [id, enabled] = Object.entries(webSearch)[0];
      calls.push([id, enabled]);
      engines.find(engine => engine.id === id).webEnabled = enabled;
      return settings();
    },
  } };
  const c = card({ extra: { aiSupported: () => true, updateAiEngines() {} }, fakeApi });
  const showSettings = () => c.click(c.document.getElementById('tab-settings'));
  showSettings();
  await settle();
  const switches = () => [...c.document.querySelectorAll('#ai-settings [role=switch]')];
  assert.deepEqual(switches().map(node => node.getAttribute('aria-label')),
    ['Claude', 'Codex', 'Cursor', 'OpenRouter', 'Gemini'].map(id => id + ' · Web search'));
  assert.ok(switches().every(node => node.checked));
  engines[0].web = true;
  showSettings();
  await settle();
  assert.equal(switches()[0].getAttribute('aria-label'), 'Ollama · Web search');
  for (const index of engines.keys()) {
    const toggle = switches()[index];
    toggle.checked = false;
    toggle.dispatchEvent(new c.document.defaultView.Event('change'));
    await settle();
  }
  assert.deepEqual(calls, engines.map(engine => [engine.id, false]));
  assert.ok(switches().every(node => !node.checked));
});

test('AI Chat groups controls, keys and pricing under their provider and keeps a filtered saved value', async () => {
  const settings = {
    engines: [
      { id: 'local', model: 'fixture', models: ['fixture'], web: true },
      { id: 'claude', model: 'sonnet', models: ['sonnet'] },
      { id: 'codex', model: 'auto', models: ['auto'] },
      { id: 'cursor', model: 'auto', models: ['auto'] },
      { id: 'openrouter', model: 'fixture/model', models: [] },
      { id: 'gemini', model: 'gemini-3-flash-preview', models: ['gemini-4-neon', 'gemini-new'],
        pricing: { models: { 'gemini-4-neon': { input: 3, output: 15, paidOnly: true } }, grounding: { perThousand: 14, monthlyAllowance: 5000 } } },
    ].map(engine => ({ ...engine, available: true })),
    keySources: { local: 'phone', openrouter: 'file', gemini: 'phone' },
    ollamaWebNeedsCredits: true,
  };
  const c = card({ extra: { aiSupported: () => true, updateAiEngines() {} },
    fakeApi: { ai: { settings: async () => settings } } });
  c.click(c.document.getElementById('tab-settings'));
  await settle();
  const section = id => c.document.querySelector(`.ai-provider[data-engine="${id}"]`);
  for (const [id, name] of [['local', 'Ollama'], ['claude', 'Claude'], ['codex', 'Codex'], ['cursor', 'Cursor'],
    ['openrouter', 'OpenRouter'], ['gemini', 'Gemini']]) {
    const provider = section(id);
    assert.equal(provider.children.length, 2);
    assert.equal(provider.children[0].querySelector('.prov-n').textContent, name);
    const controls = provider.children[1];
    assert.ok(controls.querySelector(`#ai-model-${id}`));
    assert.ok(controls.querySelector('.ai-web-switch input[role=switch]'));
    assert.equal(controls.querySelector('input[type=password]'), null);
    assert.equal(Boolean(controls.querySelector('.key-saved')), ['local', 'openrouter', 'gemini'].includes(id));
  }
  assert.ok(c.button(section('cursor'), 'Load Cursor models'));
  assert.ok(c.button(section('gemini'), 'Load Gemini models'));
  assert.ok(c.button(section('local'), 'Remove key'));
  assert.ok(c.button(section('gemini'), 'Remove key'));
  assert.match(section('openrouter').textContent, /Web search and Calendar; needs the PC bridge.*web search costs extra.*stored on PC as a key file/s);
  assert.match(section('local').textContent, /Ollama web API key · saved from phone · No usage credits/);
  assert.match(section('local').textContent, /uses ollama\.com usage credits \(pay per use\)/);
  const gemini = section('gemini');
  assert.equal(gemini.querySelectorAll('.ai-gemini-grounding').length, 1);
  assert.match(gemini.querySelector('.ai-gemini-grounding').textContent, /\$14\.00 per 1,000 searches after 5,000/);
  const picker = gemini.querySelector('#ai-model-gemini');
  const options = [...picker.querySelectorAll('option')].map(option => option.textContent);
  assert.deepEqual(options, ['gemini-4-neon · $3.00 / $15.00 per 1M tokens · Paid tier required', 'gemini-new', 'Other…']);
  assert.equal(picker.value, ':other');
  assert.equal(gemini.querySelector('#ai-model-gemini-custom').value, 'gemini-3-flash-preview');
  assert.equal(gemini.querySelector('.ai-gemini-price').hidden, true);
  picker.value = 'gemini-4-neon';
  picker.dispatchEvent(new c.document.defaultView.Event('change'));
  assert.equal(gemini.querySelector('.ai-gemini-price').hidden, false);
  assert.match(gemini.querySelector('.ai-gemini-price').textContent, /\$3\.00 \/ \$15\.00 per 1M tokens/);
});

test('AI Chat sections fold (style lab): name, model, local or cloud, a chevron; the header fits at 360 px in nine languages', () => {
  // HD Mono: 0.6 em a Latin character; CJK and Hangul 1 em. Name at --s2 (14.5 px), the rest at --s1 (12 px).
  const width = (text, px) => [...text].reduce((sum, ch) => sum + (/[⺀-￿]/u.test(ch) ? 1 : 0.6) * px, 0);
  assert.match(INDEX, /\.prov-h \{\s*display: flex; align-items: center; gap: 8px; width: 100%; min-height: var\(--row\);/);
  assert.match(INDEX, /\.prov-m \{ flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;/);
  assert.match(INDEX, /#ai-settings \.ai-web-switch \{[^}]*padding: 0/);
  const inner = 360 - 2 * 12 - 2 * 12;
  for (const lang of i18n.LANGS) {
    const d = i18n.dictionaryFor(lang);
    for (const [name, tag] of [
      ['Ollama', d.aiTagLocal],
      ['Claude', d.aiTagBridge],
      ['Codex', d.aiTagBridge],
      ['Cursor', d.aiTagBridge],
      ['OpenRouter', d.aiTagBridge],
      ['OpenRouter', d.aiPhoneTag],
      ['Antigravity', d.aiTagBridge],
      ['Gemini', d.aiTagBridge],
    ]) {
      // Name, the warning, the tag (8 px padding, 1 px border each side), the chevron, four 8 px gaps;
      // the model text takes what is left (and shortens with an ellipsis).
      const fixed = width(name, 14.5) + width(d.aiNeedsSetup, 12) + width(tag, 12) + 18 + 20 + 4 * 8;
      assert.ok(fixed <= inner, `${lang} ${name} (${tag}): ${fixed.toFixed(1)} of ${inner}`);
    }
  }
});

test('AI Chat sections: all engine cards start closed, toggle cleanly, and close again on return or reload', async () => {
  const engines = [
    { id: 'local', model: 'fixture:32k', models: ['fixture:32k'], available: true },
    { id: 'claude', model: 'sonnet', models: ['sonnet'], available: true },
    { id: 'openrouter', model: '', models: [], available: false },
    { id: 'gemini', model: 'gemini-flash-latest', models: [], available: true },
  ];
  const fakeApi = { ai: { settings: async () => ({ engines, keySources: { openrouter: null, gemini: 'file', local: null } }) } };
  const open = c => [...c.document.querySelectorAll('.ai-provider')].filter(s => !s.querySelector('.prov-b').hidden).map(s => s.dataset.engine);
  const saved = [];
  let pref = 'gemini';
  const c = card({ extra: { aiSupported: () => true, updateAiEngines: () => {}, phonePref: () => pref,
    setPhonePref: async (key, value) => { saved.push([key, value]); pref = value; } }, fakeApi });
  c.click(c.document.getElementById('tab-settings'));
  await settle();
  // Even with a problem engine and a legacy phone-ai-open pref, every engine starts closed.
  assert.deepEqual(open(c), []);
  const head = id => c.document.querySelector(`.ai-provider[data-engine="${id}"] .prov-h`);
  assert.equal(head('openrouter').getAttribute('aria-expanded'), 'false');
  assert.match(head('openrouter').textContent, /^OpenRouter.*Needs setup.*PC bridge$/);
  assert.match(head('local').textContent, /^Ollamafixture:32k.*local$/);
  c.click(head('claude'));
  c.click(head('openrouter'));
  assert.deepEqual(open(c), ['claude', 'openrouter']);
  assert.deepEqual(saved, [], 'engine fold state is not persisted');
  c.click(head('claude'));
  assert.deepEqual(open(c), ['openrouter']);
  // Navigating away from Settings and back closes all engine cards again.
  c.phone.showModulePage();
  c.click(c.document.getElementById('tab-settings'));
  await settle();
  assert.deepEqual(open(c), []);
  // A reload also starts with all engine cards closed.
  const later = card({ extra: { aiSupported: () => true, updateAiEngines: () => {}, phonePref: () => 'gemini', setPhonePref: async () => {} }, fakeApi });
  later.click(later.document.getElementById('tab-settings'));
  await settle();
  assert.deepEqual(open(later), []);
});

function pointer(c, row, type, x, y, timeStamp) {
  const e = new c.document.defaultView.Event(type, { bubbles: true });
  Object.assign(e, { isPrimary: true, pointerType: 'touch', pointerId: 1, button: 0, clientX: x, clientY: y, timeStamp });
  row.dispatchEvent(e);
}
function swipe(c, row, { left = 130, down = 0, ms = 500 } = {}) {
  const surface = row.querySelector('.swipe-face');
  Object.defineProperty(row, 'clientWidth', { value: 300, configurable: true });
  pointer(c, row, 'pointerdown', 250, 50, 0);
  pointer(c, row, 'pointermove', 250 - left, 50 + down, ms / 2);
  // Real touch input initially captures on the button. Its loss bubbles when the row takes over.
  pointer(c, surface.querySelector('button'), 'lostpointercapture', 250 - left, 50 + down, ms / 2);
  const transform = surface.style.transform;
  pointer(c, row, 'pointerup', 250 - left, 50 + down, ms);
  return { transform, after: surface.style.transform };
}
const undoBar = c => c.document.getElementById('swipe-undo');
const undoTimer = c => c.timers.findLast(timer => timer.delay === 5000);

test('Reader swipe distinguishes horizontal drags, flings, short drags and vertical scrolling', async () => {
  const c = card();
  await settle();
  const row = c.row('Trail handbook').parentElement;
  assert.ok(row.querySelector('.swipe-reveal svg'));
  assert.equal(row.querySelector('.doc-delete'), null);
  assert.deepEqual(swipe(c, row, { left: 60 }), { transform: 'translateX(-60px)', after: '' });
  assert.equal(undoBar(c).hidden, true);
  assert.ok(c.row('Trail handbook'));
  assert.equal(swipe(c, row, { left: 30, down: 80 }).transform, '');
  assert.equal(undoBar(c).hidden, true);
  c.click(c.row('Trail handbook').querySelector('.doc-open'));
  await settle();
  assert.deepEqual(c.calls.open, ['doc-handbook']);
  assert.deepEqual(c.calls.delete, []);
  swipe(c, row, { left: 60, ms: 80 });
  assert.equal(c.row('Trail handbook'), undefined, 'a fast fling deletes below the distance threshold');
  assert.equal(undoBar(c).hidden, false);
});

test('Reader swipe hides immediately, Undo restores, and the five-second timer commits once', async () => {
  const c = card();
  await settle();
  const remove = () => swipe(c, c.row('Trail handbook').parentElement);
  remove();
  assert.equal(c.row('Trail handbook'), undefined);
  assert.equal(c.phone.swipeDeleteHides('reader', 'doc-handbook'), true);
  assert.equal(c.phone.swipeDeleteHides('ai', 'doc-handbook'), false);
  assert.equal(undoBar(c).textContent.trim().replace(/\s+/g, ' '), 'Deleted “Trail handbook”. Undo');
  assert.deepEqual(c.calls.delete, []);
  const cancelled = undoTimer(c);
  c.click(c.document.getElementById('swipe-undo-button'));
  assert.ok(c.row('Trail handbook'));
  assert.equal(c.phone.swipeDeleteHides('reader', 'doc-handbook'), false);
  assert.equal(undoBar(c).hidden, true);
  assert.equal(cancelled.active, false);
  cancelled.fn();
  assert.deepEqual(c.calls.delete, []);
  const reads = c.calls.list;
  remove();
  const timer = undoTimer(c);
  timer.fn();
  assert.deepEqual(c.calls.delete, ['doc-handbook']);
  assert.equal(c.phone.swipeDeleteHides('reader', 'doc-handbook'), true, 'also hidden while the bridge responds');
  await settle();
  assert.equal(c.status(), 'Deleted');
  assert.ok(c.calls.list > reads);
  assert.equal(c.row('Trail handbook'), undefined);
  assert.equal(undoBar(c).hidden, true);
});

test('a second swipe commits the first, and both hiding and closing the page commit the remaining swipe', async () => {
  for (const exit of ['visibilitychange', 'pagehide']) {
    const c = card();
    await settle();
    swipe(c, c.row('Trail handbook').parentElement);
    const first = undoTimer(c);
    swipe(c, c.row('Field journal').parentElement);
    assert.deepEqual(c.calls.delete, ['doc-handbook']);
    assert.equal(first.active, false);
    assert.equal(c.row('Field journal'), undefined);
    assert.match(undoBar(c).textContent, /Field journal/);
    assert.equal(undoTimer(c).active, true);
    const { document } = c;
    if (exit === 'visibilitychange') {
      Object.defineProperty(document, 'visibilityState', { value: 'hidden' });
      document.dispatchEvent(new document.defaultView.Event(exit));
    } else document.defaultView.dispatchEvent(new document.defaultView.Event(exit));
    assert.deepEqual(c.calls.delete, ['doc-handbook', 'doc-journal']);
    assert.equal(undoTimer(c).active, false);
    undoTimer(c).fn();
    await settle();
    assert.deepEqual(c.calls.delete, ['doc-handbook', 'doc-journal']);
    assert.equal(undoBar(c).hidden, true);
  }
});

test('a tap on a title opens it on the glasses; Refresh reads at once; the card reads again every 20 s, every 3 s while one converts', async () => {
  const c = card();
  await settle();
  const title = c.row('Field journal').querySelector('.doc-title');
  assert.equal(title.tagName, 'BUTTON');
  c.click(title);
  assert.equal(c.status(), 'Opening on the glasses…');
  await settle();
  assert.deepEqual(c.calls.open, ['doc-journal']);
  assert.equal(c.status(), '');
  assert.equal(c.document.querySelector('[data-i18n="readerOpenNote"]').textContent, 'Tap a title to read it on the glasses.');
  const reads = c.calls.list;
  c.click(c.document.getElementById('docs-refresh'));
  await settle();
  assert.equal(c.calls.list, reads + 1);
  assert.equal(c.timers.at(-1).delay, 20000);
  // While one converts: every 3 s.
  c.items[0].status = 'converting';
  c.timers.at(-1).fn();
  await settle();
  assert.equal(c.timers.at(-1).delay, 3000);
});

test('Choose file: shown when the bridge takes files; a picked file is uploaded and the list read again; without a picker nothing happens', async () => {
  const off = card();
  await settle();
  assert.equal(off.document.getElementById('docs-upload-box').hidden, true, 'an older bridge: no upload');
  const c = card({ files: true });
  await settle();
  assert.equal(c.document.getElementById('docs-upload-box').hidden, false);
  const input = c.document.getElementById('docs-file');
  assert.equal(input.getAttribute('type'), 'file');
  assert.match(input.getAttribute('accept'), /\.pdf.*\.txt.*\.md/);
  assert.match(c.document.querySelector('[data-i18n="readerUploadNote"]').textContent, /PDF, text, Markdown or EPUB/);
  let opened = 0;
  input.click = () => { opened++; };
  c.click(c.document.getElementById('docs-upload'));
  assert.equal(opened, 1, 'the button opens the file picker');
  // A WebView without a picker: no change event, nothing sent, the card as it was.
  await settle();
  assert.deepEqual(c.calls.upload, []);
  assert.equal(c.status(), '');
  const pick = name => {
    Object.defineProperty(input, 'files', { value: [{ name, size: 10, arrayBuffer: async () => new ArrayBuffer(10) }], configurable: true });
    input.dispatchEvent(new c.document.defaultView.Event('change'));
  };
  const reads = c.calls.list;
  pick('Ferry timetable.pdf');
  assert.equal(c.status(), 'Uploading…');
  await settle();
  assert.deepEqual(c.calls.upload, ['Ferry timetable.pdf']);
  assert.equal(c.status(), 'Added. The PC fetches or converts it now.');
  assert.ok(c.calls.list > reads, 'the list is read again');
  pick('Ferry timetable.pdf');
  await settle();
  assert.equal(c.status(), 'Already in the Reader.');
  const failing = card({ files: true, uploadError: 'Files over 50 MB cannot be added.' });
  await settle();
  const other = failing.document.getElementById('docs-file');
  Object.defineProperty(other, 'files', { value: [{ name: 'huge.pdf', size: 1, arrayBuffer: async () => new ArrayBuffer(1) }], configurable: true });
  other.dispatchEvent(new failing.document.defaultView.Event('change'));
  await settle();
  assert.equal(failing.status(), 'Files over 50 MB cannot be added.');
});

test('Reader PC folder shows the path and status in Home and Settings, and the sheet handles a refused path and Save', async () => {
  const path = 'C:\\Example\\Documents\\HUD Desk Reader';
  const next = 'C:\\Example\\Desktop\\HUD Desk Reader';
  const refused = 'C:\\Windows';
  let current = { path, exists: true, watching: true, fileCount: 3, source: 'config', suggestions: [path, next] };
  const answer = () => ({ ok: true, folder: current });
  const submitted = [], copied = [];
  const c = card({ navigator: { clipboard: { writeText: async path => { copied.push(path); } } }, fakeApi: { reader: {
    settings: async () => answer(),
    setFolder: async (path, create) => {
      submitted.push({ path, create });
      if (path === refused) throw Object.assign(new Error('System and program folders are not allowed.'), { folderIssue: 'system' });
      current = { ...current, path, fileCount: 0, source: 'phone' };
      return answer();
    },
  } } });
  const by = id => c.document.getElementById(id);
  await settle();
  for (const id of ['docs-folder', 'settings-folder']) {
    const panel = by(id);
    assert.equal(panel.hidden, false);
    assert.equal(panel.querySelector('.folder-path').textContent, path);
    assert.equal(panel.querySelector('.folder-count').textContent, 'Files: 3');
    assert.equal(panel.querySelector('.folder-state').textContent, 'Watching');
    assert.match(panel.textContent, /PDF, TXT, Markdown/);
  }
  c.click(by('docs-folder').querySelector('.folder-copy'));
  await settle();
  assert.deepEqual(copied, [path]);
  assert.equal(by('docs-folder').querySelector('.folder-status').textContent, 'Path copied.');

  const sheet = by('reader-folder-sheet');
  c.click(by('docs-folder').querySelector('.folder-change'));
  assert.equal(sheet.open, true);
  const input = by('reader-folder-input');
  assert.equal(input.value, path);
  const submit = () => by('reader-folder-form').dispatchEvent(new c.document.defaultView.Event('submit'));
  input.value = refused;
  submit();
  await settle();
  assert.equal(sheet.open, true);
  assert.equal(input.getAttribute('aria-invalid'), 'true');
  assert.equal(by('reader-folder-error').textContent, 'System and program folders are not allowed.');
  c.click([...by('reader-folder-suggestions').querySelectorAll('button')].find(button => button.textContent === next));
  assert.equal(input.value, next);
  assert.equal(by('reader-folder-error').textContent, '');
  by('reader-folder-create').checked = true;
  submit();
  await settle();
  assert.equal(sheet.open, false);
  assert.deepEqual(submitted, [{ path: refused, create: false }, { path: next, create: true }]);
  c.click(by('tab-settings'));
  assert.equal(by('reader-settings-card').hidden, false);
  assert.equal(by('settings-folder').querySelector('.folder-path').textContent, next);
  c.click(by('settings-folder').querySelector('.folder-change'));
  assert.equal(input.value, next);
});
// ---- PDF conversion (Eugene, 2026-11-30: "It's also not clear what is doing the PDF transcription ...
// I think you need to give the user the option to choose instead of just doing it.") ----
test('Settings: the PDF conversion card is hidden without the setting; it lists the bridge\'s options with a note, saves a change and says Saved', async () => {
  const without = card();
  await settle();
  assert.equal(without.document.getElementById('pdf-card').hidden, true, 'a bridge without the setting');
  let setting = { value: 'local', options: ['local', 'text', 'ask', 'claude'], choices: ['local', 'text', 'ask', 'claude'] };
  const c = card({ extra: {
    pdfSetting: () => setting,
    setPdfSetting: async value => { c.calls.setting.push(value); setting = { ...setting, value }; },
  } });
  c.phone.render();
  await settle();
  const cardNode = c.document.getElementById('pdf-card');
  assert.equal(cardNode.hidden, false);
  assert.equal(cardNode.querySelector('[data-i18n="readerPdfSetting"]').textContent, 'PDF conversion');
  const select = c.document.getElementById('pdf-engine');
  assert.deepEqual([...select.querySelectorAll('option')].map(o => [o.value, o.textContent]), [
    ['local', 'Local: Marker, else text layer'], ['text', 'Text layer only'], ['ask', 'Ask each time'], ['claude', 'Claude · cloud: Anthropic']]);
  assert.equal(select.value, 'local');
  assert.match(c.document.getElementById('pdf-engine-note').textContent, /^Free, on this PC: Marker when it is set up/);
  select.value = 'claude';
  select.dispatchEvent(new c.document.defaultView.Event('change'));
  await settle();
  assert.deepEqual(c.calls.setting, ['claude']);
  assert.equal(c.document.getElementById('pdf-engine-status').textContent, 'Saved');
  assert.match(c.document.getElementById('pdf-engine-note').textContent,
    /^Sends each new PDF to Anthropic through the Claude Code login on the PC\. It counts toward that plan's usage; with an API key it is paid per token\./);
  // The bridge lost Claude's CLI: the saved setting is still listed, marked as not available.
  setting = { value: 'claude', options: ['local', 'text', 'ask'], choices: ['local', 'text', 'ask', 'claude'] };
  c.phone.render();
  assert.equal([...select.querySelectorAll('option')].at(-1).textContent, 'Claude · cloud: Anthropic (not available on the PC)');
  // A refused change shows the bridge's reason.
  const refusing = card({ extra: { pdfSetting: () => setting, setPdfSetting: async () => { throw new Error('engine not available'); } } });
  refusing.phone.render();
  const other = refusing.document.getElementById('pdf-engine');
  other.value = 'ask';
  other.dispatchEvent(new refusing.document.defaultView.Event('change'));
  await settle();
  assert.equal(refusing.document.getElementById('pdf-engine-status').textContent, 'engine not available');
});

test('swiping one version of a Reader document deletes that ID only', async () => {
  const items = [doc({ id: 'doc-v2', title: 'Harbour plan', engine: 'claude', versions: 2 }),
    doc({ id: 'doc-v1', title: 'Harbour plan', engine: 'marker', versions: 2 })];
  const c = card({ items });
  await settle();
  swipe(c, c.rows()[0].parentElement);
  assert.equal(c.rows().length, 1);
  undoTimer(c).fn();
  await settle();
  assert.deepEqual(c.calls.delete, ['doc-v2']);
  assert.deepEqual(items.map(item => item.id), ['doc-v1']);
});

test('offline Reader swipes remove only the phone copy and support Undo', async () => {
  const item = doc({ id: 'cached', title: 'Saved timetable' });
  const removed = [];
  const c = card({ extra: {
    copyAvailable: () => true,
    removePhoneCopy: async doc => { removed.push(doc.id); c.phone.setReaderMirror(mirror({ rows: [] })); },
  } });
  c.phone.connection({ state: 'unpaired', test: true });
  c.phone.setReaderMirror(mirror({ rows: [{ item, title: item.title, marker: '', right: '' }] }));
  const hint = c.document.getElementById('docs-swipe-hint');
  assert.equal(hint.textContent, 'Swipe left to remove from phone.');
  const row = () => c.row(item.title).parentElement;
  assert.equal(row().querySelector('.swipe-reveal').textContent, 'Remove from phone');
  swipe(c, row());
  c.click(c.document.getElementById('swipe-undo-button'));
  assert.deepEqual(removed, []);
  swipe(c, row());
  undoTimer(c).fn();
  await settle();
  assert.deepEqual(removed, ['cached']);
  assert.deepEqual(c.calls.delete, []);
  assert.match(c.document.getElementById('docs-list').textContent, /PC online: open once or share a link from Android/);
  assert.equal(c.document.getElementById('docs-gestures').hidden, true);
  c.phone.connection({ state: 'connected', ms: 1 });
  c.phone.setReaderMirror(null);
  assert.equal(hint.textContent, 'Swipe left to delete.');
});

test('Settings: the PDF conversion card says how Claude and Codex connect: through the proxy, directly, or not at all', async () => {
  let setting = { value: 'local', options: ['local', 'text', 'ask', 'claude'], choices: ['local', 'text', 'ask', 'claude'],
    proxy: { proxy: '127.0.0.1:18889', from: 'claude-settings' } };
  const c = card({ extra: { pdfSetting: () => setting, setPdfSetting: async () => {} } });
  c.phone.render();
  const route = c.document.getElementById('pdf-engine-route');
  assert.equal(route.hidden, false);
  assert.equal(route.textContent, 'Claude and Codex connect through proxy 127.0.0.1:18889.');
  setting = { ...setting, proxy: { proxy: null, from: 'none' } };
  c.phone.render();
  assert.equal(route.textContent, 'Claude and Codex connect directly (no proxy).');
  setting = { ...setting, proxy: { proxy: null, from: 'config', invalid: true } };
  c.phone.render();
  assert.equal(route.textContent, 'reader.cloudProxy is not an http(s) URL: Claude and Codex do not run.');
  // A bridge that does not say: no line.
  setting = { ...setting, proxy: undefined };
  c.phone.render();
  assert.equal(route.hidden, true);
});

test('a waiting PDF on the phone: Waiting for a choice and one button per engine saying local or cloud; a tap converts at once', async () => {
  const items = [doc({ id: 'doc-wait', title: 'Ferry timetable', status: 'waiting', engine: null, length: 0, source: 'chat' }),
    doc({ id: 'doc-claude', title: 'Harbour report', engine: 'claude' }),
    doc({ id: 'doc-going', title: 'Pier notes', status: 'converting', engine: null, convertingWith: 'codex',
      processing: { engine: 'codex', model: null } })];
  const c = card({ items, extra: {
    readerChoices: item => item.status === 'waiting' ? ['marker', 'text', 'claude'] : item.status === 'converting' ? [] : ['marker', 'text'],
    convertDocument: async (item, engine) => {
      c.calls.convert.push([item.id, engine]);
      Object.assign(items[0], { status: 'converting', convertingWith: engine,
        processing: { engine, model: 'claude-opus-5-5', modelLabel: 'Opus 5.5' } });
    },
  } });
  await settle();
  const meta = title => c.row(title).querySelector('div.muted').textContent;
  assert.match(meta('Ferry timetable'), / · Waiting for a choice$/);
  // One row (2026-12-01): 'Convert:', short pills (the full choice as each one's name).
  const pills = title => [...c.row(title).querySelectorAll('.doc-row button')].map(b => [b.textContent, b.getAttribute('aria-label')]);
  assert.equal(c.row('Ferry timetable').querySelector('.doc-row .doc-label').textContent, 'Convert:');
  assert.deepEqual(pills('Ferry timetable'), [['Marker (local)', 'Marker · local, free'], ['Text (local)', 'Text layer · local, free'],
    ['Claude', 'Claude · cloud: Anthropic']]);
  assert.equal(c.row('Ferry timetable').querySelector('.doc-delete'), null);
  assert.ok(c.row('Ferry timetable').parentElement.querySelector('.swipe-reveal svg'));
  // Where each document was converted, and which engine converts one now.
  assert.match(meta('Harbour report'), / · Claude \(cloud\)$/);
  assert.match(meta('Pier notes'), / · Converting with Codex default model · cloud…$/);
  // A converted PDF: the same row; each pill's name is the full action.
  assert.deepEqual(pills('Harbour report'), [['Marker (local)', 'Convert with Marker (local)'], ['Text (local)', 'Convert with text layer (local)']]);
  // The cloud choice of a waiting PDF converts at once: the button says where it goes.
  c.click(c.button(c.row('Ferry timetable'), 'Claude · cloud: Anthropic'));
  await settle();
  assert.deepEqual(c.calls.convert, [['doc-wait', 'claude']]);
  assert.match(meta('Ferry timetable'), / · Converting with Opus 5\.5 · cloud…$/);
});

// ---- D Lens parity with the style lab (2026-12-01): the phone page's other cards ----
const listApi = { threads: async () => [], workspaces: async () => [], usage: async () => ({}) };
// What the Coding cards read (they render whenever the module is not Email, Messaging or Reader).
const codingDeps = { filters: () => ({ origin: 'all', provider: 'all', orca: null, hermes: null }), resetMode: () => 'computer', agentName: id => id };

// The bottom bar (Eugene, 2026-12-03: "pin those to the bottom they are always there ... move settings there so there is
// no home/setting button at the top anymore"): the offered modules, then Settings. A module button shows the module page
// and switches the glasses (deps.setModule, main.ts choosePhoneModule); Settings shows Settings and leaves the glasses.
function barCard({ offered = ['coding', 'email', 'chat', 'reader', 'ai'], selected = 'reader', extra = {} } = {}) {
  const switched = [];
  let module = selected, c;
  c = card({ extra: { ...codingDeps, mailLabels: async () => [], selectedMailLabels: () => new Set(), mailAccount: () => undefined,
    chatNetworks: async () => [], modules: () => ({ offered, selected: module }),
    // As main.ts: the glasses switch, then the phone page is drawn again.
    setModule: async next => { switched.push(next); module = next; c.phone.render(); }, ...extra }, fakeApi: listApi });
  const bar = () => [...c.document.querySelectorAll('#module-switch > button')];
  const named = label => bar().find(button => button.title === label);
  const shown = () => ['page-home', 'page-settings'].filter(id => !c.document.getElementById(id).hidden);
  return { ...c, switched, bar, named, shown };
}

test('bottom bar: the five modules then Settings, icons only; a module button shows its page and switches the glasses', async () => {
  const c = barCard();
  await settle();
  const doc = c.document;
  assert.deepEqual(c.bar().map(button => button.getAttribute('aria-label')), ['Coding', 'Email', 'Messaging', 'Reader', 'AI Chat', 'Settings']);
  assert.deepEqual(c.bar().map(button => button.title), ['Coding', 'Email', 'Messaging', 'Reader', 'AI Chat', 'Settings']);
  assert.deepEqual(c.bar().map(button => button.textContent.trim()), ['', '', '', '', '', ''], 'no visible name');
  assert.ok(c.bar().every(button => button.classList.contains('mod') && button.querySelector('svg[aria-hidden="true"]')), 'an icon in each button');
  assert.deepEqual(c.bar().map(button => button.getAttribute('aria-pressed')), ['false', 'false', 'false', 'true', 'false', 'false']);
  assert.deepEqual(c.bar().map(button => button.classList.contains('on')), [false, false, false, true, false, false]);
  assert.equal(doc.getElementById('module-switch').closest('main'), null, 'the bar is outside both pages: it shows on every page');
  assert.deepEqual(c.shown(), ['page-home']);
  // Settings: the Settings page, the glasses untouched, the bar still there with Settings marked.
  c.click(c.named('Settings'));
  await settle();
  assert.deepEqual(c.shown(), ['page-settings']);
  assert.deepEqual(c.switched, [], 'Settings does not change the glasses\' module');
  assert.equal(c.bar().length, 6);
  assert.deepEqual(c.bar().map(button => button.getAttribute('aria-pressed')), ['false', 'false', 'false', 'false', 'false', 'true']);
  assert.ok(c.named('Settings').classList.contains('on'));
  // A module button from Settings: the module page, the glasses switched to it, its button marked.
  c.click(c.named('Email'));
  await settle();
  assert.deepEqual(c.shown(), ['page-home']);
  assert.deepEqual(c.switched, ['email']);
  assert.deepEqual(c.bar().map(button => button.getAttribute('aria-pressed')), ['false', 'true', 'false', 'false', 'false', 'false']);
  assert.equal(doc.getElementById('mail-list-card').hidden, false, 'the Email cards show');
  assert.equal(doc.getElementById('docs-card').hidden, true);
  // The module already shown, from Settings: back to its page; main.ts ignores the same module (choosePhoneModule).
  c.click(c.named('Settings'));
  c.click(c.named('Email'));
  await settle();
  assert.deepEqual(c.shown(), ['page-home']);
  assert.ok(c.named('Email').classList.contains('on'));
  // A redraw with nothing new keeps the same buttons (a poll during a tap never takes the button away).
  const first = c.bar()[0];
  c.phone.render();
  c.phone.render();
  assert.equal(c.bar()[0], first);
  // The connection row says Connected to your PC, the round trip on the right; demo as a lens chip.
  assert.equal(doc.getElementById('conn-text').textContent, 'Connected to your PC');
  assert.equal(doc.getElementById('conn-meta').textContent, '10 ms');
  c.phone.connection({ state: 'demo' });
  assert.equal(doc.getElementById('conn-text').textContent, 'Demo: sample data');
  assert.ok(doc.getElementById('conn-text').classList.contains('chip'), 'demo as a lens chip');
  assert.equal(doc.getElementById('conn-meta').textContent, '');
});

test('bottom bar: seven icons and no visible names; Markets and Settings are named for a screen reader and a long press', async () => {
  const c = barCard({ offered: ['coding', 'email', 'chat', 'reader', 'ai', 'markets'], selected: 'markets' });
  await settle();
  const names = ['Coding', 'Email', 'Messaging', 'Reader', 'AI Chat', 'Markets', 'Settings'];
  assert.equal(c.bar().length, 7);
  assert.deepEqual(c.bar().map(button => button.getAttribute('aria-label')), names);
  assert.deepEqual(c.bar().map(button => button.title), names);
  assert.ok(c.bar().every(button => !button.textContent.trim() && button.querySelector('svg[aria-hidden="true"]')));
  assert.ok(c.named('Markets').classList.contains('on'));
  assert.equal(c.document.getElementById('settings-dot').hidden, true);
  c.click(c.named('Settings'));
  await settle();
  assert.ok(c.named('Settings').classList.contains('on'));
  assert.equal(c.named('Markets').classList.contains('on'), false);
  assert.equal(c.named('Settings').getAttribute('aria-label'), 'Settings');
});

test('bottom bar: modules turned off stay hidden; while not connected only Settings shows, with a red dot that names the state', async () => {
  const c = barCard({ offered: ['coding', 'reader'], selected: 'coding' });
  await settle();
  const doc = c.document;
  const dot = doc.getElementById('settings-dot');
  assert.deepEqual(c.bar().map(button => button.title), ['Coding', 'Reader', 'Settings']);
  assert.equal(dot.hidden, true, 'connected: no dot');
  assert.equal(c.named('Settings').getAttribute('aria-label'), 'Settings');
  assert.equal(c.named('Settings').title, 'Settings');
  // Starting up: no dot (a normal start does not flash it), no module buttons until connected (as the tabs before).
  c.phone.connection({ state: 'connecting' });
  assert.equal(dot.hidden, true);
  assert.deepEqual(c.bar().map(button => button.title), ['Settings']);
  // The bridge cannot be reached: the dot, the state in the button's name; the page stays where it is.
  c.phone.connection({ state: 'offline', error: 'timeout' });
  assert.equal(dot.hidden, false);
  assert.equal(dot.getAttribute('aria-hidden'), 'true');
  assert.equal(c.named('Settings').getAttribute('aria-label'), `Settings · ${doc.getElementById('conn-text').textContent}`);
  assert.equal(c.named('Settings').title, 'Settings', 'the hint stays the short name while the accessible name names the state');
  assert.deepEqual(c.shown(), ['page-home'], 'offline does not move the page');
  // Connected again: the dot goes, the modules come back.
  c.phone.connection({ state: 'connected', ms: 12 });
  assert.equal(dot.hidden, true);
  assert.deepEqual(c.bar().map(button => button.title), ['Coding', 'Reader', 'Settings']);
  assert.equal(c.named('Settings').getAttribute('aria-label'), 'Settings');
});

test('the test switch shows PC bridge off without a Settings warning; unpaired still shows pairing', async () => {
  const c = barCard({ offered: ['reader', 'markets'], selected: 'reader' });
  const text = () => c.document.getElementById('conn-text').textContent;
  const dot = c.document.getElementById('settings-dot');
  c.phone.connection({ state: 'unpaired', test: true });
  assert.equal(text(), 'PC bridge off (test)');
  assert.equal(dot.hidden, true);
  assert.equal(c.named('Settings').getAttribute('aria-label'), 'Settings');
  c.phone.connection({ state: 'unpaired' });
  assert.equal(text(), 'Not connected · tap to pair');
  assert.equal(dot.hidden, false);
});

test('Glasses preview and HUD home lead Settings; the app opens on Settings while the phone is not paired', async () => {
  const c = barCard({ selected: 'coding' });
  await settle();
  const doc = c.document;
  assert.equal(doc.getElementById('conn-card').closest('main').id, 'page-settings');
  assert.deepEqual([...doc.getElementById('page-settings').querySelectorAll('section.card')].slice(0, 3).map(card => card.id),
    ['glasses-preview-card', 'hud-card', 'conn-card']);
  assert.deepEqual(c.shown(), ['page-home'], 'paired and connected: the module page');
  // Not paired: Settings with the pairing form open, the dot on the Settings button.
  c.phone.connection({ state: 'unpaired' });
  assert.deepEqual(c.shown(), ['page-settings']);
  assert.equal(doc.getElementById('conn-body').hidden, false, 'the pairing form open');
  assert.equal(doc.getElementById('settings-dot').hidden, false);
  assert.ok(c.named('Settings').classList.contains('on'));
});

test('Filters, Mailbox and Add to Reader collapse with the shared card-toggle: closed by default and closed again on reload', async () => {
  const saved = [];
  let open = '';
  const make = (selected, pref) => {
    open = pref;
    return barCard({ selected, extra: {
      phonePref: key => (key === 'phone-open' ? open : ''),
      setPhonePref: async (key, value) => { saved.push([key, value]); if (key === 'phone-open') open = value; },
    } });
  };
  const c = make('coding', '');
  await settle();
  const doc = c.document;
  const fold = name => [doc.getElementById(`${name}-toggle`), doc.getElementById(`${name}-fold`)];
  for (const [name, card, title] of [['filters', 'filters-card', 'Filters'], ['mailbox', 'mailbox-card', 'Mailbox'], ['docs-add', 'docs-add-card', 'Add to Reader']]) {
    const [toggle, body] = fold(name);
    assert.equal(toggle.tagName, 'BUTTON', name);
    assert.equal(toggle.className, 'card-toggle', `${name}: shared card-toggle button`);
    assert.equal(toggle.parentElement.tagName, 'H4', `${name}: the title is the button`);
    assert.equal(toggle.getAttribute('aria-controls'), `${name}-fold`);
    assert.ok(toggle.querySelector('.chev[aria-hidden="true"]'), `${name}: the 20 px chevron`);
    assert.equal(toggle.querySelector('.card-tt').textContent, title);
    assert.equal(toggle.closest('section').id, card);
    assert.equal(toggle.getAttribute('aria-expanded'), 'false', `${name}: closed by default`);
    assert.equal(body.hidden, true, name);
  }
  c.click(fold('filters')[0]);
  assert.equal(fold('filters')[0].getAttribute('aria-expanded'), 'true');
  assert.equal(fold('filters')[1].hidden, false);
  assert.ok(fold('filters')[1].querySelector('#origin-filter'), 'the filters are inside the fold');
  c.click(fold('mailbox')[0]);
  c.click(fold('docs-add')[0]);
  assert.deepEqual(saved, [], 'no fold state persisted');
  c.click(fold('filters')[0]);
  assert.equal(fold('filters')[1].hidden, true);
  // A later start always starts closed, ignoring any legacy phone-open pref.
  const later = make('reader', 'docs-add,bogus');
  await settle();
  const ldoc = later.document;
  assert.equal(ldoc.getElementById('docs-add-fold').hidden, true);
  assert.equal(ldoc.getElementById('docs-add-toggle').getAttribute('aria-expanded'), 'false');
  assert.equal(ldoc.getElementById('mailbox-fold').hidden, true);
  assert.equal(ldoc.getElementById('filters-fold').hidden, true);
  // Reader: Documents first, then Add to Reader; the Reader's one status line is in Documents, so a closed Add card
  // hides none of it.
  assert.equal(ldoc.getElementById('docs-card').hidden, false);
  assert.equal(ldoc.getElementById('docs-add-card').hidden, false);
  assert.equal(ldoc.getElementById('docs-card').nextElementSibling.id, 'docs-add-card');
  assert.equal(ldoc.getElementById('docs-status').closest('section').id, 'docs-card');
});

test('Settings > Email accounts: each mailbox with Gmail or IMAP, its state, the sign-in command; the choice is the glasses mailbox', async () => {
  const chosen = [], copied = [];
  let current = 'work';
  const accounts = [{ id: 'work', short: 'W', address: 'work@example.com', ok: true, provider: 'gmail' },
    { id: 'home', short: 'H', address: 'home@example.org', ok: false, error: 'auth', provider: 'gmail' },
    { id: 'club', short: 'C', address: 'club@example.net', ok: false, error: 'network', provider: 'imap' }];
  const c = card({ extra: { ...codingDeps, modules: () => ({ offered: ['coding', 'email'], selected: 'coding' }), mailAccounts: async () => accounts,
    mailAccount: () => current, selectMailAccount: async id => { chosen.push(id); current = id; }, mailLabels: async () => [] },
  fakeApi: listApi, navigator: { clipboard: { writeText: async text => { copied.push(text); } } } });
  assert.equal(c.document.getElementById('mail-accounts-card').hidden, false);
  c.click(c.document.getElementById('tab-settings'));
  await settle();
  const rows = [...c.document.querySelectorAll('#mail-accounts-list label.check')];
  assert.deepEqual(rows.map(row => [row.querySelector('span').textContent, row.querySelector('.tag').textContent, row.querySelector('input').checked]),
    [['work@example.com', 'Gmail', true], ['home@example.org', 'Gmail', false], ['club@example.net', 'IMAP', false]]);
  const states = [...c.document.querySelectorAll('#mail-accounts-list .account-state')].map(node => node.textContent);
  assert.deepEqual(states, ['Signed in', 'Needs sign-in. On your PC, in the HUD Desk folder, run: npm run mail:connect -- --account home', 'Unavailable: network']);
  assert.ok(c.document.querySelector('#mail-accounts-card summary[data-i18n="mailAddTitle"]'));
  const provider = c.document.getElementById('mail-add-provider');
  for (const [value, instructions] of [
    ['gmail', /Google/], ['yahoo', /Yahoo Account Security/], ['icloud', /Apple/],
    ['aol', /AOL Account Security/], ['fastmail', /Fastmail/], ['imap', /hostnames/],
  ]) {
    provider.value = value;
    provider.dispatchEvent(new c.document.defaultView.Event('change'));
    assert.match(c.document.getElementById('mail-add-provider-note').textContent, instructions);
    assert.equal(c.document.getElementById('mail-add-command').textContent,
      'npm run mail:connect -- --provider ' + value + ' --account ' + value);
  }
  c.click(c.document.getElementById('mail-add-copy'));
  await settle();
  assert.deepEqual(copied, ['npm run mail:connect -- --provider imap --account imap']);
  const box = rows[2].querySelector('input');
  box.checked = true;
  box.dispatchEvent(new c.document.defaultView.Event('change'));
  await settle();
  assert.deepEqual(chosen, ['club']);
  // The first mailbox can be added before the bridge offers Email.
  const plain = card();
  plain.click(plain.document.getElementById('tab-settings'));
  assert.equal(plain.document.getElementById('mail-accounts-card').hidden, false);
  assert.ok(plain.document.getElementById('mail-add-command').textContent.includes('--provider gmail'));
});

test('Home > AI Chat lists recent chats with their engine; a tap opens one on the glasses', async () => {
  const opened = [];
  const c = card({ extra: { ...codingDeps, modules: () => ({ offered: ['coding', 'ai'], selected: 'ai' }),
    aiChats: async () => [{ id: 'a1', title: 'Weekend plan', engine: 'claude', model: 'sonnet', item: null, updatedAt: 1 },
      { id: 'a2', title: '', engine: 'local', model: 'fixture', item: null, updatedAt: 0 }],
    openAiChat: async id => { opened.push(id); } }, fakeApi: listApi });
  await settle();
  assert.equal(c.document.getElementById('ai-recent-card').hidden, false);
  const rows = [...c.document.querySelectorAll('#ai-recent-list .pick-row')];
  assert.deepEqual(rows.map(row => row.querySelector('.row-l').textContent), ['Weekend plan', 'Untitled chat']);
  assert.equal(rows[0].querySelector('.row-v').textContent, 'Claude');
  c.click(rows[0]);
  await settle();
  assert.deepEqual(opened, ['a1']);
  assert.equal(c.document.getElementById('docs-card').hidden, true);
});

test('the engine button in Recent chats lets the phone change the selected chat model', async () => {
  const chat = { id: 'a1', title: 'Weekend plan', engine: 'claude', model: 'sonnet', item: null, updatedAt: 1 };
  const calls = [];
  const fakeApi = { ...listApi, ai: {
    ...listApi.ai,
    detail: async () => ({ ...chat, working: false }),
    engines: async () => ({ engines: [
      { id: 'claude', model: 'opus', models: ['sonnet', 'opus'], available: true },
      { id: 'codex', model: 'auto', models: ['auto', 'fixture-codex'], available: true,
        efforts: { 'fixture-codex': ['low', 'high'] } },
    ] }),
  } };
  const c = card({ extra: { ...codingDeps, modules: () => ({ offered: ['coding', 'ai'], selected: 'ai' }),
    aiChats: async () => [{ ...chat }], aiChatEngineOffered: () => true,
    changeAiChatEngine: async (id, choice) => {
      calls.push([id, choice.engine, choice.model, choice.effort]);
      Object.assign(chat, choice);
      c.phone.refreshAiChats();
      return { ...chat };
    } }, fakeApi });
  await settle();
  const button = () => c.document.querySelector('.ai-chat-engine');
  assert.equal(button().textContent, 'Claude · sonnet');
  c.click(button());
  await settle();
  const dialog = c.document.querySelector('dialog[aria-label="Engine: Claude · sonnet"]');
  const [engine, model, effort] = dialog.querySelectorAll('select');
  assert.deepEqual([engine.value, model.value], ['claude', 'sonnet']);
  engine.value = 'codex';
  engine.dispatchEvent(new c.document.defaultView.Event('change'));
  assert.deepEqual([model.value, ...[...model.options].map(option => option.value)], ['auto', 'auto', 'fixture-codex']);
  assert.equal(effort.hidden, true);
  model.value = 'fixture-codex';
  model.dispatchEvent(new c.document.defaultView.Event('change'));
  assert.equal(effort.hidden, false);
  assert.deepEqual([...effort.options].map(option => option.textContent), ['Default', 'Low', 'High']);
  effort.value = 'high';
  c.click(c.button(dialog, 'Done'));
  await settle();
  assert.deepEqual(calls, [['a1', 'codex', 'fixture-codex', 'high']]);
  assert.equal(dialog.isConnected, false);
  assert.equal(button().textContent, 'Codex · fixture-codex · High');
});

// Coding's marks on the phone's Recent chats (Eugene, 2026-12-02: "maybe AI chat should have the unread message
// indicator as well as the / and - and processing indicators just like the coding page?"): the dot while a reply
// is made, '/' (bold title) a reply not yet opened, '-' read; an older bridge's chat has no mark.
test('Home > AI Chat rows show the glasses marks: a dot while working, / unread in bold, - read, none from an older bridge', async () => {
  const c = card({ extra: { ...codingDeps, modules: () => ({ offered: ['coding', 'ai'], selected: 'ai' }),
    aiChats: async () => [
      { id: 'w1', title: 'Trail weather', engine: 'claude', model: 'sonnet', item: null, updatedAt: 4, working: true, unread: false },
      { id: 'u1', title: 'Packing list', engine: 'local', model: 'fixture', item: null, updatedAt: 3, working: false, unread: true, repliedAt: 3 },
      { id: 'r1', title: 'Route notes', engine: 'codex', model: 'fixture', item: null, updatedAt: 2, working: false, unread: false, repliedAt: 2 },
      { id: 'o1', title: 'Older bridge chat', engine: 'local', model: 'fixture', item: null, updatedAt: 1 }],
    openAiChat: async () => {} }, fakeApi: listApi });
  await settle();
  const rows = [...c.document.querySelectorAll('#ai-recent-list .pick-row')];
  assert.deepEqual(rows.map(row => row.querySelector('.row-l').textContent), ['Trail weather', 'Packing list', 'Route notes', 'Older bridge chat']);
  const mark = row => row.querySelector('.glist-m');
  assert.ok(mark(rows[0]).querySelector('.dot'), 'a dot while the reply is made');
  assert.equal(mark(rows[0]).textContent, '');
  assert.equal(mark(rows[1]).textContent, '/');
  assert.equal(mark(rows[2]).textContent, '-');
  assert.equal(mark(rows[3]), null, 'no mark from an older bridge');
  assert.deepEqual(rows.map(row => row.classList.contains('unread')), [false, true, false, false]);
  assert.deepEqual(rows.map(row => row.getAttribute('aria-label')),
    ['Trail weather · Claude · Thinking', 'Packing list · Ollama · unread', 'Route notes · Codex', 'Older bridge chat · Ollama']);
  assert.equal(c.document.getElementById('ai-recent-list').classList.contains('has-marks'), true);
  assert.deepEqual(rows.map(row => row.classList.contains('no-mark')), [false, false, false, true]);
});

test('Recent chats keeps each row single-line and moves Chat files into the chat sheet / hold menu', async () => {
  const chat = { id: 'w1', title: 'Roadmap summary', engine: 'claude-workspace', model: 'opus', item: null, updatedAt: 1,
    working: false, unread: false, hasFiles: true };
  const fakeApi = { ...listApi, ai: {
    ...listApi.ai,
    detail: async () => ({
      ...chat,
      files: {
        record: '/tmp/w1.json',
        folder: '/tmp/workspace',
        transcript: '/tmp/transcripts',
        recent: ['Summary.md', 'Tasks.md'],
      },
    }),
    engines: async () => ({ engines: [{ id: 'claude-workspace', model: 'opus', models: ['opus'], available: true }] }),
  } };
  const c = card({ extra: { ...codingDeps, modules: () => ({ offered: ['coding', 'ai'], selected: 'ai' }),
    aiChats: async () => [{ ...chat }], aiChatEngineOffered: () => true }, fakeApi });
  await settle();
  const list = c.document.getElementById('ai-recent-list');
  // No inline "Chat files" button on the list row itself.
  assert.equal([...list.querySelectorAll('button')].some(b => b.textContent === 'Chat files'), false);
  // Tapping the compact right-aligned engine/chevron opens the chat sheet with Chat files.
  c.click(list.querySelector('.ai-chat-engine'));
  await settle();
  const sheet = c.document.querySelector('dialog[aria-label="Engine: Claude · opus"]');
  assert.ok(sheet, 'engine/detail sheet opens');
  const filesBtn = sheet.querySelector('.ai-chat-files-row');
  assert.ok(filesBtn, 'Chat files action lives inside the sheet');
  assert.equal(filesBtn.textContent, 'Chat files');
  c.click(filesBtn);
  await settle();
  const filesDialog = c.document.querySelector('dialog[aria-label="Chat files"]');
  assert.ok(filesDialog, 'Chat files dialog opens from the sheet');
  assert.match(filesDialog.textContent, /Summary\.md/);
  c.click(c.button(filesDialog, 'Done'));
  await settle();
  // Contextmenu (desktop hold equivalent) on the row also opens the sheet.
  list.querySelector('.pick-row').dispatchEvent(new c.document.defaultView.Event('contextmenu', { cancelable: true }));
  await settle();
  assert.ok(c.document.querySelector('dialog[aria-label="Engine: Claude · opus"]'), 'hold/contextmenu opens the sheet');
});

test('Home > Networks: Sort Recent / Unread first while the bridge sorts; a tap saves the phone and glasses choice', async () => {
  const chosen = [];
  let sort = 'recent', offered = true;
  const c = card({ extra: { ...codingDeps, modules: () => ({ offered: ['coding', 'chat'], selected: 'chat' }), chatNetworks: async () => ['Signal'],
    chatNetworkSelected: () => true, chatTranslateAvailable: () => false,
    chatSort: () => sort, chatSortOffered: () => offered, setChatSort: async next => { chosen.push(next); sort = next; } }, fakeApi: listApi });
  await settle();
  const field = c.document.getElementById('chat-sort-field');
  const buttons = () => [...c.document.querySelectorAll('#chat-sort button')];
  assert.equal(field.hidden, false);
  assert.equal(field.closest('#networks-fold') !== null, true, 'inside the Networks card');
  assert.deepEqual(buttons().map(b => [b.textContent, b.getAttribute('aria-pressed')]), [['Recent', 'true'], ['Unread first', 'false']]);
  c.click(buttons()[1]);
  await settle();
  assert.deepEqual(chosen, ['unread']);
  assert.deepEqual(buttons().map(b => b.getAttribute('aria-pressed')), ['false', 'true']);
  // A bridge that does not sort: no sort on the card.
  offered = false;
  c.phone.render();
  assert.equal(field.hidden, true);
  // The labels follow the language.
  offered = true;
  i18n.setLang('de');
  try {
    c.phone.retranslate?.();
    c.phone.render();
    assert.deepEqual(buttons().map(b => b.textContent), ['Neueste', 'Ungelesene zuerst']);
  } finally { i18n.setLang('en'); }
});

test('Home > Filters: Sort Recent / Agent activity while the bridge sends Orca\'s times; the note under Agent activity', async () => {
  const chosen = [];
  let sort = 'recent', offered = true;
  const c = card({ extra: { ...codingDeps, modules: () => ({ offered: ['coding', 'chat'], selected: 'coding' }),
    codingSort: () => sort, codingSortOffered: () => offered, setCodingSort: async next => { chosen.push(next); sort = next; } }, fakeApi: listApi });
  await settle();
  const field = c.document.getElementById('coding-sort-field');
  const note = c.document.getElementById('coding-sort-note');
  const buttons = () => [...c.document.querySelectorAll('#coding-sort button')];
  assert.equal(field.closest('#filters-card') !== null, true, 'in the Filters card, with Sessions');
  assert.equal(field.hidden, false);
  assert.deepEqual(buttons().map(b => [b.textContent, b.getAttribute('aria-pressed')]), [['Recent', 'true'], ['Agent activity', 'false']]);
  assert.equal(note.hidden, true, 'no note under Recent');
  c.click(buttons()[1]);
  await settle();
  assert.deepEqual(chosen, ['activity']);
  assert.deepEqual(buttons().map(b => b.getAttribute('aria-pressed')), ['false', 'true']);
  assert.equal(note.hidden, false);
  assert.match(note.textContent, /^Agent activity: sessions waiting for you/);
  // A bridge without Orca's times: no sort and no note.
  offered = false;
  c.phone.render();
  assert.deepEqual([field.hidden, note.hidden], [true, true]);
  // The labels follow the language.
  offered = true;
  i18n.setLang('de');
  try {
    c.phone.retranslate();
    assert.deepEqual(buttons().map(b => b.textContent), ['Neueste', 'Agentenaktivität']);
  } finally { i18n.setLang('en'); }
});

test('Settings > Messaging networks shows the same networks and Translate select as Home', async () => {
  const toggled = [];
  const translated = [];
  let translateChoice = 'off';
  let translateTargets = ['en', 'zh-Hans', 'zh-Hant', 'fr', 'de', 'it', 'ja', 'ko', 'es'];
  const c = card({ extra: { ...codingDeps, modules: () => ({ offered: ['coding', 'chat'], selected: 'coding' }), chatNetworks: async () => ['Signal', 'WhatsApp'],
    chatNetworkSelected: name => name === 'Signal', toggleChatNetwork: async name => { toggled.push(name); },
    chatTranslateAvailable: () => true, chatTranslate: () => translateChoice, chatTranslateTargets: () => translateTargets,
    setChatTranslation: async target => { translated.push(target); translateChoice = target; } }, fakeApi: listApi });
  c.click(c.document.getElementById('tab-settings'));
  await settle();
  assert.equal(c.document.getElementById('chat-settings-card').hidden, false);
  const rows = [...c.document.querySelectorAll('#chat-settings-list label.check')];
  assert.deepEqual(rows.map(row => [row.textContent, row.querySelector('input').checked]), [['Signal', true], ['WhatsApp', false]]);
  const select = c.document.querySelector('#chat-settings-translation select');
  assert.ok(select, 'Translate as a select');
  assert.deepEqual([...select.options].map(o => [o.value, o.textContent]), [
    ['off', 'Off'], ['en', 'English'], ['zh-Hans', '简体中文'], ['zh-Hant', '繁體中文'],
    ['fr', 'Français'], ['de', 'Deutsch'], ['it', 'Italiano'], ['ja', '日本語'], ['ko', '한국어'], ['es', 'Español'],
  ]);
  assert.equal(select.value, 'off');
  assert.match(c.document.getElementById('chat-settings-translation').textContent, /Translate.*local model/);
  select.value = 'ja';
  select.dispatchEvent(new c.document.defaultView.Event('change'));
  await settle();
  assert.deepEqual(translated, ['ja']);
  assert.equal(c.document.querySelector('#chat-settings-translation select').value, 'ja');
  // Older bridge offering English only: select shows Off and English only.
  translateTargets = ['en'];
  translateChoice = 'off';
  c.phone.render();
  assert.deepEqual([...c.document.querySelector('#chat-settings-translation select').options].map(o => o.value), ['off', 'en']);
  rows[1].querySelector('input').dispatchEvent(new c.document.defaultView.Event('change'));
  await settle();
  assert.deepEqual(toggled, ['WhatsApp']);
});

test('Glasses display: values as lens chips in rows', async () => {
  const c = card({ extra: { ...codingDeps, reader: () => ({ font: 'terminus', menuFont: 'native', fonts: [{ id: 'native', label: 'Native ~10x27' }, { id: 'terminus', label: 'Terminus 6x12' }],
    background: 'dim', backgrounds: [{ id: 'none', label: 'None' }, { id: 'dim', label: 'Dim replies' }], halo: true, ink: 14, inks: [15, 14, 13] }),
    setReaderBackground: async () => {} }, fakeApi: listApi });
  c.click(c.document.getElementById('tab-settings'));
  await settle();
  const value = id => c.document.getElementById(id).closest('.pick-row').querySelector('.row-v');
  assert.equal(value('menu-font').textContent, 'Native ~10x27', 'the closed row: the name the glasses show');
  assert.equal(value('reader-font').textContent, 'Terminus 6x12');
  assert.equal(value('reader-background').textContent, 'Dim replies');
  assert.ok(value('reader-font').classList.contains('mirror'), 'a green chip: the glasses show it');
  // A change on the phone shows in the chip at once.
  const select = c.document.getElementById('reader-background');
  select.value = 'none';
  select.dispatchEvent(new c.document.defaultView.Event('change', { bubbles: true }));
  assert.equal(value('reader-background').textContent, 'None');
});

test('Glasses display: Extra dimming increases with + and stops at Off and 14', async () => {
  let ink = 15;
  const saved = [];
  const c = card({ extra: { ...codingDeps,
    reader: () => ({ font: 'native', menuFont: 'native', fonts: [{ id: 'native', label: 'Native' }],
      background: 'none', backgrounds: [{ id: 'none', label: 'None' }], halo: true,
      ink, inks: Array.from({ length: 15 }, (_, i) => 15 - i) }),
    setReaderInk: async level => { saved.push(level); ink = level; },
  }, fakeApi: listApi });
  c.click(c.document.getElementById('tab-settings'));
  await settle();
  const output = c.document.getElementById('reader-ink');
  const less = c.document.getElementById('reader-ink-down');
  const more = c.document.getElementById('reader-ink-up');
  assert.equal(output.textContent, 'Off');
  assert.equal(less.disabled, true);
  assert.equal(more.disabled, false);
  c.click(less);
  assert.deepEqual(saved, []);
  c.click(more);
  await settle();
  assert.equal(output.textContent, '1');
  assert.deepEqual(saved, [14]);
  c.click(less);
  await settle();
  assert.equal(output.textContent, 'Off');
  assert.deepEqual(saved, [14, 15]);
  ink = 2;
  c.phone.render();
  c.click(more);
  await settle();
  assert.equal(output.textContent, '14');
  assert.equal(more.disabled, true);
  assert.equal(less.disabled, false);
  c.click(more);
  assert.deepEqual(saved, [14, 15, 1]);
});

test('Glasses display: Extra dimming and the settings note are localized in every language', () => {
  try {
    for (const lang of i18n.LANGS) {
      const { document } = parseHTML(INDEX);
      const display = document.getElementById('reader-card');
      // Linkedom's dataset lookup loses the digits in data-i18n; browsers preserve them.
      for (const el of display.querySelectorAll('[data-i18n], [data-i18n-aria]')) {
        Object.defineProperty(el, 'dataset', { value: {
          i18n: el.getAttribute('data-i18n'), i18nAria: el.getAttribute('data-i18n-aria'),
        } });
      }
      i18nPage.document = { documentElement: document.documentElement, querySelectorAll: selector => display.querySelectorAll(selector) };
      i18n.setLang(lang);
      i18n.applyPage();
      const words = i18n.dictionaryFor(lang);
      const row = document.getElementById('reader-ink-label');
      const note = document.querySelector('#reader-card [data-i18n="extraDimmingNote"]');
      assert.equal(display.querySelector('[data-i18n="extraDimmingNativeHint"]'), null, lang);
      const settingsNote = note.parentElement.nextElementSibling;
      assert.equal(row.parentElement, note.parentElement.previousElementSibling, lang);
      assert.equal(settingsNote.getAttribute('data-i18n'), 'readerSettingsNote', lang);
      assert.equal(settingsNote.textContent, words.readerSettingsNote, lang);
      assert.ok(words.extraDimmingNote.includes('Even') && words.extraDimmingNote.includes('HUD Desk'), lang);
      assert.equal(note.textContent, words.extraDimmingNote, lang);
      if (lang !== 'en') assert.notEqual(note.textContent, i18n.dictionaryFor('en').extraDimmingNote, lang);
      assert.equal(row.textContent, words.extraDimming, lang);
      for (const [id, key] of [['reader-ink-down', 'extraDimmingLess'], ['reader-ink-up', 'extraDimmingMore']]) {
        assert.ok(words[key]?.trim(), `${lang}: ${key}`);
        assert.equal(document.getElementById(id).getAttribute('aria-label'), words[key], lang);
      }
      assert.equal(i18n.extraDimmingLabel(15), words.extraDimmingOff, lang);
    }
  } finally {
    i18n.setLang('en');
    delete i18nPage.document;
  }
});

// Eugene, 2026-12-02: "for menu font on the phone, say "Native ~10x27 (Fastest)" I want people to
// understand that they will slow down the menu if they use non-native fonts." The Menu font picker's
// Native option in all nine languages; its closed row keeps the plain label (data-row-text: the longer
// text was cut at 360 px in es/fr/it), also after a change on the phone; the Reader font picker offers
// the same fonts with the plain label (he named the menu font only).
test('Menu font picker: Native is the fastest in nine languages; the closed row and the Reader font keep the plain label', async () => {
  const expected = {
    en: 'Native ~10x27 (Fastest)', de: 'Nativ ~10x27 (schnellste)', es: 'Nativa ~10x27 (más rápida)',
    fr: 'Natif ~10x27 (plus rapide)', it: 'Nativo ~10x27 (più veloce)', ja: '標準 ~10x27 (最速)',
    ko: '기본 ~10x27 (가장 빠름)', 'zh-Hans': '原生 ~10x27 (最快)', 'zh-Hant': '原生 ~10x27 (最快)',
  };
  assert.deepEqual([...i18n.LANGS].sort(), Object.keys(expected).sort(), 'one expected label per language');
  const options = (c, id) => [...c.document.getElementById(id).querySelectorAll('option')].map(o => [o.value, o.textContent]);
  try {
    for (const lang of i18n.LANGS) {
      i18n.setLang(lang);
      // The label main.ts gives the phone (nativeLabel(): the nativeText word and NATIVE_SIZE).
      const plain = `${i18n.dictionaryFor(lang).nativeText} ~10x27`;
      // The menu font the app keeps: a phone choice saves it, then the card is drawn again from it.
      let menuFont = 'native';
      const c = card({ extra: { ...codingDeps, reader: () => ({ font: 'native', menuFont,
        fonts: [{ id: 'native', label: plain }, { id: 'terminus', label: 'Terminus 6x12 mono' }],
        background: 'none', backgrounds: [{ id: 'none', label: 'None' }], halo: true, ink: 15, inks: [15] }),
        setMenuFont: async id => { menuFont = id; } }, fakeApi: listApi });
      c.click(c.document.getElementById('tab-settings'));
      await settle();
      assert.deepEqual(options(c, 'menu-font'), [['native', expected[lang]], ['terminus', 'Terminus 6x12 mono']], `${lang}: Menu font`);
      assert.deepEqual(options(c, 'reader-font'), [['native', plain], ['terminus', 'Terminus 6x12 mono']], `${lang}: Reader font`);
      const value = id => c.document.getElementById(id).closest('.pick-row').querySelector('.row-v').textContent;
      assert.equal(value('menu-font'), plain, `${lang}: the closed Menu font row`);
      assert.equal(value('reader-font'), plain, `${lang}: the closed Reader font row`);
      // A choice on the phone redraws the row from the chosen option at once (pick-rows.ts
      // watchPickRows) and again after the save (phone.ts renderReader).
      const menu = c.document.getElementById('menu-font');
      for (const [id, shown] of [['terminus', 'Terminus 6x12 mono'], ['native', plain]]) {
        menu.value = id;
        menu.dispatchEvent(new c.document.defaultView.Event('change', { bubbles: true }));
        assert.equal(value('menu-font'), shown, `${lang}: the closed Menu font row on choosing ${id}`);
        await settle();
        assert.equal(menuFont, id, `${lang}: saved ${id}`);
        assert.equal(value('menu-font'), shown, `${lang}: the closed Menu font row after saving ${id}`);
      }
    }
  } finally { i18n.setLang('en'); }
});

// ---- The glasses' list page as a card (Eugene, 2026-12-01: "select the sessions from the phone ... select
// individual emails ... select each chat from the phone app ... just show whatever is visible on the G2") and
// the collapsible cards ("that section should be collapsible and the usage section should also be
// collapsible ... the labels section should be collapsible ... collapse networks"). Invented rows; the
// glasses' page comes from a stub glassesList, as main.ts hands it over.
const glassesPages = () => ({
  coding: { count: '1-3 of 9', rows: [
    { key: 'h-1', marker: '/', title: 'Polish search UI · ixture', suffix: '', right: '[website/Cursor]', busy: false, cursor: false },
    { key: 'h-2', marker: '', title: 'Retry the sync · fixtur', suffix: '', right: '[sample-app/OpenCode]', busy: true, cursor: true },
    { key: 'h-3', marker: '-', title: 'Architecture map · fixtu', suffix: '', right: '[orca-glass/OpenClaude]', busy: false, cursor: false },
  ] },
  email: { count: '1-2 of 2', rows: [
    { key: 'work:m1', marker: '/', title: 'Field Notes Desk - Workshop schedule', suffix: ' *PDF*', right: '09:14', busy: false, cursor: false },
    { key: 'work:m2', marker: '-', title: 'Trail Team - Map corrections', suffix: '', right: '28 Nov', busy: false, cursor: false },
    { marker: '', title: 'Loading more…', suffix: '', right: '', busy: true, cursor: false },
  ] },
  chat: { count: '1-2 of 2', rows: [
    { key: 'c1', marker: '/', title: 'Trail work', suffix: '{3}', right: '[22:17|Signal]', busy: false, cursor: false },
    { key: 'c2', marker: '-', title: 'Reading group', suffix: '', right: '[Yesterday|WhatsApp]', busy: false, cursor: true },
  ] },
});

function listCards(selected = 'coding', { pages = glassesPages(), pref = '', open = async () => {} } = {}) {
  const opened = [], saved = [];
  let module = selected, closed = pref;
  const c = card({ extra: { ...codingDeps,
    modules: () => ({ offered: ['coding', 'email', 'chat'], selected: module }),
    glassesList: m => pages[m] ?? null,
    openGlassesRow: async (m, key) => { opened.push([m, key]); await open(m, key); },
    phonePref: key => (key === 'phone-closed' ? closed : ''),
    setPhonePref: async (key, value) => { saved.push([key, value]); if (key === 'phone-closed') closed = value; },
    mailLabels: async () => [], selectedMailLabels: () => new Set(), mailAccount: () => undefined,
    chatNetworks: async () => ['Signal', 'WhatsApp'], chatNetworkSelected: () => true,
  }, fakeApi: listApi });
  const rows = id => [...c.document.querySelectorAll(`#${id} .glist-row`)];
  return { ...c, opened, saved, pages, rows, select: next => { module = next; c.phone.render(); } };
}

test('phone Sessions: the glasses\' Coding page as rows: cursor, marks, title, right column, the range in the title', async () => {
  const c = listCards('coding');
  await settle();
  const doc = c.document;
  assert.equal(doc.getElementById('sessions-card').hidden, false);
  assert.equal(doc.getElementById('mail-list-card').hidden, true);
  assert.equal(doc.getElementById('chat-list-card').hidden, true);
  assert.equal(doc.getElementById('sessions-title').textContent, 'Sessions');
  assert.equal(doc.getElementById('sessions-count').textContent, '1-3 of 9');
  const rows = c.rows('sessions-list');
  assert.deepEqual(rows.map(row => row.dataset.key), ['h-1', 'h-2', 'h-3']);
  assert.deepEqual(rows.map(row => row.querySelector('.glist-tt').textContent), ['Polish search UI · ixture', 'Retry the sync · fixtur', 'Architecture map · fixtu']);
  assert.deepEqual(rows.map(row => row.querySelector('.glist-r').textContent), ['[website/Cursor]', '[sample-app/OpenCode]', '[orca-glass/OpenClaude]']);
  // The glasses' marks: '/' unread (bold), '-' read, the moving dot of a working session; '>' on the cursor row.
  assert.deepEqual(rows.map(row => row.querySelector('.glist-m').textContent), ['/', '', '-']);
  assert.ok(rows[1].querySelector('.glist-m .dot'), 'a dot while the session works');
  assert.ok(rows[0].classList.contains('unread') && !rows[2].classList.contains('unread'));
  assert.deepEqual(rows.map(row => row.querySelector('.glist-c').textContent), ['', '>', '']);
  assert.deepEqual(rows.map(row => row.getAttribute('aria-current')), [null, 'true', null]);
  assert.equal(rows[0].getAttribute('aria-label'), 'Polish search UI · ixture · [website/Cursor] · unread');
  assert.equal(rows[1].querySelector('.glist-c').getAttribute('aria-hidden'), 'true');
  assert.match(doc.getElementById('sessions-card').textContent, /The page your glasses show\. Tap one to open it there\./);
});

test('phone list cards: a tap opens the row on the glasses; the cards follow the glasses\' cursor, page and filter', async () => {
  let fail = false;
  const c = listCards('coding', { open: async () => { if (fail) throw new Error('That row is no longer on the glasses’ page.'); } });
  await settle();
  c.click(c.rows('sessions-list')[2]);
  await settle();
  assert.deepEqual(c.opened, [['coding', 'h-3']]);
  assert.equal(c.document.getElementById('sessions-status').textContent, '');
  // The glasses moved their cursor: main.ts calls renderLists, and only the marks move.
  c.pages.coding.rows[1].cursor = false;
  c.pages.coding.rows[2].cursor = true;
  const first = c.rows('sessions-list')[0];
  c.phone.renderLists();
  assert.deepEqual(c.rows('sessions-list').map(row => row.querySelector('.glist-c').textContent), ['', '', '>']);
  // Nothing changed: the rows stay the same nodes (a focused row keeps its focus).
  const same = c.rows('sessions-list')[0];
  c.phone.renderLists();
  assert.equal(c.rows('sessions-list')[0], same);
  assert.notEqual(same, first);
  // The next page, or another filter: other rows; an empty page says so.
  c.pages.coding = { count: '4-4 of 4', rows: [{ key: 'h-9', marker: '?', title: 'API sketch · fixture', suffix: '', right: '[archive/Claude]', busy: false, cursor: false }] };
  c.phone.renderLists();
  assert.deepEqual(c.rows('sessions-list').map(row => row.dataset.key), ['h-9']);
  assert.equal(c.document.getElementById('sessions-count').textContent, '4-4 of 4');
  c.pages.coding = { count: '', rows: [] };
  c.phone.renderLists();
  assert.equal(c.document.getElementById('sessions-list').textContent, 'Nothing on this page.');
  // A row the glasses no longer have: the reason in the status line.
  c.pages.coding = glassesPages().coding;
  c.phone.renderLists();
  fail = true;
  c.click(c.rows('sessions-list')[0]);
  await settle();
  assert.equal(c.document.getElementById('sessions-status').textContent, 'That row is no longer on the glasses’ page.');
  // Not shown yet on the glasses: the card waits.
  delete c.pages.coding;
  c.phone.renderLists();
  assert.equal(c.document.getElementById('sessions-list').textContent, 'Refreshing…');
});

test('phone Mail and Chats: the glasses\' Email and Messaging pages, what the glasses keep after the title, note rows', async () => {
  const c = listCards('email');
  await settle();
  const doc = c.document;
  assert.equal(doc.getElementById('sessions-card').hidden, true);
  assert.equal(doc.getElementById('mail-list-card').hidden, false);
  assert.equal(doc.getElementById('mail-list-title').textContent, 'Mail');
  const mail = c.rows('mail-list');
  assert.deepEqual(mail.map(row => [row.querySelector('.glist-m').textContent, row.querySelector('.glist-tt').textContent,
    row.querySelector('.glist-s')?.textContent ?? '', row.querySelector('.glist-r').textContent]),
  [['/', 'Field Notes Desk - Workshop schedule', ' *PDF*', '09:14'], ['-', 'Trail Team - Map corrections', '', '28 Nov']]);
  // A row without a key is what the glasses show in its place: no button, the dot when it loads.
  const note = doc.querySelector('#mail-list .glist-note');
  assert.equal(note.textContent, 'Loading more…');
  assert.ok(note.querySelector('.dot'));
  c.click(mail[0]);
  await settle();
  assert.deepEqual(c.opened, [['email', 'work:m1']]);
  c.select('chat');
  await settle();
  assert.equal(doc.getElementById('mail-list-card').hidden, true);
  assert.equal(doc.getElementById('chat-list-card').hidden, false);
  assert.equal(doc.getElementById('chat-list-title').textContent, 'Chats');
  const chats = c.rows('chat-list');
  assert.deepEqual(chats.map(row => row.querySelector('.glist-s')?.textContent ?? ''), ['{3}', '']);
  assert.deepEqual(chats.map(row => row.querySelector('.glist-r').textContent), ['[22:17|Signal]', '[Yesterday|WhatsApp]']);
  assert.deepEqual(chats.map(row => row.querySelector('.glist-c').textContent), ['', '>']);
  c.click(chats[1]);
  await settle();
  assert.deepEqual(c.opened.at(-1), ['chat', 'c2']);
});

test('phone collapsible cards: every module-page card has the toggle, starts closed, and closes again on navigation or reload', async () => {
  const c = listCards('coding');
  await settle();
  const doc = c.document;
  const fold = name => [doc.getElementById(`${name}-toggle`), doc.getElementById(`${name}-fold`)];
  const names = ['sessions', 'filters', 'usage', 'mail', 'mailbox', 'labels', 'chats', 'networks',
    'library', 'docs', 'docs-add', 'ai-recent', 'markets', 'ai-event', 'composer', 'mail-compose'];
  for (const name of names) {
    const [toggle, body] = fold(name);
    assert.equal(toggle.tagName, 'BUTTON', name);
    assert.ok(toggle.classList.contains('card-toggle'), name);
    assert.equal(toggle.getAttribute('aria-expanded'), 'false', `${name}: closed by default`);
    assert.equal(toggle.getAttribute('aria-controls'), `${name}-fold`, name);
    assert.ok(toggle.querySelector('.chev[aria-hidden="true"]'), `${name}: the 20 px chevron`);
    assert.equal(toggle.parentElement.tagName, 'H4', `${name}: the title is the button`);
    assert.equal(body.hidden, true, `${name}: fold hidden by default`);
  }
  // Opening Sessions and Usage keeps the range chip and does not persist fold state.
  c.click(fold('sessions')[0]);
  c.click(fold('usage')[0]);
  assert.equal(fold('sessions')[0].getAttribute('aria-expanded'), 'true');
  assert.equal(fold('sessions')[1].hidden, false);
  assert.equal(fold('usage')[1].hidden, false);
  assert.equal(doc.getElementById('sessions-count').textContent, '1-3 of 9');
  assert.deepEqual(c.saved, [], 'module card folds are not persisted');
  // Navigating to another module and back closes them again.
  c.select('email');
  assert.equal(fold('sessions')[1].hidden, true);
  assert.equal(fold('sessions')[0].getAttribute('aria-expanded'), 'false');
  assert.equal(fold('usage')[1].hidden, true);
  c.select('coding');
  assert.equal(fold('sessions')[1].hidden, true);
  assert.equal(fold('usage')[1].hidden, true);
  // Opening a card, visiting Settings, and returning also closes it again.
  c.click(fold('sessions')[0]);
  assert.equal(fold('sessions')[1].hidden, false);
  c.phone.showSettings();
  c.phone.showModulePage();
  assert.equal(fold('sessions')[1].hidden, true);
  // A reload starts closed even if legacy phone-closed / phone-open prefs exist.
  const later = listCards('email', { pref: 'labels,mail,bogus' });
  await settle();
  const ldoc = later.document;
  for (const name of names) {
    assert.equal(ldoc.getElementById(`${name}-fold`).hidden, true, `reload ${name}`);
    assert.equal(ldoc.getElementById(`${name}-toggle`).getAttribute('aria-expanded'), 'false', `reload ${name}`);
  }
});

test('phone Recent chats share swipe Undo, refresh after success and restore on failure', async () => {
  const chats = [{ id: 'a1', title: 'Weekend plan', engine: 'claude', model: 'sonnet', item: null, updatedAt: 1 },
    { id: 'a2', title: 'Trail questions', engine: 'local', model: 'fixture', item: null, updatedAt: 0 }];
  const deleted = [];
  let fail = false;
  const c = card({ extra: { ...codingDeps, modules: () => ({ offered: ['coding', 'ai'], selected: 'ai' }),
    aiChats: async () => chats.map(chat => ({ ...chat })),
    deleteAiChat: async id => { if (fail) throw new Error('not found'); deleted.push(id); chats.splice(chats.findIndex(chat => chat.id === id), 1); },
    openAiChat: async () => {} }, fakeApi: listApi });
  await settle();
  const doc = c.document;
  const rows = () => [...doc.querySelectorAll('#ai-recent-list .swipe-delete')];
  const titles = () => rows().map(row => row.querySelector('.row-l').textContent);
  assert.deepEqual(titles(), ['Weekend plan', 'Trail questions']);
  assert.equal(rows()[0].querySelector('.ai-delete'), null);
  swipe(c, rows()[0]);
  assert.deepEqual(titles(), ['Trail questions']);
  assert.deepEqual(deleted, []);
  c.click(doc.getElementById('swipe-undo-button'));
  assert.deepEqual(titles(), ['Weekend plan', 'Trail questions']);
  swipe(c, rows()[0]);
  undoTimer(c).fn();
  await settle();
  assert.deepEqual(deleted, ['a1']);
  assert.deepEqual(titles(), ['Trail questions']);
  assert.equal(doc.getElementById('ai-recent-status').textContent, 'Chat deleted.');
  fail = true;
  swipe(c, rows()[0]);
  undoTimer(c).fn();
  await settle();
  assert.deepEqual(titles(), ['Trail questions']);
  assert.notEqual(doc.getElementById('ai-recent-status').textContent, '');
});

test('phone list cards and AI delete: the words in all nine languages', () => {
  const keys = ['sessionsLabel', 'mailListTitle', 'chatListTitle', 'glassesPageNote', 'listRowGone', 'listEmpty', 'listUnread', 'aiChatDeleted',
    'aiDeleteQuestion', 'readerDeleteYes', 'readerDeleteNo', 'readerDelete', 'swipeHint', 'swipeDeleted', 'swipeUndo'];
  const en = i18n.dictionaryFor('en');
  for (const lang of i18n.LANGS) {
    const d = i18n.dictionaryFor(lang);
    for (const key of keys) assert.ok(d[key]?.trim(), `${lang}: ${key}`);
    // Translated (the titles may match English where the word is the same, as 'Chats' in German).
    if (lang !== 'en') for (const key of ['glassesPageNote', 'listRowGone', 'listEmpty', 'aiChatDeleted']) assert.notEqual(d[key], en[key], `${lang}: ${key}`);
  }
  // The cards take the language at once: a retranslated page shows the new words.
  i18n.setLang('de');
  try {
    const c = listCards('coding', { pages: { coding: { count: '', rows: [] } } });
    c.phone.retranslate();
    assert.equal(c.document.getElementById('sessions-list').textContent, 'Auf dieser Seite ist nichts.');
  } finally { i18n.setLang('en'); }
});

// Settings folds (Eugene, 2026-12-07: "our settings menu is far too large now we need to make each section collapsible").
const SETTINGS_CARDS = { 'set-appearance': 'appearance-card', 'set-display': 'reader-card', 'set-preview': 'glasses-preview-card',
  'set-hud': 'hud-card', 'set-keyboard': 'keyboard-card', 'set-localcloud': 'local-cloud-ai-card', 'set-ai': 'ai-card', 'set-calendar': 'calendar-card',
  'set-mailaccounts': 'mail-accounts-card', 'set-chatnets': 'chat-settings-card', 'set-reader': 'reader-settings-card',
  'set-markets': 'markets-settings-card', 'set-help': 'help-card' };
const SETTINGS_PARTS = ['part-library', 'part-news', 'part-offline', 'part-bookmark', 'part-share', 'part-ext', 'part-browser'];

function settingsCard(pref = '') {
  const saved = [];
  let stored = pref;
  const c = barCard({ selected: 'coding', extra: {
    phonePref: key => (key === 'phone-settings-open' ? stored : ''),
    setPhonePref: async (key, value) => { saved.push([key, value]); if (key === 'phone-settings-open') stored = value; },
  } });
  return { ...c, saved };
}

test('Settings: every card folds with the shared card-toggle pattern, starts closed, and closes again on return or reload', async () => {
  const c = settingsCard();
  await settle();
  const doc = c.document;
  const fold = name => [doc.getElementById(`${name}-toggle`), doc.getElementById(`${name}-fold`)];
  // Every <section class="card"> across the entire app uses the shared collapsible-card toggle.
  const allCards = [...doc.querySelectorAll('section.card')];
  assert.ok(allCards.length >= 25, `found ${allCards.length} cards`);
  for (const section of allCards) {
    const toggle = section.querySelector(':scope > h4.card-t > button.card-toggle, :scope > header.card-h > h4.card-t > button.card-toggle');
    assert.ok(toggle, `${section.id}: has shared card-toggle inside h4.card-t`);
    const controls = toggle.getAttribute('aria-controls');
    assert.ok(controls && doc.getElementById(controls), `${section.id}: valid aria-controls`);
    assert.equal(toggle.getAttribute('aria-expanded'), 'false', `${section.id}: starts closed`);
    assert.equal(doc.getElementById(controls).hidden, true, `${section.id}: fold starts hidden`);
    assert.ok(toggle.querySelector('.chev[aria-hidden="true"]'), `${section.id}: 20 px chevron`);
    const kids = [...section.children].map(node => node.id || node.tagName);
    assert.equal(kids.length, 2, `${section.id}: header + fold only (${kids.join(', ')})`);
    assert.equal(kids[1], controls, `${section.id}: all card content sits inside the fold`);
  }
  for (const [name, card] of Object.entries(SETTINGS_CARDS)) {
    const [toggle, body] = fold(name);
    assert.equal(toggle.tagName, 'BUTTON', name);
    assert.equal(toggle.className, 'card-toggle', name);
    assert.equal(toggle.parentElement.tagName, 'H4', name);
    assert.equal(toggle.closest('section').id, card, name);
    assert.equal(toggle.getAttribute('aria-controls'), `${name}-fold`);
    assert.ok(toggle.querySelector('.chev[aria-hidden="true"]'), name);
    assert.equal(toggle.getAttribute('aria-expanded'), 'false', `${name}: folded by default`);
    assert.equal(body.hidden, true, name);
    assert.equal(doc.getElementById(card).getAttribute('aria-labelledby') && doc.getElementById(doc.getElementById(card).getAttribute('aria-labelledby')).textContent, toggle.textContent, `${name}: the card is still named by its title`);
  }
  // Open Settings, open several cards + inner <details>, then navigate away and back: everything closes again.
  c.phone.showSettings();
  c.click(fold('set-appearance')[0]);
  c.click(fold('set-help')[0]);
  c.click(doc.getElementById('conn-toggle'));
  doc.querySelector('#set-help-fold details').open = true;
  assert.equal(fold('set-appearance')[0].getAttribute('aria-expanded'), 'true');
  assert.equal(fold('set-appearance')[1].hidden, false);
  assert.ok(fold('set-appearance')[1].querySelector('#theme-switch'), 'the theme choice is inside the fold');
  assert.equal(doc.getElementById('conn-body').hidden, false);
  assert.deepEqual(c.saved, [], 'phone-settings-open is no longer persisted');
  // Leave Settings via a bottom-bar module button and come back to Settings.
  c.click(doc.querySelector('#module-switch button[data-module="coding"]'));
  c.click(doc.getElementById('tab-settings'));
  assert.equal(fold('set-appearance')[1].hidden, true);
  assert.equal(fold('set-appearance')[0].getAttribute('aria-expanded'), 'false');
  assert.equal(fold('set-help')[1].hidden, true);
  assert.equal(doc.getElementById('conn-body').hidden, true);
  assert.equal(doc.querySelector('#set-help-fold details').open, false);
  // Leave Settings via Ctrl+6 path (showModulePage -> showSettings): also closes everything again.
  c.click(fold('set-appearance')[0]);
  assert.equal(fold('set-appearance')[1].hidden, false);
  c.phone.showModulePage();
  c.phone.showSettings();
  assert.equal(fold('set-appearance')[1].hidden, true);
  // A reload starts all cards closed even when legacy phone-settings-open data is present.
  const later = settingsCard('set-help,set-appearance,bogus,part-news');
  await settle();
  const ld = later.document;
  assert.equal(ld.getElementById('set-help-fold').hidden, true);
  assert.equal(ld.getElementById('set-help-toggle').getAttribute('aria-expanded'), 'false');
  assert.equal(ld.getElementById('part-news-fold').hidden, true);
  assert.equal(ld.getElementById('set-appearance-fold').hidden, true);
  // On your glasses preview stays open (not a collapsible card).
  assert.equal(ld.getElementById('glasses-strip').hidden, false);
});

test('Settings: HUD cold-open opens Settings at top with only Glasses preview expanded, and closes on navigation away and back', async () => {
  const c = settingsCard();
  await settle();
  const doc = c.document;
  const win = doc.defaultView;
  const scrolledTo = [];
  win.scrollTo = (x, y) => scrolledTo.push([x, y]);
  // Even if another card was open before, showSettingsWithPreview opens only Glasses preview at the top.
  c.phone.showSettingsWithPreview();
  assert.deepEqual(c.shown(), ['page-settings']);
  assert.equal(doc.getElementById('tab-settings').classList.contains('on'), true);
  assert.deepEqual(scrolledTo.at(-1), [0, 0]);
  assert.equal(doc.getElementById('set-preview-toggle').getAttribute('aria-expanded'), 'true');
  assert.equal(doc.getElementById('set-preview-fold').hidden, false);
  for (const section of doc.querySelectorAll('#page-settings > section.card')) {
    if (section.id === 'glasses-preview-card') continue;
    const toggle = section.querySelector('button.card-toggle');
    const fold = doc.getElementById(toggle.getAttribute('aria-controls'));
    assert.equal(toggle.getAttribute('aria-expanded'), 'false', `${section.id} stays closed`);
    assert.equal(fold.hidden, true, `${section.id} fold stays hidden`);
  }
  // Navigating away to a module page and returning to Settings closes Glasses preview too.
  c.click(doc.querySelector('#module-switch button[data-module="coding"]'));
  assert.deepEqual(c.shown(), ['page-home']);
  c.click(doc.getElementById('tab-settings'));
  assert.deepEqual(c.shown(), ['page-settings']);
  assert.equal(doc.getElementById('set-preview-toggle').getAttribute('aria-expanded'), 'false');
  assert.equal(doc.getElementById('set-preview-fold').hidden, true);
});

test('Settings: the connection card aligns title with other cards, puts dot on the right, and hides glasses status while collapsed', async () => {
  const c = settingsCard();
  await settle();
  const doc = c.document;
  const connCard = doc.getElementById('conn-card');
  const toggle = doc.getElementById('conn-toggle');
  const body = doc.getElementById('conn-body');
  const glassesStatus = doc.getElementById('glasses-device-status');
  assert.equal(toggle.parentElement.tagName, 'H4');
  assert.ok(toggle.parentElement.classList.contains('card-t'));
  assert.ok(toggle.classList.contains('card-toggle'));
  assert.equal(toggle.getAttribute('aria-controls'), 'conn-body');
  // Order inside header: title first (lines up left with other card titles), then dot, ms meta, chevron.
  assert.deepEqual([...toggle.children].map(child => child.id), ['conn-text', 'conn-dot', 'conn-meta', 'conn-chevron']);
  assert.ok(doc.getElementById('conn-text').classList.contains('card-tt'));
  // Glasses status line lives inside #conn-body so it only shows when expanded.
  assert.ok(body.contains(glassesStatus), 'glasses-device-status is inside #conn-body');
  assert.equal(connCard.children.length, 2, 'only heading and #conn-body');
  assert.equal(body.hidden, true, 'connected: folded');
  c.phone.connection({ state: 'unpaired' });
  assert.equal(body.hidden, false, 'not paired: open');
  assert.equal(toggle.getAttribute('aria-expanded'), 'true');
  assert.equal(doc.getElementById('conn-advanced').open, true);
  c.phone.connection({ state: 'offline' });
  assert.equal(body.hidden, false, 'not connected: open');
  c.phone.connection({ state: 'connected', ms: 5 });
  assert.equal(body.hidden, true);
  // Pairing is discoverable on first use. The bridge notice shares its Advanced section.
  const notice = doc.getElementById('bridge-update-notice');
  assert.equal(notice.closest('details').id, 'conn-advanced');
  assert.equal(doc.getElementById('conn-advanced').open, false);
  c.phone.setBridgeUpdate(true);
  assert.equal(notice.hidden, false);
  assert.equal(notice.closest('section').id, 'conn-card');
});

test('Settings > Reader: its parts fold, folded by default, and Fetch through the PC\'s Chrome is a part of its own that holds the site list', async () => {
  const c = settingsCard();
  await settle();
  const doc = c.document;
  const heads = [...doc.getElementById('reader-settings-card').querySelectorAll('h5.send-part')];
  assert.deepEqual(heads.map(h => h.querySelector('button').id), SETTINGS_PARTS.map(name => `${name}-toggle`));
  assert.deepEqual(heads.map(h => h.querySelector('.card-tt').textContent),
    ['Library folders', 'News feeds', 'Offline reading', 'Bookmark in Chrome', 'Share from other apps (Android)', 'Desktop Chrome extension', "Fetch through the PC's Chrome"]);
  for (const name of SETTINGS_PARTS) {
    const toggle = doc.getElementById(`${name}-toggle`);
    assert.equal(toggle.className, 'card-toggle part-toggle', name);
    assert.equal(toggle.getAttribute('aria-controls'), `${name}-fold`);
    assert.equal(toggle.getAttribute('aria-expanded'), 'false', name);
    assert.equal(doc.getElementById(`${name}-fold`).hidden, true, name);
  }
  // The site list: its own part, outside the extension part, ids kept.
  const browserFold = doc.getElementById('part-browser-fold');
  for (const id of ['send-browser-sites', 'send-browser-help', 'send-browser-save', 'send-browser-status']) {
    assert.ok(browserFold.contains(doc.getElementById(id)), id);
  }
  assert.ok(!doc.getElementById('send-ext').contains(doc.getElementById('send-browser-sites')), 'not in the extension part');
  assert.equal(doc.getElementById('send-browser').parentElement.id, 'send-pages');
  c.click(doc.getElementById('part-ext-toggle'));
  assert.equal(doc.getElementById('part-ext-fold').hidden, false);
  assert.equal(doc.getElementById('part-browser-fold').hidden, true, 'the parts fold on their own');
  assert.deepEqual(c.saved, [], 'Reader part folds are not persisted');
});

test('Settings: revealSetting opens every fold that holds an element, shows Settings, then scrolls to it', async () => {
  const c = settingsCard();
  await settle();
  const doc = c.document;
  const target = doc.getElementById('send-browser-sites');
  const scrolled = [];
  target.scrollIntoView = options => scrolled.push(options);
  assert.deepEqual(c.shown(), ['page-home']);
  assert.equal(c.phone.revealSetting('send-browser-sites'), true);
  assert.deepEqual(c.shown(), ['page-settings']);
  for (const name of ['set-reader', 'part-browser']) {
    assert.equal(doc.getElementById(`${name}-fold`).hidden, false, name);
    assert.equal(doc.getElementById(`${name}-toggle`).getAttribute('aria-expanded'), 'true', name);
  }
  assert.equal(doc.getElementById('send-pages').open, true, 'the Send to HUD Desk disclosure is open');
  assert.equal(doc.getElementById('part-ext-fold').hidden, true, 'the other parts stay folded');
  assert.equal(doc.getElementById('set-help-fold').hidden, true);
  assert.equal(scrolled.length, 1, 'scrolled once, after the folds opened');
  assert.deepEqual(c.saved, [], 'revealSetting does not persist phone-settings-open');
  assert.equal(c.phone.revealSetting('no-such-element'), false);
  assert.equal(c.phone.revealSetting('markets-provider-label'), true);
  assert.equal(doc.getElementById('set-markets-fold').hidden, false, 'Settings > Markets opens');
  assert.equal(doc.getElementById('set-markets-toggle').getAttribute('aria-expanded'), 'true');
  assert.ok(doc.getElementById('set-markets-fold').contains(doc.getElementById('markets-provider-label')));
  // Leaving Settings and returning closes the revealed folds again.
  c.phone.showModulePage();
  c.phone.showSettings();
  assert.equal(doc.getElementById('set-reader-fold').hidden, true);
  assert.equal(doc.getElementById('part-browser-fold').hidden, true);
  assert.equal(doc.getElementById('set-markets-fold').hidden, true);
  assert.equal(doc.getElementById('send-pages').open, false);
});

// Fold / AI drop-down scroll lock (Eugene, 2026-12-08: expanding providers shifted the page).
test('keepInPlace: a lower row keeps its screen offset while an upper body closes; a replaced row is found again', () => {
  const { document } = parseHTML('<html><body></body></html>');
  const { keepInPlace } = phoneModule(document, []);
  const win = document.defaultView;
  let scrollY = 400;
  const deltas = [];
  Object.defineProperty(win, 'scrollY', { get: () => scrollY, configurable: true });
  win.scrollBy = (_x, y) => { scrollY += y; deltas.push(y); };
  // Document Y of the lower row; top on screen = docY - scrollY.
  let lowerDocY = 700;
  const lower = { getBoundingClientRect: () => ({ top: lowerDocY - scrollY }) };
  // Closing an upper body shortens the page by 200 px above the lower row.
  keepInPlace(lower, () => { lowerDocY -= 200; });
  assert.deepEqual(deltas, [-200], 'scrolls up by the height that disappeared above');
  assert.equal(lower.getBoundingClientRect().top, 300, 'same place on screen as before (700-400)');
  assert.equal(scrollY, 200);
  // A re-render that replaces the node: `again` supplies the new one; no scroll when it did not move.
  deltas.length = 0;
  scrollY = 150;
  let current = { getBoundingClientRect: () => ({ top: 220 }) };
  const next = { getBoundingClientRect: () => ({ top: 220 }) };
  keepInPlace(current, () => { current = next; }, () => current);
  assert.deepEqual(deltas, [], 'no correction when the replacement sits at the same top');
  // Replacement jumped up 80 px: correct.
  const jumped = { getBoundingClientRect: () => ({ top: 140 }) };
  keepInPlace(current, () => { current = jumped; }, () => current);
  assert.deepEqual(deltas, [-80]);
  assert.equal(scrollY, 70);
  // A style switch can remove the old picker outright. Its detached box is not a scroll target.
  deltas.length = 0;
  let attached = true;
  const removed = { getBoundingClientRect: () => ({ top: attached ? 140 : 0 }) };
  keepInPlace(removed, () => { attached = false; }, () => null);
  assert.deepEqual(deltas, []);
  assert.equal(scrollY, 70);
});

test('Settings fold: a tap corrects scroll when the tapped row would move', async () => {
  const c = settingsCard();
  await settle();
  const win = c.document.defaultView;
  let scrollY = 250;
  const deltas = [];
  Object.defineProperty(win, 'scrollY', { get: () => scrollY, configurable: true });
  win.scrollBy = (_x, y) => { scrollY += y; deltas.push(y); };
  const toggle = c.document.getElementById('set-help-toggle');
  let calls = 0;
  // First measure (before): 280. After the fold change the row sits 100 px higher (as when an upper fold closed).
  toggle.getBoundingClientRect = () => {
    calls += 1;
    const top = calls === 1 ? 280 : 180;
    return { top, bottom: top + 44, left: 0, right: 360, width: 360, height: 44 };
  };
  c.click(toggle);
  assert.equal(toggle.getAttribute('aria-expanded'), 'true');
  assert.deepEqual(deltas, [-100]);
  assert.equal(scrollY, 150);
  // A second tap with a stable top does not scroll.
  deltas.length = 0;
  calls = 0;
  toggle.getBoundingClientRect = () => ({ top: 180, bottom: 224, left: 0, right: 360, width: 360, height: 44 });
  c.click(toggle);
  assert.equal(toggle.getAttribute('aria-expanded'), 'false');
  assert.deepEqual(deltas, []);
});

test('AI Chat engine: opening a lower provider keeps its offset across the re-render that rebuilds the list', async () => {
  const engines = [
    { id: 'local', model: 'fixture:32k', models: ['fixture:32k'], available: true },
    { id: 'claude', model: 'sonnet', models: ['sonnet'], available: true },
    { id: 'codex', model: 'gpt', models: ['gpt'], available: true },
  ];
  const fakeApi = { ai: { settings: async () => ({ engines, keySources: { openrouter: null, gemini: null, local: null } }) } };
  const c = card({ extra: { aiSupported: () => true, updateAiEngines: () => {}, phonePref: () => '', setPhonePref: async () => {} }, fakeApi });
  c.click(c.document.getElementById('tab-settings'));
  await settle();
  const win = c.document.defaultView;
  let scrollY = 320;
  const deltas = [];
  Object.defineProperty(win, 'scrollY', { get: () => scrollY, configurable: true });
  win.scrollBy = (_x, y) => { scrollY += y; deltas.push(y); };
  const head = () => c.document.querySelector('.ai-provider[data-engine="codex"] .prov-h');
  // Open Ollama first so a body sits above Codex; opening Codex rebuilds the list and the stub jumps the new head.
  c.click(c.document.querySelector('.ai-provider[data-engine="local"] .prov-h'));
  deltas.length = 0;
  let measure = 0;
  const stub = node => {
    node.getBoundingClientRect = () => {
      measure += 1;
      const top = measure === 1 ? 360 : 240;
      return { top, bottom: top + 44, left: 0, right: 360, width: 360, height: 44 };
    };
  };
  stub(head());
  // After renderAiSettings the old node is gone; stub the replacement on the next tick of the click's keepInPlace `again`.
  const realQuery = c.document.querySelector.bind(c.document);
  c.document.querySelector = (sel) => {
    const node = realQuery(sel);
    if (node && sel.includes('codex') && sel.includes('prov-h')) stub(node);
    return node;
  };
  c.click(head());
  assert.equal(head().getAttribute('aria-expanded'), 'true');
  assert.deepEqual(deltas, [-120], 'scrolls to cancel the jump from the rebuilt list');
  assert.equal(scrollY, 200);
  assert.match(INDEX, /\.prov-b, \[id\$="-fold"\] \{ overflow-anchor: none; \}/);
  assert.match(INDEX, /\.prov-h \{[^}]*overflow-anchor: auto;/s);
  assert.match(INDEX, /\.card-toggle \{[^}]*overflow-anchor: auto;/s);
});

test('changing HUD style keeps the redrawn picker focused at the same viewport position', () => {
  const { document } = parseHTML('<html><body><div id="hud-style"></div></body></html>');
  const { keepInPlace } = phoneModule(document, []);
  const { createPhoneHud } = appLoader()('hud-home/phone-hud');
  let style = 'vector-ledger';
  let scroll = 0;
  let focused;
  Object.defineProperty(document, 'activeElement', { get: () => focused });
  const make = document.createElement.bind(document);
  document.createElement = tag => {
    const element = make(tag);
    if (tag === 'select') {
      const layoutTop = style === 'vector-ledger' ? 200 : 240;
      element.getBoundingClientRect = () => ({ top: layoutTop - scroll });
      element.focus = options => {
        assert.equal(options.preventScroll, true);
        focused = element;
      };
    }
    return element;
  };
  const view = document.defaultView;
  const scrollBy = view.scrollBy;
  view.scrollBy = (_x, y) => { scroll += y; };
  try {
    const card = createPhoneHud(document, {
      keepInPlace, style: () => style, overrides: () => ({}),
      styles: () => [{ id: 'vector-ledger', name: 'Vector Ledger' }, { id: 'prism-chassis', name: 'Prism Chassis', perspective: true }],
      setStyle: id => { style = id; card.render(); },
    });
    card.render();
    const original = document.querySelector('select');
    focused = original;
    const before = original.getBoundingClientRect().top;
    Object.defineProperty(original, 'value', { value: 'prism-chassis' });
    original.dispatchEvent(new view.Event('change'));
    assert.ok(document.querySelector('select[aria-label="Text perspective"]'), 'perspective is now available');
    assert.ok(focused === document.querySelector('select'), 'the replacement style picker owns focus');
    assert.equal(focused.getBoundingClientRect().top, before);
  } finally {
    view.scrollBy = scrollBy;
  }
});

// ---- The Documents card follows the glasses' Reader list (phone-mirror-reader, 2026-12-07) ----
// main.ts publishes what the glasses list shows (tab, place, rows, the tab row's counts); the card draws it. Synthetic rows.
const mirror = (extra = {}) => ({ tab: 'saved', place: '', phoneOnly: false, tabs: [], rows: [], count: '', ...extra });
const feedRows = picks => [
  { marker: '', title: 'Bloomberg · 2 of 5 used', right: '' },
  { marker: '/', title: 'Rates hold steady', right: '[1h|P]', pick: () => picks.push('rates') },
  { marker: '-', title: 'Oil slips', right: '[3h]', pick: () => picks.push('oil') },
  { marker: 'o', title: 'Not fetched yet', right: '[4h]', pick: () => picks.push('late') },
];

test('Reader Feed and Metered arrows share the Settings order, including moves made on the other surface', async () => {
  for (const tab of ['news', 'metered']) {
    let feeds = ['North Wire', 'Field Gazette'].map((name, index) => ({ id: String(index), name, url: `https://example.test/${index}`,
      access: tab === 'metered' ? 'metered' : 'free' }));
    let canMoveFeeds = false;
    const answer = () => ({ feeds, preload: 10, presets: [], canMoveFeeds });
    const writes = [];
    let c;
    const publish = overview => c.phone.setReaderMirror(mirror({ tab, rows: overview.feeds.map(({ id, name }, index) => ({
      title: name, marker: '', right: '', pick() {},
      ...(overview.canMoveFeeds && { paper: { id, name, first: index === 0, last: index === overview.feeds.length - 1 } }),
    })) }));
    c = card({ fakeApi: { reader: {
      news: async () => answer(),
      changeNews: async body => {
        writes.push(JSON.parse(JSON.stringify(body)));
        feeds = [...feeds].reverse();
        return answer();
      },
    } }, extra: { newsOffered: () => true, newsChanged: publish } });
    const get = id => c.document.getElementById(id);
    const readerPapers = () => c.rows().map(row => row.querySelector('.doc-title').textContent);
    const settingsPapers = () => [...get('news-list').querySelectorAll('strong')].map(node => node.textContent);
    publish(answer());
    assert.equal(c.row('North Wire').querySelector('.mkt-actions'), null, 'old bridge hides Reader arrows');
    c.click(get('tab-settings'));
    await settle();
    assert.equal(get('news-list').querySelector('.mkt-actions'), null, 'old bridge hides Settings arrows');
    c.click(c.document.querySelector('#module-switch [data-module="reader"]'));
    canMoveFeeds = true;
    publish(answer());
    assert.equal(c.button(c.row('North Wire'), 'Move North Wire up').disabled, true);
    assert.equal(c.button(c.row('Field Gazette'), 'Move Field Gazette down').disabled, true);
    c.click(c.button(c.row('North Wire'), 'Move North Wire down'));
    await settle();
    assert.deepEqual(readerPapers(), ['Field Gazette', 'North Wire']);
    c.click(get('tab-settings'));
    await settle();
    assert.deepEqual(settingsPapers(), readerPapers());
    c.click(c.button(get('news-list'), 'Move North Wire up'));
    await settle();
    assert.deepEqual(settingsPapers(), ['North Wire', 'Field Gazette']);
    assert.deepEqual(readerPapers(), settingsPapers());
    assert.deepEqual(writes, [{ move: { id: '0', direction: 'down' } }, { move: { id: '0', direction: 'up' } }]);
  }
});

test('Feed swipe dismisses a headline without a document and supports Undo', async () => {
  const c = card();
  const actions = [];
  const rows = feedRows(actions);
  const id = 'news:fixture:headline';
  rows[3].headline = { id, dismiss: async () => { actions.push(id); publish(rows.slice(0, 3)); } };
  const publish = visible => c.phone.setReaderMirror(mirror({ tab: 'news', rows: visible }));
  await settle();
  publish(rows);
  const remove = () => swipe(c, c.row('Not fetched yet').parentElement);
  remove();
  assert.equal(c.row('Not fetched yet'), undefined);
  assert.equal(c.phone.swipeDeleteHides('reader', id), true);
  assert.equal(undoBar(c).hidden, false);
  c.click(c.document.getElementById('swipe-undo-button'));
  assert.ok(c.row('Not fetched yet'));
  assert.deepEqual(actions, []);
  remove();
  undoTimer(c).fn();
  await settle();
  assert.deepEqual(actions, [id]);
  assert.deepEqual(c.calls.delete, []);
  assert.equal(c.row('Not fetched yet'), undefined);
  assert.ok(c.row('Oil slips'));
});

test('each phone Feed refetch action targets its headline and disables while fetching', async () => {
  const c = card();
  const calls = [];
  const rows = feedRows(calls);
  rows[1].headline = { id: 'news:fixture:rates', dismiss: async () => {}, refetch: async () => { calls.push('rates-refetch'); } };
  rows[2].headline = { id: 'news:fixture:oil', dismiss: async () => {}, refetch: async () => { calls.push('oil-refetch'); } };
  rows[2].busy = true;
  await settle();
  c.phone.setReaderMirror(mirror({ tab: 'news', rows }));
  const refetch = title => [...c.row(title).querySelectorAll('button')].find(button => button.textContent === 'Fetch again');
  assert.equal(refetch('Oil slips').disabled, true);
  assert.ok(c.row('Oil slips').querySelector('.doc-work'));
  c.click(refetch('Rates hold steady'));
  await settle();
  assert.deepEqual(calls, ['rates-refetch']);
  assert.equal(refetch('Rates hold steady').disabled, false);
});

test('the phone Feed places the count and access label inline before both move controls', () => {
  const c = card();
  const title = 'Harbour Wire';
  const pick = () => {};
  c.phone.setReaderMirror(mirror({ tab: 'news', rows: [
    { marker: '', title, titleSuffix: ' {3}', right: '[Subscribed]', paperLabels: ['[Subscribed]', '[Sub]'],
      paper: { id: 'wire', name: title, first: true, last: false }, pick },
    { marker: '', title: 'Weekly Ledger', right: '[Free]', paperLabels: ['[Free]', '[Free]'], pick },
  ] }));
  const [wire, ledger] = c.rows();
  const line = wire.querySelector('.doc-title-with-suffix');
  assert.deepEqual([...line.children].map(span => span.textContent), ['Harbour Wire', ' {3}', '[Subscribed]']);
  assert.equal(line.lastElementChild.dataset.short, '[Sub]');
  assert.equal(wire.querySelector('.doc-mirror-meta'), null);
  assert.equal(line.closest('button').parentElement.lastElementChild.className, 'mkt-actions');
  assert.equal(wire.querySelectorAll('.mkt-actions button').length, 2);
  assert.equal(ledger.querySelector('.doc-title-suffix'), null);
  assert.equal(ledger.querySelector('.doc-paper-access').textContent, '[Free]');
});

test('Reader Sort / Filter sheet opens for a Feed mirror and applies only changed choices', async () => {
  const c = card();
  const saves = [];
  const button = c.document.getElementById('docs-news-view');
  assert.equal(button.hidden, true);
  c.phone.setReaderMirror(mirror({ tab: 'news', newsControls: { fields: ['feedSort', 'feedFilter'],
    preferences: { feedSort: 'order', feedFilter: 'all', headlineSort: 'source', headlineFilter: 'all' },
    apply: async changes => saves.push(JSON.parse(JSON.stringify(changes))) } }));
  assert.equal(button.hidden, false);
  c.click(button);
  const sheet = c.document.querySelector('.news-view-sheet');
  const [sort, filter] = sheet.querySelectorAll('select');
  assert.equal(sort.value, 'order');
  assert.equal(filter.value, 'all');
  assert.deepEqual([...filter.options].map(option => option.value), ['all', 'unread', 'ready', 'subscription', 'metered', 'free']);
  sort.value = 'unread';
  c.click([...sheet.querySelectorAll('button')].find(button => button.textContent === 'Done'));
  await settle();
  assert.deepEqual(saves, [{ feedSort: 'unread' }]);
  assert.equal(c.document.querySelector('.news-view-sheet'), null);
});

test('mirror: the card is titled by the tab and place and lists the glasses rows in order, with their markers and |P', async () => {
  const c = card();
  await settle();
  const picks = [];
  c.phone.setReaderMirror(mirror({ tab: 'news', place: 'Bloomberg', count: '1-3 of 3', rows: feedRows(picks) }));
  assert.equal(c.document.getElementById('docs-title').textContent, 'Feed · Bloomberg');
  assert.equal(c.document.getElementById('docs-range').textContent, '1-3 of 3');
  const titles = [...c.document.querySelectorAll('#docs-list .doc')].map(r => r.textContent);
  assert.equal(titles.length, 4);
  assert.match(titles[0], /^Bloomberg · 2 of 5 used/);
  assert.match(titles[1], /Rates hold steady/);
  assert.match(titles[1], /\/ \[1h\|P\]/);
  assert.match(titles[2], /- \[3h\]/);
  assert.match(titles[3], /o \[4h\]/);
  // Unread ('/') is bold, as on the glasses; the heading row has no button.
  assert.ok(c.row('Rates hold steady').querySelector('.doc-title').classList.contains('unread'));
  assert.ok(!c.row('Oil slips').querySelector('.doc-title').classList.contains('unread'));
  assert.equal(c.document.querySelectorAll('#docs-list .doc-title').length, 3);
  // The old Documents list of the Clipped tab is not drawn: 'Trail handbook' is not on the glasses.
  assert.equal(c.row('Trail handbook'), undefined);
});

test('mirror: a tap on a headline row does what a click does on the glasses; a document row opens it on the glasses', async () => {
  const c = card();
  await settle();
  const picks = [];
  c.phone.setReaderMirror(mirror({ tab: 'news', place: 'Bloomberg', rows: feedRows(picks) }));
  c.click(c.row('Oil slips').querySelector('.doc-title'));
  assert.deepEqual(picks, ['oil']);
  // A Clipped row with its document keeps the card's own actions and opens through openOnGlasses.
  const item = doc({ id: 'doc-clip', title: 'Clipped page', kind: 'article', source: 'link', engine: 'readability', opened: false });
  c.phone.setReaderMirror(mirror({ rows: [{ marker: '/', title: 'Clipped page', right: '[Web|20:04|P]', item, pick: () => picks.push('wrong') }] }));
  assert.equal(c.document.getElementById('docs-title').textContent, 'Clipped');
  assert.match(c.row('Clipped page').textContent, /\[Web\|20:04\|P\]/);
  assert.ok(c.row('Clipped page').querySelector('.doc-title').classList.contains('unread'));
  c.click(c.row('Clipped page').querySelector('.doc-title'));
  await settle();
  assert.deepEqual(c.calls.open, ['doc-clip']);
  assert.deepEqual(picks, ['oil']);
  // Its share button and Keep on phone stay (the document's own actions).
  assert.ok(c.row('Clipped page').querySelector('.doc-share'));
});

test('mirror: library folders and files; the title names the folder; a folder tap runs the glasses click', async () => {
  const c = card();
  await settle();
  const picks = [];
  c.phone.setReaderMirror(mirror({ tab: 'pc', place: 'Books/Field', count: '1-2 of 2', rows: [
    { marker: '*', title: 'Sort: Name', right: '', pick: () => picks.push('sort') },
    { marker: '', title: 'Maps', right: '[folder]', pick: () => picks.push('maps') },
    { marker: '', title: 'Guide.pdf', right: '[PDF|2 MB]', pick: () => picks.push('guide') },
  ] }));
  assert.equal(c.document.getElementById('docs-title').textContent, 'PC Library · Books/Field');
  c.click(c.row('Maps').querySelector('.doc-title'));
  c.click(c.row('Guide.pdf').querySelector('.doc-title'));
  assert.deepEqual(picks, ['maps', 'guide']);
});

test('mirror: the tab control has the glasses tabs and counts; a tap moves the glasses; hidden with one tab', async () => {
  const selected = [];
  const c = card({ extra: { readerSelectTab: async tab => { selected.push(tab); } } });
  await settle();
  const entries = [{ tab: 'news', count: 5, phoneOnly: true }, { tab: 'metered', count: null, allowance: '3/10', phoneOnly: false },
    { tab: 'saved', count: 2, phoneOnly: false }, { tab: 'pc', count: null, phoneOnly: false }];
  c.phone.setReaderMirror(mirror({ tabs: entries }));
  const tabs = c.document.getElementById('docs-tabs');
  assert.equal(tabs.hidden, false);
  const labels = [...tabs.querySelectorAll('button')].map(b => b.textContent);
  assert.deepEqual(labels, ['Feed 5 |P', 'Metered 3/10', 'Clipped 2', 'PC Library']);
  assert.deepEqual([...tabs.querySelectorAll('button')].map(b => b.getAttribute('aria-selected')), ['false', 'false', 'true', 'false']);
  c.click(tabs.querySelectorAll('button')[1]);
  await settle();
  assert.deepEqual(selected, ['metered']);
  c.phone.setReaderMirror(mirror({ tab: 'metered', tabs: entries }));
  assert.deepEqual([...tabs.querySelectorAll('button')].map(b => b.getAttribute('aria-selected')), ['false', 'true', 'false', 'false']);
  // The tab already shown does nothing.
  c.click(tabs.querySelectorAll('button')[1]);
  await settle();
  assert.deepEqual(selected, ['metered']);
  // No tab row on the glasses (only Clipped): no control here.
  c.phone.setReaderMirror(mirror({ tabs: [] }));
  assert.equal(tabs.hidden, true);
});

test('mirror: Only on phone shows Location: Phone under the title; an empty list says so', async () => {
  const c = card();
  await settle();
  c.phone.setReaderMirror(mirror({ tab: 'news', phoneOnly: true, rows: [] }));
  assert.equal(c.document.getElementById('docs-title').textContent, 'Feed');
  assert.equal(c.document.getElementById('docs-range').textContent, 'Location: Phone');
  assert.equal(c.document.getElementById('docs-range').hidden, false);
  assert.equal(c.document.querySelector('#docs-list .muted').textContent, 'No documents yet');
});

test('mirror: the last Reader state stays when the card is drawn again (glasses in another module); offline copies draw the same', async () => {
  const c = card();
  await settle();
  const phoneCopies = [
    { marker: '', title: 'Offline article', right: '[Web|20:04]', item: doc({ id: 'doc-off', title: 'Offline article', kind: 'article', source: 'link', engine: 'readability' }) },
  ];
  c.phone.setReaderMirror(mirror({ rows: phoneCopies }));
  c.phone.render();
  await settle();
  assert.ok(c.row('Offline article'));
  assert.equal(c.row('Trail handbook'), undefined);
  assert.equal(c.document.getElementById('docs-title').textContent, 'Clipped');
});

test('mirror: main.ts publishes from every Reader list the glasses can show', () => {
  const main = readFileSync(new URL('../app/src/main.ts', import.meta.url), 'utf8');
  // showModuleList publishes a list that carries a mirror spec; each Reader content list carries one.
  assert.match(main, /if \(module === 'reader' && screen\.mirror\)/);
  const reader = main.split("showModuleList('reader'").slice(1).map(part => part.slice(0, 700));
  // The 'Reader unavailable' error list publishes nothing: the card keeps the last list.
  const content = reader.filter(part => /columns/.test(part) && !/readerUnavailable/.test(part.slice(0, 200)));
  assert.ok(content.length >= 8, `reader lists with columns: ${content.length}`);
  assert.equal(content.filter(part => !/mirror:/.test(part)).length, 0);
  // The glasses' own list screens (paper headlines, library folders, Recently opened, offline feeds) publish too.
  assert.ok((main.match(/publishReaderMirror\((?:'|state\.tab)/g) ?? []).length >= 5);
  assert.match(main, /readerSelectTab: tab => selectReaderTabFromPhone\(tab\)/);
});

test('mirror helpers: mirrorRows skips the tab row, marks only the clickable rows, and maps the click to the column index', () => {
  const { mirrorRows, mirrorTitle, mirrorTabs } = load('reader-mirror.ts', {});
  const clicks = [];
  const item = { id: 'a' };
  const columns = [{ marker: '', title: '[Clipped 2]  Feed', right: '' }, { marker: '', title: 'Budget', right: '' },
    { marker: '/', title: 'One', right: '[1h]' }, { marker: '-', title: 'Two', right: '[2h|P]' }, { marker: '', title: 'Nothing more', right: '' }];
  const rows = mirrorRows(columns, { skip: 1, firstItem: 2, itemCount: 2, items: [item, undefined], pick: i => clicks.push(i) });
  assert.deepEqual([...rows.map(r => r.title)], ['Budget', 'One', 'Two', 'Nothing more']);
  assert.deepEqual([...rows.map(r => typeof r.pick)], ['undefined', 'function', 'function', 'undefined']);
  assert.equal(rows[1].item, item);
  assert.equal(rows[2].item, undefined);
  rows[2].pick();
  assert.deepEqual(clicks, [3]);
  assert.equal(mirrorTitle('Feed', 'Bloomberg', true), 'Feed · Bloomberg |P');
  assert.equal(mirrorTitle('Clipped', '', false), 'Clipped');
  assert.deepEqual(JSON.parse(JSON.stringify(mirrorTabs(['saved', 'pc'], { saved: 3 }, { pc: true }))), [{ tab: 'saved', count: 3, phoneOnly: false }, { tab: 'pc', count: null, phoneOnly: true }]);
});

test('Reader busy: the phone mirror carries busy to the card (mirrorRows)', () => {
  const { mirrorRows } = load('reader-mirror.ts', {});
  const rows = mirrorRows([{ marker: '', title: 'A', right: '[PDF]', busy: true }, { marker: '/', title: 'B', right: '' }], { skip: 0, firstItem: 0, itemCount: 2, pick() {} });
  assert.deepEqual([rows[0].busy, rows[1].busy], [true, undefined]);
});

// ---- Airplane mode (2026-12-11, worker reader-airplane; Eugene: "I tested airplane mode and the reader module
// disappeared") ----
// Offline the bar kept only Markets (beta 1.0.244), so the phone had no Reader page while the glasses read the phone's
// copy. Now the bar keeps the Reader button whenever the glasses offer it on the phone's copy, the Reader page shows
// the glasses' offline list (the mirror), the add card is hidden and nothing is read from the bridge.
test('airplane mode: the phone bar keeps the Reader, its page shows the glasses\' offline list, nothing is read from the bridge', async () => {
  const doc = { id: 'doc-offline', title: 'Harbour field notes', kind: 'pdf', source: 'upload', engine: 'text', addedAt: Date.now(), status: 'ready',
    opened: false, position: 0, length: 40 };
  let selected = 'coding';
  const c = card({ fakeApi: listApi, extra: { ...codingDeps, modules: () => ({ offered: ['coding', 'reader', 'markets'], selected }), copyAvailable: () => true, marketsOffered: () => true } });
  const listsBefore = c.calls.list;
  c.phone.connection({ state: 'offline', error: 'offline' });
  c.phone.render();
  await settle();
  const bar = () => [...c.document.querySelectorAll('#module-switch > button.mod')].map(button => button.title);
  assert.deepEqual(bar(), ['Reader', 'Markets', 'Settings'], 'Coding needs the PC; the Reader and Markets work without it');
  selected = 'reader';
  c.phone.render();
  c.phone.setReaderMirror(mirror({ rows: [{ marker: '/', title: doc.title, right: '[PDF|On phone]', item: doc }] }));
  await settle();
  assert.equal(c.document.getElementById('docs-card').hidden, false, 'the Reader page shows');
  assert.equal(c.document.getElementById('docs-add-card').hidden, true, 'adding needs the PC');
  assert.ok(c.row('Harbour field notes'), 'the glasses\' offline row is on the phone');
  assert.match(c.row('Harbour field notes').textContent, /On phone/);
  c.click(c.row('Harbour field notes').querySelector('.doc-title'));
  await settle();
  assert.deepEqual(c.calls.open, ['doc-offline'], 'a tap opens the copy on the glasses');
  assert.equal(c.calls.list, listsBefore, 'no bridge read while offline');
  // No phone copy possible (Demo): the Reader is not offered offline.
  const demo = card({ fakeApi: listApi, extra: { ...codingDeps, modules: () => ({ offered: ['coding', 'reader'], selected: 'coding' }), copyAvailable: () => false } });
  demo.phone.connection({ state: 'offline', error: 'offline' });
  demo.phone.render();
  await settle();
  assert.deepEqual([...demo.document.querySelectorAll('#module-switch > button.mod')].map(button => button.title), ['Settings']);
});

test('phone AI page New chats use row and Settings Use for new chats share one default, with fallback notice', async () => {
  let defaultEngine = null;
  let claudeAvailable = true;
  let phonePreset = { model: 'google/gemini-3.1-flash-lite', effort: null, transcriber: '' };
  const settingsSaves = [];
  const engines = [
    { id: 'local', model: 'qwen3:8b', models: ['qwen3:8b'], available: true },
    { id: 'claude', model: 'sonnet', models: ['sonnet', 'opus'], efforts: { opus: ['low', 'high'] }, available: true },
    { id: 'openrouter-phone', model: phonePreset.model, models: ['google/gemini-3.1-flash-lite', 'deepseek/v4-flash'], available: true, web: true, webEnabled: false },
  ];
  const fakeApi = {
    ...listApi,
    ai: {
      ...listApi.ai,
      setSettings: async patch => {
        settingsSaves.push(patch);
        for (const [id, model] of Object.entries(patch.models ?? {})) engines.find(e => e.id === id).model = model;
        for (const [id, effort] of Object.entries(patch.efforts ?? {})) engines.find(e => e.id === id).effort = effort;
        return { engines: engines.map(e => ({ ...e, available: e.id === 'claude' ? claudeAvailable : e.available })), keySources: {} };
      },
    },
  };
  const c = card({
    fakeApi,
    extra: {
      ...codingDeps,
      modules: () => ({ offered: ['coding', 'ai'], selected: 'ai' }),
      aiSupported: () => true,
      phoneAiSettings: () => true,
      phoneAiAvailable: () => true,
      phoneAiCanOpen: () => true,
      phoneAiTranscriber: () => phonePreset.transcriber,
      phoneAiCatalog: async () => undefined,
      setPhoneAiPreset: async (model, effort, transcriber) => {
        phonePreset = { model, effort, transcriber: transcriber ?? phonePreset.transcriber };
        engines[2].model = model;
        engines[2].effort = effort ?? undefined;
      },
      aiDefaultEngine: () => defaultEngine,
      setAiDefaultEngine: async id => { defaultEngine = id; },
      aiSettings: async existing => existing ?? {
        engines: engines.map(e => ({ ...e, available: e.id === 'claude' ? claudeAvailable : e.available })),
        keySources: {},
      },
      aiChats: async () => [],
    },
  });
  await settle();
  const row = c.document.getElementById('ai-default-row');
  const val = c.document.getElementById('ai-default-value');
  const fb = c.document.getElementById('ai-default-fallback');
  assert.equal(row.hidden, false);
  assert.equal(val.textContent, 'Ollama · qwen3:8b');
  assert.equal(fb.hidden, true);

  // Tap New chats use -> pick Claude, opus, High -> saves both default engine and bridge settings.
  c.click(row);
  await settle();
  const sheet = c.document.querySelector('dialog.ai-default-sheet');
  assert.ok(sheet, 'New chats use dialog opened');
  const [engSel, modelSel, , , effortSel] = sheet.querySelectorAll('select');
  engSel.value = 'claude';
  engSel.dispatchEvent(new c.document.defaultView.Event('change'));
  modelSel.value = 'opus';
  modelSel.dispatchEvent(new c.document.defaultView.Event('change'));
  effortSel.value = 'high';
  effortSel.dispatchEvent(new c.document.defaultView.Event('change'));
  c.click(c.button(sheet, 'Done'));
  await settle();
  assert.equal(defaultEngine, 'claude');
  assert.deepEqual(JSON.parse(JSON.stringify(settingsSaves)), [{ models: { claude: 'opus' }, efforts: { claude: 'high' } }]);
  assert.equal(val.textContent, 'Claude · opus · High');

  // Settings reflects Claude as Default (Used for new chats) and offers Use for new chats on Ollama.
  const claudeCard = c.document.querySelector('.ai-provider[data-engine="claude"]');
  const localCard = c.document.querySelector('.ai-provider[data-engine="local"]');
  assert.equal(claudeCard.querySelector('.ai-default-tag').textContent, 'Default');
  assert.equal(claudeCard.querySelector('.ai-default-mark').textContent, 'Used for new chats');
  assert.ok(localCard.querySelector('.ai-use-default'));

  // When Claude becomes unavailable, falls back to first available engine (Ollama) with a one-line notice on both surfaces.
  claudeAvailable = false;
  c.phone.connection({ state: 'connected', ms: 10 });
  await settle();
  assert.equal(val.textContent, 'Ollama · qwen3:8b');
  assert.equal(fb.hidden, false);
  assert.equal(fb.textContent, 'Claude unavailable; using Ollama');
  assert.equal(c.document.querySelector('#ai-settings .ai-default-fallback').textContent, 'Claude unavailable; using Ollama');

  // Clicking Use for new chats on OpenRouter (phone) in Settings switches default and clears the fallback notice.
  const phoneCard = c.document.querySelector('.ai-provider[data-engine="openrouter-phone"]');
  c.click(phoneCard.querySelector('.ai-use-default'));
  await settle();
  assert.equal(defaultEngine, 'openrouter-phone');
  assert.equal(fb.hidden, true);
  assert.match(val.textContent, /^OpenRouter \(phone\)/);
});

test('OpenRouter (phone) Model and Transcription pickers show unit prices, static region marks, and measured 403 precedence', async () => {
  const id = 'openrouter-phone';
  const catalog = {
    recommended: ['google/gemini-3.1-flash-lite', 'openai/gpt-5-mini', 'openai/gpt-oss-120b', 'anthropic/claude-sonnet-4.5'],
    models: [
      { id: 'google/gemini-3.1-flash-lite', name: 'Gemini 3.1 Flash Lite', audio: true, input: 0.25, output: 1.5 },
      { id: 'openai/gpt-5-mini', name: 'GPT-5 Mini', audio: false, input: 0.25, output: 2 },
      { id: 'openai/gpt-oss-120b', name: 'GPT-OSS 120B', audio: false, input: 0.1, output: 0.3 },
      { id: 'anthropic/claude-sonnet-4.5', name: 'Claude Sonnet 4.5', audio: false, input: 3, output: 15 },
    ],
    transcribers: [
      { id: 'openai/whisper-large-v3-turbo', name: 'Whisper Large V3 Turbo (cloud)', mode: 'stt', pricing: { kind: 'perMinute', perMinute: 0.0002 } },
      { id: 'fish-audio/transcribe-2-pro:free', name: 'Fish Audio Transcribe 2 Pro (free) (cloud)', mode: 'stt', pricing: { kind: 'free' } },
      { id: 'microsoft/mai-transcribe-2.5', name: 'Microsoft AI MAI-Transcribe 2.5 (cloud)', mode: 'stt' },
      { id: 'openai/gpt-4o-mini-transcribe', name: 'OpenAI GPT-4o Mini Transcribe (cloud)', mode: 'stt', pricing: { kind: 'perMillionTokens', input: 1.25, output: 5 } },
      { id: 'google/gemini-3.5-transcribe', name: 'Google Gemini 3.5 Transcribe (cloud)', mode: 'stt', pricing: { kind: 'perMillionTokens', input: 2, output: 12 } },
    ],
  };
  const c = card({
    connection: { state: 'unpaired' },
    extra: {
      modules: () => ({ offered: ['coding', 'ai'], selected: 'ai' }),
      phoneAiSettings: () => true, phoneAiAvailable: () => true, phoneAiCanOpen: () => true,
      phoneAiKeyHint: () => 'sk-or-v1-****abcd',
      phoneAiCatalog: async () => catalog,
      aiSettings: async () => ({
        engines: [{
          id, model: 'google/gemini-3.1-flash-lite', models: catalog.recommended, available: true, web: true, webEnabled: false,
          regionBlocked: ['google/gemini-3.1-flash-lite', 'google/gemini-3.5-transcribe'],
        }],
        keySources: {},
      }),
      aiChats: async () => [],
    },
  });
  await settle();
  const provider = c.document.querySelector(`[data-engine="${id}"]`);
  const models = Object.fromEntries([...provider.querySelector(`#ai-model-${id}`).options].map(o => [o.value, o.textContent]));
  const voices = Object.fromEntries([...provider.querySelector('select[aria-label="Transcription model"]').options].map(o => [o.value, o.textContent]));

  // Measured 403 wins over static mark on Gemini 3.1 Flash Lite; GPT-5 Mini and Claude get static mark; open-weight GPT-OSS gets none.
  assert.match(models['google/gemini-3.1-flash-lite'], /Not in your region$/);
  assert.doesNotMatch(models['google/gemini-3.1-flash-lite'], /Blocked in some regions/);
  assert.match(models['openai/gpt-5-mini'], /Blocked in some regions$/);
  assert.match(models['anthropic/claude-sonnet-4.5'], /Blocked in some regions$/);
  assert.doesNotMatch(models['openai/gpt-oss-120b'], /Blocked in some regions|Not in your region/);

  // Transcribers: $/min, Free, omitted for unclear microsoft/*, $/1M tokens + static mark, and measured 403 precedence.
  assert.equal(voices[':default'], 'Default: Whisper Large V3 Turbo (cloud) · $0.0002/min');
  assert.equal(voices['openai/whisper-large-v3-turbo'], 'Whisper Large V3 Turbo (cloud) · $0.0002/min');
  assert.equal(voices['fish-audio/transcribe-2-pro:free'], 'Fish Audio Transcribe 2 Pro (free) (cloud) · Free');
  assert.equal(voices['microsoft/mai-transcribe-2.5'], 'Microsoft AI MAI-Transcribe 2.5 (cloud)');
  assert.equal(voices['openai/gpt-4o-mini-transcribe'], 'OpenAI GPT-4o Mini Transcribe (cloud) · $1.25 in / $5.00 out per 1M tokens · Blocked in some regions');
  assert.equal(voices['google/gemini-3.5-transcribe'], 'Google Gemini 3.5 Transcribe (cloud) · $2.00 in / $12.00 out per 1M tokens · Not in your region');
});
