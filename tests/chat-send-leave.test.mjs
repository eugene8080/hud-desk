// Send to a chat leaves the screen it came from in one tap (Eugene, 2026-12-18: "after I hit send, I don't want to have to
// hit close and then x for three button presses"). app/src/phone-chat.ts sendToChatView with leaveOnSent: a sent message calls
// done('chat', chat) and shows no sheet of its own; a failed send stays with its reason and can be tried again; a second tap
// while it is sent does nothing. Synthetic chats only (invented names); nothing is sent anywhere.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import ts from '../app/node_modules/typescript/lib/typescript.js';
import * as chatArticle from '../app/src/chat-article.mjs';
import { loadI18n } from './load-i18n.mjs';

const require = createRequire(import.meta.url);
const { parseHTML } = require('linkedom');
const { exports: i18n } = loadI18n();
const transpile = name => ts.transpileModule(readFileSync(new URL(`../app/src/${name}`, import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const load = (name, context = {}) => { const exports = {}; vm.runInNewContext(transpile(name), { exports, ...context }); return exports; };
const { document } = parseHTML('<!doctype html><html><body></body></html>');
const chatShare = load('chat-share.ts', { require: name => ({ './i18n': i18n, './share': { SITE_URL: 'https://example.org' }, './chat-article.mjs': chatArticle })[name] });
const { sendToChatView } = load('phone-chat.ts', { document, setTimeout, Math, require: name => ({ './i18n': i18n,
  './chat': { chatColumns: chat => ({ marker: '/', title: chat.title, titleSuffix: '', right: '' }) }, './chat-share': chatShare,
  './compose': load('compose.ts', { require: () => i18n }) })[name] });
const settle = async () => { for (let i = 0; i < 6; i++) await new Promise(resolve => setImmediate(resolve)); };
const click = node => node.dispatchEvent(new document.defaultView.Event('click'));
const CHAT = { id: 'c1', title: 'Sample Friend (You)', date: 1, unread: false, network: 'WhatsApp' };

async function review(send, leaveOnSent = true) {
  const events = [];
  const view = sendToChatView({
    chats: async () => ({ items: [CHAT], hasMore: false, unread: 0 }),
    what: async () => ({ message: '', file: { name: 'picture.png', size: 1234 } }),
    send, leaveOnSent,
    done: (result, chat) => events.push(['done', result, chat?.id]),
    close: () => events.push(['close']),
  });
  document.body.replaceChildren(view);
  await settle();
  click(view.querySelector('.glist-row'));
  await settle();
  const button = label => [...view.querySelectorAll('button')].find(b => b.textContent === label);
  return { view, events, button };
}

test('Send sends once, calls done with the chat, and shows no sheet of its own (the host leaves)', async () => {
  const sent = [];
  let release;
  const r = await review((chat, sendId) => new Promise(resolve => { sent.push([chat.id, sendId]); release = resolve; }));
  assert.ok(r.view.textContent.includes('To: Sample Friend (You) [WhatsApp]'));
  assert.ok(r.view.textContent.includes('picture.png'));
  const send = r.button('Send');
  click(send); click(send); click(send); // repeat taps while it is sent
  await settle();
  assert.equal(sent.length, 1, 'no double send');
  assert.equal(send.textContent, 'Sending…', 'progress on the button');
  assert.equal(send.disabled, true);
  release();
  await settle();
  assert.deepEqual(r.events, [['done', 'chat', 'c1']]);
  assert.ok(!r.view.textContent.includes('Sent to'), 'no "Sent to" sheet and no Close for the user to press');
  click(send);
  await settle();
  assert.equal(sent.length, 1, 'still one send after it went');
});

test('a failed send stays with its reason and the same buttons; Send tries again under the same send id', async () => {
  const sent = [];
  let attempt = 0;
  const r = await review(async (chat, sendId) => { sent.push(sendId); if (++attempt === 1) throw new Error('chat is read-only'); });
  const send = r.button('Send');
  click(send);
  await settle();
  assert.deepEqual(r.events, [['done', 'chat-failed', undefined]]);
  assert.ok(r.view.textContent.length > 0 && !r.view.textContent.includes('Sent to'));
  assert.equal(send.textContent, 'Send');
  assert.equal(send.disabled, false, 'Retry is possible');
  assert.ok(r.button('Cancel'), 'and Cancel');
  click(send);
  await settle();
  assert.equal(sent.length, 2);
  assert.equal(sent[0], sent[1], 'a retry carries the same send id (the bridge never sends it twice)');
  assert.deepEqual(r.events.at(-1), ['done', 'chat', 'c1']);
});

test('without leaveOnSent the picker keeps its own "Sent to ..." and Close (the Reader panel and the glasses picture sheet)', async () => {
  const r = await review(async () => {}, false);
  click(r.button('Send'));
  await settle();
  assert.ok(r.view.textContent.includes('Sent to'));
  assert.ok(r.button('Close'));
});
