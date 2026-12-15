// Saved/empty/replacing API key fields in phone Settings (2026-12-12; app/src/phone-key-field.ts,
// app/src/phone.ts, app/src/phone-markets.ts, app/src/ai-phone.ts, app/src/markets-desk.ts).
// Invented fake keys only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { loadI18n } from './load-i18n.mjs';
import { appLoader } from './app-loader.mjs';

const { parseHTML } = createRequire(import.meta.url)('linkedom');
const INDEX = readFileSync(new URL('../app/index.html', import.meta.url), 'utf8');
const { exports: i18n } = loadI18n();
const load = appLoader({ stubs: { i18n }, globals: { fetch: async () => { throw new Error('unused'); } } });
const { maskApiKey, createKeyField } = load('phone-key-field');
const { createPhoneMarkets } = load('phone-markets');
const { createDeskMarkets } = load('markets-desk');
const { PhoneAi } = load('ai-phone');

const settle = async () => { for (let i = 0; i < 8; i++) await new Promise(r => setImmediate(r)); };

test('maskApiKey uses ASCII stars, shows only known prefix + last 4, and never includes middle characters', () => {
  assert.equal(maskApiKey(''), '');
  assert.equal(maskApiKey('   '), '');
  assert.equal(maskApiKey('short'), '********');
  assert.equal(maskApiKey('1234567'), '********');
  assert.equal(maskApiKey('12345678'), '********5678');

  const orKey = 'sk-or-v1-MIDDLESECRET99887766abcd';
  const orMasked = maskApiKey(orKey);
  assert.equal(orMasked, 'sk-or-v1-****abcd');
  assert.ok(!orMasked.includes('•'), 'uses stars, not dots');
  assert.ok(!orMasked.includes('MIDDLE') && !orMasked.includes('SECRET') && !orMasked.includes('9988'));

  // Even a shorter sk-or-v1 key hides middle chars when fewer than 4 lie between prefix and tail.
  assert.equal(maskApiKey('sk-or-v1-123abcd'), '********abcd');
  assert.equal(maskApiKey('sk-or-v1-1234abcd'), 'sk-or-v1-****abcd');
  assert.equal(maskApiKey('sk-or-000099998888wxyz'), 'sk-or-****wxyz');
  assert.equal(maskApiKey('sk-0000999988887777efgh'), 'sk-****efgh');
  const ckKey = 'ck_live_0000111122223333444455556666777788889999abcd';
  const ckMasked = maskApiKey(ckKey);
  assert.equal(ckMasked, 'ck_live_****abcd');
  assert.ok(!ckMasked.includes('1111') && !ckMasked.includes('5555'));

  // Unprefixed keys (Twelve Data, FMP) and random dashed UUIDs never expose middle segments.
  const fmpKey = '0000111122223333444455556666wxyz';
  const fmpMasked = maskApiKey(fmpKey);
  assert.equal(fmpMasked, '********wxyz');
  assert.ok(!fmpMasked.includes('1111') && !fmpMasked.includes('3333') && !fmpMasked.includes('5555'));

  const uuidKey = '550e8400-e29b-41d4-a716-446655449876';
  const uuidMasked = maskApiKey(uuidKey);
  assert.equal(uuidMasked, '********9876');
  assert.ok(!uuidMasked.includes('550e8400') && !uuidMasked.includes('e29b') && !uuidMasked.includes('a716'));
});

test('PhoneAi and deskMarkets compute masked hints on demand without exposing raw keys', async () => {
  const prefMap = new Map();
  const phoneAi = new PhoneAi({
    get: async k => prefMap.get(k) ?? '',
    set: async (k, v) => { prefMap.set(k, v); return true; },
  });
  await phoneAi.load();
  assert.equal(phoneAi.keyHint, '');
  await phoneAi.setKey('sk-or-v1-0000111122223333abcd');
  assert.equal(phoneAi.keyHint, 'sk-or-v1-****abcd');
  await phoneAi.setKey(null);
  assert.equal(phoneAi.keyHint, '');

  const mktMap = new Map();
  const desk = createDeskMarkets(
    { get: async k => mktMap.get(k) ?? '', set: async (k, v) => { mktMap.set(k, v); } },
    {},
    () => false,
    async () => { throw new Error('unused'); },
  );
  await desk.init();
  assert.equal(desk.keyHint('twelve-data'), '');
  assert.equal(desk.keyHint('fmp'), '');
  await desk.saveKey('0000111122223333444455556666td99', 'twelve-data');
  await desk.saveKey('0000111122223333444455556666fmp4', 'fmp');
  assert.equal(desk.keyHint('twelve-data'), '********td99');
  assert.equal(desk.keyHint('fmp'), '********fmp4');
  await desk.saveKey('', 'fmp');
  assert.equal(desk.keyHint('fmp'), '');
});

test('createKeyField switches cleanly between empty, saved, replacing, cancel and PC-stored states', () => {
  const { document } = parseHTML(INDEX);
  const events = [];
  const field = createKeyField(document, {
    onSave: value => events.push(['save', value]),
    onRemove: () => events.push(['remove']),
    onReplace: () => events.push(['replace']),
    onCancel: () => events.push(['cancel']),
  });
  document.body.append(field.root);
  const labels = {
    saved: 'Key saved', savedOnPc: 'Saved on PC', save: 'Save',
    replace: 'Replace', remove: 'Remove key', cancel: 'Cancel',
  };

  // Empty state: input + Save, no Cancel or saved badge.
  field.update({
    saved: false, replacing: false, canRemove: false,
    inputId: 'test-key', placeholder: 'OpenRouter API key', ariaLabel: 'OpenRouter API key', labels,
  });
  assert.ok(field.root.querySelector('input[type="password"]'));
  assert.equal(field.root.querySelector('.key-saved'), null);
  assert.deepEqual([...field.root.querySelectorAll('button')].map(b => b.textContent), ['Save']);

  // Saved state (phone key): no input, check mark SVG, Key saved + stars hint, Replace + Remove key.
  field.update({
    saved: true, replacing: false, hint: 'sk-or-v1-****abcd', canRemove: true,
    inputId: 'test-key', placeholder: 'OpenRouter API key', ariaLabel: 'OpenRouter API key', labels,
  });
  assert.equal(field.root.querySelector('input'), null);
  assert.ok(field.root.querySelector('.key-saved svg'));
  assert.match(field.root.querySelector('.key-saved').textContent, /Key saved/);
  assert.equal(field.root.querySelector('.key-saved-hint').textContent, 'sk-or-v1-****abcd');
  assert.deepEqual([...field.root.querySelectorAll('button')].map(b => b.textContent), ['Replace', 'Remove key']);

  // Saved state (PC key): no input, Saved on PC, no hint code element.
  field.update({
    saved: true, replacing: false, storedOnPc: true, canRemove: false,
    inputId: 'test-key', placeholder: 'Gemini API key', ariaLabel: 'Gemini API key', labels,
  });
  assert.equal(field.root.querySelector('input'), null);
  assert.equal(field.root.querySelector('.key-saved').textContent, 'Saved on PC');
  assert.equal(field.root.querySelector('.key-saved-hint'), null);
  assert.deepEqual([...field.root.querySelectorAll('button')].map(b => b.textContent), ['Replace']);

  // Replacing state: empty password input + Save + Cancel.
  field.update({
    saved: true, replacing: true, hint: 'sk-or-v1-****abcd', canRemove: true,
    inputId: 'test-key', placeholder: 'OpenRouter API key', ariaLabel: 'OpenRouter API key', labels,
  });
  const input = field.root.querySelector('input[type="password"]');
  assert.ok(input);
  assert.equal(input.value, '');
  assert.deepEqual([...field.root.querySelectorAll('button')].map(b => b.textContent), ['Save', 'Cancel']);
  field.root.querySelectorAll('button')[1].dispatchEvent(new document.defaultView.Event('click'));
  input.value = 'sk-or-v1-0000111122223333wxyz';
  field.root.querySelectorAll('button')[0].dispatchEvent(new document.defaultView.Event('click'));
  assert.deepEqual(events, [['cancel'], ['save', 'sk-or-v1-0000111122223333wxyz']]);
});

test('Markets Settings key panels: saved state has no input and shows masked stars, Replace/Cancel/Remove work', async () => {
  const { document } = parseHTML(INDEX);
  const stored = new Map([
    ['markets-source', 'twelve-fmp'],
    ['markets-twelve-key', '0000111122223333444455556666td99'],
    ['markets-fmp-key', '0000111122223333444455556666fmp4'],
  ]);
  const dm = createDeskMarkets(
    { get: async k => stored.get(k) ?? '', set: async (k, v) => { stored.set(k, v); } },
    {},
    () => false,
    async () => { throw new Error('no network in settings test'); },
  );
  await dm.init();
  const phone = createPhoneMarkets({
    offered: () => true,
    source: () => dm.source,
    changed() {},
    keySaved: dm.keySaved,
    keyHint: dm.keyHint,
    saveKey: dm.saveKey,
  }, document);
  phone.render(false, true);
  await settle();

  const fmpForm = document.getElementById('markets-fmp-form');
  const twelveForm = document.getElementById('markets-twelve-form');
  // Both saved: no password inputs in either form; read-only Key saved + stars hint.
  assert.equal(fmpForm.querySelector('input[type="password"]'), null);
  assert.equal(twelveForm.querySelector('input[type="password"]'), null);
  assert.match(fmpForm.querySelector('.key-saved').textContent, /Key saved/);
  assert.equal(fmpForm.querySelector('.key-saved-hint').textContent, '********fmp4');
  assert.equal(twelveForm.querySelector('.key-saved-hint').textContent, '********td99');
  assert.doesNotMatch(fmpForm.outerHTML, /111122223333/);
  assert.doesNotMatch(twelveForm.outerHTML, /111122223333/);

  const btn = (form, label) => [...form.querySelectorAll('button')].find(b => b.textContent === label);
  // Click Replace on FMP -> empty input with Save key and Cancel.
  btn(fmpForm, 'Replace').dispatchEvent(new document.defaultView.Event('click'));
  const fmpInput = fmpForm.querySelector('input[type="password"]');
  assert.ok(fmpInput);
  assert.equal(fmpInput.value, '');
  assert.ok(btn(fmpForm, 'Save key'));
  assert.ok(btn(fmpForm, 'Cancel'));
  // Cancel -> back to saved state, FMP key unchanged.
  btn(fmpForm, 'Cancel').dispatchEvent(new document.defaultView.Event('click'));
  assert.equal(fmpForm.querySelector('input[type="password"]'), null);
  assert.equal(fmpForm.querySelector('.key-saved-hint').textContent, '********fmp4');
  // Replace + Save -> updates masked hint to new last 4.
  btn(fmpForm, 'Replace').dispatchEvent(new document.defaultView.Event('click'));
  const nextInput = fmpForm.querySelector('input[type="password"]');
  nextInput.value = '9999888877776666555544443333new9';
  fmpForm.dispatchEvent(new document.defaultView.Event('submit'));
  await settle();
  assert.equal(fmpForm.querySelector('input[type="password"]'), null);
  assert.equal(fmpForm.querySelector('.key-saved-hint').textContent, '********new9');
  assert.doesNotMatch(fmpForm.outerHTML, /999988887777/);
  // Remove clears FMP key and returns to empty input + No key saved note.
  btn(fmpForm, 'Remove key').dispatchEvent(new document.defaultView.Event('click'));
  await settle();
  assert.equal(dm.keySaved('fmp'), false);
  assert.ok(fmpForm.querySelector('input[type="password"]'));
  assert.equal(fmpForm.querySelector('.key-saved'), null);
  assert.equal(fmpForm.querySelector('.note').hidden, false);
});

test('saved key strings exist in all nine languages', () => {
  for (const lang of i18n.LANGS) {
    const dict = i18n.dictionaryFor(lang);
    for (const key of ['keySaved', 'keySavedOnPc', 'aiReplaceKey', 'aiRemoveKey', 'cancel']) {
      assert.ok(typeof dict[key] === 'string' && dict[key].trim().length > 0, `${lang}: ${key}`);
    }
  }
});
