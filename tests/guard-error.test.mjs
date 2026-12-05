// Glasses guard() error screen: Coding title is the module label; network failures use offline wording.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import ts from '../app/node_modules/typescript/lib/typescript.js';
import { loadI18n } from './load-i18n.mjs';

const transpile = name => ts.transpileModule(readFileSync(new URL(`../app/src/${name}`, import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const load = (name, context = {}) => {
  const exports = {};
  vm.runInNewContext(transpile(name), { exports, ...context });
  return exports;
};

const { exports: i18n } = loadI18n();
const text = load('text.ts', { TextEncoder });
const canvasDocument = {
  createElement: () => ({ getContext: () => ({ font: '', measureText: value => ({ width: value.length * 10 }) }) }),
};
const list = load('session-list.ts', {
  __APP_VERSION__: '1.0.191',
  TextEncoder,
  document: canvasDocument,
  require: name => (name === './i18n' ? i18n : text),
});
const guard = load('guard-error.ts', { require: name => (name === './i18n' ? i18n : undefined) });

test('Coding module label is Coding, not Orca-glass', () => {
  assert.equal(list.moduleLabel('coding'), 'Coding');
  assert.notEqual(list.moduleLabel('coding'), 'Orca-glass');
});

test('guardErrorScreen: Failed to fetch uses offline title and body', () => {
  const screen = guard.guardErrorScreen(list.moduleLabel('coding'), new TypeError('Failed to fetch'));
  assert.equal(screen.title, i18n.t('offlineTitle'));
  assert.equal(screen.title, 'Cannot reach your PC');
  assert.equal(screen.text, i18n.t('offline', 'Failed to fetch'));
  assert.doesNotMatch(screen.text, /^Error: /);
  assert.match(screen.text, /Failed to fetch/);
});

test('guardErrorScreen: timeout and Bridge is not connected are unreachable', () => {
  const timeout = Object.assign(new Error('signal timed out'), { name: 'TimeoutError' });
  assert.equal(guard.isUnreachableBridgeError(timeout), true);
  assert.equal(guard.guardErrorScreen('Coding', timeout).title, 'Cannot reach your PC');

  const missing = new Error('Bridge is not connected');
  assert.equal(guard.isUnreachableBridgeError(missing), true);
  assert.equal(guard.guardErrorScreen('Coding', missing).title, i18n.t('offlineTitle'));
});

test('guardErrorScreen: other errors keep the module title and Error: text', () => {
  const screen = guard.guardErrorScreen(list.moduleLabel('coding'), new Error('folder missing'));
  assert.equal(screen.title, 'Coding');
  assert.equal(screen.text, i18n.t('error', 'folder missing'));
  assert.equal(screen.text, 'Error: folder missing');
});

test('main.ts Coding guard uses moduleLabel and guardErrorScreen (no Orca-glass leftover)', () => {
  const source = readFileSync(new URL('../app/src/main.ts', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /guard\(\s*['"]Orca-glass['"]/);
  assert.doesNotMatch(source, /['"]Orca-glass['"]/);
  assert.match(source, /guard\(moduleLabel\('coding'\)/);
  assert.match(source, /guardErrorScreen/);
});
