import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import ts from '../app/node_modules/typescript/lib/typescript.js';
import * as bridgeOrigin from '../app/src/bridge-origin.mjs';
import { pairingCode, printPairingCode, NO_ADDRESS_MESSAGE } from '../scripts/pair.mjs';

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

test('pair prints and copies an eho3 code, and never an eho1 code that has no address', () => {
  const code = pairingCode({ ...fixtureSecrets, publicOrigin });
  assert.equal(code, `eho3.${Buffer.from(publicOrigin).toString('base64url')}.secret_1`);
  const lines = [], clipboard = [];
  printPairingCode(code, { print: line => lines.push(line), copy: value => clipboard.push(value) });
  assert(lines.includes(code));
  assert.deepEqual(clipboard, [code]);
  // No address (missing or unusable) and no relay: say what is missing instead of printing a code that cannot work.
  for (const address of [undefined, 'http://invalid.example']) {
    assert.throws(() => pairingCode({ ...fixtureSecrets, publicOrigin: address }), error => {
      assert.equal(error.message, NO_ADDRESS_MESSAGE);
      assert.match(error.message, /Tailscale/);
      assert.match(error.message, /setup/);
      assert.match(error.message, /--origin/);
      assert.doesNotMatch(error.message, /eho1/);
      return true;
    });
  }
});

test('a configured relay remains the fallback when there is no direct address', () => {
  const relay = { getRelayCode: () => 'eho2.route.key' };
  assert.equal(pairingCode({ ...fixtureSecrets, ...relay }), 'eho2.route.key');
  assert.match(pairingCode({ ...fixtureSecrets, ...relay, publicOrigin }), /^eho3\./);
});

test('parse and resolve: eho1 needs an address, eho3 and eho2 carry their own route', async () => {
  const relayOrigin = 'https://relay.example';
  const app = pairing('', noNetwork, relayOrigin);
  const eho1 = app.parseCode('eho1.topic.token');
  // eho1 carries no address: with no typed address and no build origin there is nothing to connect to.
  assert.equal(await app.resolveBase(eho1), null);
  assert.equal(await app.resolveBase(eho1, 'https://typed.example:8443'), 'https://typed.example:8443');
  const eho3 = app.parseCode(`eho3.${Buffer.from(publicOrigin).toString('base64url')}.token`);
  assert.equal(await app.resolveBase(eho3), publicOrigin);
  const key = 'A'.repeat(42) + 'A';
  const eho2 = app.parseCode(`eho2.${key}.${key}`);
  assert.equal(await app.resolveBase(eho2), relayOrigin);
});

test('pairing form texts name the new codes and the plain-words fix in all nine languages', () => {
  for (const lang of ['en', 'de', 'es', 'fr', 'it', 'ja', 'ko', 'zh-Hans', 'zh-Hant']) {
    const text = readFileSync(new URL(`../app/src/i18n/${lang}.ts`, import.meta.url), 'utf8');
    const value = key => text.match(new RegExp(`^  ${key}: (.*),\s*(//.*)?$`, 'm'))?.[1] ?? '';
    assert.match(value('noRelay'), /npm run pair/, `${lang} noRelay`);
    assert.doesNotMatch(value('noRelay'), /origin configured/i, lang);
    assert.match(value('badCode'), /eho2\./, `${lang} badCode`);
    assert.match(value('badCode'), /eho3\./, `${lang} badCode`);
    assert.doesNotMatch(value('badCode'), /eho1/, `${lang} badCode`);
    assert.match(value('codeFormat'), /eho2\..*eho3\.|eho3\..*eho2\./, `${lang} codeFormat`);
    assert(value('addressAdvanced').length > 5, `${lang} addressAdvanced`);
    assert.match(value('addressNote'), /eho1/, `${lang} addressNote`);
    assert.match(value('pairHelp'), /PowerShell/, `${lang} pairHelp`);
    assert.match(value('pairHelp'), /npm run pair/, `${lang} pairHelp`);
  }
});

test('the phone form shows one field by default and the bridge address under Advanced', () => {
  const html = readFileSync(new URL('../app/index.html', import.meta.url), 'utf8');
  const form = html.slice(html.indexOf('<form id="conn">'), html.indexOf('</form>', html.indexOf('<form id="conn">')));
  const details = form.match(/<details class="settings-advanced" id="conn-address-advanced">([\s\S]*?)<\/details>/);
  assert(details, 'bridge address override is a details block');
  assert.doesNotMatch(details[0], /\sopen[\s>]/, 'folded by default');
  assert.match(details[1], /data-i18n="addressAdvanced"/);
  assert.match(details[1], /id="bridge-origin"/);
  // The pairing code is the only input outside the fold.
  assert.deepEqual([...form.replace(details[0], '').matchAll(/<input id="([^"]+)"/g)].map(m => m[1]), ['code']);
  assert.match(form, /data-i18n="codeFormat"/);
});

// --- Address discovery, QR code, folder (pairing-ux2, 2026-12-18). All command output is invented. ---
import { discoverOrigin, installFolder } from '../scripts/pair.mjs';
import { encodeQr, renderQr } from '../scripts/qr-terminal.mjs';

const QR_FIXTURE_HASH = 'e2254b71096d55259e245c2eaa6f3338bd8c1c93ed793fa56da96a3e35265d6c';
const SELF = 'pc-example.tail1234.ts.net';
const serveJson = (extra = {}) => JSON.stringify({
  TCP: { 8443: { HTTPS: true } },
  Web: { [`${SELF}:8443`]: { Handlers: { '/': { Proxy: 'http://127.0.0.1:8787' } } } },
  ...extra,
});
const statusJson = JSON.stringify({ Self: { DNSName: `${SELF}.` } });
const stub = (serve, status = statusJson) => args => (args[0] === 'serve' ? serve : status);

test('discoverOrigin finds the HTTPS serve entry that points at the bridge port', () => {
  assert.equal(discoverOrigin(stub(serveJson())), `https://${SELF}:8443`);
});

test('discoverOrigin works without tailscale status and takes the host from the serve entry', () => {
  assert.equal(discoverOrigin(stub(serveJson(), null)), `https://${SELF}:8443`);
});

test('discoverOrigin ignores entries for other ports, other hosts and non-HTTPS ports', () => {
  const other = JSON.stringify({
    TCP: { 8443: { HTTPS: true }, 8444: {} },
    Web: {
      [`${SELF}:8443`]: { Handlers: { '/': { Proxy: 'http://127.0.0.1:3000' } } },
      [`${SELF}:8444`]: { Handlers: { '/': { Proxy: 'http://127.0.0.1:8787' } } },
      'other.tail1234.ts.net:8443': { Handlers: { '/': { Proxy: 'http://127.0.0.1:8787' } } },
    },
  });
  assert.equal(discoverOrigin(stub(other)), null);
});

test('discoverOrigin returns null when tailscale is missing, fails or prints garbage', () => {
  assert.equal(discoverOrigin(() => null), null);
  assert.equal(discoverOrigin(stub('not json')), null);
  assert.equal(discoverOrigin(stub('{}')), null);
  assert.equal(discoverOrigin(stub('null')), null);
});

test('discoverOrigin prefers 8443 and reads a custom bridge port', () => {
  const two = JSON.stringify({
    TCP: { 8443: { HTTPS: true }, 10000: { HTTPS: true } },
    Web: {
      [`${SELF}:10000`]: { Handlers: { '/': { Proxy: 'http://127.0.0.1:8787' } } },
      [`${SELF}:8443`]: { Handlers: { '/': { Proxy: 'http://localhost:8787' } } },
    },
  });
  assert.equal(discoverOrigin(stub(two)), `https://${SELF}:8443`);
  assert.equal(discoverOrigin(stub(two), 9999), null);
});

test('the no-address message says setup needs administrator and pairing does not', () => {
  assert.match(NO_ADDRESS_MESSAGE, /Setup needs PowerShell as administrator/);
  assert.match(NO_ADDRESS_MESSAGE, /Pairing does not need administrator/);
});

test('installFolder is the repository folder and has no trailing separator', () => {
  const folder = installFolder(new URL('../scripts/pair.mjs', import.meta.url).href);
  assert.ok(!/[\/]$/.test(folder));
  assert.ok(readFileSync(new URL('../package.json', import.meta.url), 'utf8').includes('"pair:where"'));
});

test('printPairingCode prints a QR code only when asked and says how to use it', () => {
  const code = `eho3.${Buffer.from('https://pc.example.ts.net:8443').toString('base64url')}.${'T'.repeat(43)}`;
  const quiet = [];
  printPairingCode(code, { print: line => quiet.push(line), copy() {} });
  assert.ok(!quiet.some(line => /camera|Lens/.test(line)));
  const lines = [];
  printPairingCode(code, { print: line => lines.push(line), copy() {}, qr: true });
  assert.ok(lines.some(line => /camera or Google Lens/.test(line)));
  assert.match(lines.at(-1), /█|▀|▄/);
  assert.equal(lines.filter(line => line === code).length, 1);
});

test('printPairingCode still prints the text code when the QR encoder cannot hold it', () => {
  const lines = [];
  printPairingCode(`eho3.${'x'.repeat(400)}`, { print: line => lines.push(line), copy() {}, qr: true });
  assert.equal(lines.length, 3);
  assert.ok(!lines.some(line => /camera/.test(line)));
});

test('QR encoder: fixed result for a fixed text (checked with OpenCV and the Python qrcode library, 2026-12-18)', () => {
  // The same bytes decoded to the same text in OpenCV's QR decoder, and the matrix equals the Python qrcode result for
  // mask 0 (version 3, level M, byte mode).
  const rows = encodeQr('x'.repeat(40)).map(row => row.map(Number).join(''));
  assert.equal(rows.length, 29);
  const hash = createHash('sha256').update(rows.join('\n')).digest('hex');
  assert.equal(hash, QR_FIXTURE_HASH);
});

test('QR encoder: sizes follow the text length and bad input is rejected', () => {
  assert.equal(encodeQr('HELLO').length, 21);
  assert.equal(encodeQr('x'.repeat(120)).length, 45);
  assert.equal(encodeQr('x'.repeat(213)).length, 57);
  assert.throws(() => encodeQr('x'.repeat(214)), RangeError);
  assert.throws(() => encodeQr(''), TypeError);
  const lines = renderQr(encodeQr('HELLO')).split('\n');
  assert.equal(lines.length, Math.ceil((21 + 8) / 2));
});
