// Builds docs/design-system/playground.html: ONE standalone file (no server, no network) where every design-system
// token can be changed live on real HUD Desk screens (docs/design-system.md 'Playground').
//
// Inputs:
//   app/index.html                 the phone page's CSS (all <style> blocks), the real rules the tokens drive
//   app/src/design/tokens.mjs      the tokens, palettes, schema (bundled in)
//   app/src/phone-company.ts ...   the real company-view renderer and Demo data (bundled in)
//   scripts/playground/ui.mjs      controls, keyboard, persistence, export (bundled in)
//   .local/design-system/snap/     DOM snapshots of the running phone preview with Demo data (watchlist, mail,
//                                  settings, ai): see 'Snapshots' in docs/design-system.md. Invented data only.
//   the font files named in FONTS  embedded as data URIs (each SIL OFL 1.1; licence files beside them in the repo)
//
// Usage: node scripts/build-playground.mjs [--check]
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { FONTS, normalizeSystem, validateTokenSet } from '../app/src/design/tokens.mjs';

const ROOT = new URL('..', import.meta.url);
const OUT = new URL('docs/design-system/playground.html', ROOT);
const SNAP_DIR = new URL('.local/design-system/snap/', ROOT);
export const SNAPSHOTS = ['watchlist', 'mail', 'settings', 'ai'];
const read = path => readFileSync(new URL(path, ROOT), 'utf8');

// The family name each bundled font registers under (the stacks in FONTS name these).
const FAMILY = { 'hd-mono': 'HD Mono', 'plex-mono': 'IBM Plex Mono', 'roboto-mono': 'Roboto Mono', 'chivo-mono': 'Chivo Mono', 'departure-mono': 'Departure Mono' };
function fontCss() {
  return Object.entries(FONTS).filter(([, f]) => f.file).map(([id, f]) => {
    const bytes = readFileSync(new URL(f.file, ROOT));
    const format = f.file.endsWith('.woff2') ? 'woff2' : 'truetype';
    const mime = format === 'woff2' ? 'font/woff2' : 'font/ttf';
    // Variable fonts cover the whole weight range; static ones register their own weight (HD Mono spans 400-650).
    const weight = /Variable/.test(f.file) ? '100 900' : id === 'hd-mono' ? '400 650' : '400';
    return `/* ${f.label}: ${f.licence} */\n@font-face { font-family: "${FAMILY[id]}"; src: url("data:${mime};base64,${bytes.toString('base64')}") format("${format}"); font-weight: ${weight}; font-display: block; }`;
  }).join('\n');
}

function appCss() {
  const html = read('app/index.html');
  const css = [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map(m => m[1]).join('\n');
  // The page's own @font-face points at a relative file; the playground supplies every font itself.
  return css.replace(/@font-face\s*\{[^}]*\}/g, '');
}

// Snapshot bodies with their pictures moved to one shared list (each picture is in the file once).
function snapshots(assets) {
  const out = {};
  for (const name of SNAPSHOTS) {
    const file = new URL(`${name}.html`, SNAP_DIR);
    if (!existsSync(file)) throw new Error(`build-playground: missing snapshot ${fileURLToPath(file)} (docs/design-system.md 'Snapshots')`);
    const text = readFileSync(file, 'utf8');
    const scroll = Number(/data-scroll="(\d+)"/.exec(text)?.[1] ?? 0);
    const body = /<body[^>]*>([\s\S]*)<\/body>/.exec(text)?.[1];
    if (!body) throw new Error(`build-playground: no <body> in ${name}.html`);
    const lean = body.replace(/data:[a-z0-9.+/-]+;base64,[A-Za-z0-9+/=]+/gi, uri => {
      let i = assets.indexOf(uri);
      if (i < 0) { assets.push(uri); i = assets.length - 1; }
      return `pg-asset:${i}`;
    });
    out[name] = { body: lean, scroll };
  }
  return out;
}

// Saved options (docs/design-system/options/*.json, one exported set each, listed first as presets): Eugene's
// exports, kept so he can compare them ("set this as a new option 1 in the html, i might try more options").
// Each file: { name, note?, basedOn, colours: { dark, light }, system }; its id is the file name.
export function options() {
  const dir = new URL('docs/design-system/options/', ROOT);
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter(f => f.endsWith('.json')).sort((a, b) => a.localeCompare(b, 'en', { numeric: true })).map(file => {
    const raw = JSON.parse(readFileSync(new URL(file, dir), 'utf8'));
    const option = { id: file.replace(/\.json$/, ''), name: String(raw.name || file), note: raw.note ?? '', basedOn: raw.basedOn,
      colours: raw.colours, system: normalizeSystem(raw.system) };
    const problems = validateTokenSet({ palette: option.name, colours: option.colours, system: option.system });
    if (problems.length) throw new Error(`build-playground: ${file}: ${problems.join('; ')}`);
    return option;
  });
}

// The components sheet and the type specimen: the page's own classes, so they follow every token.
const COMPONENTS = `<main class="page" style="padding-top:8px">
<section class="card"><header class="card-h"><h4 class="card-t">Buttons</h4></header>
<div class="btns"><button type="button">Primary</button><button type="button" class="sec">Secondary</button><button type="button" disabled>Disabled</button></div>
<div class="btns"><button type="button">Save</button><button type="button" class="sec">Cancel</button><button type="button" class="sec">More</button></div></section>
<section class="card"><header class="card-h"><h4 class="card-t">Tabs and pills</h4></header>
<div class="seg" role="group"><button type="button" class="seg-item on" aria-pressed="true">Sessions</button><button type="button" class="seg-item" aria-pressed="false">Board</button><button type="button" class="seg-item" aria-pressed="false">Recent</button></div>
<p class="note">Selected uses --sel-bg / --sel-ink.</p></section>
<section class="card"><header class="card-h"><h4 class="card-t">Setting rows</h4></header>
<label class="row"><span class="row-l">Start on the HUD</span><select><option>On</option><option>Off</option></select></label>
<label class="row"><span class="row-l">Mail provider</span><select><option>Gmail</option></select></label>
<label class="check"><input type="checkbox" role="switch" checked><span>Show the glasses on the module pages</span></label>
<label class="check"><input type="checkbox"><span>Keep on phone</span></label></section>
<section class="card"><header class="card-h"><h4 class="card-t">Inputs</h4></header>
<div class="row row-field"><input type="text" placeholder="e.g. IBM US Equity" aria-label="Ticker"><button type="button">Add</button></div>
<p class="note">A hint, one line, only when it helps.</p><p class="muted">Muted secondary text</p></section>
<section class="card"><header class="card-h"><h4 class="card-t">States</h4></header>
<p><span class="mkt-chg up">+2.04%</span> · <span class="mkt-chg down">(2.17%)</span> · <span class="cv-table"><span class="cv-beat">$0.05</span></span></p>
<table class="cv-table"><thead><tr><th>Quarter</th><th class="num">Est</th><th class="num">Act</th></tr></thead>
<tbody><tr><th>2026Q1</th><td class="num">$1.05</td><td class="num">$1.10</td></tr><tr class="cv-est"><th>2026Q4</th><td class="num">$1.59</td><td class="num">-</td></tr></tbody></table></section>
</main>`;
const TYPE = `<main class="page" style="padding-top:8px"><section class="card">
<h4 class="card-t" style="font-size:var(--s4)">Page title s4</h4>
<h4 class="card-t">Card title s3 (heading weight)</h4>
<p style="font-size:var(--s2)">Body s2: the quick brown fox jumps over the lazy dog. <b style="font-weight:var(--w-strong)">Emphasis.</b></p>
<p class="note">Small s1: notes, hints, legends and axis labels.</p>
<p style="font-family:var(--font-value);font-size:var(--s2);font-variant-numeric:tabular-nums">Numbers 0123456789 $1,234.56 (12.30%)</p>
<table class="cv-table"><tbody><tr><th>EPS</th><td class="num">1.06</td><td class="num">4.19</td><td class="num">8.85</td></tr>
<tr><th>Rev</th><td class="num">3,120</td><td class="num">2,870</td><td class="num">(150)</td></tr></tbody></table>
</section></main>`;
// Inside a frame: the page's body rules apply; only the bottom-bar space and frame chrome change.
const FRAME_CSS = 'body { padding-bottom: 24px; } .app-bar { position: static; }';

const SHELL_CSS = `
  :root { color-scheme: dark; --pg-ink: #f2f2f2; --pg-muted: #a8a8a8; --pg-bg: #101010; --pg-panel: #1a1a1a; --pg-line: #333; --pg-focus: #ffd400; }
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--pg-bg); color: var(--pg-ink); font: 14px/1.4 system-ui, "Segoe UI", Roboto, sans-serif; display: grid; grid-template-columns: 340px 1fr; height: 100vh; }
  #pg-side-panel { overflow: auto; border-right: 1px solid var(--pg-line); background: var(--pg-panel); padding: 12px; }
  h1 { font-size: 18px; margin: 0 0 4px; } .pg-sub { color: var(--pg-muted); margin: 0 0 10px; font-size: 12px; }
  .pg-menu { display: block; width: 100%; text-align: left; font: 600 15px/1 system-ui, sans-serif; color: var(--pg-ink); background: #262626;
    border: 1px solid var(--pg-line); border-radius: 8px; padding: 12px; margin-top: 8px; cursor: pointer; }
  .pg-menu::after { content: "+"; float: right; color: var(--pg-muted); } .pg-menu[aria-expanded="true"]::after { content: "−"; }
  .pg-body { padding: 4px 0 4px 6px; }
  .pg-row { display: grid; grid-template-columns: minmax(80px, 1fr) 28px minmax(118px, 160px) 28px; gap: 4px; align-items: center; min-height: 34px; }
  .pg-label { font-size: 13px; color: var(--pg-muted); overflow-wrap: anywhere; }
  .pg-row-wide { grid-template-columns: minmax(80px, 1fr) minmax(0, 216px); }
  .pg-select { width: 100%; min-height: 32px; padding: 4px 6px; font: 13px system-ui, sans-serif; color: var(--pg-ink); background: #111;
    border: 1px solid var(--pg-line); border-radius: 6px; }
  .pg-select optgroup { color: var(--pg-muted); } .pg-select option { color: var(--pg-ink); background: #111; }
  .pg-text { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .pg-value { min-width: 0; display: flex; align-items: center; gap: 6px; min-height: 30px; padding: 4px 8px; border: 1px solid var(--pg-line); border-radius: 6px; background: #111; cursor: pointer; font-variant-numeric: tabular-nums; }
  .pg-swatch { width: 16px; height: 16px; border-radius: 3px; border: 1px solid #555; flex: none; }
  .pg-step { min-height: 28px; padding: 0; border: 1px solid var(--pg-line); border-radius: 6px; background: #222; color: var(--pg-ink); cursor: pointer; }
  .pg-hex { width: 118px; font: 14px ui-monospace, monospace; padding: 4px 6px; background: #000; color: #fff; border: 1px solid var(--pg-focus); border-radius: 6px; }
  .pg-actions { display: flex; gap: 8px; margin-top: 8px; flex-wrap: wrap; }
  .pg-action { min-height: 36px; padding: 0 12px; border: 1px solid var(--pg-line); border-radius: 8px; background: #2a2a2a; color: var(--pg-ink); cursor: pointer; font-weight: 600; }
  :focus-visible, .pg-value:focus { outline: 3px solid var(--pg-focus); outline-offset: 2px; box-shadow: 0 0 0 6px #000; }
  #pg-status { min-height: 1.4em; margin: 10px 0 0; color: var(--pg-focus); font-size: 13px; }
  #pg-preview { overflow: auto; padding: 12px; }
  #pg-screen-label { margin: 0 0 8px; color: var(--pg-muted); }
  #pg-frames { display: flex; gap: 16px; align-items: flex-start; }
  iframe { width: 360px; height: calc(100vh - 60px); min-height: 640px; border: 1px solid var(--pg-line); border-radius: 12px; background: #000; flex: none; }
  #pg-keys { position: fixed; inset: 10% 25%; background: #1f1f1f; border: 2px solid var(--pg-focus); border-radius: 12px; padding: 16px 20px; overflow: auto; z-index: 9; }
  #pg-keys dl { display: grid; grid-template-columns: max-content 1fr; gap: 6px 16px; } #pg-keys dt { font-weight: 700; }
  #pg-export-box textarea { width: 100%; height: 160px; font: 11px ui-monospace, monospace; background: #000; color: #ddd; border: 1px solid var(--pg-line); }
`;

function shell(data, bundle) {
  // JSON in a <script> must not contain "</": it would close the script element.
  const json = JSON.stringify(data).replace(/<\//g, '<\\/');
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>HUD Desk Design System playground</title>
<!-- Generated by scripts/build-playground.mjs from app/src/design/tokens.mjs and the phone page; do not edit. -->
<style>${SHELL_CSS}</style></head>
<body>
<aside id="pg-side-panel" aria-label="Design tokens">
<h1>HUD Desk Design System</h1>
<p class="pg-sub">Change any token; the real screens update. Keys: <button type="button" class="pg-action" id="pg-help">? keys</button></p>
<div id="pg-panel"></div>
<p id="pg-status" role="status" aria-live="polite"></p>
<div id="pg-export-box" hidden><label for="pg-export-text">Exported token set (send this back):</label><textarea id="pg-export-text" readonly></textarea></div>
</aside>
<main id="pg-preview" aria-label="Previews"><p id="pg-screen-label"></p>
<div id="pg-frames"><iframe id="pg-main" title="Screen"></iframe><iframe id="pg-side" title="Components"></iframe></div></main>
<div id="pg-keys" role="dialog" aria-label="Keys" hidden></div>
<script>window.__PG_DATA__ = ${json};</script>
<script>${bundle.replace(/<\/script/gi, '<\\/script')}</script>
</body></html>
`;
}

async function bundle() {
  const require = createRequire(new URL('app/package.json', ROOT));
  const { rolldown } = await import(new URL(`file:///${require.resolve('rolldown').replace(/\\/g, '/')}`).href);
  const build = await rolldown({ input: fileURLToPath(new URL('scripts/playground/entry.mjs', ROOT)), platform: 'browser', logLevel: 'warn' });
  const { output } = await build.generate({ format: 'iife', minify: false });
  await build.close?.();
  return output[0].code;
}

export async function buildPlayground() {
  const assets = [];
  const data = { fontCss: fontCss(), appCss: appCss(), frameCss: FRAME_CSS, snapshots: snapshots(assets), assets, components: COMPONENTS, type: TYPE, options: options() };
  return shell(data, await bundle());
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const html = await buildPlayground();
  if (process.argv.includes('--check')) {
    const current = existsSync(OUT) ? readFileSync(OUT, 'utf8') : '';
    if (current !== html) { console.error('build-playground: docs/design-system/playground.html is out of date (node scripts/build-playground.mjs)'); process.exit(1); }
    console.log('build-playground: up to date');
  } else {
    mkdirSync(new URL('docs/design-system/', ROOT), { recursive: true });
    writeFileSync(OUT, html);
    console.log(`build-playground: wrote docs/design-system/playground.html (${(html.length / 1024).toFixed(0)} KB)`);
  }
}
