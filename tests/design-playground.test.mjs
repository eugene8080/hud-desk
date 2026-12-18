// The HUD Desk Design System playground (docs/design-system/playground.html; scripts/build-playground.mjs,
// scripts/playground/ui.mjs). Synthetic: the built file as text, and the controller (ui.mjs) driven in linkedom with
// the real token module. Checks the brief's tests: the file loads offline, every control is reachable by Tab, arrows
// change the focused value (Shift: bigger steps), the export matches the token schema, and the charts in the previews
// follow the series tokens (the CSS the frames get, and the renderer's geometry tokens).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import * as tokens from '../app/src/design/tokens.mjs';
import { createPlayground, controlsFor, initialState, parseStored, previewCss, stepColour, STORAGE_KEY, GROUPS } from '../scripts/playground/ui.mjs';
import { options as savedOptions } from '../scripts/build-playground.mjs';
import { loadCompanyModules } from './markets-company-load.mjs';

const { parseHTML } = createRequire(import.meta.url)('linkedom');
const built = readFileSync(new URL('../docs/design-system/playground.html', import.meta.url), 'utf8');

test('the generated playground uses the new labels in its menus, ideas and phone snapshots', () => {
  assert.deepEqual(built.match(/Cyberpunk|Blade Runner|Tron grid|GitHub Dark|Claude \(watch face\)|VS Code|Editor Dark|Helvetica|MS Sans Serif|\bSony\b/g) ?? [], []);
  for (const label of ['Neon City', 'Sodium Haze', 'Sodium Neon', 'Grid Line', 'Code Dark+', 'Code High Contrast',
    'Repo Dark', 'Coral Watch', 'Neon Widget', 'Code Dark Modern', 'Dracula', 'One Dark', 'Solarized Dark', 'Monokai',
    'Helv 14', 'Helv 17', 'Sans Serif 20', 'Pony 8x16']) assert.ok(built.includes(label), label);
});

test('the playground is one offline file: no external script, style, font or picture', () => {
  assert.match(built, /^<!doctype html>/);
  assert.doesNotMatch(built, /<script[^>]+src=/i, 'no external script');
  assert.doesNotMatch(built, /<link\b/i, 'no linked stylesheet or font');
  assert.doesNotMatch(built, /url\(\s*["']?https?:/i, 'no CSS url() to the network');
  assert.doesNotMatch(built, /@import/i);
  // Pictures in the snapshots are embedded (data URIs or shared assets), never fetched.
  assert.doesNotMatch(built, /<(img|source|video|audio|iframe)\b[^>]*\ssrc="(https?:|\/\/|\/)/i);
  // The real pieces are inside: the token module, the company-view renderer, every bundled font.
  for (const marker of ['validateTokenSet', 'renderCompanyPanel', 'paletteDeclarations', 'chartStyle']) assert.ok(built.includes(marker), marker);
  for (const font of Object.values(tokens.FONTS).filter(f => f.file)) assert.ok(built.includes(`/* ${font.label}: ${font.licence} */`), font.label);
  // The embedded palettes are the module's (a stale build would carry old values).
  for (const palette of Object.values(tokens.PALETTES)) for (const value of Object.values(palette.dark)) assert.ok(built.includes(value), `${palette.name} ${value}`);
});

// A page with the playground's shell elements, the controller built in it, and what it hands the frames.
function setup(stored, options = []) {
  const { document, window } = parseHTML(`<!doctype html><html><body>
    <aside><button id="pg-help">?</button><div id="pg-panel"></div><p id="pg-status"></p>
    <div id="pg-export-box" hidden><textarea id="pg-export-text"></textarea></div></aside>
    <div id="pg-keys" hidden></div></body></html>`);
  const store = new Map(stored ? [[STORAGE_KEY, stored]] : []);
  const renders = [];
  const downloads = [];
  const api = createPlayground(document, {
    tokens,
    options,
    storage: { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) },
    frames: { render: (state, css) => renders.push({ screen: state.screen, css }) },
    download: (name, text) => downloads.push({ name, text }),
  });
  const key = (target, key, extra = {}) => {
    const event = new window.Event('keydown', { bubbles: true, cancelable: true });
    Object.assign(event, { key, shiftKey: false, ctrlKey: false, metaKey: false, altKey: false, ...extra });
    target.dispatchEvent(event);
  };
  return { document, api, store, renders, downloads, key };
}

test('every control is reachable by Tab: one focusable value per token, in menus that open and close', () => {
  const { document, api, key } = setup();
  const titles = [...document.querySelectorAll('.pg-menu')];
  assert.deepEqual(titles.map(t => t.textContent), GROUPS, 'one menu per group, in order');
  for (const title of titles) assert.equal(title.tagName, 'BUTTON', 'menu titles are buttons (Tab, Enter, Space)');
  api.openAll();
  // Every control has one focusable element: a spinbutton, or a native select for a dropdown (the colour themes).
  const values = [...document.querySelectorAll('.pg-value')];
  const dropdowns = [...document.querySelectorAll('select.pg-select')];
  assert.equal(values.length + dropdowns.length, api.controls.length, 'a focusable element for every control');
  for (const select of dropdowns) assert.ok(!select.hasAttribute('tabindex') || select.getAttribute('tabindex') === '0', 'a select is in the Tab order');
  for (const value of values) {
    assert.equal(value.getAttribute('tabindex'), '0', `${value.getAttribute('aria-label')} is in the Tab order`);
    assert.equal(value.getAttribute('role'), 'spinbutton');
    assert.ok(value.getAttribute('aria-valuetext'), 'states its value');
    assert.ok(!value.closest('[hidden]'), 'not inside a closed menu');
  }
  // The − / + buttons are for the mouse; keyboard users have the arrows, so they stay out of the Tab order.
  for (const step of document.querySelectorAll('.pg-step')) assert.equal(step.getAttribute('tabindex'), '-1');
  // Every token in the schema and every base colour has a control.
  const ids = new Set(api.controls.map(c => c.id));
  for (const [group, keys] of Object.entries(tokens.SYSTEM_SCHEMA)) for (const key of Object.keys(keys)) assert.ok(ids.has(`${group}-${key}`), `${group}.${key}`);
  for (const token of tokens.BASE_TOKENS) assert.ok(ids.has(`colour-${token}`), token);
  // A closed menu hides its controls from Tab; Esc on a control closes its menu and returns to the title.
  const charts = document.getElementById('pg-menu-charts-title');
  const radius = document.querySelector('[data-control="chart-barRadius"]');
  key(radius, 'Escape');
  assert.equal(charts.getAttribute('aria-expanded'), 'false', 'Esc closed the Charts menu');
  assert.ok(radius.closest('[hidden]'), 'its controls left the Tab order');
  charts.click();
  assert.equal(charts.getAttribute('aria-expanded'), 'true', 'Enter / Space / click open it again');
});

test('Up / Down change the focused value live; Shift takes bigger steps; Left / Right switch screens', () => {
  const { document, api, key, renders, store } = setup();
  api.openAll();
  const value = id => document.querySelector(`[data-control="${id}"]`);
  // Numbers: step and big step, clamped to the schema.
  key(value('button-gap'), 'ArrowUp');
  assert.equal(api.state.system.button.gap, 9);
  key(value('button-gap'), 'ArrowUp', { shiftKey: true });
  assert.equal(api.state.system.button.gap, 13);
  for (let i = 0; i < 20; i++) key(value('button-gap'), 'ArrowDown');
  assert.equal(api.state.system.button.gap, tokens.SYSTEM_SCHEMA.button.gap.min, 'clamped at the minimum');
  // Choices: the next one, wrapping.
  key(value('button-style'), 'ArrowUp');
  assert.equal(api.state.system.button.style, 'tonal');
  key(value('card-style'), 'ArrowDown');
  assert.equal(api.state.system.card.style, 'raised');
  // Colours: a lightness step, still #rrggbb; the preview CSS carries the new value.
  const before = api.state.colours.dark.series1;
  key(value('colour-series1'), 'ArrowUp', { shiftKey: true });
  assert.notEqual(api.state.colours.dark.series1, before);
  assert.match(api.state.colours.dark.series1, /^#[0-9a-f]{6}$/);
  assert.ok(renders.at(-1).css.includes(`--series-1: ${api.state.colours.dark.series1};`));
  // A menu title: Up / Down move between titles instead.
  const titles = [...document.querySelectorAll('.pg-menu')];
  titles[0].focus?.();
  key(titles[0], 'ArrowDown');
  // Left / Right anywhere: the preview screen.
  const screen = api.state.screen;
  key(document, 'ArrowRight');
  assert.notEqual(api.state.screen, screen);
  key(document, 'ArrowLeft');
  assert.equal(api.state.screen, screen);
  // Every change is saved for the next visit, and a valid save is restored.
  const saved = store.get(STORAGE_KEY);
  assert.ok(parseStored(tokens, saved), 'the save is valid');
  assert.equal(setup(saved).api.state.system.card.style, 'raised');
  // A broken or foreign save is ignored.
  assert.equal(parseStored(tokens, '{"preset":"nope"}'), null);
  assert.equal(setup('not json').api.state.preset, 'current');
});

test('presets, reset and dark / light: Up on Preset loads a theme, R resets, L switches the edited mode', () => {
  const { document, api, key } = setup();
  key(document.querySelector('[data-control="preset"]'), 'ArrowUp');
  assert.equal(api.state.preset, 'terminal-amber');
  assert.deepEqual(api.state.colours, { dark: tokens.PALETTES['terminal-amber'].dark, light: tokens.PALETTES['terminal-amber'].light });
  api.openAll();
  key(document.querySelector('[data-control="colour-accent"]'), 'ArrowDown');
  assert.notEqual(api.state.colours.dark.accent, tokens.PALETTES['terminal-amber'].dark.accent);
  key(document, 'r');
  assert.equal(api.state.colours.dark.accent, tokens.PALETTES['terminal-amber'].dark.accent, 'R restores the preset');
  key(document, 'l');
  assert.equal(api.state.mode, 'light');
  api.openAll();
  key(document.querySelector('[data-control="colour-accent"]'), 'ArrowUp');
  assert.notEqual(api.state.colours.light.accent, tokens.PALETTES['terminal-amber'].light.accent, 'light colours are edited in light mode');
  assert.equal(api.state.colours.dark.accent, tokens.PALETTES['terminal-amber'].dark.accent);
  // The ? overlay opens and Esc closes it.
  key(document, '?');
  assert.equal(document.getElementById('pg-keys').hidden, false);
  key(document, 'Escape');
  assert.equal(document.getElementById('pg-keys').hidden, true);
});

test('export: E writes the token set as JSON that matches the schema', () => {
  const { document, api, key, downloads } = setup();
  key(document.querySelector('[data-control="preset"]'), 'ArrowUp');
  key(document, 'e');
  assert.equal(downloads.length, 1);
  assert.match(downloads[0].name, /^hud-desk-tokens-terminal-amber\.json$/);
  const set = JSON.parse(downloads[0].text);
  assert.deepEqual(tokens.validateTokenSet(set), [], 'valid against tokens.validateTokenSet');
  assert.deepEqual(set.system, api.state.system);
  assert.equal(set.basedOn, 'terminal-amber');
  assert.equal(document.getElementById('pg-export-text').value, downloads[0].text, 'also shown to copy');
  // The validator refuses what the app could not use.
  assert.notDeepEqual(tokens.validateTokenSet({ ...set, system: { ...set.system, button: { ...set.system.button, height: 30 } } }), []);
  assert.notDeepEqual(tokens.validateTokenSet({ ...set, colours: { ...set.colours, dark: { ...set.colours.dark, accent: 'orange' } } }), []);
});

test('charts in the previews follow the series tokens and the chart geometry tokens', () => {
  const state = initialState(tokens, 'neon-rain');
  state.colours.dark.series1 = '#123456';
  const css = previewCss(tokens, state);
  assert.ok(css.includes('--series-1: #123456;'));
  // The one mapping: bars, the session line and the first segment are series 1; Buy is series 2.
  for (const role of ['--cv-actual: var(--series-1);', '--cv-intraday: var(--series-1);', '--cv-s0: var(--series-1);']) assert.ok(css.includes(role), role);
  assert.match(css, /--cv-anr-buy: color-mix\(in srgb, var\(--series-2\)/);
  assert.ok(css.includes(`--chart-bar-radius: ${tokens.SYSTEM.chart.barRadius};`) && css.includes('--chart-labels: above;'));
  // The real renderer draws classes (coloured by those variables) and reads its geometry from the tokens.
  const { phoneCompany, company, demo } = loadCompanyModules();
  const view = company.parseCompanyView(JSON.parse(JSON.stringify(demo.demoCompany('FBKM US Equity'))));
  const page = parseHTML('<html><body></body></html>');
  const panel = phoneCompany.renderCompanyPanel(page.document, view, 'demo', 312);
  assert.ok(panel.querySelectorAll('.cv-bar').length > 5 && panel.querySelectorAll('.cv-seg.cv-s0').length > 3);
  assert.deepEqual({ ...phoneCompany.chartStyle(page.document) }, { ...phoneCompany.CHART_DEFAULTS }, 'no computed style: the shipped geometry');
  const styled = vars => ({ defaultView: { getComputedStyle: () => ({ getPropertyValue: name => vars[name] ?? '' }) }, documentElement: {} });
  assert.deepEqual({ ...phoneCompany.chartStyle(styled({ '--chart-bar-radius': '0', '--chart-bar-width': '80', '--chart-labels': 'none' })) },
    { barRadius: 0, barWidth: 0.8, labels: false, estLine: 1.5 });
  assert.deepEqual({ ...phoneCompany.chartStyle(styled({ '--chart-bar-radius': '50', '--chart-bar-width': '5' })) },
    { barRadius: 8, barWidth: 0.3, labels: true, estLine: 1.5 }, 'clamped to the schema');
  // A colour step keeps hue: lighter is lighter, and the top of the range stops.
  assert.notEqual(stepColour('#4d94ff', 1), '#4d94ff');
  assert.equal(stepColour('#ffffff', 1), null);
  assert.ok(controlsFor(tokens, state).every(c => c.label));
});

test('saved options: each export in docs/design-system/options is a preset, listed first, with its own system', () => {
  const options = savedOptions();
  const one = options.find(o => o.id === 'option-1');
  assert.ok(one, 'Option 1 is saved');
  assert.equal(one.name, 'Option 1');
  assert.deepEqual(tokens.validateTokenSet({ palette: one.name, colours: one.colours, system: one.system }), []);
  assert.equal(one.system.chart.anr, 'bloomberg', 'Option 1 draws the analyst chart in Bloomberg colours');
  assert.equal(one.system.type.uiFont, 'system-sans', 'his own choices, kept');
  // The built file carries it.
  assert.ok(built.includes('"name":"Option 1"'));
  // In the page: the first preset and the start state; choosing a palette brings the shipped system back.
  const { document, api, key, downloads } = setup(null, options);
  assert.equal(api.state.preset, 'option-1');
  assert.equal(api.state.system.button.style, 'ghost');
  assert.equal(api.control('preset').choices[0], 'option-1');
  key(document.querySelector('[data-control="preset"]'), 'ArrowUp');
  assert.equal(api.state.preset, options[1]?.id ?? 'current');
  // The 1.0.406 palette brings its own system back (LEGACY_SYSTEM); an app theme brings the shipped one (Option 1).
  const next = tokens.PALETTES[api.state.preset];
  assert.equal(api.state.system.button.style, (next?.legacy ? tokens.LEGACY_SYSTEM : tokens.SYSTEM).button.style);
  key(document.querySelector('[data-control="preset"]'), 'ArrowDown');
  assert.equal(api.state.system.chart.anr, 'bloomberg');
  key(document, 'e');
  const set = JSON.parse(downloads[0].text);
  assert.equal(set.preset, 'option-1');
  assert.equal(set.basedOn, 'current');
  assert.deepEqual(tokens.validateTokenSet(set), []);
  // The preview CSS draws the analyst chart from the Bloomberg colours.
  assert.ok(previewCss(tokens, api.state).includes('--cv-anr-buy: var(--fixed-bbg-buy);'));
});

test('colour themes: every one is valid and readable, and choosing one changes the colours only', async () => {
  const { colourThemes, COLOUR_THEME_DEFS, themeChecks } = await import('../scripts/playground/colour-themes.mjs');
  const { contrast } = await import('../scripts/design-options.mjs');
  const themes = colourThemes(tokens);
  assert.ok(themes.length >= 30);
  // Preserve the existing widget themes and the five renamed app themes.
  for (const id of ['claude', 'iv22', 'github-dark', 'one-dark', 'dracula', 'monokai', 'nord', 'tokyo-night', 'solarized', 'synthwave',
    'night-owl', 'neon-halo', 'cyberpunk-widget', 'tron', 'blueprint', 'arctic-glass', 'ember', 'amber-terminal']) {
    assert.equal(COLOUR_THEME_DEFS.find(d => d.id === id)?.source, 'widget', id);
  }
  const renamed = [
    ['bloomberg-terminal', 'Terminal Amber'],
    ['bloomberg-launchpad', 'Terminal Navy'],
    ['blade-runner-tyrell', 'Noir Gold'],
    ['cyberpunk-netrunner', 'Neon Magenta'],
    ['vscode-dark-modern', 'Code Dark Modern'],
  ];
  for (const [id, name] of renamed) {
    assert.equal(themes.find(theme => theme.id === `palette-${id}`)?.name, `${name} (app)`);
    assert.equal(COLOUR_THEME_DEFS.find(theme => theme.id === id)?.name, name);
  }
  for (const th of themes) {
    assert.deepEqual(tokens.validateTokenSet({ palette: th.name, colours: th.colours, system: tokens.SYSTEM }), [], th.id);
    if (th.source === 'palette') continue;
    for (const mode of ['dark', 'light']) {
      const c = th.colours[mode];
      for (const token of ['text', 'muted', 'accent', 'positiveText', 'negativeText', 'warnText']) {
        for (const on of ['ground', 'surface', 'surface2']) assert.ok(contrast(c[token], c[on]) >= 4.5, `${th.id}/${mode} ${token} on ${on}`);
      }
      for (const token of ['series1', 'series2', 'series3', 'series4', 'series5', 'series6', 'positive', 'negative', 'ruleStrong']) {
        assert.ok(contrast(c[token], c.surface) >= 3, `${th.id}/${mode} ${token} mark`);
      }
      assert.ok(contrast(c.accentInk, c.accent) >= 4.5, `${th.id}/${mode} label on the accent`);
    }
    assert.match(themeChecks(th.colours), /rating bands \d+\.\d dE/);
  }
  // In the page: a colour theme replaces the colours (both modes) and leaves every system token alone.
  const { document, api, key } = setup(null);
  // (setup builds without themes; build one with them)
  const page = parseHTML('<!doctype html><html><body><div id="pg-panel"></div><p id="pg-status"></p></body></html>');
  const store = new Map();
  const pg = createPlayground(page.document, { tokens, colourThemes: themes, describeColours: themeChecks,
    storage: { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) }, frames: { render() {} } });
  pg.openAll();
  const system = JSON.stringify(pg.state.system);
  const themeControl = page.document.querySelector('[data-control="colour-theme"]');
  assert.ok(themeControl, 'the Colour menu has a Colour theme control');
  assert.equal(themeControl.tagName, 'SELECT', 'a dropdown that shows every theme');
  assert.equal(themeControl.closest('.pg-body').id, 'pg-menu-colour');
  assert.deepEqual([...themeControl.querySelectorAll('optgroup')].map(g => g.getAttribute('label')),
    ['Design system', 'From claude-usage-widget', 'Additional themes']);
  assert.equal(themeControl.querySelectorAll('optgroup option').length, themes.length);
  const event = (target, k) => { const e = new page.window.Event('keydown', { bubbles: true, cancelable: true }); Object.assign(e, { key: k, shiftKey: false }); target.dispatchEvent(e); };
  // An arrow key on a closed select moves its value and fires 'input': the theme applies at once.
  for (const option of themeControl.querySelectorAll('option')) {
    if (option.getAttribute('value') === 'dracula') option.setAttribute('selected', ''); else option.removeAttribute('selected');
  }
  themeControl.dispatchEvent(new page.window.Event('input', { bubbles: true }));
  assert.equal(pg.state.colourTheme, 'dracula');
  assert.equal(pg.state.system.chip.style, 'theme', 'value chips follow a theme');
  // Letters and Left / Right stay with the select (type-to-find), not the playground shortcuts.
  const screen = pg.state.screen;
  event(themeControl, 'ArrowRight');
  assert.equal(pg.state.screen, screen);
  const chosen = themes.find(t => t.id === pg.state.colourTheme);
  assert.ok(chosen && chosen.source !== 'palette', `a derived theme is chosen (${pg.state.colourTheme})`);
  assert.deepEqual(pg.state.colours, chosen.colours);
  const before = JSON.parse(system), after = JSON.parse(JSON.stringify(pg.state.system));
  delete before.chip; delete after.chip;
  assert.deepEqual(after, before, 'type, buttons, cards, spacing and charts unchanged');
  assert.match(page.document.getElementById('pg-status').textContent, /colour-blind/);
  // Editing one colour makes the theme Custom; the export still validates.
  event(page.document.querySelector('[data-control="colour-accent"]'), 'ArrowUp');
  assert.equal(pg.state.colourTheme, 'custom');
  // (choosing a theme rebuilt the rows, so look the control up again)
  const options = [...page.document.querySelector('[data-control="colour-theme"]').querySelectorAll('option')];
  assert.equal(options.find(o => o.hasAttribute('selected'))?.getAttribute('value'), 'custom', 'the dropdown shows Custom (edited)');
  assert.deepEqual(tokens.validateTokenSet(pg.exportSet()), []);
  void document; void api; void key;
});

test('the estimate outline weight and the value chips are tokens', () => {
  const decl = system => tokens.systemDeclarations(system).join(' ');
  const s = JSON.parse(JSON.stringify(tokens.SYSTEM));
  assert.ok(decl(s).includes('--chart-est-w: 1.5px;'), 'shipped: 1.5 px, as 1.0.406');
  s.chart.estLine = 0.75;
  assert.ok(decl(s).includes('--chart-est-w: 0.75px;'));
  // Shipped chips follow the colour theme (2026-12-18); 1.0.406's were G2 green.
  assert.ok(decl(s).includes('--chip-ink: color-mix(in srgb, var(--accent) 85%, var(--text));'), 'shipped chips: the theme');
  s.chip.style = 'g2';
  assert.ok(decl(s).includes('--chip-ink: var(--chip-g2-ink);'));
  assert.deepEqual(tokens.validateSystem({ ...s, chart: { ...s.chart, estLine: 5 } }).length, 1);
  const html = readFileSync(new URL('../app/index.html', import.meta.url), 'utf8');
  assert.match(html, /\.cv-bar-est \{[^}]*stroke-width: var\(--chart-est-w\);/);
  const { phoneCompany } = loadCompanyModules();
  const styled = vars => ({ defaultView: { getComputedStyle: () => ({ getPropertyValue: name => vars[name] ?? '' }) }, documentElement: {} });
  assert.equal(phoneCompany.chartStyle(styled({ '--chart-est-w': '0.75px' })).estLine, 0.75);
});

test('the playground previews the PDF / image share page with the stylesheet the bridge prints', () => {
  assert.ok(built.includes('PDF / image share'), 'a share screen');
  assert.ok(built.includes('chartRulesFrom') && built.includes('shareDeclarations'), 'built from share-css.mjs and the share tokens');
  const { document, api, key } = setup();
  api.openAll();
  const control = document.querySelector('[data-control="share-theme"]');
  assert.ok(control && control.closest('#pg-menu-share'), 'the Share menu holds the share theme');
  key(control, 'ArrowUp');
  assert.equal(api.state.system.share.theme, 'dark');
  assert.deepEqual(tokens.validateTokenSet(api.exportSet()), [], 'exported with the rest');
});
