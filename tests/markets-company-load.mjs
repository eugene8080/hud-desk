// Loads the Markets company view's modules (app/src/markets-company.ts, markets-company-glasses.ts, phone-company.ts,
// markets-demo.ts) and what they import into VM contexts, the way tests/markets-app.test.mjs loads Markets. Not a test
// file itself (node --test runs *.test.mjs): tests/markets-company.test.mjs uses it, and so can a local preview script
// that draws the pages to PNG. Invented data only.
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import ts from '../app/node_modules/typescript/lib/typescript.js';
import { loadI18n, sharedAssistant } from './load-i18n.mjs';
import * as synthetic from '../app/src/markets-synthetic.mjs';
import * as cachePolicy from '../app/src/markets-cache-policy.mjs';

const transpile = name => ts.transpileModule(readFileSync(new URL(`../app/src/${name}`, import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;

export function loadCompanyModules(globals = {}) {
  const { exports: i18n } = loadI18n();
  const imports = { './i18n': i18n, './markets-synthetic.mjs': synthetic, './markets-cache-policy.mjs': cachePolicy };
  const require = name => {
    if (!(name in imports)) throw new Error(`tests/markets-company-load.mjs did not load ${name}`);
    return imports[name];
  };
  const load = (name, context = {}) => { const exports = {}; vm.runInNewContext(transpile(name), { exports, Intl, require, ...globals, ...context }); return exports; };
  imports['./text'] = load('text.ts', { TextEncoder });
  imports['./fonts/glyphs'] = load('fonts/glyphs.ts');
  imports['./fonts/proportional'] = load('fonts/proportional.ts');
  imports['./fine-text'] = load('fine-text.ts', { Uint8ClampedArray });
  imports['./markets-chart-axes'] = load('markets-chart-axes.ts');
  imports['./markets-intraday'] = load('markets-intraday.ts');
  imports['./markets-asset-class'] = load('markets-asset-class.ts');
  imports['./assistant-name'] = sharedAssistant;
  imports['./markets-lookup'] = load('markets-lookup.ts');
  imports['./markets-voice-directory'] = load('markets-voice-directory.ts');
  imports['./markets-twelve-data'] = load('markets-twelve-data.ts', { URL, AbortSignal });
  imports['./markets-fmp'] = load('markets-fmp.ts', { URL, AbortSignal });
  imports['./markets-combined'] = load('markets-combined.ts', { URL, AbortSignal });
  imports['./coding-read'] = load('coding-read.ts');
  imports['./markets-read'] = load('markets-read.ts');
  imports['./markets'] = load('markets.ts');
  imports['./markets-company'] = load('markets-company.ts');
  imports['./markets-company-glasses'] = load('markets-company-glasses.ts');
  imports['./phone-company'] = load('phone-company.ts');
  imports['./phone-key-field'] = load('phone-key-field.ts');
  imports['./share'] = load('share.ts');
  const demo = load('markets-demo.ts');
  return { i18n, imports, load, fine: imports['./fine-text'], markets: imports['./markets'], axes: imports['./markets-chart-axes'], intraday: imports['./markets-intraday'], company: imports['./markets-company'],
    glasses: imports['./markets-company-glasses'], phoneCompany: imports['./phone-company'], demo, twelve: imports['./markets-twelve-data'], fmp: imports['./markets-fmp'], combined: imports['./markets-combined'] };
}
