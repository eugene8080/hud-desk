import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { createServer, request as httpRequest } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { createBridge } from '../bridge/server.mjs';
import { createJevIntent } from '../bridge/jev-intent.mjs';
import { appLoader } from './app-loader.mjs';

const key = 'fixture-typesafe-key';
const replacement = 'fixture-replacement-key';
const request = { transcript: 'Bring up my investments', module: 'hud', page: 'HUD home',
  choices: [{ id: 'markets', label: 'Open Markets' }, { id: 'reader', label: 'Open Reader' }, { id: 'UNKNOWN', label: 'Unclear' }] };

async function serve(t, server) {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => { server.close(resolve); server.closeAllConnections(); }));
  return 'http://127.0.0.1:' + server.address().port;
}

async function fixture(t, { timeoutMs, keyFile } = {}) {
  const dir = await mkdtemp(join(tmpdir(), 'jarvis-jev-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  let preset = 'run';
  const requests = [];
  const origin = await serve(t, createServer(async (req, res) => {
    let raw = '';
    for await (const chunk of req) raw += chunk;
    const body = JSON.parse(raw);
    requests.push({ path: req.url, method: req.method, authorization: req.headers.authorization, body });
    if (preset === 'hang') return;
    if (preset === 'denied') {
      res.writeHead(429);
      res.end('Provider error that echoes ' + req.headers.authorization);
      return;
    }
    const probabilities = Object.fromEntries(Object.keys(body.questions.command.criteria).map(id => [id, 0]));
    Object.assign(probabilities, preset === 'stock' ? { STOCK_1: .98, STOCK_2: .01, NONE_OF_THE_ABOVE: .01 }
      : preset === 'close' ? { markets: .52, reader: .46, UNKNOWN: .02 }
      : { markets: .98, reader: .01, UNKNOWN: .01 });
    const answer = { type: 'choice', choice: preset === 'stock' ? 'STOCK_1' : preset === 'wrong-id' ? 'delete' : 'markets',
      probabilities, confidence: preset === 'close' ? .31 : .95 };
    if (preset === 'invalid-distribution') answer.probabilities.reader = .8;
    res.setHeader('content-type', 'application/json');
    const companions = body.questions.market ? {
      market: { type: 'choice', choice: 'UNSPECIFIED', confidence: .9,
        probabilities: Object.fromEntries(Object.keys(body.questions.market.criteria).map(id => [id, id === 'UNSPECIFIED' ? 1 : 0])) },
      names_company: { type: 'noul', noul: .97 },
    } : {};
    res.end(JSON.stringify({ answers: { command: answer, ...companions } }));
  }));
  const file = keyFile ?? join(dir, 'key');
  const options = { keyFile: file, timeoutMs, transport: (url, init) => {
    assert.equal(url, 'https://api.typesafe.ai/v1/systemone');
    assert.equal(init.redirect, 'error');
    return fetch(origin + new URL(url).pathname, init);
  } };
  return { dir, file, requests, choosePreset: value => { preset = value; }, options, jev: createJevIntent(options) };
}

test('Jev sends one authenticated Choice and keeps the key and call count on the bridge', async t => {
  const { jev, file, options, requests, choosePreset } = await fixture(t);
  assert.deepEqual(await jev.settings(), { saved: false, calls: 0 });
  assert.deepEqual(await jev.decide(request), { result: null, calls: 0, reason: 'missing-key' });
  assert.deepEqual(await jev.save({ key: ' ' + key + ' ' }), { saved: true, calls: 0 });
  assert.equal(await readFile(file, 'utf8'), key);

  const { understandVoice } = appLoader()('voice-intent');
  const screen = { module: 'hud', page: 'HUD home', commands: new Set(['markets', 'reader']), targets: [] };
  const provider = async input => (await jev.decide(input)).result;
  const run = await understandVoice(request.transcript, screen, provider, false);
  assert.equal(run.kind, 'run');
  assert.equal(run.choice.action, 'markets');
  const [sent] = requests;
  assert.equal(sent.path, '/v1/systemone');
  assert.equal(sent.method, 'POST');
  assert.equal(sent.authorization, 'Bearer ' + key);
  assert.equal(sent.body.model, 'jev-latest');
  assert.deepEqual(sent.body.state, { transcript: request.transcript, module: request.module, page: request.page });
  assert.equal(sent.body.questions.command.type, 'choice');
  // MARKETS_LOOKUP (2026-12-16): a price question about one instrument, offered whenever Markets is a module.
  assert.deepEqual(Object.keys(sent.body.questions.command.criteria).sort(), ['MARKETS_LOOKUP', 'UNKNOWN', 'markets', 'reader']);
  assert.ok(!JSON.stringify(sent.body).includes(key));

  choosePreset('close');
  assert.equal((await understandVoice(request.transcript, screen, provider, false)).kind, 'confirm');
  assert.deepEqual(await jev.save({ key: replacement }), { saved: true, calls: 2 });
  const restarted = createJevIntent(options);
  assert.deepEqual(await restarted.settings(), { saved: true, calls: 0 });
  const decision = await restarted.decide(request);
  assert.equal(decision.calls, 1);
  assert.equal(decision.result.confidence, 52);
  assert.equal(requests.at(-1).authorization, 'Bearer ' + replacement);
  assert.deepEqual(await restarted.save({ key: null }), { saved: false, calls: 1 });
  assert.deepEqual(await restarted.decide(request), { result: null, calls: 1, reason: 'missing-key' });
  await assert.rejects(readFile(file), { code: 'ENOENT' });
});

test('Jev counts a stock listing Choice with the same saved key and its own none option', async t => {
  const { jev, requests, choosePreset } = await fixture(t);
  await jev.save({ key });
  choosePreset('stock');
  const { understandStock } = appLoader()('voice-intent');
  const alphabet = { symbol: 'GOOG US Equity', name: 'Alphabet Class C' };
  const verdict = await understandStock('Alphabet class C', [alphabet, { symbol: 'GOOGL US Equity', name: 'Alphabet Class A' }],
    { watchlist: [alphabet.symbol] }, async input => (await jev.decide(input)).result);
  assert.equal(verdict.match, alphabet);
  assert.equal(verdict.market, 'UNSPECIFIED');
  assert.equal(verdict.namesCompany, 97);
  // One System One call carries all three questions on the same state.
  assert.deepEqual(await jev.settings(), { saved: true, calls: 1 });
  const { state, questions } = requests[0].body;
  assert.equal(state.transcript, 'Alphabet class C');
  assert.deepEqual(Object.keys(questions), ['command', 'market', 'names_company']);
  assert.equal(questions.command.type, 'choice');
  assert.match(questions.command.instructions, /NONE_OF_THE_ABOVE/);
  assert.match(questions.command.criteria.STOCK_1, /GOOG US Equity.*watchlist yes/);
  assert.equal(Object.keys(questions.command.criteria).length, 3);
  assert.equal(questions.market.type, 'choice');
  assert.match(questions.market.criteria.SW, /Swiss/);
  assert.ok(Object.hasOwn(questions.market.criteria, 'UNSPECIFIED'));
  assert.equal(questions.names_company.type, 'noul');
  assert.match(questions.names_company.instructions, /company/);
  // Market options only travel with a stock request, and a bad market list is refused before any call.
  assert.equal((await jev.decide({ ...request, markets: [{ id: 'US', label: 'US' }, { id: 'UNSPECIFIED', label: 'none' }] })).reason, 'invalid');
  assert.equal((await jev.decide({ ...requests[0].body.state, choices: Object.entries(questions.command.criteria)
    .map(([id, label]) => ({ id, label })), markets: [{ id: 'us', label: 'lower case' }] })).reason, 'invalid');
  assert.deepEqual(await jev.settings(), { saved: true, calls: 1 });
});

test('Jev rejects requests outside the Choice limit and falls back on malformed replies, denial or timeout', async t => {
  const { jev, requests, choosePreset } = await fixture(t, { timeoutMs: 750 });
  assert.ok((await jev.save({ key: 'bad\nheader' })).error);
  await jev.save({ key });
  const choices = [...request.choices, ...Array.from({ length: 252 }, (_, i) => ({ id: 'extra_' + i, label: 'Extra option' }))];
  assert.deepEqual(await jev.decide({ ...request, choices: [...choices, { id: 'one_more', label: 'Too many' }] }),
    { result: null, calls: 0, reason: 'invalid' });
  assert.deepEqual(await jev.decide({ ...request, choices: [request.choices[0], request.choices[0], request.choices[2]] }),
    { result: null, calls: 0, reason: 'invalid' });
  assert.equal((await jev.decide({ ...request, choices })).result.first, 'markets');
  assert.equal(Object.keys(requests[0].body.questions.command.criteria).length, 255);
  const failures = [['wrong-id', 'invalid'], ['invalid-distribution', 'invalid'], ['denied', 'http', 429], ['hang', 'timeout']];
  for (const [i, [kind, reason, status]] of failures.entries()) {
    choosePreset(kind);
    assert.deepEqual(await jev.decide(request), { result: null, calls: i + 2, reason, ...(status && { status }) });
  }
  assert.equal(requests.length, 5);
});

test('bridge Jev routes require direct private pairing and return only safe status and scores', async t => {
  const { jev, dir, requests, choosePreset } = await fixture(t);
  const token = 'fixture-pairing-token';
  const origin = await serve(t, createBridge({
    token, jevIntent: jev, privateHosts: ['127.0.0.1'], mailConfig: null, beeperConfig: null,
    readerConfig: { enabled: false }, localAgentsConfig: { enabled: false }, widgetConfig: { enabled: false },
    localCloudOptions: { dir }, orcaClient: { listThreads: async () => [] },
    wakeWordFactory: () => ({ available: () => true, close: () => {} }),
  }));
  const path = '/api/wake-intent/jev';
  const get = (url, headers = {}) => fetch(origin + url, { headers: { Authorization: 'Bearer ' + token, ...headers } });
  const post = (url, body, headers = {}) => fetch(origin + url, {
    method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json', ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
  assert.equal((await get(path + '/key', { Authorization: '' })).status, 401);
  const wrongHost = await new Promise((resolve, reject) => {
    const req = httpRequest(origin + path + '/key', { headers: { Host: 'relay.example.org', Authorization: 'Bearer ' + token } },
      res => { res.resume(); resolve(res.statusCode); });
    req.on('error', reject);
    req.end();
  });
  assert.equal(wrongHost, 403);
  assert.equal((await get(path + '/key', { 'Tailscale-Funnel-Request': 'true' })).status, 403);
  const malformed = await post(path + '/key', '{ ' + key);
  assert.equal(malformed.status, 400);
  assert.ok(!(await malformed.text()).includes(key));
  const saved = await post(path + '/key', { key });
  assert.equal(saved.headers.get('Cache-Control'), 'no-store');
  assert.deepEqual(await saved.json(), { saved: true, calls: 0 });
  assert.equal((await (await get('/api/capabilities')).json()).wakeJev, true);
  const decided = await post(path, request);
  assert.deepEqual(await decided.json(), { result: { first: 'markets', second: 'reader', confidence: 98, alternative: 1 }, calls: 1 });
  assert.deepEqual(await (await get(path + '/key')).json(), { saved: true, calls: 1 });
  choosePreset('denied');
  assert.deepEqual(await (await post(path, request)).json(), { result: null, calls: 2, reason: 'http', status: 429 });
  assert.equal(requests.length, 2);
});
