// Bundle entry of the design-system playground (scripts/build-playground.mjs bundles this into
// docs/design-system/playground.html). Two preview frames: the chosen screen (Left / Right) and the components sheet.
// Each frame is a srcdoc document with the phone page's own CSS (app/index.html) and the playground's token CSS last,
// so a token change restyles the real markup live. The company view is drawn by the app's real renderer
// (app/src/phone-company.ts) with Demo data, again on every change, so the chart geometry tokens take effect.
import * as tokens from '../../app/src/design/tokens.mjs';
import { createPlayground, SCREENS } from './ui.mjs';
import { colourThemes, themeChecks } from './colour-themes.mjs';
import { renderCompanyPanel } from '../../app/src/phone-company.ts';
import { parseCompanyView } from '../../app/src/markets-company.ts';
import { demoCompany, demoIntraday } from '../../app/src/markets-demo.ts';

const DATA = globalThis.__PG_DATA__;
const SYMBOL = 'FBKM US Equity';
// Asset placeholders (one copy of each picture in the file) back to data URIs.
const withAssets = html => html.replace(/pg-asset:(\d+)/g, (_, i) => DATA.assets[Number(i)]);

function companyBody() {
  return '<main class="page"><section class="card"><header class="card-h"><h4 class="card-t">FBKM US · Fabrikam Instruments</h4></header>'
    + '<div id="cv-host"></div></section></main>';
}
function body(screen) {
  if (screen === 'company') return companyBody();
  if (screen === 'components') return DATA.components;
  if (screen === 'type') return DATA.type;
  return withAssets(DATA.snapshots[screen].body);
}
function drawCompany(doc) {
  const host = doc.getElementById('cv-host');
  if (!host) return;
  const view = parseCompanyView(JSON.parse(JSON.stringify(demoCompany(SYMBOL))));
  const intraday = demoIntraday(SYMBOL);
  host.replaceChildren(renderCompanyPanel(doc, view, 'demo', 312, Date.now(), intraday ? { intraday } : undefined));
  for (const node of host.querySelectorAll('a, button, input, select, textarea, summary, [tabindex]')) node.tabIndex = -1;
}

function makeFrame(frame) {
  let shown = '';
  let pending = null;
  const paint = (state, css) => {
    const doc = frame.contentDocument;
    if (!doc?.getElementById('pg-tokens')) { pending = [state, css]; return; }
    doc.getElementById('pg-tokens').textContent = css;
    doc.documentElement.setAttribute('data-theme', state.mode);
    if (frame.dataset.screen === 'company') drawCompany(doc);
  };
  frame.tabIndex = -1;
  frame.addEventListener('load', () => {
    const doc = frame.contentDocument;
    // Previews are to look at: their controls leave the Tab order, so Tab only walks the menus. A key pressed after a
    // click into a preview still reaches the playground (Left / Right, ?, E, L, R, Esc).
    for (const node of doc.querySelectorAll('a, button, input, select, textarea, summary, iframe, [tabindex]')) node.tabIndex = -1;
    doc.addEventListener('keydown', event => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: event.key, shiftKey: event.shiftKey, bubbles: true }));
    });
    const scroll = Number(DATA.snapshots[frame.dataset.screen]?.scroll ?? 0);
    if (pending) { paint(...pending); pending = null; }
    if (scroll) doc.scrollingElement.scrollTop = scroll;
  });
  return {
    render(state, css, screen) {
      if (screen !== shown) {
        shown = screen;
        frame.dataset.screen = screen;
        pending = [state, css];
        frame.srcdoc = `<!doctype html><html lang="en" data-theme="${state.mode}"><head><meta charset="utf-8">`
          + `<style>${DATA.fontCss}\n${DATA.appCss}\n${DATA.frameCss}</style><style id="pg-tokens"></style></head><body>${body(screen)}</body></html>`;
        frame.title = SCREENS.find(s => s.id === screen)?.label ?? screen;
        return;
      }
      paint(state, css);
    },
  };
}

const main = makeFrame(document.getElementById('pg-main'));
const side = makeFrame(document.getElementById('pg-side'));
const label = document.getElementById('pg-screen-label');
const presetName = id => DATA.options.find(o => o.id === id)?.name ?? tokens.PALETTES[id]?.name ?? id;
createPlayground(document, {
  tokens,
  options: DATA.options,
  colourThemes: colourThemes(tokens),
  describeColours: themeChecks,
  storage: (() => { try { return globalThis.localStorage; } catch { return null; } })(),
  frames: {
    render(state, css) {
      main.render(state, css, state.screen);
      side.render(state, css, state.screen === 'components' ? 'type' : 'components');
      if (label) label.textContent = `${SCREENS.find(s => s.id === state.screen).label} · ${state.mode} · ${presetName(state.preset)}  (Left / Right for other screens)`;
    },
  },
  download(name, text) {
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: name });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  },
});
