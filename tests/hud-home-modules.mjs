// The HUD home's app modules (app/src/hud-home/) for a controller harness that runs main.ts in a VM (tests/ui.test.mjs).
// Not a test file itself. Pass the harness's own fine-text, glyph and proportional modules, so the HUD draws with the
// same tables as the rest of the page. The font loader is a no-op: there is no FontFace in the VM, and the software
// canvas (hud-render.ts softCanvas) records outline-font text without drawing it.
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import ts from '../app/node_modules/typescript/lib/typescript.js';
import * as pure from '../app/src/hud-home/hud-pure.mjs';

const transpile = path => ts.transpileModule(readFileSync(new URL(`../app/src/${path}`, import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;

export function hudHomeModules({ fine, glyphs, prop }) {
  const load = (path, imports) => {
    const exports = {};
    vm.runInNewContext(transpile(path), { exports, Intl, Date, setTimeout, clearTimeout,
      require: name => { if (!(name in imports)) throw new Error(`${path} requires ${name}`); return imports[name]; } });
    return exports;
  };
  const metrics = load('hud-home/vector-metrics.ts', {});
  const fonts = load('hud-home/hud-fonts.ts', { '../fonts/glyphs': glyphs, '../fonts/proportional': prop, './vector-metrics': metrics });
  const exchanges = load('hud-home/exchanges.ts', {});
  const data = load('hud-home/hud-data.ts', { './exchanges': exchanges });
  const render = load('hud-home/hud-render.ts', { '../fine-text': fine, './hud-pure.mjs': pure, './hud-fonts': fonts, './hud-data': data });
  const feed = load('hud-home/hud-feed.ts', { './exchanges': exchanges });
  const design = load('hud-home/v1-design.ts', {});
  const home = load('hud-home/hud-home.ts', { './hud-feed': feed, './hud-data': data, './hud-render': render, './v1-design': design });
  return {
    './hud-home/hud-home': home,
    './hud-home/hud-render': render,
    './hud-home/hud-fonts-load': { loadHudFonts: async () => [] },
  };
}
