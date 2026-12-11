// AI Chat engine display order (2026-12-06). Eugene: "group anti-gravity and Gemini together at the bottom" of the
// engine lists. Two sources must agree:
// - bridge/ai-engines.mjs ENGINE_IDS orders engines(), so phone Settings > AI Chat (its sections) and the engine list
//   in GET /api/ai/engines;
// - app/src/ai-chat.ts `names` orders aiEngineRows, so the glasses engine picker and the phone's chat engine sheet.
// Nothing picks an engine by position in either list (bridge/ai-engines.mjs comment above ENGINE_NAMES).
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import ts from '../app/node_modules/typescript/lib/typescript.js';
import { ENGINE_IDS, ENGINE_NAMES } from '../bridge/ai-engines.mjs';
import { loadI18n } from './load-i18n.mjs';

const EXPECTED = ['local', 'claude', 'codex', 'cursor', 'openrouter', 'antigravity', 'gemini'];
const EXPECTED_APP = ['local', 'claude', 'codex', 'cursor', 'openrouter', 'openrouter-phone', 'antigravity', 'gemini'];

// Same loader as tests/ui-languages.test.mjs: transpile one app module to CommonJS and run it in a sandbox.
const transpile = name => ts.transpileModule(readFileSync(new URL(`../app/src/${name}`, import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const load = (name, context = {}) => { const exports = {}; vm.runInNewContext(transpile(name), { exports, ...context }); return exports; };
const { exports: i18n } = loadI18n();
// aiEngineRows uses only the i18n module; the other imports are not called here.
const ai = load('ai-chat.ts', { require: name => name === './coding-read' ? load('coding-read.ts') : i18n });

test('bridge ENGINE_IDS lists the Google engines (Antigravity, Gemini) together at the bottom', () => {
  assert.deepEqual(ENGINE_IDS, EXPECTED);
  assert.equal(ENGINE_NAMES.antigravity, 'Antigravity');
  assert.equal(ENGINE_NAMES.gemini, 'Gemini');
});

test('the glasses and phone engine pickers use the same order, whatever order the bridge sends', () => {
  for (const sent of [[...EXPECTED].reverse(), ['gemini', 'antigravity', 'local', 'openrouter', 'cursor', 'codex', 'claude']]) {
    const rows = ai.aiEngineRows(sent.map(id => ({ id, model: 'fixture', models: [], available: true })));
    assert.deepEqual(rows.map(row => row.id), EXPECTED);
  }
  // Unavailable engines are left out; the rest keep the order.
  const some = ai.aiEngineRows(EXPECTED.map(id => ({ id, model: 'fixture', models: [], available: id !== 'cursor' && id !== 'local' })));
  assert.deepEqual(some.map(row => row.id), ['claude', 'codex', 'openrouter', 'antigravity', 'gemini']);
});

test('the app engine ID type keeps bridge order and includes OpenRouter on the phone', () => {
  const source = readFileSync(new URL('../app/src/api.ts', import.meta.url), 'utf8');
  const union = source.match(/export type AiEngineId = ([^;]+);/)?.[1];
  assert.ok(union, 'app/src/api.ts declares AiEngineId');
  assert.deepEqual([...union.matchAll(/'([a-z-]+)'/g)].map(match => match[1]), EXPECTED_APP);
  assert.deepEqual(ai.aiEngineRows([...EXPECTED_APP].reverse().map(id => ({ id, model: 'fixture', models: [], available: true })))
    .map(row => row.id), EXPECTED_APP);
});
