// Settings > Help > What's new (app/src/whats-new.ts): the bundled changelog entries draw as text, and the one-time
// "Updated to <version> — What's new" note shows after an update only, opens the section and is stored as seen.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { parseHTML } from 'linkedom';
import ts from '../app/node_modules/typescript/lib/typescript.js';
import { loadI18n } from './load-i18n.mjs';
import { APP_COUNT, parseChangelog, versionLabel } from '../scripts/changelog.mjs';

const source = path => new URL(`../app/src/${path}`, import.meta.url);
const transpile = url => ts.transpileModule(readFileSync(url, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

function load() {
  const i18n = loadI18n().exports;
  const data = {};
  vm.runInNewContext(transpile(source('changelog-data.ts')), { exports: data });
  const exports = {};
  vm.runInNewContext(transpile(source('whats-new.ts')), {
    exports,
    require: name => ({ './i18n': i18n, './changelog-data': data })[name] ?? assert.fail(`unexpected require ${name}`),
  });
  return { whatsNew: exports, i18n, data };
}

function page() {
  const { document } = parseHTML(read('app/index.html'));
  const full = document.getElementById('full-changelog');
  // LinkeDOM does not implement native dialogs. Use the same open state and events as the browser.
  full.open = false;
  full.showModal = () => { full.open = true; };
  full.close = () => { full.open = false; };
  return document;
}

function memoryStore(initial = {}) {
  const values = new Map(Object.entries(initial));
  return { values, get: async key => values.get(key) ?? '', set: async (key, value) => { values.set(key, value); } };
}

test('shouldShowNote: only after an update, never on a fresh install', () => {
  const { whatsNew } = load();
  assert.equal(whatsNew.shouldShowNote('1.0.393', '1.0.394', false), true);
  assert.equal(whatsNew.shouldShowNote('1.0.394', '1.0.394', true), false);
  assert.equal(whatsNew.shouldShowNote('', '1.0.394', false), false, 'fresh install');
  assert.equal(whatsNew.shouldShowNote('', '1.0.394', true), true, 'paired before the note existed');
});

test('the section previews recent changes and offers the full changelog as a button', () => {
  const { whatsNew, data } = load();
  const doc = page();
  whatsNew.createWhatsNew(doc, { version: '1.0.394', store: memoryStore(), previousInstall: async () => false, open: () => true });
  const entries = doc.querySelectorAll('#whats-new-list .wn-entry');
  const expected = Math.min(APP_COUNT, parseChangelog(read('CHANGELOG.md')).entries.length);
  assert.equal(entries.length, expected);
  assert.equal(entries[0].querySelector('strong').textContent, data.CHANGELOG[0].version);
  assert.equal(doc.getElementById('whats-new-full').localName, 'button');
  const web = doc.querySelector('#whats-new button[data-external-url]');
  assert.equal(web?.dataset.externalUrl, 'https://huddesk.ai/changelog.html');
  assert(doc.getElementById('whats-new-english').hidden, 'English needs no "listed in English" line');
  assert(doc.getElementById('whats-new-style'), 'the styles are injected once');
});

test('Full changelog draws every version or version range and Back returns to the open Help section', t => {
  const { whatsNew } = load();
  const doc = page();
  const view = doc.defaultView;
  const originalHistory = view.history;
  const initialState = { previous: 'help' };
  let pushes = 0;
  const history = {
    state: initialState,
    pushState(state, _, url) {
      assert.equal(url, undefined, 'the WebView stays on the plugin URL');
      this.state = state;
      pushes++;
    },
    back() {
      this.state = initialState;
      view.dispatchEvent(Object.assign(new view.Event('popstate'), { state: this.state }));
    },
  };
  view.history = history;
  t.after(() => { view.history = originalHistory; });
  whatsNew.createWhatsNew(doc, { version: '1.0.394', store: memoryStore(), previousInstall: async () => false, open: () => true });
  const section = doc.getElementById('whats-new');
  section.setAttribute('open', '');
  const full = doc.getElementById('full-changelog');
  const trigger = doc.getElementById('whats-new-full');
  trigger.click();
  assert.equal(full.open, true);
  assert.equal(history.state.previous, 'help');
  assert.equal(history.state.hudDeskChangelog, true);
  const entries = parseChangelog(read('CHANGELOG.md')).entries;
  assert.deepEqual([...full.querySelectorAll('.wn-head strong')].map(node => node.textContent), entries.map(versionLabel));
  assert.deepEqual([...full.querySelectorAll('li')].map(node => node.textContent), entries.flatMap(entry => entry.items));
  doc.getElementById('full-changelog-close').click();
  assert.equal(full.open, false);
  assert.equal(history.state, initialState);
  assert(section.hasAttribute('open'));

  trigger.click();
  assert.equal(full.open, true);
  history.back(); // Android's Back gesture lands on the same Help history entry.
  assert.equal(full.open, false);

  history.state = { ...initialState, hudDeskChangelog: true }; // WebView reloaded on the changelog entry.
  trigger.click();
  assert.equal(full.open, true);
  assert.equal(pushes, 2, 'reopening after reload reuses the existing entry');
  doc.getElementById('full-changelog-close').click();
  assert.equal(full.open, false);
});

test('entries are text, never HTML', () => {
  const { whatsNew } = load();
  const doc = page();
  const list = doc.getElementById('whats-new-list');
  whatsNew.renderEntries(doc, list, [{ version: '1.0.1', date: '2026-12-16', publicRelease: true,
    paragraphs: ['<img src=x onerror=alert(1)>'], items: ['<b>bold</b>'] }]);
  assert.equal(list.querySelector('img'), null);
  assert.equal(list.querySelector('b'), null);
  assert.equal(list.querySelector('li').textContent, '<b>bold</b>');
  assert(list.querySelector('.wn-tag'), 'a public release is tagged');
});

test('a fresh install stores the version silently', async () => {
  const { whatsNew } = load();
  const doc = page();
  const store = memoryStore();
  const view = whatsNew.createWhatsNew(doc, { version: '1.0.394', store, previousInstall: async () => false, open: () => true });
  assert.equal(await view.check(), false);
  assert.equal(doc.getElementById('whats-new-note'), null);
  assert.equal(store.values.get('whats-new-seen'), '1.0.394');
});

test('after an update the note shows once; a tap opens the section and stores the version', async () => {
  const { whatsNew } = load();
  const doc = page();
  const store = memoryStore({ 'whats-new-seen': '1.0.390' });
  let opened = 0;
  const view = whatsNew.createWhatsNew(doc, { version: '1.0.394', store, previousInstall: async () => false, open: () => { opened += 1; return true; } });
  assert.equal(await view.check(), true);
  const note = doc.getElementById('whats-new-note');
  assert(note, 'the note shows');
  assert.equal(doc.getElementById('app-header').nextElementSibling, note, 'under the header');
  assert.equal(note.querySelector('.wn-open').textContent, 'Updated to 1.0.394 — What\'s new');
  note.querySelector('.wn-open').click();
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(opened, 1);
  assert.equal(doc.getElementById('whats-new-note'), null);
  assert.equal(store.values.get('whats-new-seen'), '1.0.394');
  // The next start: nothing to show.
  const again = whatsNew.createWhatsNew(page(), { version: '1.0.394', store, previousInstall: async () => true, open: () => true });
  assert.equal(await again.check(), false);
});

test('the × dismisses without opening, and a phone paired before the note existed sees it', async () => {
  const { whatsNew } = load();
  const doc = page();
  const store = memoryStore();
  let opened = 0;
  const view = whatsNew.createWhatsNew(doc, { version: '1.0.394', store, previousInstall: async () => true, open: () => { opened += 1; return true; } });
  assert.equal(await view.check(), true);
  doc.querySelector('#whats-new-note .wn-close').click();
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(opened, 0);
  assert.equal(doc.getElementById('whats-new-note'), null);
  assert.equal(store.values.get('whats-new-seen'), '1.0.394');
});

test('the note and the English line follow the language', async () => {
  const { whatsNew, i18n } = load();
  const doc = page();
  const view = whatsNew.createWhatsNew(doc, { version: '1.0.394', store: memoryStore({ 'whats-new-seen': '1.0.1' }), previousInstall: async () => false, open: () => true });
  await view.check();
  i18n.setLang('de');
  view.render();
  assert.equal(doc.querySelector('#whats-new-note .wn-open').textContent, 'Aktualisiert auf 1.0.394 — Neuigkeiten');
  assert.equal(doc.getElementById('whats-new-english').hidden, false);
  i18n.setLang('en');
});

test('the Help card opens with What\'s new, and every label is an i18n key in all nine languages', () => {
  const html = read('app/index.html');
  const help = html.slice(html.indexOf('id="set-help-fold"'));
  assert(help.indexOf('<details id="whats-new">') >= 0 && help.indexOf('<details id="whats-new">') < help.indexOf('data-i18n="setupTitle"'),
    'What\'s new is the first section of Help');
  const { i18n } = load();
  for (const lang of i18n.LANGS) {
    const words = i18n.dictionaryFor(lang);
    for (const key of ['whatsNewTitle', 'whatsNewFull', 'whatsNewUpdated', 'whatsNewDismiss', 'whatsNewPublic', 'whatsNewEnglish']) {
      assert(words[key], `${lang}: ${key}`);
    }
    assert(words.whatsNewUpdated.includes('{0}'), `${lang}: whatsNewUpdated names the version`);
  }
});
