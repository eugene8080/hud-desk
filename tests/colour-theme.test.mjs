// The phone's colour theme (Eugene, 2026-12-18: "multiple color themes selectable"; app/src/colour-theme.ts).
// Synthetic: the real module in a VM with a stub page and store.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseHTML } from 'linkedom';
import ts from '../app/node_modules/typescript/lib/typescript.js';
import { APP_THEMES, DEFAULT_THEME } from '../app/src/design/tokens.mjs';

const mod = {};
vm.runInNewContext(ts.transpileModule(readFileSync(new URL('../app/src/colour-theme.ts', import.meta.url), 'utf8'),
  { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, { exports: mod });

const expectedThemes = [
  ['hud-desk-classic', 'HUD Desk Classic'],
  ['bloomberg-terminal', 'Terminal Amber'],
  ['bloomberg-launchpad', 'Terminal Navy'],
  ['tokyo-night', 'Tokyo Night'],
  ['nord', 'Nord'],
  ['night-owl', 'Night Owl'],
  ['blade-runner-tyrell', 'Noir Gold'],
  ['cyberpunk-netrunner', 'Neon Magenta'],
  ['vscode-dark-modern', 'Code Dark Modern'],
];

function page(optionCount = 0) {
  const attrs = {}, cache = {}, listeners = [];
  const select = {
    value: '', options: { length: optionCount }, filled: null,
    replaceChildren(...nodes) { this.filled = nodes; this.options = { length: nodes.length }; },
    addEventListener(type, fn) { listeners.push(fn); },
  };
  const doc = {
    documentElement: { setAttribute: (name, value) => { attrs[name] = value; } },
    getElementById: id => (id === 'colour-theme' ? select : null),
    createElement: () => ({ value: '', textContent: '' }),
  };
  return { doc, win: { localStorage: { setItem: (k, v) => { cache[k] = v; } } }, attrs, cache, select, change: () => listeners.forEach(fn => fn()) };
}

test('a saved theme is applied, cached for the first paint and shown in the row; a change is saved', async () => {
  const p = page(), saved = [], changed = [];
  const theme = mod.createColourTheme({ doc: p.doc, win: p.win, load: async () => 'nord', save: async id => saved.push(id), changed: id => changed.push(id) });
  await theme.start();
  assert.equal(p.attrs['data-palette'], 'nord');
  assert.equal(p.cache[mod.COLOUR_THEME_CACHE_KEY], 'nord');
  assert.equal(p.select.value, 'nord');
  assert.equal(p.select.filled.length, APP_THEMES.length, 'the options come from COLOUR_THEMES');
  p.select.value = 'tokyo-night';
  p.change();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(p.attrs['data-palette'], 'tokyo-night');
  assert.deepEqual(saved, ['tokyo-night']);
  assert.deepEqual(changed, ['nord', 'tokyo-night']);
  assert.equal(theme.theme(), 'tokyo-night');
});

test('nothing saved, or an unknown id, starts on the default theme', async () => {
  for (const stored of [null, '', 'current', 'neon-rain', '<script>']) {
    const p = page(APP_THEMES.length);
    await mod.createColourTheme({ doc: p.doc, win: p.win, load: async () => stored, save: async () => {} }).start();
    assert.equal(p.attrs['data-palette'], DEFAULT_THEME, String(stored));
    assert.equal(p.select.value, 'hud-desk-classic');
    assert.equal(p.select.filled, null, 'the markup already lists every theme');
  }
});

test('every stored theme id still selects its palette and shows the expected name', async () => {
  for (const [id, name] of expectedThemes) {
    const p = page();
    await mod.createColourTheme({ doc: p.doc, win: p.win, load: async () => id, save: async () => {} }).start();
    assert.equal(p.attrs['data-palette'], id);
    assert.equal(p.cache[mod.COLOUR_THEME_CACHE_KEY], id);
    assert.equal(p.select.value, id);
    assert.equal(p.select.filled.find(option => option.value === id).textContent, name);
    assert.equal(mod.colourThemeName(id), name);
  }
});

test('the built app uses the new colour theme and font picker labels', async () => {
  const { build } = await import('../app/node_modules/vite/dist/node/index.js');
  const bundle = await build({
    root: fileURLToPath(new URL('../app/', import.meta.url)),
    build: { write: false },
    logLevel: 'silent',
  });
  const html = bundle.output.find(asset => asset.fileName === 'index.html');
  assert.ok(html, 'Vite must emit the phone entry point');
  const { document } = parseHTML(String(html.source));
  const options = [...document.querySelectorAll('#colour-theme option')];
  assert.deepEqual(options.map(option => [option.value, option.textContent]), expectedThemes);
  assert.doesNotMatch(options.map(option => option.textContent).join('\n'), /Bloomberg (?:Amber|Navy)|Tyrell|Netrunner|VS Code/i);
  const scripts = bundle.output.filter(asset => asset.type === 'chunk').map(chunk => chunk.code).join('\n');
  for (const label of ['Helv 14', 'Helv 17', 'Sans Serif 20', 'Pony']) assert.ok(scripts.includes(label), label);
  assert.deepEqual(scripts.match(/\b(?:Helvetica|MS Sans Serif|Sony)\b|VS Code (?:Dark|High Contrast)/gi) ?? [], []);
});

test('a host without storage or the row still applies the theme', async () => {
  const attrs = {};
  const theme = mod.createColourTheme({ doc: { documentElement: { setAttribute: (n, v) => { attrs[n] = v; } } }, win: undefined,
    load: async () => 'night-owl', save: async () => {} });
  await theme.start();
  assert.equal(attrs['data-palette'], 'night-owl');
  // Like Appearance, the choice is shared between the real and the Demo preferences (demo-mode.ts SHARED_PREF_KEYS).
  assert.match(readFileSync(new URL('../app/src/demo-mode.ts', import.meta.url), 'utf8'), new RegExp(`SHARED_PREF_KEYS[^=]*= \\[[^\\]]*'${mod.COLOUR_THEME_KEY}'`));
});
