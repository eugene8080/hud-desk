import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import ts from '../app/node_modules/typescript/lib/typescript.js';
import { loadI18n } from './load-i18n.mjs';

test('native session rows retain provider and handle within byte budget', () => {
  const text = {};
  vm.runInNewContext(ts.transpileModule(readFileSync(new URL('../app/src/text.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, { exports: text, TextEncoder });
  const { exports: i18n } = loadI18n();
  const result = {};
  vm.runInNewContext(ts.transpileModule(readFileSync(new URL('../app/src/session-list.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, { exports: result, __APP_VERSION__: '1.0.11', require: name => name === './i18n' ? i18n : text, TextEncoder });
  for (const title of ['A long title '.repeat(50), '語'.repeat(100)]) {
    const row = result.sessionRow(title, 'terminal-e4c9a8', 'codex', '/');
    assert.ok(new TextEncoder().encode(row).length <= 48);
    assert.match(row, /^\/ /);
    assert.match(row, /e4c9a8 \[Codex\]$/);
  }
  assert.match(result.sessionRow('Working', 'terminal', 'cursor', ''), /^\* /);
  assert.match(result.sessionRow('Read', 'terminal', 'cursor', '-'), /^- /);
});

// 2026-11-30: until 1.0.115 only a saved 'ja' gave Japanese and everything else English. Now a saved
// language stays, and nothing saved, 'auto' or an unknown value follows the phone (Automatic).
test('a saved language stays; nothing saved or an unknown value follows the phone', () => {
  const { exports, sandbox } = loadI18n();
  sandbox.navigator = { language: 'ja-JP' };
  for (const saved of ['ja', 'en']) assert.equal(exports.resolveLang(exports.parseLangPref(saved)), saved, saved);
  for (const saved of ['auto', '', 'jp', 'ja-JP', null]) assert.equal(exports.resolveLang(exports.parseLangPref(saved)), 'ja', String(saved));
  sandbox.navigator = { language: 'pt-BR' };
  assert.equal(exports.resolveLang(exports.parseLangPref('')), 'en', 'a language HUD Desk does not have: English');
  // The store manifest lists the menu languages since 1.0.118 (c6a1205). The Even Hub CLI takes one
  // 'zh' for both Chinese scripts (its enum: en, de, fr, es, it, zh, ja, ko).
  assert.deepEqual(JSON.parse(readFileSync(new URL('../app/app.json', import.meta.url))).supported_languages,
    ['en', 'zh', 'fr', 'de', 'it', 'ja', 'ko', 'es']);
});

test('the Japanese dictionary has every English key, each non-empty with the same placeholders', () => {
  const { exports } = loadI18n();
  const en = exports.dictionaryFor('en'), ja = exports.dictionaryFor('ja');
  assert.deepEqual(Object.keys(ja).sort(), Object.keys(en).sort());
  const holes = text => (text.match(/\{\d\}/g) || []).sort().join();
  for (const key of Object.keys(en)) {
    assert.ok(ja[key].trim(), key);
    assert.equal(holes(ja[key]), holes(en[key]), key);
  }
  // Working words and hint steps keep their counts so the status row logic is unchanged.
  assert.equal(ja.workingWords.split('|').length, en.workingWords.split('|').length);
  for (const key of ['statusWaiting', 'statusAttention', 'statusUnknown']) assert.ok(ja[key].startsWith('/'), key);
  // Contextual menu labels stay within 32 UTF-8 bytes.
  for (const key of ['refreshSessions', 'menuNewSession', 'menuUsage', 'nativeText', 'compareFonts']) {
    assert.ok(new TextEncoder().encode(ja[key]).length <= 32, key);
  }
});
