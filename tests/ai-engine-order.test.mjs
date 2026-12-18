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

// 2026-12-18: one Claude and one Codex (the workspace engines); the plain ids stay in the app type for old chats.
const EXPECTED = ['local', 'claude-workspace', 'codex-workspace', 'cursor', 'openrouter', 'antigravity', 'gemini'];
// The picker rows: the type's order without the plain Claude and Codex.
const EXPECTED_ROWS = ['local', 'claude-workspace', 'codex-workspace', 'cursor', 'openrouter', 'openrouter-phone', 'antigravity', 'gemini'];
const EXPECTED_APP = ['local', 'claude', 'claude-workspace', 'codex', 'codex-workspace', 'cursor', 'openrouter', 'openrouter-phone', 'antigravity', 'gemini'];

// Same loader as tests/ui-languages.test.mjs: transpile one app module to CommonJS and run it in a sandbox.
const transpile = name => ts.transpileModule(readFileSync(new URL(`../app/src/${name}`, import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const load = (name, context = {}) => { const exports = {}; vm.runInNewContext(transpile(name), { exports, ...context }); return exports; };
const { exports: i18n } = loadI18n();
// aiEngineRows uses only the i18n module; the other imports are not called here.
const ai = load('ai-chat.ts', { require: name => name === './coding-read' ? load('coding-read.ts') : i18n });
const text = load('text.ts', { TextEncoder });
const pageLimits = load('page-limits.ts', { TextEncoder, require: () => text });

test('bridge ENGINE_IDS lists the Google engines (Antigravity, Gemini) together at the bottom', () => {
  assert.deepEqual(ENGINE_IDS, EXPECTED);
  assert.equal(ENGINE_NAMES.antigravity, 'Antigravity');
  assert.equal(ENGINE_NAMES.gemini, 'Gemini');
});

test('the glasses and phone engine pickers use the same order, whatever order the bridge sends', () => {
  for (const sent of [[...EXPECTED].reverse(), ['gemini', 'antigravity', 'local', 'claude-workspace', 'openrouter', 'cursor', 'codex-workspace']]) {
    const rows = ai.aiEngineRows(sent.map(id => ({ id, model: 'fixture', models: [], available: true })));
    assert.deepEqual(rows.map(row => row.id), EXPECTED);
  }
  // Unavailable engines are left out; the rest keep the order.
  const some = ai.aiEngineRows(EXPECTED.map(id => ({ id, model: 'fixture', models: [], available: id !== 'cursor' && id !== 'local' })));
  assert.deepEqual(some.map(row => row.id), ['claude-workspace', 'codex-workspace', 'openrouter', 'antigravity', 'gemini']);
  // An older bridge that sends both plain and workspace engines: only the workspace rows show; plain alone still shows.
  assert.deepEqual(ai.aiEngineRows(['claude', 'claude-workspace', 'codex'].map(id => ({ id, model: 'f', models: [], available: true })))
    .map(row => row.id), ['claude-workspace', 'codex']);
});

test('the app engine ID type keeps bridge order and includes OpenRouter on the phone', () => {
  const source = readFileSync(new URL('../app/src/api.ts', import.meta.url), 'utf8');
  const union = source.match(/export type AiEngineId = ([^;]+);/)?.[1];
  assert.ok(union, 'app/src/api.ts declares AiEngineId');
  assert.deepEqual([...union.matchAll(/'([a-z-]+)'/g)].map(match => match[1]), EXPECTED_APP);
  assert.deepEqual(ai.aiEngineRows([...EXPECTED_APP].reverse().map(id => ({ id, model: 'fixture', models: [], available: true })))
    .map(row => row.id), EXPECTED_ROWS);
});

test('glasses engine rows follow consistent name + payment + PC bridge suffix rule across all nine languages', () => {
  const enc = new TextEncoder();
  const all = EXPECTED_APP.map(id => ({ id, model: 'fixture', models: [], available: true, web: id === 'local', webEnabled: true }));
  try {
    i18n.setLang('en');
    const enRows = ai.aiEngineRows(all);
    assert.deepEqual(enRows.map(row => row.label), [
      'Ollama · free, PC bridge',
      'Claude · your plan, PC bridge',
      'Codex · your plan, PC bridge',
      'Cursor · your plan, PC bridge',
      'OpenRouter · your key, PC bridge',
      'OpenRouter · your key',
      'Antigravity · your plan, PC bridge',
      'Gemini · your key, PC bridge',
    ]);
    // Bridge away: only the phone engine shows, without the PC bridge suffix.
    const phoneOnly = ai.aiEngineRows([{ id: 'openrouter-phone', model: 'fixture', models: [], available: true }]);
    assert.deepEqual(phoneOnly.map(row => row.label), ['OpenRouter · your key']);

    for (const lang of i18n.LANGS) {
      i18n.setLang(lang);
      const bridgeTag = i18n.t('aiTagBridge').toLowerCase();
      const rows = ai.aiEngineRows(all);
      for (const row of rows) {
        assert.doesNotMatch(row.label, /cloud|ollama\.com|Google/i, `${lang} ${row.id}: ${row.label}`);
        const hasBridge = row.label.toLowerCase().includes(bridgeTag);
        assert.equal(hasBridge, row.id !== 'openrouter-phone', `${lang} ${row.id}: ${row.label}`);
        assert.ok(enc.encode(row.label).length <= pageLimits.PAGE_LIMITS.listItemBytes, `${lang} ${row.id}: ${row.label}`);
        assert.ok(text.glassTextWidth('  ' + row.label) <= 540, `${lang} ${row.id}: ${row.label}`);
        // The 24-byte glasses menu name limit always holds after clipping.
        const menuLabel = text.clipBytes(i18n.t('aiEngineMenu', ai.aiStatusModel({ engine: row.id, model: 'fixture' })), 24);
        assert.ok(enc.encode(menuLabel).length <= 24, `${lang} ${row.id} menu: ${menuLabel}`);
      }
      // OpenRouter PC vs OpenRouter phone remain distinct in the picker AND in chat headers / Continue rows.
      const pcRow = rows.find(row => row.id === 'openrouter');
      const phoneRow = rows.find(row => row.id === 'openrouter-phone');
      assert.notEqual(pcRow.label, phoneRow.label, `${lang}: picker rows distinct`);
      assert.notEqual(ai.aiEngineName('openrouter'), ai.aiEngineName('openrouter-phone'), `${lang}: header names distinct`);
      assert.notEqual(
        ai.aiStatusModel({ engine: 'openrouter', model: 'fixture' }),
        ai.aiStatusModel({ engine: 'openrouter-phone', model: 'fixture' }),
        `${lang}: status models distinct`,
      );
      assert.ok(i18n.t('aiOpenRouterBridgeNote').trim().length > 0, `${lang}: PC OpenRouter bridge note`);
    }
  } finally {
    i18n.setLang('en');
  }
});

test('an old saved plain default resolves to its workspace engine and keeps the old id for new chats', () => {
  const rows = ['local', 'claude-workspace', 'codex-workspace'].map(id => ({ id, model: 'fixture', models: [], available: true }));
  const claude = ai.resolveAiDefault(rows, 'claude');
  assert.deepEqual([claude.engine.id, claude.fallback, claude.legacy], ['claude-workspace', false, 'claude']);
  const codex = ai.resolveAiDefault(rows, 'codex');
  assert.deepEqual([codex.engine.id, codex.fallback, codex.legacy], ['codex-workspace', false, 'codex']);
  // A workspace default is exact (no legacy); names read Claude and Codex for both ids.
  assert.equal(ai.resolveAiDefault(rows, 'claude-workspace').legacy, undefined);
  for (const id of ['claude', 'claude-workspace']) assert.equal(ai.aiEngineName(id), 'Claude');
  for (const id of ['codex', 'codex-workspace']) assert.equal(ai.aiEngineName(id), 'Codex');
  // Without the workspace engine the old default falls back like any missing engine.
  const fallback = ai.resolveAiDefault([rows[0]], 'claude');
  assert.deepEqual([fallback.engine.id, fallback.fallback, fallback.legacy], ['local', true, undefined]);
});
