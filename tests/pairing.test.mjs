import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import ts from '../app/node_modules/typescript/lib/typescript.js';
import * as bridgeOrigin from '../app/src/bridge-origin.mjs';
import { pairingCode, printPairingCode } from '../scripts/pair.mjs';

function pairing(origin, fetch, relayOrigin = '') {
  const exports = {};
  const source = ts.transpileModule(readFileSync(new URL('../app/src/pairing.ts', import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  vm.runInNewContext(source, {
    exports, __BRIDGE_ORIGIN__: origin, __RELAY_ORIGIN__: relayOrigin, fetch, atob, btoa,
    require: name => name === './bridge-origin.mjs' ? bridgeOrigin : undefined,
  });
  return exports;
}
const noNetwork = () => { throw new Error('Unexpected network request'); };

test('beta connects to its whitelisted Tailscale origin without any discovery request', async () => {
  const api = pairing('https://pc.example:8443', noNetwork);
  assert.equal(await api.resolveBase({ topic: 'private', token: 'secret' }), 'https://pc.example:8443');
});

test('a build without an origin resolves to nothing and never asks a discovery service', async () => {
  const api = pairing('', noNetwork);
  assert.equal(await api.resolveBase({ topic: 'private', token: 'secret' }), null);
  assert.deepEqual({ ...api.parseCode('eho1.topic-1.token_2') }, { topic: 'topic-1', token: 'token_2' });
  assert.equal(api.parseCode('not a code'), null);
});

test('the app manifest ships no origin: no bridge, tunnel, discovery or quotes origin', () => {
  // A listed bridge origin would publish the developer's PC and tailnet names in every public package.
  // Each user's address comes from their pairing code (eho3) or the Bridge address field.
  const manifest = JSON.parse(readFileSync(new URL('../app/app.json', import.meta.url), 'utf8'));
  const network = manifest.permissions.find(p => p.name === 'network');
  // [] (coordinator 2026-12-10): Even's docs say anything not listed is blocked and do not say what [] does; HUD Desk
  // reaches each user's bridge with [], so a listed quotes origin could cut every bridge off. Twelve Data is checked
  // on an installed beta with [] first (docs/markets.md 'Twelve Data in HUD Desk').
  assert.deepEqual(network.whitelist ?? [], []);
  assert.doesNotMatch(JSON.stringify(manifest), /ts\.net|pscap/i);
});

test('a packer defaulting the bridge to the first whitelist entry cannot send a pair token to Twelve Data', async () => {
  const app = pairing('https://api.twelvedata.com', noNetwork);
  const code = { topic: 'fixture', token: 'invented-pair-token' };
  assert.equal(await app.resolveBase(code), null);
  assert.equal(await app.resolveBase(code, 'https://bridge.example.org'), 'https://bridge.example.org');
});

test('eho2 resolves only to the configured relay and requires canonical key bytes', async () => {
  const id = Buffer.alloc(32, 10).toString('base64url');
  const key = Buffer.alloc(32, 20).toString('base64url');
  const code = `eho2.${id}.${key}`;
  const direct = 'https://pc.example:8443';
  const origin = 'https://relay.example';
  const app = pairing(direct, noNetwork, origin);
  assert.equal(await app.resolveBase(app.parseCode(code)), origin);
  assert.equal(await app.resolveBase(app.parseCode('eho1.topic.token')), direct);
  assert.equal(await pairing(direct, noNetwork).resolveBase(app.parseCode(code)), null);
  assert.equal(app.parseCode(code + '='), null);
  assert.equal(app.parseCode(code.slice(0, -1) + 'B'), null);
});

// 2026-11-27: a bridge address typed on the phone, used instead of the build's origin for eho1 codes.
test('a typed bridge address must be a bare HTTPS origin and wins over the build origin', async () => {
  const api = pairing('https://pc.example:8443', noNetwork);
  assert.equal(api.parseOrigin('https://Their-PC.tail1234.ts.net:8443/'), 'https://their-pc.tail1234.ts.net:8443');
  assert.equal(api.parseOrigin('https://relay.example.com:443'), 'https://relay.example.com');
  for (const bad of ['http://pc.example:8443', 'https://pc.example/path', 'https://user@pc.example', 'https://pc.example:99999',
    'https://localhost:8443', 'https://pc.example?x=1', 'pc.example:8443', 'javascript:alert(1)', '']) {
    assert.equal(api.parseOrigin(bad), null, bad);
  }
  const direct = { topic: 'private', token: 'secret' };
  assert.equal(await api.resolveBase(direct, 'https://their-pc.tail1234.ts.net:8443'), 'https://their-pc.tail1234.ts.net:8443');
  assert.equal(await api.resolveBase(direct, 'not an address'), 'https://pc.example:8443');
  assert.equal(await api.resolveBase(direct, ''), 'https://pc.example:8443');
});

const fixtureSecrets = { getTopic: () => 'fixture', getToken: () => 'secret_1' };
const publicOrigin = 'https://pc.tailnet.ts.net:8444';

test('eho3 round-trips a canonical HTTPS origin and respects the address precedence', async () => {
  const buildOrigin = 'https://build.example:8443';
  const app = pairing(buildOrigin, noNetwork);
  const code = pairingCode({ ...fixtureSecrets, publicOrigin: ' https://PC.Tailnet.ts.net:8444/ ' });
  const direct = app.parseCode(code);
  assert.deepEqual({ ...direct }, { topic: '', token: 'secret_1', origin: publicOrigin });
  assert.equal(await app.resolveBase(direct), publicOrigin);
  assert.equal(await app.resolveBase(direct, 'https://typed.example:10000'), 'https://typed.example:10000');
  assert.equal(await app.resolveBase(direct, 'invalid address'), publicOrigin);
  assert.equal(await app.resolveBase(app.parseCode('eho1.fixture.secret_1')), buildOrigin);
});

test('eho3 rejects invalid addresses and malformed base64url', () => {
  const app = pairing('', noNetwork);
  for (const origin of ['http://pc.example', 'https://pc.example/path', 'https://localhost', 'https://pc.example:0',
    'https://pc.example#fragment', 'https://user@pc.example', 'https://pc.example:65536']) {
    assert.equal(app.parseCode(`eho3.${Buffer.from(origin).toString('base64url')}.token`), null, origin);
    assert.throws(() => pairingCode({ ...fixtureSecrets, publicOrigin, origin }), /--origin requires/);
  }
  assert.equal(app.parseCode('eho3.a.token'), null);
  // The last character may differ in pad bits only, which forgiving decoders ignore.
  const canonical = Buffer.from('https://a.b').toString('base64url');
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  const noncanonical = canonical.slice(0, -1) + alphabet[alphabet.indexOf(canonical.at(-1)) + 1];
  assert.equal(app.parseCode(`eho3.${canonical}.token`).origin, 'https://a.b');
  assert.equal(app.parseCode(`eho3.${noncanonical}.token`), null);
  const code = pairingCode({ ...fixtureSecrets, publicOrigin, origin: 'https://override.example:443' });
  assert.equal(app.parseCode(code).origin, 'https://override.example');
});

test('pair prints and copies the same code with and without publicOrigin', () => {
  for (const address of [undefined, 'http://invalid.example', publicOrigin]) {
    const code = pairingCode({ ...fixtureSecrets, publicOrigin: address });
    assert.equal(code, address === publicOrigin
      ? `eho3.${Buffer.from(publicOrigin).toString('base64url')}.secret_1`
      : 'eho1.fixture.secret_1');
    const lines = [], clipboard = [];
    printPairingCode(code, { print: line => lines.push(line), copy: value => clipboard.push(value) });
    assert(lines.includes(code));
    assert.deepEqual(clipboard, [code]);
  }
});

test('a configured relay remains the fallback when there is no direct address', () => {
  const relay = { getRelayCode: () => 'eho2.route.key' };
  assert.equal(pairingCode({ ...fixtureSecrets, ...relay }), 'eho2.route.key');
  assert.match(pairingCode({ ...fixtureSecrets, ...relay, publicOrigin }), /^eho3\./);
});
