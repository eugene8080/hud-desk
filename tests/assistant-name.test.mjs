// The assistant's name and wake phrase as one setting (app/src/assistant-name.ts, 2026-12-18): cleaning, the cap, the
// ellipsis rule in monospace and proportional fonts, the dictionaries' {name} / {phrase}, the spoken grammar for the
// configured phrase and the Krakora mishearings, and the custom wake-word model setting.
import test from 'node:test';
import assert from 'node:assert/strict';
import { appLoader } from './app-loader.mjs';
import { loadI18n, sharedAssistant } from './load-i18n.mjs';

const assistant = sharedAssistant;
const { exports: i18n } = loadI18n();
const load = appLoader();
const wake = load('wake-word');
const fine = load('fine-text');
const display = load('jarvis-display');
const reset = () => assistant.setAssistantIdentity({ name: 'Krakora', phrase: 'Krakora' });

test('defaults: name and phrase both Krakora; the dictionaries fill {name} and {phrase} in every language', () => {
  reset();
  assert.equal(assistant.assistantName(), 'Krakora');
  assert.equal(assistant.wakePhraseText(), 'Krakora');
  assert.equal(assistant.assistantLabel(), 'KRAKORA');
  for (const lang of i18n.LANGS) {
    i18n.setLang(lang);
    const standby = i18n.t('wakeStandby'), short = i18n.t('wakeStandbyShort');
    assert.ok(standby.includes('Krakora') && !standby.includes('{'), `${lang}: ${standby}`);
    assert.ok(short.startsWith('Krakora ') && !short.includes('{'), `${lang}: ${short}`);
    for (const [key, value] of Object.entries(i18n.dictionaryFor(lang))) {
      assert.doesNotMatch(value, /Jarvis/i, `${lang}.${key} still names Jarvis`);
    }
  }
  i18n.setLang('en');
});

test('a saved name is cleaned and capped at 12 characters; an empty or unusable one is the default', () => {
  assert.equal(assistant.cleanAssistantName('  Friday  '), 'Friday');
  assert.equal(assistant.cleanAssistantName('Maximilianus the Great'), 'Maximilianus');
  assert.equal(assistant.cleanAssistantName('<b>Ada</b>'), 'b Ada /b');
  assert.equal(assistant.cleanAssistantName('{0}{name}'), '0 name');
  assert.equal(assistant.cleanAssistantName(''), 'Krakora');
  assert.equal(assistant.cleanAssistantName('   '), 'Krakora');
  assert.equal(assistant.cleanAssistantName('…'), 'Krakora');
  assert.equal(assistant.cleanAssistantName(null), 'Krakora');
  assert.equal(assistant.cleanAssistantName('小助手'), '小助手');
  assert.equal(Array.from(assistant.cleanAssistantName('一二三四五六七八九十十一十二')).length, 12);
  assert.equal(assistant.cleanWakePhrase('Hey, Computer!'), 'Hey Computer');
  assert.equal(assistant.cleanWakePhrase(''), 'Krakora');
  // A name can never inject a placeholder or markup into a dictionary string.
  assistant.setAssistantIdentity({ name: '{phrase}<i>' });
  i18n.setLang('en');
  assert.equal(i18n.t('wakeStandbyShort'), 'phrase i standby');
  reset();
});

test('fitName and fitWithName: the name ends with … where it does not fit; the other words stay whole', () => {
  const cells = text => Array.from(text).length;
  assert.equal(assistant.fitName('Maximilianus', 12, cells), 'Maximilianus');
  assert.equal(assistant.fitName('Maximilianus', 8, cells), 'Maximil…');
  assert.equal(assistant.fitName('Maximilianus', 1, cells), '…');
  assert.equal(assistant.fitName('Maximilianus', 0, cells), '');
  assistant.setAssistantIdentity({ name: 'Maximilianus' });
  assert.equal(assistant.fitWithName('Maximilianus standby', 14, cells), 'Maxim… standby');
  assert.equal(assistant.fitWithName('MAXIMILIANUS · Usage', 14, cells), 'MAXIM… · Usage');
  // No room for the name: the label is cut at the end.
  assert.equal(assistant.fitWithName('Maximilianus standby', 6, cells), 'Maxim…');
  // A label without the name is cut at the end.
  assert.equal(assistant.fitWithName('Not a navigation command', 10, cells), 'Not a nav…');
  reset();
});

test('the long name fits the popup heading and the standby slot in the largest pixel font, Blex and native widths', () => {
  assistant.setAssistantIdentity({ name: 'Maximilianus' });
  const largest = [...fine.FINE_FONTS].sort((a, b) => fine.fontHeight(b) - fine.fontHeight(a))[0];
  for (const font of [largest, 'blex14']) {
    const measure = fine.fineMeasure(font);
    const lines = display.jarvisPopupLines({ phase: 'awake', state: 'Say a command' }, display.JARVIS_POPUP_PIXEL_TEXT.width, measure);
    assert.ok(lines.every(line => measure(line) <= display.JARVIS_POPUP_PIXEL_TEXT.width), `${font}: ${lines.join(' / ')}`);
    assert.match(lines[0], /^MAXIM/, `${font}: the heading is the name`);
    const narrow = assistant.fitWithName(i18n.t('wakeStandbyShort'), measure('Krakora standby'), measure);
    assert.match(narrow, /^Max\S*… standby$/, `${font}: "${narrow}"`);
    assert.ok(measure(narrow) <= measure('Krakora standby'), font);
  }
  reset();
});

test('the spoken grammar follows the phrase: Krakora, "okay" and "hey" in front, its mishearings, a custom phrase, and the old name', () => {
  reset();
  for (const text of ['Okay Krakora, next.', 'OK Krakora next', 'Okay cracora, next', 'Okay Krakow a, next', 'Okay Cora. Next.',
    'Krakora, next', 'Okay croquora next', 'Hey Jarvis, next.']) {
    assert.equal(wake.matchWakeCommand(text), 'next', text);
  }
  assert.equal(wake.matchWakeCommand('Okay Krakora.'), 'ack');
  assert.equal(wake.matchWakeCommand('Okay.'), undefined, 'okay alone is not the wake phrase');
  assistant.setAssistantIdentity({ name: 'Friday', phrase: 'Hello Computer' });
  for (const text of ['Hello Computer, next.', 'Computer, next', 'Friday, next', 'Hey Friday, next']) {
    assert.equal(wake.matchWakeCommand(text), 'next', text);
  }
  assert.equal(wake.matchWakeCommand('Hello Computer.'), 'ack');
  assert.equal(wake.wakeNumberCorrection('Hello, Computer, fore.', 6), 4);
  reset();
});

test('the custom wake-word model: an absolute .onnx path, a phrase, a threshold clamped to 0.30-0.99', () => {
  assert.equal(assistant.parseWakeModel(null), null);
  assert.equal(assistant.parseWakeModel('not json'), null);
  assert.equal(assistant.parseWakeModel(JSON.stringify({ path: 'model.onnx' })), null, 'a relative path is refused');
  assert.equal(assistant.parseWakeModel(JSON.stringify({ path: 'C:\\models\\a.tflite' })), null, 'only .onnx');
  assert.deepEqual(JSON.parse(JSON.stringify(assistant.parseWakeModel(JSON.stringify({ path: 'C:\\models\\friday.onnx', phrase: 'Hey Friday', threshold: 0.7 })))),
    { path: 'C:\\models\\friday.onnx', phrase: 'Hey Friday', threshold: 0.7 });
  assert.equal(assistant.parseWakeModel(JSON.stringify({ path: '/opt/models/x.onnx', threshold: 5 })).threshold, 0.99);
  assert.equal(assistant.parseWakeModel(JSON.stringify({ path: '\\\\nas\\share\\x.onnx', threshold: '0,4' })).threshold, 0.4);
  assert.equal(assistant.parseWakeModel(JSON.stringify({ path: '/opt/x.onnx' })).phrase, 'Krakora');
  assert.equal(assistant.isWakeModelPath('C:\\a\u0000.onnx'), false);
});
