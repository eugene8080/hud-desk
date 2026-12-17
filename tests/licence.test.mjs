// Premium HUD style licences (docs/premium-licence.md):
// Ed25519 verification (Web Crypto + pure-JS RFC 8032 fallback + RFC 8032 §7.1 vectors),
// CLI keygen tool (init/issue/verify, never prints private key), payload round-trip, tamper/kid/expiry/pack
// limits, phone lock UI & Licence row, glasses unlocked-only menu & locked fallback, zero log/bridge leaks,
// nine-language i18n coverage, and HUD_PRIVATE_STYLES=0 public build verification.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createPrivateKey, generateKeyPairSync, sign } from 'node:crypto';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { appLoader } from './app-loader.mjs';
import { loadI18n } from './load-i18n.mjs';
import { encodeToken, initKeypair, issueKey, rawPublicKeyFromSpki, verifyKey } from '../scripts/licence-keygen.mjs';

const { parseHTML } = createRequire(import.meta.url)('linkedom');
const ROOT = fileURLToPath(new URL('../', import.meta.url));
const APP_DIR = join(ROOT, 'app');
const KEYGEN = join(ROOT, 'scripts', 'licence-keygen.mjs');
const INDEX_HTML = readFileSync(join(APP_DIR, 'index.html'), 'utf8');

const loadApp = (globals = {}) => appLoader({ globals: { crypto: globalThis.crypto, TextDecoder, ...globals } });
const lic = loadApp()('licence.ts');
const licNoCrypto = appLoader({ globals: { crypto: undefined, TextDecoder: undefined } })('licence.ts');
const demoMode = loadApp()('demo-mode.ts');
const { exports: i18n } = loadI18n();

const plain = v => JSON.parse(JSON.stringify(v));
const hex = s => Uint8Array.from(Buffer.from(s.replace(/\s+/g, ''), 'hex'));

function makeEphemeralKeypair(kid = 'test-k1') {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  const rawPub = rawPublicKeyFromSpki(publicKey.export({ format: 'der', type: 'spki' }));
  return {
    kid,
    privateKey,
    publicKeyB64: rawPub.toString('base64url'),
    keys: [{ kid, publicKey: rawPub.toString('base64url') }],
  };
}

function makeSignedToken(payload, privateKey) {
  return encodeToken(payload, privateKey);
}

// ---- RFC 8032 Section 7.1 test vectors -----------------------------------------------------------------

test('Ed25519 pure-JS and Web Crypto verifiers match RFC 8032 Section 7.1 vectors and reject bad encodings', async () => {
  const vectors = [
    {
      name: 'TEST 1 (empty message)',
      pub: 'd75a980182b10ab7d54bfed3c964073a0ee172f3daa62325af021a68f707511a',
      msg: '',
      sig: 'e5564300c360ac729086e2cc806e828a84877f1eb8e5d974d873e06522490155'
        + '5fb8821590a33bacc61e39701cf9b46bd25bf5f0595bbe24655141438e7a100b',
    },
    {
      name: 'TEST 2 (1-byte 0x72)',
      pub: '3d4017c3e843895a92b70aa74d1b7ebc9c982ccf2ec4968cc0cd55f12af4660c',
      msg: '72',
      sig: '92a009a9f0d4cab8720e820b5f642540a2b27b5416503f8fb3762223ebdb69da'
        + '085ac1e43e15996e458f3613d0f11d8c387b2eaeb4302aeeb00d291612bb0c00',
    },
    {
      name: 'TEST 3 (2-byte 0xaf82)',
      pub: 'fc51cd8e6218a1a38da47ed00230f0580816ed13ba3303ac5deb911548908025',
      msg: 'af82',
      sig: '6291d657deec24024827e69c3abe01a30ce548a284743a445e3680d7db5ac3ac'
        + '18ff9b538d16f290ae67f760984dc6594a7c15e9716ed28dc027beceea1ec40a',
    },
    {
      name: 'TEST SHA(abc)',
      pub: 'ec172b93ad5e563bf4932c70e1245034c35467ef2efd4d64ebf819683467e2bf',
      msg: 'ddaf35a193617abacc417349ae20413112e6fa4e89a97ea20a9eeee64b55d39a'
        + '2192992a274fc1a836ba3c23a3feebbd454d4423643ce80e2a9ac94fa54ca49f',
      sig: 'dc2a4459e7369633a52b1bf277839a00201009a3efbf3ecb69bea2186c26b589'
        + '09351fc9ac90b3ecfdfbc7c66431e0303dca179c138ac17ad9bef1177331a704',
    },
  ];
  for (const v of vectors) {
    const pub = hex(v.pub), msg = hex(v.msg), sig = hex(v.sig);
    assert.equal(await lic.verifyEd25519(sig, msg, pub, 'webcrypto'), true, `webcrypto ${v.name}`);
    assert.equal(await lic.verifyEd25519(sig, msg, pub, 'pure'), true, `pure ${v.name}`);
    assert.equal(await licNoCrypto.verifyEd25519(sig, msg, pub, 'auto'), true, `pure+pureSHA512 ${v.name}`);
    // Flip a bit in signature -> rejected in all modes.
    const badSig = new Uint8Array(sig);
    badSig[63] ^= 1;
    assert.equal(await lic.verifyEd25519(badSig, msg, pub, 'webcrypto'), false, `bad webcrypto ${v.name}`);
    assert.equal(await lic.verifyEd25519(badSig, msg, pub, 'pure'), false, `bad pure ${v.name}`);
    assert.equal(await licNoCrypto.verifyEd25519(badSig, msg, pub, 'auto'), false, `bad pure+pureSHA512 ${v.name}`);
  }
  // Reject non-canonical S >= L (malleability guard).
  const L = (1n << 252n) + 27742317777372353535851937790883648493n;
  const sigBadS = hex(vectors[0].sig);
  let s = 0n;
  for (let i = 63; i >= 32; i--) s = (s << 8n) | BigInt(sigBadS[i]);
  let sPlusL = s + L;
  for (let i = 32; i < 64; i++) { sigBadS[i] = Number(sPlusL & 0xffn); sPlusL >>= 8n; }
  assert.equal(await lic.verifyEd25519Pure(sigBadS, hex(vectors[0].msg), hex(vectors[0].pub)), false, 'S >= L rejected');
  // Reject non-canonical y >= p.
  const badPub = new Uint8Array(32).fill(0xff);
  assert.equal(await lic.verifyEd25519Pure(hex(vectors[0].sig), hex(vectors[0].msg), badPub), false, 'y >= p rejected');
});

// ---- Payload round-trip, tamper, key id, expiry, pack selection limits ---------------------------------

test('licence verification: payload round-trip, tamper rejection, wrong kid, expiry, and pack limits', async () => {
  const kp1 = makeEphemeralKeypair('k1');
  const kp2 = makeEphemeralKeypair('k2');
  const installed = ['smoked-twin', 'sodium-haze', 'future-one'];

  // 1. Specific styles round-trip (with email whitespace/wrapping tolerated).
  const styleToken = makeSignedToken({
    v: 1, kid: 'k1', id: 'ab12cd34ef567890', prod: 'hud-desk-styles',
    iat: '2026-12-15T12:00:00Z', styles: ['smoked-twin', 'sodium-haze'],
  }, kp1.privateKey);
  assert.match(styleToken, /^HUD1-[A-Za-z0-9_-]+$/);
  const wrapped = `  ${styleToken.slice(0, 40)}\n  ${styleToken.slice(40, 90)}\r\n${styleToken.slice(90)}  `;
  for (const verifier of ['webcrypto', 'pure']) {
    const ok = plain(await lic.verifyLicence(wrapped, { keys: kp1.keys, installedPremiumIds: installed, verifier }));
    assert.equal(ok.ok, true, verifier);
    assert.equal(ok.shortId, 'AB12CD34');
    assert.equal(ok.mode, 'styles');
    assert.deepEqual(ok.unlockedStyles, ['smoked-twin', 'sodium-haze']);
  }
  // Pure fallback with no Web Crypto at all.
  const okNoCrypto = plain(await licNoCrypto.verifyLicence(wrapped, { keys: kp1.keys, installedPremiumIds: installed }));
  assert.equal(okNoCrypto.ok, true);
  assert.deepEqual(okNoCrypto.unlockedStyles, ['smoked-twin', 'sodium-haze']);

  // 2. Tampered signature rejected.
  const chars = [...styleToken];
  const lastIdx = chars.length - 2;
  chars[lastIdx] = chars[lastIdx] === 'A' ? 'B' : 'A';
  const tamperedSig = plain(await lic.verifyLicence(chars.join(''), { keys: kp1.keys, installedPremiumIds: installed }));
  assert.deepEqual(tamperedSig, { ok: false, error: 'signature' });

  // 3. Tampered payload (re-framed with original signature) rejected.
  const rawBytes = lic.base64UrlDecode(styleToken.slice(5));
  const payloadLen = (rawBytes[0] << 8) | rawBytes[1];
  const origSig = rawBytes.subarray(2 + payloadLen);
  const forgedPayload = new TextEncoder().encode(JSON.stringify({
    v: 1, kid: 'k1', id: 'ab12cd34ef567890', prod: 'hud-desk-styles',
    iat: '2026-12-15T12:00:00Z', styles: ['smoked-twin', 'sodium-haze', 'future-one'],
  }));
  const forgedToken = lic.encodeLicenceToken(forgedPayload, origSig);
  assert.deepEqual(plain(await lic.verifyLicence(forgedToken, { keys: kp1.keys })), { ok: false, error: 'signature' });

  // 4. Wrong key id & retired key id rejected.
  const wrongKid = plain(await lic.verifyLicence(styleToken, { keys: kp2.keys }));
  assert.deepEqual(wrongKid, { ok: false, error: 'key_id' });
  const retiredKid = plain(await lic.verifyLicence(styleToken, { keys: [{ ...kp1.keys[0], retired: true }] }));
  assert.deepEqual(retiredKid, { ok: false, error: 'key_id' });

  // 5. Wrong signature signed by kp2 claiming kid k1 -> signature rejected.
  const crossSigned = makeSignedToken({
    v: 1, kid: 'k1', id: 'deadbeef12345678', prod: 'hud-desk-styles',
    iat: '2026-12-15', styles: ['sodium-haze'],
  }, kp2.privateKey);
  assert.deepEqual(plain(await lic.verifyLicence(crossSigned, { keys: kp1.keys })), { ok: false, error: 'signature' });

  // 6. Expiry: valid through end of expiry date UTC, rejected after.
  const expToken = makeSignedToken({
    v: 1, kid: 'k1', id: 'e1e2e3e4f5f60708', prod: 'hud-desk-styles',
    iat: '2026-12-01', exp: '2026-12-31', styles: ['smoked-twin'],
  }, kp1.privateKey);
  const beforeExp = plain(await lic.verifyLicence(expToken, { keys: kp1.keys, now: Date.parse('2026-12-31T23:59:59Z') }));
  assert.equal(beforeExp.ok, true);
  const afterExp = plain(await lic.verifyLicence(expToken, { keys: kp1.keys, now: Date.parse('2027-01-01T00:00:00Z') }));
  assert.deepEqual(afterExp, { ok: false, error: 'expired' });

  // 7. Pack selection limits.
  const packToken = makeSignedToken({
    v: 1, kid: 'k1', id: '9988776655443322', prod: 'hud-desk-styles',
    iat: '2026-12-15', pack: 'pack-2', count: 2,
  }, kp1.privateKey);
  const p0 = plain(await lic.verifyLicence(packToken, { keys: kp1.keys, installedPremiumIds: installed, picks: [] }));
  assert.equal(p0.ok, true);
  assert.equal(p0.mode, 'pack');
  assert.equal(p0.packCount, 2);
  assert.deepEqual(p0.unlockedStyles, []);

  let picks = [];
  const t1 = plain(lic.togglePackPick(picks, 'smoked-twin', 2, installed));
  assert.equal(t1.ok, true); picks = t1.picks;
  const t2 = plain(lic.togglePackPick(picks, 'sodium-haze', 2, installed));
  assert.equal(t2.ok, true); picks = t2.picks;
  assert.deepEqual(picks, ['smoked-twin', 'sodium-haze']);
  // Third pick rejected at limit 2.
  const t3 = plain(lic.togglePackPick(picks, 'future-one', 2, installed));
  assert.equal(t3.ok, false);
  assert.equal(t3.reason, 'limit');
  assert.deepEqual(t3.picks, ['smoked-twin', 'sodium-haze']);
  // Unknown style rejected.
  const tBad = plain(lic.togglePackPick(picks, 'no-such-style', 2, installed));
  assert.equal(tBad.ok, false);
  assert.equal(tBad.reason, 'unknown');
  // Unchecking one frees a slot for future-one.
  const t4 = plain(lic.togglePackPick(picks, 'smoked-twin', 2, installed));
  assert.equal(t4.ok, true); picks = t4.picks;
  const t5 = plain(lic.togglePackPick(picks, 'future-one', 2, installed));
  assert.equal(t5.ok, true); picks = t5.picks;
  assert.deepEqual(picks, ['sodium-haze', 'future-one']);
  // Over-limit stored picks are truncated to packCount during verifyLicence.
  const pTrimmed = plain(await lic.verifyLicence(packToken, {
    keys: kp1.keys, installedPremiumIds: installed, picks: ['smoked-twin', 'sodium-haze', 'future-one'],
  }));
  assert.equal(pTrimmed.ok, true);
  assert.deepEqual(pTrimmed.unlockedStyles, ['smoked-twin', 'sodium-haze']);

  // 8. Malformed / wrong version / wrong product never throw.
  assert.deepEqual(plain(await lic.verifyLicence('')), { ok: false, error: 'empty' });
  assert.deepEqual(plain(await lic.verifyLicence('not-a-key')), { ok: false, error: 'format' });
  const badVer = makeSignedToken({ v: 2, kid: 'k1', id: '12345678', prod: 'hud-desk-styles', iat: '2026-12-15', styles: ['smoked-twin'] }, kp1.privateKey);
  assert.deepEqual(plain(await lic.verifyLicence(badVer, { keys: kp1.keys })), { ok: false, error: 'version' });
  const badProd = makeSignedToken({ v: 1, kid: 'k1', id: '12345678', prod: 'other-app', iat: '2026-12-15', styles: ['smoked-twin'] }, kp1.privateKey);
  assert.deepEqual(plain(await lic.verifyLicence(badProd, { keys: kp1.keys })), { ok: false, error: 'product' });
});

// ---- CLI key tool (scripts/licence-keygen.mjs) ---------------------------------------------------------

test('scripts/licence-keygen.mjs init, issue (--styles / --pack / --note), and verify never print private keys', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'hud-lic-cli-'));
  try {
    const initOut = execFileSync(process.execPath, [KEYGEN, 'init', '--kid', 'k9', '--dir', dir], { encoding: 'utf8' });
    assert.match(initOut, /Public key \(k9\): [A-Za-z0-9_-]{43}/);
    assert.doesNotMatch(initOut, /BEGIN PRIVATE KEY|MC4CAQ/i, 'init never prints private key');
    const privPem = readFileSync(join(dir, 'k9.private.pem'), 'utf8');
    assert.match(privPem, /BEGIN PRIVATE KEY/);
    assert.ok(!initOut.includes(privPem.split('\n')[1]), 'init output contains no private key material');
    // Refuses overwrite without --force.
    const dup = spawnSync(process.execPath, [KEYGEN, 'init', '--kid', 'k9', '--dir', dir], { encoding: 'utf8' });
    assert.notEqual(dup.status, 0);

    const styleKey = execFileSync(process.execPath, [
      KEYGEN, 'issue', '--kid', 'k9', '--styles', 'sodium-haze,smoked-twin', '--note', 'order-1001 alice@example.com', '--dir', dir,
    ], { encoding: 'utf8' }).trim();
    assert.match(styleKey, /^HUD1-[A-Za-z0-9_-]+$/);
    assert.doesNotMatch(styleKey, /alice@example\.com|PRIVATE KEY/i);

    const packKey = execFileSync(process.execPath, [
      KEYGEN, 'issue', '--kid', 'k9', '--pack', '5', '--note', 'order-1002 bob@example.com', '--dir', dir,
    ], { encoding: 'utf8' }).trim();
    assert.match(packKey, /^HUD1-[A-Za-z0-9_-]+$/);

    // Notes stay in local issued.jsonl ledger, NOT in token payload.
    const parsedStyle = lic.parseLicenceToken(styleKey);
    assert.equal(parsedStyle.ok, true);
    assert.equal('note' in parsedStyle.payload, false);
    const ledger = readFileSync(join(dir, 'issued.jsonl'), 'utf8').trim().split('\n').map(l => JSON.parse(l));
    assert.equal(ledger.length, 2);
    assert.equal(ledger[0].note, 'order-1001 alice@example.com');
    assert.equal(ledger[1].pack, 'pack-5');
    assert.equal(ledger[1].count, 5);

    // CLI verify accepts valid and rejects tampered.
    const verOut = execFileSync(process.execPath, [KEYGEN, 'verify', styleKey, '--dir', dir], { encoding: 'utf8' });
    assert.match(verOut, /VALID \(/);
    assert.doesNotMatch(verOut, /PRIVATE KEY/i);
    const tampered = styleKey.slice(0, -2) + (styleKey.at(-2) === 'A' ? 'B' : 'A') + styleKey.at(-1);
    const verBad = spawnSync(process.execPath, [KEYGEN, 'verify', tampered, '--dir', dir], { encoding: 'utf8' });
    assert.notEqual(verBad.status, 0);

    // App verifier accepts CLI-issued keys with the generated public key.
    const pubJson = JSON.parse(readFileSync(join(dir, 'k9.public.json'), 'utf8'));
    const appRes = await lic.verifyLicence(packKey, { keys: [{ kid: 'k9', publicKey: pubJson.publicKey }] });
    assert.equal(appRes.ok, true);
    assert.equal(appRes.mode, 'pack');
    assert.equal(appRes.packCount, 5);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// ---- Phone Settings > HUD home lock UI & Licence row ---------------------------------------------------

test('Phone Settings > HUD home: locked preview, price line, optional Buy link, Licence row, and public mode without lock UI', async () => {
  const kp = makeEphemeralKeypair('k1');
  const validKey = makeSignedToken({
    v: 1, kid: 'k1', id: 'f0e1d2c3b4a59687', prod: 'hud-desk-styles',
    iat: '2026-12-15', styles: ['smoked-twin'],
  }, kp.privateKey);
  const { createPhoneHud } = loadApp()('hud-home/phone-hud.ts');
  const { createHudHome } = loadApp()('hud-home/hud-home.ts');
  const weatherMod = loadApp()('hud-home/hud-weather.ts');
  const home = createHudHome({
    now: () => Date.parse('2026-12-15T12:00:00Z'), offsetMinutes: () => 0,
    modules: () => ['coding', 'email'], active: () => 'coding',
    bridge: () => false, demo: () => true, inkLevel: () => 15, canvas: () => null,
    readers: {
      provider: () => 'demo', quotas: () => [], quotesFor: async () => [],
      readMessages: async () => ({ items: [], unread: 0 }), readCodingMessages: async () => [],
      readAgenda: async () => [], readUsage: async () => ({}), readMailUnread: async () => null,
      readCoding: async () => null, readWeather: async () => null, readBatteries: async () => ({}),
    },
    changed: () => {}, setTimer: () => 0, clearTimer: () => {},
  });
  const w = weatherMod.createHudWeather({
    fetch: async () => ({ ok: false }), now: () => 0, geolocation: () => undefined,
    load: async () => '', save: async () => {}, locale: () => 'en-GB',
  });
  await w.load();

  const { document } = parseHTML(`<html><body>
    <div id="hud-style"></div>
    <div id="hud-licence" hidden>
      <h5><button type="button" class="card-toggle part-toggle" id="part-licence-toggle" aria-expanded="false" aria-controls="part-licence-fold"><span class="card-tt">Licence</span><span class="chip" id="hud-licence-chip"></span></button></h5>
      <div id="part-licence-fold" hidden></div>
    </div>
    <div id="hud-slots"></div>
    <button id="hud-reset">Reset</button>
  </body></html>`);

  let unlockedIds = [];
  let licenceView = { status: 'none', unlockedIds: [], buyUrl: '', packPrices: { 5: '$15', 10: '$35' } };
  let activeStyle = 'vector-ledger';
  const setStyleCalls = [];
  let revealed = 0;

  const baseStyles = [
    { id: 'vector-ledger', name: 'Vector Ledger', resetLabel: 'v1.2' },
    { id: 'capital-maven', name: 'Capital Maven', resetLabel: 'Capital Maven' },
  ];
  const premStyles = [
    { id: 'smoked-twin', name: 'Smoked Twin', resetLabel: 'Smoked Twin', premium: true, price: '$4.99' },
    { id: 'sodium-haze', name: 'Sodium Haze', resetLabel: 'Sodium Haze', premium: true, price: '$7.99' },
  ];

  const card = createPhoneHud(document, {
    design: () => home.base, hud: () => home.hud, overrides: () => ({}), save: async () => {},
    styles: () => [...baseStyles, ...premStyles.filter(s => unlockedIds.includes(s.id))],
    allStyles: () => [...baseStyles, ...premStyles.map(s => ({ ...s, locked: !unlockedIds.includes(s.id) }))],
    previewStyle: () => ({ tiles: Array.from({ length: 4 }, () => new Array(288 * 144).fill(0)) }),
    licence: () => licenceView,
    activateLicence: async raw => {
      const res = await lic.verifyLicence(raw, { keys: kp.keys, installedPremiumIds: ['smoked-twin', 'sodium-haze'] });
      if (res.ok) {
        unlockedIds = res.unlockedStyles;
        licenceView = { status: 'active', shortId: res.shortId, mode: res.mode, unlockedIds, buyUrl: licenceView.buyUrl, packPrices: licenceView.packPrices };
      }
      return res;
    },
    removeLicence: async () => {
      unlockedIds = [];
      activeStyle = 'vector-ledger';
      licenceView = { status: 'none', unlockedIds: [], buyUrl: licenceView.buyUrl, packPrices: licenceView.packPrices };
    },
    revealLicence: () => {
      revealed++;
      document.getElementById('part-licence-fold').hidden = false;
      document.getElementById('part-licence-toggle').setAttribute('aria-expanded', 'true');
    },
    style: () => activeStyle,
    setStyle: async id => { setStyleCalls.push(id); activeStyle = id; card.render(); },
    provider: () => 'demo', providerName: () => 'Demo', watchlist: async () => [],
    checkTicker: async () => false, unavailable: () => new Set(), weather: w, weatherChanged: () => {},
  });
  card.render();

  // Licence row is visible when premium styles exist, starts collapsed.
  assert.equal(document.getElementById('hud-licence').hidden, false);
  assert.equal(document.getElementById('part-licence-fold').hidden, true);
  // Picker shows lock mark and Premium on locked styles.
  const styleSelect = document.querySelector('#hud-style select[aria-label="HUD style"]');
  const optionTexts = [...styleSelect.options].map(o => o.textContent);
  assert.deepEqual(optionTexts, ['Vector Ledger', 'Capital Maven', '🔒 Smoked Twin · Premium', '🔒 Sodium Haze · Premium']);
  assert.equal(document.getElementById('hud-locked-preview'), null);

  // Choosing a locked style shows preview, price line, Enter licence key, hides Buy when empty, and does NOT change glasses style.
  Object.defineProperty(styleSelect, 'value', { configurable: true, get: () => 'sodium-haze' });
  styleSelect.dispatchEvent(new document.defaultView.Event('change'));
  assert.deepEqual(setStyleCalls, [], 'picking a locked style does not switch the glasses HUD');
  const box = document.getElementById('hud-locked-preview');
  assert.ok(box, 'locked preview shown');
  assert.ok(box.querySelector('canvas.hud-locked-canvas'), 'preview canvas rendered');
  assert.match(box.textContent, /Sodium Haze · \$7\.99/);
  assert.match(box.textContent, /\$15.*\$35/);
  assert.ok(box.querySelector('#hud-locked-enter-key'), 'Enter licence key button shown');
  assert.equal(box.querySelector('button.btn-link'), null, 'Buy button hidden while PREMIUM_BUY_URL is empty');

  // Setting buyUrl shows the Buy link.
  licenceView = { ...licenceView, buyUrl: 'https://example.com/buy' };
  card.render();
  assert.equal(document.querySelector('#hud-locked-preview button.btn-link')?.dataset.externalUrl, 'https://example.com/buy');
  licenceView = { ...licenceView, buyUrl: '' };
  card.render();

  // Clicking Enter licence key reveals the Licence row.
  document.getElementById('hud-locked-enter-key').dispatchEvent(new document.defaultView.Event('click'));
  assert.equal(revealed, 1);
  assert.equal(document.getElementById('part-licence-fold').hidden, false);

  // Bad key shows one clear error line without echoing the key string.
  const input = document.getElementById('hud-licence-input');
  input.value = 'HUD1-bad-secret-value-xyz';
  document.getElementById('hud-licence-activate').dispatchEvent(new document.defaultView.Event('click'));
  await new Promise(r => setImmediate(r));
  const errLine = document.getElementById('hud-licence-status');
  assert.ok(errLine.classList.contains('hud-licence-error'));
  assert.ok(!errLine.textContent.includes('HUD1-bad-secret-value-xyz'), 'error never echoes raw key');

  // Valid key unlocks Smoked Twin, shows active status + short ID, never leaves raw key in DOM.
  const input2 = document.getElementById('hud-licence-input');
  input2.value = validKey;
  document.getElementById('hud-licence-activate').dispatchEvent(new document.defaultView.Event('click'));
  await new Promise(r => setTimeout(r, 40));
  const foldText = document.getElementById('part-licence-fold').textContent;
  assert.match(foldText, /Licence active/);
  assert.match(foldText, /ID F0E1D2C3/);
  assert.match(foldText, /Unlocked: Smoked Twin/);
  assert.ok(!document.body.innerHTML.includes(validKey), 'raw licence key never stays in DOM');
  const optsAfter = [...document.querySelector('#hud-style select[aria-label="HUD style"]').options].map(o => o.textContent);
  assert.deepEqual(optsAfter, ['Vector Ledger', 'Capital Maven', 'Smoked Twin', '🔒 Sodium Haze · Premium']);

  // Remove key re-locks Smoked Twin.
  document.getElementById('hud-licence-remove').dispatchEvent(new document.defaultView.Event('click'));
  await new Promise(r => setImmediate(r));
  assert.deepEqual(unlockedIds, []);
  const optsRelocked = [...document.querySelector('#hud-style select[aria-label="HUD style"]').options].map(o => o.textContent);
  assert.deepEqual(optsRelocked, ['Vector Ledger', 'Capital Maven', '🔒 Smoked Twin · Premium', '🔒 Sodium Haze · Premium']);

  // Public build mode (licence === null): #hud-licence stays hidden and zero lock UI exists.
  licenceView = null;
  card.render();
  assert.equal(document.getElementById('hud-licence').hidden, true);
  assert.equal(document.getElementById('part-licence-fold').children.length, 0);
});

// ---- Locked fallback on the glasses & shared pref keys -------------------------------------------------

test('locked premium style falls back to Vector Ledger on startup and on licence removal while keeping slot overrides', async () => {
  const loader = loadApp();
  const stylesMod = loader('hud-home/styles/index.ts');
  const homeMod = loader('hud-home/hud-home.ts');
  const catalogMod = loader('hud-home/hud-catalog.ts');

  // Construct a synthetic premium style alongside the 7 free styles so this test works even when private/ is unlinked.
  const fakePremiumId = 'smoked-twin';
  const baseFactories = stylesMod.HUD_STYLE_FACTORIES;
  const hadFake = baseFactories.some(s => s.id === fakePremiumId);
  if (!hadFake) {
    const vl = baseFactories.find(s => s.id === 'vector-ledger');
    baseFactories.push({
      id: fakePremiumId,
      factory: hud => ({ ...vl.factory(hud), id: fakePremiumId, name: 'Smoked Twin', resetLabel: 'Smoked Twin' }),
    });
  }
  const installed = stylesMod.hudStyles(
    homeMod.createHudHome({
      now: () => 0, offsetMinutes: () => 0, modules: () => ['coding'], active: () => 'coding',
      bridge: () => false, demo: () => true, inkLevel: () => 15, canvas: () => null,
      readers: {
        provider: () => 'demo', quotas: () => [], quotesFor: async () => [],
        readMessages: async () => ({ items: [], unread: 0 }), readCodingMessages: async () => [],
        readAgenda: async () => [], readUsage: async () => ({}), readMailUnread: async () => null,
        readCoding: async () => null, readWeather: async () => null, readBatteries: async () => ({}),
      },
      changed: () => {}, setTimer: () => 0, clearTimer: () => {},
    }).hud,
    [...stylesMod.OFFERED_HUD_STYLES, fakePremiumId],
  );
  const freeOnly = installed.slice(0, stylesMod.OFFERED_HUD_STYLES.length);
  const store = new Map([
    [stylesMod.HUD_STYLE_KEY, fakePremiumId],
    [stylesMod.overridesKey(fakePremiumId), JSON.stringify({ nyse: { field: 'market.open', params: { exchange: 'TSE' } } })],
  ]);
  const prefs = { get: async k => store.get(k) ?? '', set: async (k, v) => { store.set(k, v); } };
  let active = '';
  const loadedOverrides = new Map();
  const chosen = await stylesMod.restoreHudStylePrefs(prefs, installed, {
    setOverridesFor: (id, raw) => loadedOverrides.set(id, raw),
    setStyle: id => { active = id; },
  }, () => {}, freeOnly);
  assert.equal(chosen, 'vector-ledger', 'locked style falls back to Vector Ledger');
  assert.equal(active, 'vector-ledger');
  assert.equal(store.get(stylesMod.HUD_STYLE_KEY), 'vector-ledger');
  assert.ok(store.get(stylesMod.overridesKey(fakePremiumId)).includes('TSE'), 'installed premium overrides are preserved');
  assert.ok(demoMode.SHARED_PREF_KEYS.includes(lic.HUD_LICENCE_KEY), 'licence pref shared between demo and paired');
  assert.ok(demoMode.SHARED_PREF_KEYS.includes(lic.HUD_LICENCE_PICKS_KEY), 'pack picks pref shared between demo and paired');
  assert.ok(catalogMod);
});

// ---- Licence never leaks to logs or bridge requests ----------------------------------------------------

test('licence strings never appear in diagnostics logs or bridge API requests', () => {
  const mainSrc = readFileSync(join(APP_DIR, 'src', 'main.ts'), 'utf8');
  const apiSrc = readFileSync(join(APP_DIR, 'src', 'api.ts'), 'utf8');
  const licenceSrc = readFileSync(join(APP_DIR, 'src', 'licence.ts'), 'utf8');
  // api.ts has zero references to licence keys or HUD_LICENCE_KEY.
  assert.doesNotMatch(apiSrc, /hud-licence|HUD_LICENCE|licence/i, 'bridge API client never touches licence state');
  // licence.ts never logs anything.
  assert.doesNotMatch(licenceSrc, /\bconsole\./, 'licence.ts has no console logging');
  // main.ts never passes HUD_LICENCE_KEY or raw licence strings to diag() or api.*
  const licenceBlockStart = mainSrc.indexOf('async function activateHudLicence');
  const licenceBlockEnd = mainSrc.indexOf('function phoneHudLicenceView');
  const licenceBlock = mainSrc.slice(licenceBlockStart, licenceBlockEnd);
  assert.doesNotMatch(licenceBlock, /\bdiag\([^)]*(raw|cleaned|licence)/i, 'activateHudLicence never logs the key');
  assert.doesNotMatch(licenceBlock, /\bapi\./, 'licence functions never call the bridge API');
  // Developer switch removed from app/index.html.
  assert.doesNotMatch(INDEX_HTML, /show-unreleased-hud-styles/, 'developer switch removed from Help > Advanced');
  // PREMIUM_BUY_URL is empty by default (provider-agnostic).
  assert.equal(lic.PREMIUM_BUY_URL, '');
});

// ---- Nine-language i18n check --------------------------------------------------------------------------

test('every new premium and licence string exists and is non-empty in all nine languages', () => {
  const keys = [
    'hudStylePremium', 'hudLockedPreviewAlt', 'hudLockedPrice', 'hudLockedPacks',
    'hudLicenceTitle', 'hudLicenceChipActive', 'hudLicenceEnterKey', 'hudLicenceBuy',
    'hudLicenceActivate', 'hudLicenceReplace', 'hudLicenceRemove', 'hudLicenceInputLabel',
    'hudLicencePlaceholder', 'hudLicenceLocalNote', 'hudLicenceActive', 'hudLicenceId',
    'hudLicenceUnlockedList', 'hudLicenceNoneSelected', 'hudLicenceExpires',
    'hudLicencePackChoose', 'hudLicenceUnlockWithPack', 'hudLicencePackLimit',
    'hudLicenceErrEmpty', 'hudLicenceErrFormat', 'hudLicenceErrVersion', 'hudLicenceErrProduct',
    'hudLicenceErrKeyId', 'hudLicenceErrSignature', 'hudLicenceErrExpired',
    'hudLicenceErrPayload', 'hudLicenceErrUnavailable',
  ];
  const en = i18n.dictionaryFor('en');
  for (const lang of i18n.LANGS) {
    const dict = i18n.dictionaryFor(lang);
    for (const key of keys) {
      assert.equal(typeof dict[key], 'string', `${lang}.${key}`);
      assert.ok(dict[key].trim().length > 0, `${lang}.${key} non-empty`);
    }
    assert.equal(dict.showUnreleasedHudStyles, undefined, `${lang}: showUnreleasedHudStyles removed`);
    assert.equal(dict.hudStyleUnreleased, undefined, `${lang}: hudStyleUnreleased removed`);
    if (lang !== 'en') {
      assert.notEqual(dict.hudLicenceEnterKey, en.hudLicenceEnterKey, `${lang} translated`);
      assert.notEqual(dict.hudLicenceErrSignature, en.hudLicenceErrSignature, `${lang} translated`);
    }
  }
});

// ---- HUD_PRIVATE_STYLES=0 build has no premium code and no lock UI -------------------------------------

test('HUD_PRIVATE_STYLES=0 build excludes all private style code and lock/licence verifier code', () => {
  const outDir = mkdtempSync(join(tmpdir(), 'hud-public-build-'));
  try {
    const res = spawnSync(process.execPath, [
      join(APP_DIR, 'node_modules/vite/bin/vite.js'), 'build', '--outDir', outDir, '--emptyOutDir',
    ], {
      cwd: APP_DIR,
      encoding: 'utf8',
      env: { ...process.env, HUD_PRIVATE_STYLES: '0' },
    });
    assert.equal(res.status, 0, `public vite build failed:\n${res.stdout}\n${res.stderr}`);
    const assetsDir = join(outDir, 'assets');
    const jsFiles = readdirSync(assetsDir).filter(f => f.endsWith('.js'));
    assert.ok(jsFiles.length >= 1, 'built JS bundle exists');
    const bundle = jsFiles.map(f => readFileSync(join(assetsDir, f), 'utf8')).join('\n');
    for (const forbidden of [
      'smokedTwin', 'sodiumHaze', 'drawSmokedTwinJarvis', 'Smoked Twin', 'Sodium Haze', 'Sodium Band', 'Sodium Visor', 'Sodium Port', 'sodiumBand',
      'hud-desk-styles', 'sorEuuHrRqzVAuK3W2K95OZRq4ft0w9uvxjG_AGrPVU',
      // A private phone extra's markup attribute (phone-extras.ts): no extra reaches a public build.
      'data-sc-i18n',
    ]) {
      assert.ok(!bundle.includes(forbidden), `HUD_PRIVATE_STYLES=0 bundle must not contain "${forbidden}"`);
    }
    const builtHtml = readFileSync(join(outDir, 'index.html'), 'utf8');
    const { document } = parseHTML(builtHtml);
    const licDiv = document.getElementById('hud-licence');
    assert.ok(licDiv?.hidden, 'licence container stays hidden in public build');
    assert.equal(document.getElementById('show-unreleased-hud-styles'), null);
  } finally {
    rmSync(outDir, { recursive: true, force: true });
  }
});
