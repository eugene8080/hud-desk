// 'Send to HUD Desk' in Settings > Reader (app/src/reader-send.ts, 2026-11-30; share and extension parts
// 2026-12-04), on the real app/index.html in linkedom: hidden until the bridge offers it, the bookmark code
// shown, Copy, 'New key' behind a confirmation, and the setup address of the Android share target and the
// desktop extension when the bridge sends one. Synthetic data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import ts from '../app/node_modules/typescript/lib/typescript.js';
import { loadI18n } from './load-i18n.mjs';

const { parseHTML } = createRequire(import.meta.url)('linkedom');
const { exports: i18n } = loadI18n();
const SEND_IDS = ['send-pages', 'send-code', 'send-copy', 'send-new', 'send-confirm', 'send-confirm-yes', 'send-confirm-no', 'send-status',
  'send-share', 'send-share-code', 'send-share-copy', 'send-share-status', 'send-ext', 'send-ext-code', 'send-ext-copy', 'send-ext-status',
  'send-browser', 'send-browser-sites', 'send-browser-save', 'send-browser-status'];
const INDEX = readFileSync(new URL('../app/index.html', import.meta.url), 'utf8');
const source = ts.transpileModule(readFileSync(new URL('../app/src/reader-send.ts', import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;

const SETUP = 'https://device.example.test:8443/share/#key=' + 'k'.repeat(32);
const NEW_SETUP = 'https://device.example.test:8443/share/#key=' + 'n'.repeat(32);

function section({ clipboard = true, fail = false, setup = true, browserSites = async () => undefined } = {}) {
  const { document } = parseHTML(INDEX);
  const copied = [], calls = [];
  const navigator = clipboard ? { clipboard: { writeText: async value => { copied.push(value); } } } : {};
  const exports = {};
  vm.runInNewContext(source, { exports, navigator, document, require: name => (name === './i18n' ? i18n : null) });
  const deps = { browserSites, bookmarklet: async fresh => {
    calls.push(fresh);
    if (fail) throw new Error('bad origin');
    const code = fresh ? 'javascript:(function(){})("new")' : 'javascript:(function(){})("first")';
    // An older bridge (before 2026-12-04) sends no setup address.
    return setup ? { code, setup: fresh ? NEW_SETUP : SETUP } : { code };
  } };
  const send = exports.createSendPages(deps, id => document.getElementById(id), document);
  const el = id => document.getElementById(id);
  const click = id => el(id).dispatchEvent(new document.defaultView.Event('click'));
  return { send, document, el, click, copied, calls };
}
const settle = async () => { for (let i = 0; i < 4; i++) await new Promise(resolve => setImmediate(resolve)); };

test('phone edits the bridge domain list, keeps a rejected draft and can clear the list', async () => {
  let sites = ['example.test'];
  const writes = [];
  const s = section({ browserSites: async next => {
    if (next) {
      writes.push([...next]);
      if (next.includes('https://example.test')) throw new Error('invalid browser domains');
      sites = Array.from(next, site => site.toLowerCase());
    }
    return sites;
  } });
  s.send.show(true);
  await settle();
  const field = s.el('send-browser-sites');
  assert.equal(s.el('send-browser').hidden, false);
  assert.equal(field.value, 'example.test');
  field.value = '  Example.ORG\n\n news.example.test ';
  s.click('send-browser-save');
  assert.equal(s.el('send-browser-save').disabled, true);
  await settle();
  assert.deepEqual(writes[0], ['Example.ORG', 'news.example.test']);
  assert.equal(field.value, 'example.org\nnews.example.test');
  assert.equal(s.el('send-browser-status').textContent, i18n.t('readerBrowserSaved'));
  field.value = 'https://example.test';
  s.click('send-browser-save');
  await settle();
  assert.equal(field.value, 'https://example.test');
  assert.equal(s.el('send-browser-status').textContent, i18n.t('readerBrowserInvalid'));
  field.value = '';
  s.click('send-browser-save');
  await settle();
  assert.deepEqual(writes.at(-1), []);
  s.send.reset();
  assert.equal(s.el('send-browser').hidden, true);
});

test('the Reader card has the section, its three steps and every string in the dictionary', () => {
  const { document, el } = section();
  for (const id of SEND_IDS) assert.ok(el(id), id);
  // Settings > Reader since the style lab parity pass (2026-12-01): a disclosure row under PDF conversion.
  assert.ok(el('reader-settings-card').contains(el('send-pages')), 'inside Settings > Reader');
  assert.equal(el('send-pages').parentElement.id, 'reader-advanced');
  assert.equal(el('send-pages').tagName, 'DETAILS');
  assert.equal(el('send-pages').querySelector('summary').getAttribute('data-i18n'), 'readerSendTitle');
  assert.equal(el('send-pages').hidden, true, 'hidden until the bridge offers it');
  assert.equal(document.querySelectorAll('#send-steps li').length, 3);
  assert.equal(document.querySelectorAll('#send-share-steps li').length, 3);
  assert.equal(document.querySelectorAll('#send-ext-steps li').length, 3);
  // The section is 'Send to HUD Desk' now, with its four parts named (each heading is a fold button since 2026-12-07).
  assert.deepEqual([...el('send-pages').querySelectorAll('h5.send-part .card-tt')].map(node => node.getAttribute('data-i18n')),
    ['readerSendBookmarkTitle', 'readerShareTitle', 'readerExtTitle', 'readerBrowserTitle']);
  assert.equal(el('send-share').hidden, true, 'the share part waits for a setup address');
  assert.equal(el('send-ext').hidden, true, 'the extension part waits for a setup address');
  const en = i18n.dictionaryFor('en');
  for (const node of el('send-pages').querySelectorAll('[data-i18n], [data-i18n-aria]')) {
    const key = node.getAttribute('data-i18n') ?? node.getAttribute('data-i18n-aria');
    assert.equal(typeof en[key], 'string', key);
  }
  assert.match(en.readerSendStep2, /HUD Desk/);
  assert.match(en.readerSendNewKeyNote, /disables all older bookmarks/);
  assert.equal(en.readerSendTitle, 'Send to HUD Desk');
  // Every language: the steps name Chrome's own menu items and the commands the user types.
  for (const lang of i18n.LANGS) {
    const d = i18n.dictionaryFor(lang);
    assert.match(d.readerShareStep1, /Chrome/, lang);
    assert.match(d.readerShareStep3, /HUD Desk/, lang);
    assert.match(d.readerExtStep1, /chrome:\/\/extensions/, lang);
    assert.match(d.readerExtStep2, /extension/, lang);
    assert.match(d.readerExtStep3, /npm run send:code/, lang);
    assert.match(d.readerExtUpdate, /chrome:\/\/extensions/, lang);
  }
});

test('offered: the code is read once and shown; Copy copies it; a WebView without the clipboard API selects it', async () => {
  const s = section();
  s.send.show(false);
  await settle();
  assert.deepEqual(s.calls, [], 'not offered: nothing read');
  s.send.show(true);
  s.send.show(true);
  await settle();
  assert.equal(s.el('send-pages').hidden, false);
  assert.deepEqual(s.calls, [false], 'read once');
  assert.equal(s.el('send-code').value, 'javascript:(function(){})("first")');
  assert.equal(s.send.code(), 'javascript:(function(){})("first")');
  s.click('send-copy');
  await settle();
  assert.deepEqual(s.copied, ['javascript:(function(){})("first")']);
  assert.equal(s.el('send-status').textContent, i18n.t('readerSendCopied'));
  // No clipboard API and no execCommand: the code is selected and the card says to copy it by hand.
  const bare = section({ clipboard: false });
  bare.send.show(true);
  await settle();
  bare.click('send-copy');
  await settle();
  assert.equal(bare.el('send-status').textContent, i18n.t('readerSendCopyFailed'));
});

test('New key asks first: Cancel keeps the key; New key makes one and shows the new code', async () => {
  const s = section();
  s.send.show(true);
  await settle();
  s.click('send-new');
  assert.equal(s.el('send-confirm').hidden, false, 'the warning: older bookmarks stop working');
  s.click('send-confirm-no');
  assert.equal(s.el('send-confirm').hidden, true);
  await settle();
  assert.deepEqual(s.calls, [false], 'nothing replaced');
  s.click('send-new');
  s.click('send-confirm-yes');
  await settle();
  assert.deepEqual(s.calls, [false, true]);
  assert.equal(s.el('send-code').value, 'javascript:(function(){})("new")');
  assert.equal(s.el('send-status').textContent, i18n.t('readerSendNewKeyDone'));
  // A failed read says why; reset() clears the code for another bridge.
  const failing = section({ fail: true });
  failing.send.show(true);
  await settle();
  assert.equal(failing.el('send-status').textContent, `${i18n.t('readerSendUnavailable')}: bad origin`);
  s.send.reset();
  assert.equal(s.el('send-code').value, '');
  assert.equal(s.send.code(), null);
});

test('the share and extension parts: shown with the bridge setup address, each Copy copies it, New key replaces it', async () => {
  const s = section();
  s.send.show(true);
  await settle();
  assert.equal(s.el('send-share').hidden, false);
  assert.equal(s.el('send-ext').hidden, false);
  assert.equal(s.el('send-share-code').value, SETUP);
  assert.equal(s.el('send-ext-code').value, SETUP);
  assert.equal(s.send.setup(), SETUP);
  s.click('send-share-copy');
  await settle();
  s.click('send-ext-copy');
  await settle();
  assert.deepEqual(s.copied, [SETUP, SETUP]);
  assert.equal(s.el('send-share-status').textContent, i18n.t('readerShareCopied'));
  assert.equal(s.el('send-ext-status').textContent, i18n.t('readerExtCopied'));
  // A new key: the setup address changes with the bookmark code.
  s.click('send-new');
  s.click('send-confirm-yes');
  await settle();
  assert.equal(s.el('send-share-code').value, NEW_SETUP);
  assert.equal(s.el('send-ext-code').value, NEW_SETUP);
  assert.equal(s.el('send-share-status').textContent, '', 'the old Copied note is gone');
  // Another bridge: both parts hidden and empty until read again.
  s.send.reset();
  assert.equal(s.el('send-share').hidden, true);
  assert.equal(s.el('send-ext-code').value, '');
  assert.equal(s.send.setup(), null);
  // No clipboard API: the address is selected and the part says to copy it by hand.
  const bare = section({ clipboard: false });
  bare.send.show(true);
  await settle();
  bare.click('send-ext-copy');
  await settle();
  assert.equal(bare.el('send-ext-status').textContent, i18n.t('readerSendCopyFailed'));
});

test('an older bridge (no setup address): the bookmark part only', async () => {
  const s = section({ setup: false });
  s.send.show(true);
  await settle();
  assert.equal(s.el('send-code').value, 'javascript:(function(){})("first")');
  assert.equal(s.el('send-share').hidden, true);
  assert.equal(s.el('send-ext').hidden, true);
  s.click('send-share-copy');
  await settle();
  assert.deepEqual(s.copied, [], 'nothing to copy');
});
