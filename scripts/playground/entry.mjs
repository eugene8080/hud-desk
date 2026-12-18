// Bundle entry of the design-system playground (scripts/build-playground.mjs bundles this into
// docs/design-system/playground.html). Two preview frames: the chosen screen (Left / Right) and the components sheet.
// Each frame is a srcdoc document with the phone page's own CSS (app/index.html) and the playground's token CSS last,
// so a token change restyles the real markup live. The company view is drawn by the app's real renderer
// (app/src/phone-company.ts) with Demo data, again on every change, so the chart geometry tokens take effect.
import * as tokens from '../../app/src/design/tokens.mjs';
import { createPlayground, SCREENS } from './ui.mjs';
import { colourThemes, themeChecks } from './colour-themes.mjs';
import { chartRulesFrom, shareCss } from '../../app/src/design/share-css.mjs';
import { renderCompanyPanel } from '../../app/src/phone-company.ts';
import { parseCompanyView } from '../../app/src/markets-company.ts';
import { demoCompany, demoIntraday } from '../../app/src/markets-demo.ts';
import { companyShareReport } from '../../app/src/company-share.ts';

const DATA = globalThis.__PG_DATA__;
const SYMBOL = 'FBKM US Equity';
// Asset placeholders (one copy of each picture in the file) back to data URIs.
const withAssets = html => html.replace(/pg-asset:(\d+)/g, (_, i) => DATA.assets[Number(i)]);

function companyBody() {
  return '<main class="page"><section class="card"><header class="card-h"><h4 class="card-t">FBKM US · Fabrikam Instruments</h4></header>'
    + '<div id="cv-host"></div></section></main>';
}
// The share page, built the way the bridge prints it: the phone's share report (app/src/company-share.ts
// companyShareReport, Demo data), the share stylesheet (app/src/design/share-css.mjs), and the bridge's own A4
// pagination (bridge/analysis-layout.mjs paginateAnalysis, embedded as source by the build) run inside the frame, so
// the preview shows the printed columns and page breaks. Sheets are shown at 45 % (an A4 sheet is 794 px wide).
// Not reproduced: the bridge's attribute filter (analysisLayout's inert copy), which keeps only classes and geometry.
const SHARE_FRAME_CSS = 'html { zoom: 0.45; } body { padding: 4mm 0; } '
  + '.sheet { margin: 0 auto 6mm; outline: 1px solid var(--ctl-line); }';
function shareBody() {
  return '<template id="sheet"><article class="sheet"><header><h1></h1><p></p></header><main class="cv"></main>'
    + '<footer><span></span><span>1 / 1</span></footer></article></template><template id="content"></template>';
}
function drawShare(doc, win) {
  const template = doc.getElementById('sheet');
  if (!template || typeof win?.Function !== 'function') return;
  const view = parseCompanyView(JSON.parse(JSON.stringify(demoCompany(SYMBOL))));
  const report = companyShareReport(doc, { view, intraday: demoIntraday(SYMBOL) }, 'demo', '2Y', Date.now());
  const sheet = template.content.firstElementChild;
  sheet.querySelector('h1').textContent = report.title;
  sheet.querySelector('header p').textContent = report.subtitle;
  sheet.querySelector('footer span').textContent = report.source;
  for (const old of doc.querySelectorAll('body > .sheet')) old.remove();
  doc.getElementById('content').innerHTML = report.content;
  try {
    // The frame's own Function, so the bridge's code sees the frame's document, as in the print browser.
    new win.Function(`return (${DATA.paginate})()`)();
  } catch (error) {
    // A page-limit error in the print path fails the share; here the preview says so instead of going blank.
    const note = doc.createElement('p');
    note.className = 'note';
    note.textContent = `Share layout failed: ${error?.message ?? error}`;
    doc.body.append(note);
  }
  for (const node of doc.querySelectorAll('a, button, input, select, textarea, summary, [tabindex]')) node.tabIndex = -1;
}
const shareTheme = state => state.system.share?.theme ?? 'light';
const sharePalette = state => ({ legacy: !!tokens.PALETTES[state.base]?.legacy, dark: state.colours.dark, light: state.colours.light });
function body(screen) {
  if (screen === 'company') return companyBody();
  if (screen === 'share') return shareBody();
  if (screen === 'components') return DATA.components;
  if (screen === 'type') return DATA.type;
  return withAssets(DATA.snapshots[screen].body);
}
function drawCompany(doc, width = 312) {
  const host = doc.getElementById('cv-host');
  if (!host) return;
  const view = parseCompanyView(JSON.parse(JSON.stringify(demoCompany(SYMBOL))));
  const intraday = demoIntraday(SYMBOL);
  host.replaceChildren(renderCompanyPanel(doc, view, 'demo', width, Date.now(), intraday ? { intraday } : undefined));
  for (const node of host.querySelectorAll('a, button, input, select, textarea, summary, [tabindex]')) node.tabIndex = -1;
}

function makeFrame(frame) {
  let shown = '';
  let pending = null;
  const paint = (state, css) => {
    const doc = frame.contentDocument;
    if (!doc?.getElementById('pg-tokens')) { pending = [state, css]; return; }
    if (frame.dataset.screen === 'share') {
      // The share page's own tokens: the palette in the share theme (one :root block, as the bridge prints it).
      doc.getElementById('pg-tokens').textContent = `:root { color-scheme: ${shareTheme(state)}; ${tokens.shareDeclarations(sharePalette(state), state.system).join(' ')} }`;
      doc.documentElement.setAttribute('data-theme', shareTheme(state));
      drawShare(doc, frame.contentWindow);
      return;
    }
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
        const styles = screen === 'share'
          ? `${DATA.fontCss}\n${shareCss({ declarations: tokens.shareDeclarations(sharePalette(state), state.system), theme: shareTheme(state), chartRules: chartRulesFrom(DATA.appCss) })}\n${SHARE_FRAME_CSS}`
          : `${DATA.fontCss}\n${DATA.appCss}\n${DATA.frameCss}`;
        frame.srcdoc = `<!doctype html><html lang="en" data-theme="${screen === 'share' ? shareTheme(state) : state.mode}"><head><meta charset="utf-8">`
          + `<style>${styles}</style><style id="pg-tokens"></style></head><body>${body(screen)}</body></html>`;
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
