// A shared loader for app modules in tests (2026-12-11): app/src/<file>.ts transpiled to CommonJS and run in a VM, its
// relative imports resolved the same way (./x -> x.ts or x/index.ts), so a test asks for a module by path and gets it
// with everything it imports. New HUD styles registered in styles/index.ts then never break another style's test.
// Not a test file itself.
//   const load = appLoader();
//   const { hudStyles } = load('hud-home/styles/index.ts');
// - ESM modules (.mjs) are imported once here and shared;
// - i18n.ts is the real dictionary (tests/load-i18n.mjs), the same object for every module;
// - Vite asset imports ('./font.ttf?inline') resolve to an empty data URL (no FontFace in the VM);
// - stubs: { '<path from app/src without extension>': exports } replace a module (a test's fake).
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { posix } from 'node:path';
import vm from 'node:vm';
import ts from '../app/node_modules/typescript/lib/typescript.js';
import { loadI18n } from './load-i18n.mjs';
import * as pure from '../app/src/hud-home/hud-pure.mjs';
import * as textMatch from '../app/src/text-match.mjs';
import * as chatArticle from '../app/src/chat-article.mjs';
import * as chatLang from '../app/src/chat-lang.mjs';
// Save from Chrome / Open a file (2026-12-19): the converters shared with the bridge, and Readability (CommonJS).
import * as markdownCore from '../app/src/reader-markdown-core.mjs';
import * as structureCore from '../app/src/reader-structure-core.mjs';
import * as pdfCore from '../app/src/reader-pdf-core.mjs';
import { createRequire } from 'node:module';
const { Readability } = createRequire(import.meta.url)('@mozilla/readability');

// Renderer tests can exercise the complete registry independently of the store's offered list.
export function registeredHudStyleIds(load) {
  return load('hud-home/styles/index.ts').HUD_STYLE_FACTORIES.map(({ id }) => id);
}

const src = new URL('../app/src/', import.meta.url);
const exists = p => existsSync(new URL(p, src));

export function appLoader({ stubs = {}, globals = {} } = {}) {
  const { exports: i18n, assistant } = loadI18n();
  const modules = new Map([
    ['assistant-name.ts', assistant],
    ['hud-home/hud-pure.mjs', pure], ['text-match.mjs', textMatch], ['chat-article.mjs', chatArticle], ['chat-lang.mjs', chatLang],
    ['i18n.ts', i18n],
    ['reader-markdown-core.mjs', markdownCore], ['reader-structure-core.mjs', structureCore], ['reader-pdf-core.mjs', pdfCore],
    ['@mozilla/readability.ts', { Readability }],
  ]);
  for (const [key, value] of Object.entries(stubs)) modules.set(key.endsWith('.ts') || key.endsWith('.mjs') ? key : `${key}.ts`, value);
  function resolve(from, name) {
    const path = posix.normalize(posix.join(posix.dirname(from), name));
    if (/\.(mjs|ts)$/.test(path)) return path;
    if (modules.has(`${path}.ts`) || exists(`${path}.ts`)) return `${path}.ts`;
    if (exists(`${path}/index.ts`)) return `${path}/index.ts`;
    return `${path}.ts`;
  }
  function load(file) {
    if (modules.has(file)) return modules.get(file);
    const exports = {};
    modules.set(file, exports); // before running: an import cycle gets the partial exports, as in CommonJS
    let source = readFileSync(new URL(file, src), 'utf8');
    if (file === 'hud-home/styles/private-registry.ts') {
      const folder = new URL('./hud-home/styles/private/', src);
      // Match Vite's eager default imports in the CommonJS test VM: the styles (*.style.ts) and the phone extras
      // (*.extra.ts, app/src/phone-extras.ts), each glob by the suffix in its pattern.
      const names = process.env.HUD_PRIVATE_STYLES === '1' && existsSync(folder) ? readdirSync(folder).sort() : [];
      source = source.replace(/import\.meta\.glob<\w+>\('\.\/private\/\*(\.\w+\.ts)'[^\n]*\)/g, (_, suffix) =>
        '[' + names.filter(name => name.endsWith(suffix)).map(name => 'require(' + JSON.stringify('./private/' + name) + ').default').join(', ') + ']');
    }
    // Any other Vite glob (asset URL lists in a module) is an empty record in the VM: no files are bundled here.
    else source = source.replace(/import\.meta\.glob(?:<[^>]*>)?\([^\n]*\)/g, '{}');
    const { outputText } = ts.transpileModule(source, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    });
    vm.runInNewContext(outputText, {
      exports, Intl, Date, TextEncoder, TextDecoder, URL, URLSearchParams, setTimeout, clearTimeout, console, ...globals,
      require: name => {
        if (name.includes('?inline') || /\.(ttf|woff2?|png|css)$/.test(name)) return { default: '' };
        // A JSON import (Vite's default export): the parsed file.
        if (name.endsWith('.json')) {
          return { default: JSON.parse(readFileSync(new URL(posix.normalize(posix.join(posix.dirname(file), name)), src), 'utf8')) };
        }
        return load(resolve(file, name));
      },
    }, { filename: file });
    return exports;
  }
  return path => load(/\.(ts|mjs)$/.test(path) ? path : `${path}.ts`);
}
