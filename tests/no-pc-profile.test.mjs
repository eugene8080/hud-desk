// "Act as if there is no PC bridge" as a profile (Eugene, 2026-12-18, beta 1.0.427). app/src/no-pc-profile.ts
// against a Map that stands in for the Even app's phone storage. Synthetic values only.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import ts from '../app/node_modules/typescript/lib/typescript.js';

const src = name => readFileSync(new URL(`../app/src/${name}`, import.meta.url), 'utf8');
const p = {};
vm.runInNewContext(ts.transpileModule(src('no-pc-profile.ts'),
  { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, { exports: p, JSON });

function store(initial = {}) {
  const map = new Map(Object.entries(initial));
  return { map, get: async k => map.get(k) ?? '', set: async (k, v) => { map.set(k, v); return true; } };
}
const KEYS = { chesly: 'chesly-api-key', twelve: 'markets-twelve-key', fmp: 'markets-fmp-key', or: 'ai-openrouter-phone-key' };
const BEFORE = { 'chat-source': 'bridge', 'mail-source': 'auto', 'markets-source': 'bloomberg', 'ai-default-engine': 'claude' };
const sources = s => Object.fromEntries(p.SOURCE_KEYS.map(k => [k, s.map.get(k) ?? '']));

test('storage names match the modules that own them', () => {
  const has = (file, text) => assert.ok(src(file).includes(text), `${file}: ${text}`);
  has('chesly.ts', `CHESLY_CHAT_SOURCE_KEY = '${p.CHAT_SOURCE_KEY}'`);
  has('chesly.ts', `CHESLY_MAIL_SOURCE_KEY = '${p.MAIL_SOURCE_KEY}'`);
  has('chesly.ts', `CHESLY_KEY_STORAGE = '${p.CHESLY_KEY_KEY}'`);
  has('markets-desk.ts', `SOURCE = '${p.MARKETS_SOURCE_KEY}'`);
  has('markets-desk.ts', `TWELVE_KEY = '${p.TWELVE_KEY_KEY}'`);
  has('markets-desk.ts', `FMP_KEY = '${p.FMP_KEY_KEY}'`);
  has('ai-chat.ts', `AI_DEFAULT_ENGINE_KEY = '${p.AI_ENGINE_KEY}'`);
  has('ai-phone.ts', `KEY = '${p.OPENROUTER_KEY_KEY}'`);
  has('ai-phone.ts', `PHONE_AI = '${p.AI_PHONE_ENGINE}'`);
  has('markets-combined.ts', `COMBINED = '${p.MARKETS_COMBINED}'`);
  has('markets-fmp.ts', `FMP = '${p.MARKETS_FMP}'`);
  has('markets-twelve-data.ts', `TWELVE_DATA = '${p.MARKETS_TWELVE}'`);
});

test('On with every key: each module on its no-PC provider', async () => {
  const s = store({ ...BEFORE, [KEYS.chesly]: 'k', [KEYS.twelve]: 't', [KEYS.fmp]: 'f', [KEYS.or]: 'o' });
  const r = await p.enterNoPcProfile(s);
  assert.equal(r.result, 'entered');
  assert.deepEqual(sources(s), { 'chat-source': 'chesly', 'mail-source': 'chesly', 'markets-source': 'twelve-fmp', 'ai-default-engine': 'openrouter-phone' });
});

test('Markets order: both, FMP only, Twelve Data only, none', async () => {
  for (const [keys, want] of [[['twelve', 'fmp'], 'twelve-fmp'], [['fmp'], 'fmp'], [['twelve'], 'twelve-data'], [[], 'bloomberg']]) {
    const s = store({ ...BEFORE, ...Object.fromEntries(keys.map(k => [KEYS[k], 'x'])) });
    await p.enterNoPcProfile(s);
    assert.equal(s.map.get('markets-source'), want, keys.join('+') || 'none');
  }
});

test('A module without a no-PC key stays as it was', async () => {
  const s = store({ ...BEFORE, [KEYS.twelve]: 't', [KEYS.chesly]: '  ' });
  await p.enterNoPcProfile(s);
  assert.deepEqual(sources(s), { ...BEFORE, 'markets-source': 'twelve-data' });
});

test('Off restores exactly, drops changes made while on, clears the slot', async () => {
  const s = store({ ...BEFORE, [KEYS.chesly]: 'k', [KEYS.fmp]: 'f', [KEYS.or]: 'o' });
  await p.enterNoPcProfile(s);
  s.map.set('mail-source', 'bridge'); // changed while on
  assert.equal(await p.leaveNoPcProfile(s), 'restored');
  assert.deepEqual(sources(s), BEFORE);
  assert.equal(s.map.get('no-pc-saved-sources'), '');
  assert.equal(await p.leaveNoPcProfile(s), 'no-slot');
});

test('Off restores a source that was never set to never set', async () => {
  const s = store({ [KEYS.chesly]: 'k' });
  await p.enterNoPcProfile(s);
  await p.leaveNoPcProfile(s);
  assert.deepEqual(sources(s), { 'chat-source': '', 'mail-source': '', 'markets-source': '', 'ai-default-engine': '' });
});

test('Restart while on: a second On keeps the first slot; Off still restores the original', async () => {
  const s = store({ ...BEFORE, [KEYS.chesly]: 'k' });
  await p.enterNoPcProfile(s);
  const again = await p.enterNoPcProfile(s); // a new app run re-applies without re-saving
  assert.equal(again.result, 'already');
  await p.leaveNoPcProfile(s);
  assert.deepEqual(sources(s), BEFORE);
});

test('On stops before changing anything when the slot cannot be stored', async () => {
  const s = store({ ...BEFORE, [KEYS.chesly]: 'k' });
  s.set = async () => true; // a write that is silently lost
  await assert.rejects(p.enterNoPcProfile(s), /could not be saved/);
  assert.deepEqual(sources(s), BEFORE);
});

test('A corrupt or foreign slot reads as no slot', () => {
  for (const text of ['', 'x', '{}', '{"v":2,"values":{}}', '{"v":1,"values":{"chat-source":1}}']) assert.equal(p.decodeSlot(text), null);
});

test('main.ts runs the profile before connect(), and the switch has its note in all nine languages', () => {
  const main = src('main.ts');
  assert.match(main, /applyNoPcProfile\(on\)[\s\S]{0,400}await connect\(\)/);
  for (const lang of ['en', 'de', 'es', 'fr', 'it', 'ja', 'ko', 'zh-Hans', 'zh-Hant']) {
    const text = src(`i18n/${lang}.ts`);
    assert.match(text, /noPcTestProfile:/, lang);
    assert.match(text, /noPcProfileFailed:/, lang);
  }
});
