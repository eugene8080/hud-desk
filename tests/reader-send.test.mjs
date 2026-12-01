// 'Send pages from Chrome' on the phone page's Reader card (app/src/reader-send.ts, 2026-11-30), on the
// real app/index.html in linkedom: hidden until the bridge offers it, the bookmark code shown, Copy,
// and 'New key' behind a confirmation. Synthetic data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import ts from '../app/node_modules/typescript/lib/typescript.js';
import { loadI18n } from './load-i18n.mjs';

const { parseHTML } = createRequire(import.meta.url)('linkedom');
const { exports: i18n } = loadI18n();
const INDEX = readFileSync(new URL('../app/index.html', import.meta.url), 'utf8');
const source = ts.transpileModule(readFileSync(new URL('../app/src/reader-send.ts', import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;

function section({ clipboard = true, fail = false } = {}) {
  const { document } = parseHTML(INDEX);
  const copied = [], calls = [];
  const navigator = clipboard ? { clipboard: { writeText: async value => { copied.push(value); } } } : {};
  const exports = {};
  vm.runInNewContext(source, { exports, navigator, document, require: name => (name === './i18n' ? i18n : null) });
  const deps = { bookmarklet: async fresh => {
    calls.push(fresh);
    if (fail) throw new Error('bad origin');
    return fresh ? 'javascript:(function(){})("new")' : 'javascript:(function(){})("first")';
  } };
  const send = exports.createSendPages(deps, id => document.getElementById(id), document);
  const el = id => document.getElementById(id);
  const click = id => el(id).dispatchEvent(new document.defaultView.Event('click'));
  return { send, document, el, click, copied, calls };
}
const settle = async () => { for (let i = 0; i < 4; i++) await new Promise(resolve => setImmediate(resolve)); };

test('the Reader card has the section, its three steps and every string in the dictionary', () => {
  const { document, el } = section();
  for (const id of ['send-pages', 'send-code', 'send-copy', 'send-new', 'send-confirm', 'send-confirm-yes', 'send-confirm-no', 'send-status']) {
    assert.ok(el(id), id);
  }
  // Settings > Reader since the style lab parity pass (2026-12-01): a disclosure row under PDF conversion.
  assert.ok(el('reader-settings-card').contains(el('send-pages')), 'inside Settings > Reader');
  assert.equal(el('send-pages').tagName, 'DETAILS');
  assert.equal(el('send-pages').querySelector('summary').getAttribute('data-i18n'), 'readerSendTitle');
  assert.equal(el('send-pages').hidden, true, 'hidden until the bridge offers it');
  assert.equal(document.querySelectorAll('#send-steps li').length, 3);
  const en = i18n.dictionaryFor('en');
  for (const node of el('send-pages').querySelectorAll('[data-i18n], [data-i18n-aria]')) {
    const key = node.getAttribute('data-i18n') ?? node.getAttribute('data-i18n-aria');
    assert.equal(typeof en[key], 'string', key);
  }
  assert.match(en.readerSendStep2, /HUD Desk/);
  assert.match(en.readerSendNewKeyNote, /stops every bookmark/);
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
