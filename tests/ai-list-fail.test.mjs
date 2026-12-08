// AI Chat list failure with Antigravity effort (2026-12-07): Object.hasOwn is Chrome 93+;
// Even's WebView can be older. ai-chat.ts must use hasOwnProperty.call so effort rows render.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import ts from '../app/node_modules/typescript/lib/typescript.js';
import { loadI18n } from './load-i18n.mjs';

const { exports: i18nExports } = loadI18n();
const textExports = {};
vm.runInNewContext(ts.transpileModule(readFileSync(new URL('../app/src/text.ts', import.meta.url), 'utf8'),
  { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText,
{ exports: textExports, TextEncoder });
const codingReadExports = {};
vm.runInNewContext(ts.transpileModule(readFileSync(new URL('../app/src/coding-read.ts', import.meta.url), 'utf8'),
  { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText,
{ exports: codingReadExports });
const listExports = {};
vm.runInNewContext(ts.transpileModule(readFileSync(new URL('../app/src/session-list.ts', import.meta.url), 'utf8'),
  { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText,
{ exports: listExports, __APP_VERSION__: '1.0.12', require: name => name === './i18n' ? i18nExports : textExports,
  TextEncoder, document: { createElement: () => ({ getContext: () => ({ font: '', measureText: t => ({ width: t.length * 10 }) }) }) } });
const aiCalendarExports = {};
vm.runInNewContext(ts.transpileModule(readFileSync(new URL('../app/src/ai-calendar.ts', import.meta.url), 'utf8'),
  { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText,
{ exports: aiCalendarExports, require: () => i18nExports, Intl });

function loadAi(objectGlobal) {
  const exports = {};
  vm.runInNewContext(ts.transpileModule(readFileSync(new URL('../app/src/ai-chat.ts', import.meta.url), 'utf8'),
    { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText,
  { exports, require: name => ({ './ai-calendar': aiCalendarExports, './coding-read': codingReadExports,
    './session-list': listExports, './i18n': i18nExports })[name], Object: objectGlobal, Map });
  return exports;
}

const noHasOwn = new Proxy(Object, {
  get(target, prop, receiver) {
    if (prop === 'hasOwn') return undefined;
    return Reflect.get(target, prop, receiver);
  },
  has(target, prop) {
    if (prop === 'hasOwn') return false;
    return Reflect.has(target, prop);
  },
});

const liveRows = [
  { id: 'agy-new-1', item: null, title: '', engine: 'antigravity', model: 'gemini-4-hydrogen-low',
    modelLabel: 'Gemini 4 Hydrogen', effort: 'low', updatedAt: 1, calendar: true, working: false, unread: false },
  { id: 'claude-reader', item: { kind: 'reader', id: 'doc-1' }, title: 'AB', engine: 'claude', model: 'opus',
    updatedAt: 1, calendar: true, repliedAt: 1, working: false, unread: false },
  { id: 'agy-reader', item: { kind: 'reader', id: 'doc-2' }, title: 'CD', engine: 'antigravity', model: 'auto',
    updatedAt: 1, calendar: true, repliedAt: 1, working: false, unread: false },
];

test('aiColumns and aiEffortName work when Object.hasOwn is missing', () => {
  assert.equal(typeof noHasOwn.hasOwn, 'undefined');
  const ai = loadAi(noHasOwn);
  assert.equal(ai.aiEffortName('low'), 'Low');
  for (const row of liveRows) {
    assert.doesNotThrow(() => ai.aiColumns(row, true));
    assert.doesNotThrow(() => ai.aiStatusModel(row));
  }
  const { right } = ai.aiColumns(liveRows[0], true);
  assert.match(right, /Antigravity/);
  assert.match(right, /Gemini 4/);
  assert.equal(ai.aiTitle({ title: '' }), 'New chat');
  assert.equal(ai.aiTitle({ title: null }), 'New chat');
  assert.equal(ai.aiTitle({}), 'New chat');
  const engine = { id: 'antigravity', model: 'auto', available: true,
    groups: [{ id: 'gemini-4-hydrogen-high', label: 'Gemini 4 Hydrogen',
      variants: { low: 'gemini-4-hydrogen-low', high: 'gemini-4-hydrogen-high' } }] };
  assert.equal(ai.aiEfforts(engine, 'gemini-4-hydrogen-high').join(','), 'low,high');
});

test('aiColumns live Antigravity effort shapes with a normal Object', () => {
  const ai = loadAi(Object);
  for (const show of [false, true]) {
    for (const row of liveRows) {
      const col = ai.aiColumns(row, show);
      assert.ok(col.title);
      assert.ok(col.right);
    }
  }
  assert.equal(ai.aiStatusModel(liveRows[0]), 'Antigravity Gemini 4 Hydrogen · Low');
  assert.equal(ai.aiStatusModel({ engine: 'antigravity', model: 'gemini-4-hydrogen-high', modelLabel: 'Gemini 4 Hydrogen', effort: null }),
    'Antigravity Gemini 4 Hydrogen');
});

test('aiError: a known code has its sentence; any other message keeps its reason after the title', () => {
  const { aiError } = loadAi(Object);
  assert.equal(aiError('engine unavailable'), i18nExports.t('aiEngineUnavailable'));
  assert.equal(aiError('Failed to fetch'), `${i18nExports.t('aiUnavailable')}: Failed to fetch`);
  assert.equal(aiError('HTTP 500\n\u0007 oops'), `${i18nExports.t('aiUnavailable')}: HTTP 500 oops`);
  assert.equal(aiError('x'.repeat(200)), `${i18nExports.t('aiUnavailable')}: ${'x'.repeat(80)}`);
  assert.equal(aiError(''), i18nExports.t('aiUnavailable'), 'no reason known: only then the bare title');
  assert.equal(aiError(undefined), i18nExports.t('aiUnavailable'));
});
