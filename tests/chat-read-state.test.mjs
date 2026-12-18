// Read-state (2026-12-18): a chat read on the glasses stays read. Invented data only (public repo).
// App side: when opening a chat sends mark-read (app/src/chat.ts chatNeedsMarkRead) and the HUD feed's chatRead
// (app/src/hud-home/hud-feed.ts). Bridge side: tests/beeper.test.mjs (applyReadMark, the refresh after mark-read).
import test from 'node:test';
import assert from 'node:assert/strict';
import { appLoader } from './app-loader.mjs';

const load = appLoader();
const { chatNeedsMarkRead } = load('chat.ts');
const { createHudFeed } = load('hud-home/hud-feed.ts');

test('opening from the list marks read, also when the list is older than the chat; other pages only when unread', () => {
  assert.equal(chatNeedsMarkRead({ unread: true }, false), true, 'from the list, unread');
  assert.equal(chatNeedsMarkRead({ unread: false }, false), true, 'from the list, the flag is stale');
  assert.equal(chatNeedsMarkRead({ unread: true }, true), true, 'a search result that is unread');
  assert.equal(chatNeedsMarkRead({ unread: false }, true), false, 'an AI source stand-in row sends nothing');
});

const NOW = Date.UTC(2026, 11, 18, 3, 0, 0);
const ALL = { weather: false, battery: false, messages: true, codingMessages: false, mail: false, coding: false, agenda: false, usage: false };
const deps = over => ({
  now: () => NOW, bridge: () => true, provider: () => 'twelve-data', quotas: () => [], markets: () => [], needs: () => ALL,
  readQuotes: async () => ({}), readMessages: async () => ({ items: [], unread: 0 }), readCodingMessages: async () => [], readAgenda: async () => [],
  readUsage: async () => ({}), readMailUnread: async () => null, readCoding: async () => null, readWeather: async () => null,
  readBatteries: async () => ({}), changed: () => {}, ...over,
});

test('the HUD count drops at once when a chat is read, and a read that started before does not restore it', async () => {
  const line = { from: 'Sample Friend', text: 'hello' }, other = { from: 'Sample Colleague', text: 'ok' };
  let release, repaints = 0;
  const gate = new Promise(resolve => { release = resolve; });
  const answers = [async () => ({ items: [line, other], unread: 2 }), async () => { await gate; return { items: [line, other], unread: 2 }; }];
  const f = createHudFeed(deps({ readMessages: () => answers.shift()(), changed: () => { repaints++; } }));
  await f.tick();
  assert.equal(f.state.unread, 2);
  f.forget('messages');
  const stale = f.tick(); // a refresh that started before the chat was read
  await Promise.resolve();
  const before = repaints;
  assert.equal(f.chatRead(line), true);
  assert.equal(f.state.unread, 1, 'the count drops at once');
  assert.deepEqual(JSON.parse(JSON.stringify(f.state.messages)), [other]);
  assert.ok(repaints > before, 'the HUD repaints');
  release();
  await stale;
  assert.equal(f.state.unread, 1, 'the stale answer is dropped');
  assert.equal(f.state.messages.length, 1);
});

test('after the chat is read, the next Messages read is believed', async () => {
  const line = { from: 'Sample Friend', text: 'hello' };
  let unread = 1;
  const f = createHudFeed(deps({ readMessages: async () => ({ items: unread ? [line] : [], unread }) }));
  await f.tick();
  f.chatRead(line);
  unread = 0;
  f.forget('messages');
  await f.tick();
  assert.equal(f.state.unread, 0);
  assert.deepEqual(JSON.parse(JSON.stringify(f.state.messages)), []);
  unread = 1; // a new message later
  f.forget('messages');
  await f.tick();
  assert.equal(f.state.unread, 1);
});
