// The HUD home's app modules (app/src/hud-home/) for a controller harness that runs main.ts in a VM (tests/ui.test.mjs).
// Not a test file itself. Pass the harness's own fine-text, glyph and proportional modules, so the HUD draws with the
// same tables as the rest of the page. The font loader is a no-op: there is no FontFace in the VM, and the software
// canvas (hud-render.ts softCanvas) records outline-font text without drawing it.
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import ts from '../app/node_modules/typescript/lib/typescript.js';
import * as pure from '../app/src/hud-home/hud-pure.mjs';
import { appLoader } from './app-loader.mjs';

const transpile = path => ts.transpileModule(readFileSync(new URL(`../app/src/${path}`, import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;

export function hudHomeModules({ fine, glyphs, prop, privateStyles }) {
  const load = (path, imports) => {
    const exports = {};
    vm.runInNewContext(transpile(path), { exports, Intl, Date, setTimeout, clearTimeout, URLSearchParams,
      require: name => { if (!(name in imports)) throw new Error(`${path} requires ${name}`); return imports[name]; } });
    return exports;
  };
  const metrics = load('hud-home/vector-metrics.ts', {});
  const fonts = load('hud-home/hud-fonts.ts', { '../fonts/glyphs': glyphs, '../fonts/proportional': prop, './vector-metrics': metrics });
  const exchanges = load('hud-home/exchanges.ts', {});
  const sharedLoader = appLoader({ stubs: privateStyles && {
    'hud-home/styles/private-registry': {
      privateHudStyles: privateStyles,
      privateHudStyle: id => privateStyles.find(style => style.id === id),
      privateHudText: () => '',
      privatePhoneExtras: [],
    },
  } });
  const privateRegistry = sharedLoader('hud-home/styles/private-registry.ts');
  const catalog = load('hud-home/hud-catalog.ts', { './exchanges': exchanges, './styles/private-registry': privateRegistry });
  const data = load('hud-home/hud-data.ts', { './exchanges': exchanges, './hud-catalog': catalog });
  const crisp = load('hud-home/hud-crisp.ts', { '../fine-text': fine });
  const render = load('hud-home/hud-render.ts', { '../fine-text': fine, './hud-pure.mjs': pure, './hud-fonts': fonts,
    './hud-data': data, './hud-crisp': crisp, './hud-catalog': catalog, './styles/private-registry': privateRegistry, './hud-weather-cluster': load('hud-home/hud-weather-cluster.ts', {}) });
  const feed = load('hud-home/hud-feed.ts', { './exchanges': exchanges, './hud-catalog': catalog });
  const design = load('hud-home/hud-design.ts', {});
  const track1Scaled = load('hud-home/styles/track1-scaled.ts', {});
  const vectorLedger = load('hud-home/styles/vector-ledger.ts', { '../hud-design': design, './track1-scaled': track1Scaled });
  const rainArchiveMod = load('hud-home/styles/rain-archive.ts', { '../hud-data': data });
  // The style registry with every registered style, through the shared loader (tests/app-loader.mjs).
  const stylesMod = sharedLoader('hud-home/styles/index.ts');
  const jarvisPanelMod = sharedLoader('hud-home/styles/jarvis-panel.ts');
  const jarvisAnimMod = sharedLoader('hud-home/hud-jarvis-anim.ts');
  const home = load('hud-home/hud-home.ts', { './hud-feed': feed, './hud-data': data, './hud-render': render, './hud-design': design,
    './hud-fonts': fonts, './hud-catalog': catalog, './styles': stylesMod, './styles/jarvis-panel': jarvisPanelMod, './styles/private-registry': privateRegistry });
  const weather = load('hud-home/hud-weather.ts', {});
  return {
    './hud-home/hud-home': home,
    './hud-home/hud-render': render,
    './hud-home/hud-crisp': crisp,
    './hud-home/hud-catalog': catalog,
    './hud-home/hud-jarvis-anim': jarvisAnimMod,
    './hud-home/styles': stylesMod,
    './hud-home/styles/jarvis-panel': jarvisPanelMod,
    './hud-home/styles/private-registry': { ...privateRegistry, mountPrivateHudMotionControls() {} },
    './hud-home/hud-data': data,
    './hud-home/hud-weather': weather,
    // The phone card needs a DOM; the controller harness's stub page has none (tests/hud-home.test.mjs covers it).
    './hud-home/phone-hud': { createPhoneHud: () => ({ render() {}, async refreshWatchlist() {} }) },
    './hud-home/hud-fonts-load': { loadHudFonts: async () => [] },
  };
}
