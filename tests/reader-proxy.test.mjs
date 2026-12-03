// The cloud engines' proxy (Eugene, 2026-11-30: "is that claude process being run within my SSH proxy ?
// I want it through the proxy"). The bridge passes the proxy itself to every Claude and Codex run:
// reader.cloudProxy, else PcSettings AiRouting route.json, else Claude Code's settings.json env, else none;
// and refuses a run when the proxy does not accept a connection (never sent directly). Stub engines record
// the environment they were given; no model is called and no real proxy is used (the proxies here are
// local listeners). Tests pass routeFile: null so a real PcSettings file cannot change the fixture.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:net';
import { EventEmitter, once } from 'node:events';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createReader } from '../bridge/reader.mjs';
import { createEngines, NO_PROXY, proxyEnv, proxyFromUrl, proxyReachable, resolveCloudProxy } from '../bridge/reader-engines.mjs';
import { makePdf } from './pdf-fixture.mjs';
import { records, serve, stub, tempDir } from './reader-helpers.mjs';

const q = text => new URLSearchParams(text);
// A value from an environment the stub saw, by name in any case (Windows keeps one of HTTPS_PROXY and
// https_proxy: its variable names ignore case).
const envValue = (env, name) => Object.entries(env).find(([key]) => key.toUpperCase() === name)?.[1];

// A Claude Code settings.json with the given env block.
function claudeSettings(t, env) {
  const file = join(tempDir(t), 'settings.json');
  writeFileSync(file, JSON.stringify({ env, permissions: { allow: [] } }));
  return file;
}
// A listener that accepts connections as a stand-in for the proxy's port.
async function listening(t) {
  const server = createServer(socket => socket.destroy()).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  return server.address().port;
}

test('the proxy comes from reader.cloudProxy, else PcSettings AiRouting, else Claude Code\'s settings env, else none', async t => {
  const settings = claudeSettings(t, { HTTP_PROXY: 'http://127.0.0.1:1111', ALL_PROXY: 'socks5://127.0.0.1:2222', HTTPS_PROXY: 'http://127.0.0.1:18889', NO_PROXY: 'localhost' });
  const none = { routeFile: null };
  // The settings' HTTPS_PROXY first when AiRouting is skipped.
  assert.deepEqual(await resolveCloudProxy({ settingsFile: settings, ...none }).then(r => [r.from, r.proxy.address, r.proxy.url]),
    ['claude-settings', '127.0.0.1:18889', 'http://127.0.0.1:18889']);
  // ALL_PROXY next, but only an http(s) URL counts (a socks5 one is passed over), then HTTP_PROXY.
  const noHttps = claudeSettings(t, { ALL_PROXY: 'socks5://127.0.0.1:2222', HTTP_PROXY: 'http://127.0.0.1:1111' });
  assert.equal((await resolveCloudProxy({ settingsFile: noHttps, ...none })).proxy.address, '127.0.0.1:1111');
  const all = claudeSettings(t, { ALL_PROXY: 'https://proxy.example.test', HTTP_PROXY: 'http://127.0.0.1:1111' });
  assert.equal((await resolveCloudProxy({ settingsFile: all, ...none })).proxy.address, 'proxy.example.test:443');
  // reader.cloudProxy wins over the settings; false means direct; a value that is not http(s) blocks.
  assert.deepEqual(await resolveCloudProxy({ configured: 'http://user:secret@10.1.2.3:3128', settingsFile: settings, ...none }).then(r => [r.from, r.proxy.address]),
    ['config', '10.1.2.3:3128'], 'the address never carries the user name or password');
  assert.deepEqual(await resolveCloudProxy({ configured: false, settingsFile: settings, ...none }), { proxy: null, from: 'config' });
  assert.deepEqual(await resolveCloudProxy({ configured: 'socks5://127.0.0.1:2222', settingsFile: settings, ...none }), { proxy: null, from: 'config', invalid: true });
  // No settings file, or one without a proxy: none.
  assert.deepEqual(await resolveCloudProxy({ settingsFile: join(tempDir(t), 'missing.json'), ...none }), { proxy: null, from: 'none' });
  assert.deepEqual(await resolveCloudProxy({ settingsFile: claudeSettings(t, { OTHER: '1' }), ...none }), { proxy: null, from: 'none' });
  assert.equal(proxyFromUrl('not a url'), null);
  assert.equal(proxyFromUrl('http://[::1]:8080').host, '::1');
  // PcSettings AiRouting wins over Claude settings; loopback + expectedExitIp required; auth in the URL is refused.
  const route = join(tempDir(t), 'route.json');
  writeFileSync(route, JSON.stringify({ proxyUrl: 'http://127.0.0.1:18889', expectedExitIp: '203.0.113.10' }));
  assert.deepEqual(await resolveCloudProxy({ settingsFile: settings, routeFile: route }).then(r => [r.from, r.proxy.address]),
    ['ai-route', '127.0.0.1:18889']);
  writeFileSync(route, JSON.stringify({ proxyUrl: 'http://user:secret@127.0.0.1:18889', expectedExitIp: '203.0.113.10' }));
  assert.deepEqual(await resolveCloudProxy({ settingsFile: settings, routeFile: route }).then(r => [r.from, r.proxy.address]),
    ['claude-settings', '127.0.0.1:18889']);
  writeFileSync(route, JSON.stringify({ proxyUrl: 'http://203.0.113.9:18889', expectedExitIp: '203.0.113.10' }));
  assert.equal((await resolveCloudProxy({ settingsFile: join(tempDir(t), 'missing.json'), routeFile: route })).from, 'none');
});

test('the child environment carries the proxy under every name, loopback direct; without one it is the bridge\'s own', () => {
  const proxy = proxyFromUrl('http://127.0.0.1:18889');
  const env = proxyEnv(proxy, { PATH: 'x' });
  for (const name of ['HTTPS_PROXY', 'HTTP_PROXY', 'ALL_PROXY', 'https_proxy', 'http_proxy', 'all_proxy']) assert.equal(env[name], 'http://127.0.0.1:18889', name);
  assert.equal(env.NO_PROXY, NO_PROXY);
  assert.equal(env.no_proxy, 'localhost,127.0.0.1,::1');
  assert.equal(env.PATH, 'x');
  assert.deepEqual(proxyEnv(null, { PATH: 'x' }), { PATH: 'x' });
});

test('the reachability check opens a TCP connection to the proxy\'s host and port, with a short time limit', async t => {
  const open = await listening(t);
  assert.equal(await proxyReachable({ host: '127.0.0.1', port: open }), true);
  const socket = new EventEmitter();
  socket.destroy = t.mock.fn();
  const address = { host: '192.0.2.1', port: 9 };
  const refused = proxyReachable(address, 150, () => socket);
  socket.emit('error', Object.assign(new Error('Connection refused'), { code: 'ECONNREFUSED' }));
  assert.equal(await refused, false);
  assert.equal(socket.destroy.mock.callCount(), 1);

  // Verify the deadline with a clock the test controls.
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const silent = new EventEmitter();
  silent.destroy = t.mock.fn();
  const timedOut = proxyReachable(address, 150, () => silent);
  t.mock.timers.tick(149);
  assert.equal(silent.destroy.mock.callCount(), 0);
  t.mock.timers.tick(1);
  assert.equal(silent.destroy.mock.callCount(), 1);
  assert.equal(await timedOut, false);
});

test('Claude and Codex runs both get the proxy variables; the log names the proxy\'s host and port only', async t => {
  const port = await listening(t);
  const record = join(tempDir(t), 'runs.jsonl');
  const lines = [];
  // Unauthenticated loopback URL: Cursor's NODE_OPTIONS proxy guard refuses user:pass in the child env.
  // Credential redaction of host:port is covered by resolveCloudProxy above.
  const engines = createEngines({ claude: true, codex: true, cloudProxy: `http://127.0.0.1:${port}` },
    { commands: { claude: stub('claude', record), codex: stub('codex', record) }, agentCli: () => null, log: line => lines.push(line),
      claudeSettingsFile: join(tempDir(t), 'missing.json'), routeFile: null });
  const pdf = makePdf([[{ text: 'Proxy words.', y: 700 }]]);
  await engines.claude(pdf);
  await engines.codex(pdf);
  const runs = records(record);
  assert.deepEqual(runs.map(run => run.mode), ['claude', 'codex']);
  for (const run of runs) {
    for (const name of ['HTTPS_PROXY', 'HTTP_PROXY', 'ALL_PROXY']) assert.equal(envValue(run.proxy, name), `http://127.0.0.1:${port}`, `${run.mode} ${name}`);
    assert.equal(envValue(run.proxy, 'NO_PROXY'), 'localhost,127.0.0.1,::1');
  }
  assert.deepEqual(lines, [`claude run via proxy 127.0.0.1:${port}`, `codex run via proxy 127.0.0.1:${port}`]);
  assert.deepEqual(await engines.cloudProxy(), { proxy: `127.0.0.1:${port}`, from: 'config' });
});

test('a proxy that does not accept a connection: the run is refused (proxy not reachable), never sent directly', async t => {
  const record = join(tempDir(t), 'runs.jsonl');
  const lines = [];
  const port = 18889;
  const engines = createEngines({ claude: true, codex: true, cloudProxy: `http://127.0.0.1:${port}` },
    { commands: { claude: stub('claude', record), codex: stub('codex', record) }, agentCli: () => null, log: line => lines.push(line),
      reachable: async proxy => {
        assert.deepEqual([proxy.host, proxy.port], ['127.0.0.1', port]);
        return false;
      } });
  const pdf = makePdf([[{ text: 'Blocked words.', y: 700 }]]);
  await assert.rejects(engines.claude(pdf), { code: 'proxy not reachable' });
  await assert.rejects(engines.codex(pdf), { code: 'proxy not reachable' });
  assert.deepEqual(records(record), [], 'nothing ran');
  assert.deepEqual(lines, [`claude not run: proxy 127.0.0.1:${port} not reachable`, `codex not run: proxy 127.0.0.1:${port} not reachable`]);
  // Through the Reader: the document fails with the reason; nothing was sent.
  const reader = createReader({ folder: false }, { dir: tempDir(t), engines, log: () => {} });
  t.after(() => reader.close());
  const added = await reader.routes['POST /api/reader/upload'](q('name=Deck.pdf'), pdf);
  await reader.idle();
  const result = await reader.routes['POST /api/reader/convert'](null, { id: added.id, engine: 'claude' });
  await reader.idle();
  const versions = (await reader.routes['GET /api/reader/list'](q('page=0'))).items;
  const tried = versions.find(item => item.id === (result.id ?? added.id));
  assert.deepEqual([tried.status, tried.error], ['failed', 'proxy not reachable']);
  assert.deepEqual(records(record), []);
  // A reader.cloudProxy that is not an http(s) URL blocks the runs too.
  const invalid = createEngines({ claude: true, codex: false, cloudProxy: 'socks5://127.0.0.1:1080' }, { commands: { claude: stub('claude', record) }, agentCli: () => null });
  await assert.rejects(invalid.claude(pdf), { code: 'reader.cloudProxy is not an http(s) URL' });
  assert.deepEqual(await invalid.cloudProxy(), { proxy: null, from: 'config', invalid: true });
});

test('without a proxy (reader.cloudProxy false): the runs go direct and the log says so', async t => {
  const record = join(tempDir(t), 'runs.jsonl');
  const lines = [];
  const settings = claudeSettings(t, { HTTPS_PROXY: 'http://127.0.0.1:18889' });
  const engines = createEngines({ claude: true, codex: false, cloudProxy: false }, { commands: { claude: stub('claude', record) }, agentCli: () => null,
    claudeSettingsFile: settings, routeFile: null, log: line => lines.push(line), reachable: () => assert.fail('no check without a proxy') });
  await engines.claude(makePdf([[{ text: 'Direct words.', y: 700 }]]));
  assert.deepEqual(lines, ['claude run direct (no proxy)']);
  assert.equal(envValue(records(record)[0].proxy, 'HTTPS_PROXY'), process.env.HTTPS_PROXY ?? process.env.https_proxy, 'the bridge\'s own environment');
});

test('the capability and the settings answer say which proxy the cloud runs use (host:port, from Claude Code\'s settings)', async t => {
  const settings = claudeSettings(t, { HTTPS_PROXY: 'http://user:secret@127.0.0.1:18889' });
  const { get } = await serve(t, { readerOptions: { dir: tempDir(t), log: () => {}, claudeSettingsFile: settings, routeFile: null, agentCli: () => null } });
  const capabilities = (await get('/api/capabilities')).data;
  assert.deepEqual(capabilities.readerCloudProxy, { proxy: '127.0.0.1:18889', from: 'claude-settings' });
  assert.deepEqual((await get('/api/reader/settings')).data.cloudProxy, { proxy: '127.0.0.1:18889', from: 'claude-settings' });
  assert.equal(JSON.stringify(capabilities).includes('secret'), false);
  // No proxy anywhere: direct.
  const direct = await serve(t, { readerOptions: { dir: tempDir(t), log: () => {}, claudeSettingsFile: join(tempDir(t), 'missing.json'), routeFile: null } });
  assert.deepEqual((await direct.get('/api/capabilities')).data.readerCloudProxy, { proxy: null, from: 'none' });
});
