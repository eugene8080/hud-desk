// Loads app/src/i18n.ts and its per-language dictionaries (app/src/i18n/<lang>.ts) into one VM
// context, the way the app bundles them. Not a test file itself (node --test runs *.test.mjs).
//   const { exports, sandbox } = loadI18n();
// `sandbox` is the VM's global object: set `sandbox.navigator = { language: 'de-DE' }` to stand in
// for the phone's language list (i18n.ts phoneLanguages reads it at every call).
import vm from 'node:vm';
import { readFileSync, readdirSync } from 'node:fs';
import ts from '../app/node_modules/typescript/lib/typescript.js';

const transpile = url => ts.transpileModule(readFileSync(url, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;

const DICTIONARIES = new URL('../app/src/i18n/', import.meta.url);

export function loadI18n(globals = {}) {
  const modules = new Map();
  for (const name of readdirSync(DICTIONARIES).filter(file => file.endsWith('.ts')).sort()) {
    const exports = {};
    // A dictionary imports only a type from ./en, which TypeScript erases: no require needed.
    vm.runInNewContext(transpile(new URL(name, DICTIONARIES)), { exports });
    modules.set(`./i18n/${name.slice(0, -3)}`, exports);
  }
  const exports = {};
  const sandbox = {
    exports,
    require: name => {
      if (!modules.has(name)) throw new Error(`app/src/i18n.ts requires ${name}, which tests/load-i18n.mjs did not load`);
      return modules.get(name);
    },
    ...globals,
  };
  vm.runInNewContext(transpile(new URL('../app/src/i18n.ts', import.meta.url)), sandbox);
  return { exports, sandbox };
}
