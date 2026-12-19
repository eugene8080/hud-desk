// Loads the phone's Save from Chrome modules (2026-12-19, worker reader-paste) the way the app bundles them, for the test
// harnesses that load app/src/phone.ts: app/src/phone-paste.ts with app/src/reader-paste.ts and
// app/src/reader-file-phone.ts, and the shared converters they import. Not a test file itself (node --test runs *.test.mjs).
//   Object.assign(modules, pasteModules(i18n));
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import ts from '../app/node_modules/typescript/lib/typescript.js';

const require = createRequire(import.meta.url);
const { Readability } = require('@mozilla/readability');
const core = await import('../app/src/reader-markdown-core.mjs');
const structureCore = await import('../app/src/reader-structure-core.mjs');
const pdfCore = await import('../app/src/reader-pdf-core.mjs');

const transpile = name => ts.transpileModule(readFileSync(new URL(`../app/src/${name}`, import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const load = (name, context) => { const exports = {}; vm.runInNewContext(transpile(name), { exports, ...context }); return exports; };

export function pasteModules(i18n) {
  const paste = load('reader-paste.ts', { URL, require: name => ({
    '@mozilla/readability': { Readability }, './reader-markdown-core.mjs': core, './reader-structure-core.mjs': structureCore,
  })[name] });
  const file = load('reader-file-phone.ts', { URL, TextDecoder, btoa, atob, require: name => ({
    './reader-paste': paste, './reader-pdf-core.mjs': pdfCore, './reader-structure-core.mjs': structureCore, './reader-markdown-core.mjs': core,
  })[name] });
  const phonePaste = load('phone-paste.ts', { require: name => ({ './i18n': i18n, './reader-paste': paste, './reader-file-phone': file })[name] });
  return { './reader-paste': paste, './reader-file-phone': file, './phone-paste': phonePaste };
}
