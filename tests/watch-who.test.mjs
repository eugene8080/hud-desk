import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { request as httpRequest } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { createBridge } from '../bridge/server.mjs';
import { watchKey } from '../bridge/watch-key.mjs';

const AT = 1_765_200_000_000;
const HOST = 'watch.example.test';
const REPLIES = ['Continue', 'OK, go ahead', 'Status in 3 lines'];

async function serve(t, read) {
  const folder = await mkdtemp(join(tmpdir(), 'watch-who-'));
  t.after(() => rm(folder, { recursive: true, force: true }));
  const keyFile = join(folder, 'watch-key.sha256');
  const key = await watchKey(keyFile).replace();
  let screen = read.screen ?? '';
  let history = read.history ?? screen;
  const orca = {
    listThreads: async () => [{ handle: 'session-0', title: 'Fixture session', agent: 'claude', lastOutputAt: AT, state: 'idle' }],
    readThread: async () => ({ text: screen, menu: null }),
    readHistory: async () => {
      if (read.historyError) throw new Error('fixture history unavailable');
      return { text: history };
    },
  };
  const server = createBridge({
    token: 'fixture-pairing-token', privateHosts: [HOST], localAgentsConfig: false,
    beeperConfig: null, mailConfig: null, readerConfig: { enabled: false }, orcaClient: orca,
    watchOptions: { keyFile, now: () => AT, log() {} },
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  await server.watchPublicImagesReady;
  t.after(() => new Promise(resolve => server.close(resolve)));
  const get = route => new Promise((resolve, reject) => {
    const req = httpRequest({
      hostname: '127.0.0.1', port: server.address().port, path: '/api/watch/' + route,
      headers: { host: HOST, authorization: 'Bearer ' + key },
    }, async res => {
      try {
        const parts = [];
        for await (const chunk of res) parts.push(chunk);
        const body = Buffer.concat(parts);
        assert(body.length <= 8192);
        resolve({ status: res.statusCode, data: body.length ? JSON.parse(body) : null });
      } catch (error) { reject(error); }
    });
    req.on('error', reject);
    req.end();
  });
  return {
    get,
    set(next) { screen = next.screen ?? screen; history = next.history ?? history; },
  };
}

function aligned(data) {
  assert.equal(data.who.length, data.lines.length);
  assert.equal(data.join.length, data.lines.length);
  assert.equal(data.menu, null);
  assert.deepEqual(data.replies, REPLIES);
}

test('watch coding thread tags a user and agent exchange and drops the role prefixes from lines', async t => {
  const screen = [
    '/ Hello from the user',
    '  still the user',
    '> Agent reply',
    '  continues',
  ].join('\n');
  const history = ['/ Earlier note', '> Noted', screen].join('\n');
  const { get } = await serve(t, { screen, history });
  const page = (await get('coding/thread?h=session-0&n=10')).data;
  aligned(page);
  assert.deepEqual(page.lines, [
    'Earlier note', 'Noted', 'Hello from the user', 'still the user', 'Agent reply', 'continues',
  ]);
  assert.equal(page.who, 'UAUuAa');
  assert.equal(page.join, '------');
  assert.equal(page.older, null);
  assert(page.lines.every(line => !line.startsWith('/ ') && !line.startsWith('> ')));
});

test('watch coding thread marks a space wrap with + and a hard split with =', async t => {
  const spaced = 'word '.repeat(20);
  const hard = 'X'.repeat(90);
  const { get } = await serve(t, { screen: '/ ' + spaced + '\n> ' + hard });
  const page = (await get('coding/thread?h=session-0&n=10')).data;
  aligned(page);
  assert.deepEqual(page.lines, ['word '.repeat(15) + 'word', 'word '.repeat(3) + 'word', 'X'.repeat(80), 'X'.repeat(10)]);
  assert.equal(page.who, 'UuAa');
  assert.equal(page.join, '-+-=');
  assert(page.lines.every(line => Array.from(line).length <= 80));
});

test('a blank row inside a message keeps the following lines in that message', async t => {
  const screen = [
    '/ Hello from the user',
    '',
    '  still the user',
    '> Agent reply',
    '',
    '  continues',
  ].join('\n');
  const { get } = await serve(t, { screen });
  const page = (await get('coding/thread?h=session-0')).data;
  aligned(page);
  assert.deepEqual(page.lines, ['Hello from the user', 'still the user', 'Agent reply', 'continues']);
  assert.equal(page.who, 'UuAa');
  assert.equal(page.join, '----');
  assert(!page.who.includes('?'));
});

test('a Markdown quote on a continuation line stays inside the agent message', async t => {
  const screen = [
    '> The agent said',
    '  > a quoted line',
    '  and more',
  ].join('\n');
  const { get } = await serve(t, { screen });
  const page = (await get('coding/thread?h=session-0')).data;
  aligned(page);
  assert.deepEqual(page.lines, ['The agent said', 'a quoted line', 'and more']);
  assert.equal(page.who, 'Aaa');
  assert.equal(page.join, '---');
});

test('a page that starts mid-message keeps the role, and older pages line up', async t => {
  const body = ['/ Open the user message'];
  for (let i = 1; i <= 15; i++) body.push('  continues ' + i);
  const screen = body.join('\n');
  const { get } = await serve(t, { screen });
  const newest = (await get('coding/thread?h=session-0&n=4')).data;
  aligned(newest);
  assert.deepEqual(newest.lines, ['continues 12', 'continues 13', 'continues 14', 'continues 15']);
  assert.equal(newest.who, 'uuuu');
  assert.equal(newest.join, '----');
  const again = (await get('coding/thread?h=session-0&n=4')).data;
  assert.equal(again.older, newest.older);

  const lines = [];
  const who = [];
  const join = [];
  let page = newest;
  while (page) {
    aligned(page);
    lines.unshift(...page.lines);
    who.unshift(page.who);
    join.unshift(page.join);
    if (!page.older) break;
    const next = await get('coding/thread?h=session-0&n=4&before=' + encodeURIComponent(page.older));
    assert.equal(next.status, 200);
    page = next.data;
  }
  assert.deepEqual(lines, ['Open the user message', ...Array.from({ length: 15 }, (_, i) => 'continues ' + (i + 1))]);
  assert.equal(who.join(''), 'U' + 'u'.repeat(15));
  assert.equal(join.join(''), '-'.repeat(16));
  assert.equal(page.who[0], 'U');
});

test('the byte budget drops who and join from the front with the dropped lines', async t => {
  const bodies = Array.from({ length: 36 }, (_, i) => {
    const tag = 'L' + String(i).padStart(2, '0') + ' ';
    return tag + '海'.repeat(80 - Array.from(tag).length);
  });
  const screen = ['/ ' + bodies[0], ...bodies.slice(1).map(line => '  ' + line)].join('\n');
  const { get } = await serve(t, { screen, history: '' });
  const fullLines = [];
  const fullWho = [];
  const fullJoin = [];
  let page = (await get('coding/thread?h=session-0&n=4')).data;
  while (page) {
    aligned(page);
    assert(page.lines.length <= 4);
    fullLines.unshift(...page.lines);
    fullWho.unshift(page.who);
    fullJoin.unshift(page.join);
    if (!page.older) break;
    page = (await get('coding/thread?h=session-0&n=4&before=' + encodeURIComponent(page.older))).data;
  }
  assert.equal(fullLines.length, 36);
  assert.equal(fullWho.join(''), 'U' + 'u'.repeat(35));
  assert.equal(fullJoin.join(''), '-'.repeat(36));

  const heavy = await get('coding/thread?h=session-0&n=40');
  assert.equal(heavy.status, 200);
  const data = heavy.data;
  aligned(data);
  assert(data.lines.length < fullLines.length);
  assert(data.lines.length >= 1);
  const kept = data.lines.length;
  assert.deepEqual(data.lines, fullLines.slice(-kept));
  assert.equal(data.who, fullWho.join('').slice(-kept));
  assert.equal(data.join, fullJoin.join('').slice(-kept));
  assert.equal(data.who[0], 'u');
  const at = fullLines.indexOf(data.lines[0]);
  const prev = (await get('coding/thread?h=session-0&n=3&before=' + encodeURIComponent(data.older))).data;
  aligned(prev);
  assert.deepEqual(prev.lines, fullLines.slice(at - 3, at));
  assert.equal(prev.who, fullWho.join('').slice(at - 3, at));
  assert.equal(prev.join, fullJoin.join('').slice(at - 3, at));
});

test('text with no role prefixes is all unknown and wrap marks stay right', async t => {
  const screen = 'Status line\n' + 'word '.repeat(20) + '\n' + 'Y'.repeat(85);
  const { get } = await serve(t, { screen });
  const page = (await get('coding/thread?h=session-0&n=10')).data;
  aligned(page);
  assert.deepEqual(page.lines, ['Status line', 'word '.repeat(15) + 'word', 'word '.repeat(3) + 'word', 'Y'.repeat(80), 'Y'.repeat(5)]);
  assert.equal(page.who, '?????');
  assert.equal(page.join, '--+-=');
});

test('screen text alone keeps formatMessages roles when history is unavailable', async t => {
  const screen = ['/ On the screen', '  second screen line', '> Shown reply'].join('\n');
  const { get } = await serve(t, { screen, historyError: true });
  const page = (await get('coding/thread?h=session-0')).data;
  aligned(page);
  assert.deepEqual(page.lines, ['On the screen', 'second screen line', 'Shown reply']);
  assert.equal(page.who, 'UuA');
  assert.equal(page.join, '---');

  const { get: getScreen } = await serve(t, {
    screen,
    history: '/ Only in history\n> Not shown\n',
  });
  const only = (await getScreen('coding/thread?h=session-0')).data;
  aligned(only);
  assert.deepEqual(only.lines, ['On the screen', 'second screen line', 'Shown reply']);
  assert.equal(only.who, 'UuA');
});
