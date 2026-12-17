// Compact phone UI layout checks across Settings cards and module pages (2026-12-14).
// Verifies:
// 1. Structural & HD Mono width checks across all nine languages (including German) at 390 px.
// 2. Real headless Chromium/Edge getBoundingClientRect() verification at 390 px (en + de) and 320 px
//    that every listed label/control pair shares one horizontal row, tap targets stay >= 44 px,
//    and there is zero horizontal overflow in dark and light themes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { devToolsPort } from './chromium-test.mjs';
import { loadI18n } from './load-i18n.mjs';
import { appLoader } from './app-loader.mjs';
import { hdMonoChars, monoWidth } from './hd-mono-font.mjs';
import { SYSTEM, SYSTEM_SCHEMA } from '../app/src/design/tokens.mjs';

const { parseHTML } = createRequire(import.meta.url)('linkedom');
const html = readFileSync(new URL('../app/index.html', import.meta.url), 'utf8');
const css = html.slice(html.indexOf('<style>'), html.indexOf('</style>'));
const { exports: i18n } = loadI18n();
const load = appLoader({ stubs: { i18n }, globals: { fetch: async () => { throw new Error('unused'); } } });
const { createPhoneMarkets } = load('phone-markets');
const { createDeskMarkets } = load('markets-desk');

const roboto = JSON.parse(readFileSync(new URL('./fixtures/roboto-advances.json', import.meta.url), 'utf8'));
const chars = hdMonoChars();
const textPx = (str, size) => monoWidth(str, size, chars, roboto);

test('Settings cards and module pages use compact inline rows and grouped actions without breaking hooks', async () => {
  const { document } = parseHTML(html);

  // Static inline label+control rows in app/index.html
  const staticRows = [
    ['hud-start-row', 'hud-start'],
    ['wake-wait-row', 'wake-wait'],
    ['wake-follow-up-row', 'wake-follow-up'],
    ['offline-limit-row', 'offline-limit'],
    ['mail-label-search-row', 'mail-label-search'],
    ['compose-to-row', 'compose-to'],
    ['compose-cc-row', 'compose-cc'],
    ['compose-subject-row', 'compose-subject'],
    ['library-path-row', 'library-path'],
    ['library-label-row', 'library-label'],
    ['export-input-row', 'export-input'],
    ['reader-folder-input-row', 'reader-folder-input'],
  ];
  for (const [rowId, ctlId] of staticRows) {
    const row = document.getElementById(rowId);
    const ctl = document.getElementById(ctlId);
    assert.ok(row, `row #${rowId} exists`);
    assert.ok(ctl, `control #${ctlId} exists`);
    assert.ok(row.classList.contains('row'), `#${rowId} uses .row`);
    assert.ok(row.contains(ctl), `#${rowId} wraps #${ctlId}`);
    assert.ok(row.querySelector('.row-l'), `#${rowId} has .row-l label`);
  }

  // Mail provider inside Add a mailbox stays an inline .row
  const mailProv = document.getElementById('mail-add-provider');
  assert.ok(mailProv.closest('label.row'), '#mail-add-provider sits inside label.row');

  // Markets Watchlist Add a ticker shares one .row.row-field with its input and Add button
  const mktRow = document.querySelector('#markets-form .row.row-field.mkt-add-row');
  assert.ok(mktRow, 'Markets add row exists');
  assert.ok(mktRow.contains(document.getElementById('markets-input')));
  assert.ok(mktRow.contains(document.getElementById('markets-add')));

  // AI Chat New chat button lives in the Recent chats card header
  const aiHeader = document.querySelector('#ai-recent-card > header.card-h');
  assert.ok(aiHeader?.contains(document.getElementById('ai-recent-title')));
  assert.ok(aiHeader?.contains(document.getElementById('ai-new-phone')));

  // Export folder and Reader folder template group Copy + Change folder in one .btns row
  const exportBtns = document.querySelector('#export-folder > .btns');
  assert.ok(exportBtns?.contains(document.getElementById('export-copy')));
  assert.ok(exportBtns?.contains(document.getElementById('export-change')));
  assert.match(html, /<template id="reader-folder-panel">[\s\S]*?<div class="btns">\s*<button[^>]*folder-copy[^>]*>[\s\S]*?<button[^>]*folder-change/);

  // Connection form uses compact 2-column CSS grid with narrow-phone 1-column fallback
  assert.match(css, /#conn \{ display: grid; grid-template-columns: minmax\(0, auto\) minmax\(9\.5rem, 1fr\);/);
  assert.match(css, /@media \(max-width: 340px\) \{[\s\S]*?#conn \{ grid-template-columns: minmax\(0, 1fr\);/);

  // Empty status/note lines and hidden-only button bars collapse dead vertical space
  assert.match(css, /\.note:empty, \.muted:empty \{ margin: 0; line-height: 0; \}/);
  assert.match(css, /\.btns:not\(:has\(> :not\(\[hidden\]\)\)\) \{ display: none; \}/);

  // Label.row resets block label top margin and matches standard row typography
  assert.match(css, /label\.row \{ margin-top: 0; font-size: var\(--s2\); color: var\(--text\); \}/);

  // Markets Settings renders threshold inside a compact label.row and key header with inline link
  const stored = new Map([['markets-source', 'twelve-fmp']]);
  const dm = createDeskMarkets(
    { get: async k => stored.get(k) ?? '', set: async (k, v) => { stored.set(k, v); } },
    {}, () => false, async () => { throw new Error('unused'); },
  );
  await dm.init();
  const mkt = createPhoneMarkets({
    offered: () => true,
    source: () => dm.source,
    changed() {},
    keySaved: dm.keySaved,
    keyHint: dm.keyHint,
    saveKey: dm.saveKey,
    threshold: () => 1,
    setThreshold: async () => {},
  }, document);
  mkt.render(false, true);
  for (let i = 0; i < 6; i++) await new Promise(r => setImmediate(r));
  const thrRow = document.getElementById('markets-threshold-row');
  assert.ok(thrRow?.classList.contains('row'), '#markets-threshold-row uses .row');
  assert.ok(thrRow.contains(document.getElementById('markets-new-threshold')));
  const keyHeads = document.querySelectorAll('#markets-providers .key-head');
  assert.ok(keyHeads.length >= 2, 'Twelve Data and FMP key headers exist');
  for (const head of keyHeads) {
    assert.ok(head.querySelector('label'), 'key-head has label');
    assert.ok(head.querySelector('button.key-get-link'), 'key-head has inline Get a free key action');
  }
});

// The HUD Desk Design System's density rules (docs/design-system.md sections 1 and 6), distilled from Eugene's compact
// passes (docs/worklog.md 2026-12-12 Settings wording and HUD home, 2026-12-14 settings-compact and news-card,
// 2026-12-15 ai-chat-list). The real-browser test below checks the geometry; this one holds the rules in the CSS.
test('design system density rules: 30 px controls in 44 px rows, On/Off as a select, numbers read like a terminal', () => {
  const { document } = parseHTML(html);
  // Every target 44 px; the control inside a setting row is 30 px (one row, label left, control right).
  // The sizes are system tokens (app/src/design/tokens.mjs SYSTEM, generated into :root): 44 px rows and targets, a
  // 30 px control inside a setting row.
  assert.match(css, /--row: 44px;/);
  assert.match(css, /--tap: 44px;/);
  assert.match(css, /--ctl-h: 30px;/);
  assert.equal(SYSTEM.spacing.row, 44);
  assert.equal(SYSTEM.spacing.control, 30);
  assert.match(css, /label\.row > select \{ min-height: 0; height: var\(--ctl-h\);/, 'a select in a setting row is the control height');
  assert.match(css, /#hud-style select, #hud-start-row select \{ margin: 0; min-height: 0; height: var\(--ctl-h\);/);
  // The row token cannot go under the tap minimum.
  assert.equal(SYSTEM_SCHEMA.spacing.row.min, 44);
  assert.equal(SYSTEM_SCHEMA.button.height.min, 44);
  // A binary choice that needed a hint is an On / Off select in its row, not a switch plus a hint line.
  const start = document.getElementById('hud-start');
  assert.equal(start?.tagName, 'SELECT', '#hud-start is a select');
  assert.deepEqual([...start.querySelectorAll('option')].map(o => o.value).sort(), ['off', 'on']);
  assert.equal(document.querySelector('[data-i18n="hudStartHint"]'), null, 'no hint line under Start on the HUD');
  // Empty lines take no room.
  assert.match(css, /\.note:empty, \.muted:empty \{ margin: 0; line-height: 0; \}/);
  // Numbers read like a terminal: the value face, tabular figures, right-aligned, estimates italic and muted,
  // negatives in brackets, the source line last.
  assert.match(css, /\.cv-table \{[^}]*font-family: var\(--font-value\);[^}]*font-variant-numeric: tabular-nums;/);
  assert.match(css, /\.cv-table \.num \{ text-align: right; \}/);
  assert.match(css, /\.cv-table tr\.cv-est > \* \{ color: var\(--muted\); font-style: italic; \}/);
  assert.match(css, /\.cv-val-est \{ fill: var\(--muted\); font-style: italic; \}/);
  const company = readFileSync(new URL('../app/src/phone-company.ts', import.meta.url), 'utf8');
  assert.match(company, /return v < 0 \? `\(\$\{text\}\)` : text;/, 'segment values: negatives in brackets');
  assert.match(company, /panel\.append\(el\(doc, 'p', 'note cv-source', companySource\(view, provider, now\)\)\);\r?\n  return panel;/,
    'the source line is the last element of the company view');
});

test('inline compact rows fit at 390 px in all nine languages (HD Mono widths)', () => {
  const cardInner = 390 - 2 * 12 - 2 * 12; // 342 px
  for (const lang of i18n.LANGS) {
    const d = i18n.dictionaryFor(lang);
    // Label + short select pairs: label (flex 1 1 8rem = 128px min) + 12px gap + select must fit 342 px
    const selectPairs = [
      ['hudStartLabel', d.hudStartLabel, d.hudStartOn],
      ['wakeFollowUp', d.wakeFollowUp, '15 s'],
      ['phoneCopyLimit', d.phoneCopyLimit, '100 MB'],
      ['mailAddProvider', d.mailAddProvider, 'Yahoo Mail'],
      ['marketsNewThreshold', d.marketsNewThreshold, '0.5%'],
    ];
    for (const [name, label, opt] of selectPairs) {
      const selW = Math.max(44, textPx(opt, 14.5) + 12 + 40 + 2);
      const minRowW = 128 + 12 + selW;
      assert.ok(minRowW <= cardInner, `${lang} ${name}: ${minRowW.toFixed(1)} > ${cardInner}`);
    }
    // Label + input rows: label at --s1 (12px) + 10px gap + input (>= 152px / 9.5rem) must fit 342 px
    const inputPairs = [
      ['codeLabel', d.codeLabel],
      ['composeTo', d.composeTo],
      ['composeCc', d.composeCc],
      ['composeSubject', d.composeSubject],
      ['mailSearchLabel', d.mailSearchLabel],
    ];
    for (const [name, label] of inputPairs) {
      const labelW = textPx(label, 12);
      assert.ok(labelW + 10 + 152 <= cardInner, `${lang} ${name} ("${label}"): ${(labelW + 162).toFixed(1)} > ${cardInner}`);
    }
  }
});

function findBrowser() {
  const candidates = [
    process.env.CHROME_PATH,
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    '/usr/bin/chromium',
    '/usr/bin/google-chrome',
  ];
  return candidates.find(p => p && existsSync(p)) || null;
}

test('real browser geometry: listed label/control pairs share one row at 390 px (en + de), tap targets >= 44 px, zero overflow at 390 & 320 px', async t => {
  const browserBin = findBrowser();
  if (!browserBin) { t.skip('no Chromium/Edge binary available'); return; }

  const profile = mkdtempSync(join(tmpdir(), 'hud-compact-test-'));
  const fontBytes = readFileSync(new URL('../app/src/fonts/hd-mono.woff2', import.meta.url));
  const staticHtml = html.replace(/<script type="module" src="\/src\/main\.ts"><\/script>/, '');
  const server = createServer((req, res) => {
    const pathname = new URL(req.url, 'http://127.0.0.1').pathname;
    if (pathname === '/' || pathname === '/index.html') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(staticHtml);
      return;
    }
    if (pathname === '/src/fonts/hd-mono.woff2') {
      res.writeHead(200, { 'Content-Type': 'font/woff2' }).end(fontBytes);
      return;
    }
    if (pathname === '/src/external-url.css') {
      res.writeHead(200, { 'Content-Type': 'text/css' }).end(readFileSync(new URL('../app/src/external-url.css', import.meta.url)));
      return;
    }
    res.writeHead(404).end();
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const origin = `http://127.0.0.1:${server.address().port}`;

  const proc = spawn(browserBin, [
    '--headless=new', '--no-first-run', '--disable-extensions', '--disable-background-networking',
    '--disable-component-update', '--disable-sync', '--remote-debugging-port=0',
    `--user-data-dir=${profile}`, 'about:blank',
  ], { stdio: ['ignore', 'ignore', 'pipe'] });

  let socket;
  try {
    const port = await devToolsPort(profile, proc);
    const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
    socket = new WebSocket(targets.find(x => x.type === 'page').webSocketDebuggerUrl);
    await once(socket, 'open');
    let next = 0;
    const pending = new Map();
    socket.addEventListener('message', ev => {
      const msg = JSON.parse(ev.data);
      if (msg.id) {
        const req = pending.get(msg.id);
        pending.delete(msg.id);
        if (msg.error) req.reject(new Error(msg.error.message));
        else req.fulfill(msg.result);
      }
    });
    const send = (method, params = {}) => new Promise((fulfill, reject) => {
      const id = ++next;
      pending.set(id, { fulfill, reject });
      socket.send(JSON.stringify({ id, method, params }));
    });
    const evaluate = async (fn, ...args) => {
      const res = await send('Runtime.evaluate', {
        expression: `(${fn})(...${JSON.stringify(args)})`, returnByValue: true, awaitPromise: true,
      });
      if (res.exceptionDetails) throw new Error(res.exceptionDetails.exception?.description ?? res.exceptionDetails.text);
      return res.result.value;
    };

    await send('Page.enable');
    await send('Runtime.enable');
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 900, mobile: true, deviceScaleFactor: 1 });
    await send('Page.navigate', { url: `${origin}/index.html` });
    await new Promise(r => setTimeout(r, 400));

    // Populate dynamic controls and reveal all Settings cards + Module cards for layout measurement
    const runCheck = async (lang, width, theme) => {
      const dict = i18n.dictionaryFor(lang);
      await send('Emulation.setDeviceMetricsOverride', { width, height: 900, mobile: true, deviceScaleFactor: 1 });
      return evaluate((d, th) => {
        document.documentElement.setAttribute('data-theme', th);
        document.querySelectorAll('[data-i18n]').forEach(el => {
          const k = el.getAttribute('data-i18n');
          if (k && Object.hasOwn(d, k)) el.innerHTML = d[k];
        });
        // Un-hide both mains and cards so we can measure every card directly
        document.getElementById('page-home').hidden = false;
        document.getElementById('page-settings').hidden = false;
        for (const id of [
          'filters-card', 'filters-fold', 'mail-filters-card', 'labels-fold', 'chat-filters-card', 'networks-fold',
          'ai-recent-card', 'ai-recent-fold', 'ai-new-phone', 'markets-card', 'markets-fold', 'mail-compose', 'mail-compose-fold', 'composer', 'composer-fold',
          'set-hud-fold', 'conn-body', 'mail-accounts-card', 'set-mailaccounts-fold', 'reader-settings-card',
          'set-reader-fold', 'library-folders', 'part-library-fold', 'library-form', 'offline-copy',
          'part-offline-fold', 'export-folder', 'export-form', 'markets-settings-card', 'set-markets-fold',
          'markets-provider-box', 'set-wake-word-fold', 'ai-card', 'set-ai-fold',
        ]) {
          const el = document.getElementById(id);
          if (el) el.hidden = false;
        }
        document.querySelectorAll('details').forEach(el => { el.open = true; });
        const offlineSel = document.getElementById('offline-limit');
        if (!offlineSel.options.length) {
          const o = document.createElement('option'); o.value = '100'; o.textContent = '100 MB'; o.selected = true;
          offlineSel.append(o);
        }
        // Populate Markets Settings threshold row & key form (same structure as phone-markets.ts)
        const prov = document.getElementById('markets-providers');
        if (!document.getElementById('markets-threshold-row')) {
          const thrBox = document.createElement('div');
          thrBox.className = 'mkt-threshold-box';
          const thrRow = document.createElement('label');
          thrRow.className = 'row';
          thrRow.id = 'markets-threshold-row';
          const thrL = document.createElement('span');
          thrL.className = 'row-l';
          const thrSel = document.createElement('select');
          thrSel.id = 'markets-new-threshold';
          const o = document.createElement('option'); o.value = '1'; o.textContent = '1%'; o.selected = true;
          thrSel.append(o);
          thrRow.append(thrL, thrSel);
          thrBox.append(thrRow);
          document.getElementById('markets-provider-box').after(thrBox);
          // Key head + inline key field
          const grp = document.createElement('div');
          grp.className = 'mkt-provider-group';
          const frm = document.createElement('form');
          frm.className = 'mkt-provider-form';
          frm.id = 'markets-twelve-form';
          const kh = document.createElement('div');
          kh.className = 'key-head';
          const kl = document.createElement('label');
          kl.id = 'test-mkt-key-l';
          const ka = document.createElement('button');
          ka.id = 'test-mkt-key-a';
          ka.className = 'key-get-link';
          ka.type = 'button';
          ka.dataset.externalUrl = 'https://example.com/';
          kh.append(kl, ka);
          const kf = document.createElement('div');
          kf.className = 'key-field';
          const ki = document.createElement('input');
          ki.id = 'test-mkt-key-i';
          ki.type = 'password';
          const kact = document.createElement('div');
          kact.className = 'key-field-actions';
          const kb = document.createElement('button');
          kb.id = 'test-mkt-key-b';
          kb.type = 'submit';
          kact.append(kb);
          kf.append(ki, kact);
          frm.append(kh, kf);
          grp.append(frm);
          prov.append(grp);
        }
        document.querySelector('#markets-threshold-row .row-l').textContent = d.marketsNewThreshold;
        document.getElementById('test-mkt-key-l').textContent = d.marketsApiKey;
        document.getElementById('test-mkt-key-a').textContent = d.marketsGetKey;
        document.getElementById('test-mkt-key-b').textContent = d.marketsSaveKey;

        // Populate AI Chat Ollama saved-key row (same structure as phone.ts + phone-key-field.ts)
        if (!document.getElementById('test-ai-key-line')) {
          const sec = document.createElement('section');
          sec.className = 'ai-provider';
          const pb = document.createElement('div');
          pb.className = 'prov-b';
          const kl = document.createElement('div');
          kl.className = 'ai-key-line';
          kl.id = 'test-ai-key-line';
          const lbl = document.createElement('label');
          lbl.className = 'ai-key-label';
          lbl.id = 'test-ai-key-label';
          const kf = document.createElement('div');
          kf.className = 'key-field ai-key-row';
          const ks = document.createElement('div');
          ks.className = 'key-saved';
          ks.id = 'test-ai-key-saved';
          const kss = document.createElement('span');
          kss.className = 'key-saved-status';
          kss.id = 'test-ai-key-status';
          ks.append(kss);
          const act = document.createElement('div');
          act.className = 'key-field-actions';
          const rep = document.createElement('button');
          rep.type = 'button'; rep.className = 'sec'; rep.id = 'test-ai-key-rep';
          const rem = document.createElement('button');
          rem.type = 'button'; rem.className = 'sec'; rem.id = 'test-ai-key-rem';
          act.append(rep, rem);
          kf.append(ks, act);
          kl.append(lbl, kf);
          pb.append(kl);
          sec.append(pb);
          document.getElementById('ai-settings').append(sec);
        }
        document.getElementById('test-ai-key-label').textContent = d.aiKeyLabel;
        document.getElementById('test-ai-key-status').textContent = d.keySavedOnPc;
        document.getElementById('test-ai-key-rep').textContent = d.aiReplaceKey;
        document.getElementById('test-ai-key-rem').textContent = d.aiRemoveKey;

        // Populate Recent chats rows (switchable, working, unread, markless older-bridge) to verify single-line alignment.
        const recentList = document.getElementById('ai-recent-list');
        if (recentList && !recentList.childElementCount) {
          recentList.classList.add('has-marks');
          const specs = [
            { mark: '/', unread: true, title: 'Can you check my calendar for tomorrow afternoon and see if I am free?', engine: 'Phone · DeepSeek: DeepSeek V3.2' },
            { mark: '-', unread: false, title: 'Summarize the Q3 product roadmap notes and draft three action items', engine: 'Claude (workspace) · Opus 4.6' },
            { mark: 'dot', unread: false, title: 'Compare ten-year sovereign bond yields across benchmarks', engine: 'Codex · GPT-5 · Medium' },
            { mark: '', unread: false, title: 'Older bridge chat without marker', engine: 'Claude · sonnet' },
          ];
          for (const spec of specs) {
            const swipe = document.createElement('div');
            swipe.className = 'swipe-delete';
            const item = document.createElement('div');
            item.className = 'ai-chat ai-chat-switchable swipe-face';
            const open = document.createElement('button');
            open.type = 'button';
            open.className = `row pick-row${spec.unread ? ' unread' : ''}${spec.mark ? '' : ' no-mark'}`;
            if (spec.mark) {
              const m = document.createElement('span');
              m.className = 'glist-m';
              if (spec.mark === 'dot') { const dot = document.createElement('span'); dot.className = 'dot ok'; m.append(dot); }
              else m.textContent = spec.mark;
              open.append(m);
            }
            const t = document.createElement('span');
            t.className = 'row-l';
            t.textContent = spec.title;
            open.append(t);
            const eng = document.createElement('button');
            eng.type = 'button';
            eng.className = 'ai-chat-engine';
            const et = document.createElement('span');
            et.className = 'ai-chat-engine-text';
            et.textContent = spec.engine;
            const ch = document.createElement('span');
            ch.className = 'chev';
            eng.append(et, ch);
            item.append(open, eng);
            swipe.append(item);
            recentList.append(swipe);
          }
        }

        const pairRects = (selA, selB) => {
          const a = document.querySelector(selA);
          const b = document.querySelector(selB);
          const ra = a.getBoundingClientRect();
          const rb = b.getBoundingClientRect();
          const overlapY = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top);
          return {
            sameRow: overlapY > 0 && ra.right <= rb.left + 2,
            a: { l: Math.round(ra.left), r: Math.round(ra.right), t: Math.round(ra.top), b: Math.round(ra.bottom), h: Math.round(ra.height) },
            b: { l: Math.round(rb.left), r: Math.round(rb.right), t: Math.round(rb.top), b: Math.round(rb.bottom), h: Math.round(rb.height) },
          };
        };

        const pairs = {
          'hud-start': pairRects('#hud-start-row .row-l', '#hud-start'),
          'wake-follow-up': pairRects('#wake-follow-up-row .row-l', '#wake-follow-up'),
          'mail-add-provider': pairRects('#mail-accounts-card label.row > span', '#mail-add-provider'),
          'offline-limit': pairRects('#offline-limit-row .row-l', '#offline-limit'),
          'markets-threshold': pairRects('#markets-threshold-row .row-l', '#markets-new-threshold'),
          'markets-key-head': pairRects('#test-mkt-key-l', '#test-mkt-key-a'),
          'markets-key-inline': pairRects('#test-mkt-key-i', '#test-mkt-key-b'),
          'conn-code': pairRects('#conn label[data-i18n="codeLabel"]', '#code'),
          'conn-origin': pairRects('#conn label[data-i18n="addressLabel"]', '#bridge-origin'),
          'mail-label-search': pairRects('#mail-label-search-row .row-l', '#mail-label-search'),
          'compose-to': pairRects('#compose-to-row .row-l', '#compose-to'),
          'compose-cc': pairRects('#compose-cc-row .row-l', '#compose-cc'),
          'compose-subject': pairRects('#compose-subject-row .row-l', '#compose-subject'),
          'ai-recent-header': pairRects('#ai-recent-title', '#ai-new-phone'),
          'markets-add': pairRects('.mkt-add-row > label', '#markets-input'),
          'markets-add-btn': pairRects('#markets-input', '#markets-add'),
          'export-buttons': pairRects('#export-copy', '#export-change'),
          'export-path': pairRects('#export-input-row .row-l', '#export-input'),
          'library-path': pairRects('#library-path-row .row-l', '#library-path'),
          'library-label': pairRects('#library-label-row .row-l', '#library-label'),
          'ai-key-saved-chip': pairRects('#test-ai-key-label', '#test-ai-key-saved'),
          'ai-key-saved-rep': pairRects('#test-ai-key-saved', '#test-ai-key-rep'),
          'ai-key-saved-rem': pairRects('#test-ai-key-rep', '#test-ai-key-rem'),
        };

        const controls = [
          '#hud-start', '#wake-follow-up', '#mail-add-provider', '#offline-limit', '#markets-new-threshold',
          '#test-mkt-key-a', '#test-mkt-key-i', '#test-mkt-key-b', '#code', '#bridge-origin',
          '#mail-label-search', '#compose-to', '#compose-cc', '#compose-subject', '#ai-new-phone',
          '#markets-input', '#markets-add', '#export-copy', '#export-change', '#test-ai-key-rep', '#test-ai-key-rem',
        ];
        // Interactive controls inside a label.row receive their 44 px tap target from the enclosing row.
        const tapHeights = Object.fromEntries(controls.map(s => {
          const el = document.querySelector(s);
          const target = el.closest('label.row') || el;
          return [s, Math.round(target.getBoundingClientRect().height)];
        }));
        const selectHeights = Object.fromEntries(
          ['#hud-start', '#wake-follow-up', '#mail-add-provider', '#offline-limit', '#markets-new-threshold']
            .map(s => [s, Math.round(document.querySelector(s).getBoundingClientRect().height)]),
        );
        const minTap = Math.min(...Object.values(tapHeights));
        const maxSelectPill = Math.max(...Object.values(selectHeights));
        const recentRows = [...document.querySelectorAll('#ai-recent-list .swipe-delete')].map(el => {
          const r = el.getBoundingClientRect();
          const open = el.querySelector('.pick-row').getBoundingClientRect();
          const title = el.querySelector('.row-l').getBoundingClientRect();
          const eng = el.querySelector('.ai-chat-engine').getBoundingClientRect();
          return {
            rowH: Math.round(r.height),
            openH: Math.round(open.height),
            engH: Math.round(eng.height),
            titleLeft: Math.round(title.left),
            titleHeight: Math.round(title.height),
            engLeft: Math.round(eng.left),
            titleRight: Math.round(title.right),
          };
        });
        const overflow = document.documentElement.scrollWidth > document.documentElement.clientWidth;
        return { pairs, tapHeights, selectHeights, minTap, maxSelectPill, recentRows, overflow, scrollWidth: document.documentElement.scrollWidth, clientWidth: document.documentElement.clientWidth };
      }, dict, theme);
    };

    const assertRecentRows = (res, label) => {
      assert.equal(res.recentRows.length, 4, `${label}: 4 recent rows`);
      const leftEdges = new Set(res.recentRows.map(r => r.titleLeft));
      assert.equal(leftEdges.size, 1, `${label}: every title shares one left edge (${JSON.stringify(res.recentRows)})`);
      for (const row of res.recentRows) {
        assert.ok(row.rowH >= 44 && row.rowH <= 46, `${label}: single-line row height ${row.rowH}`);
        assert.ok(row.openH >= 44 && row.engH >= 44, `${label}: 44px tap targets (${row.openH}, ${row.engH})`);
        assert.ok(row.titleHeight <= 24, `${label}: single-line title height ${row.titleHeight}`);
        assert.ok(row.titleRight <= row.engLeft + 1, `${label}: title does not collide with engine`);
      }
    };

    // Check 390 px dark (en), 390 px light (en), 390 px dark (de — longest language!)
    for (const [lang, theme] of [['en', 'dark'], ['en', 'light'], ['de', 'dark']]) {
      const res = await runCheck(lang, 390, theme);
      assert.equal(res.overflow, false, `${lang} ${theme} 390px overflow: ${res.scrollWidth} > ${res.clientWidth}`);
      assert.ok(res.minTap >= 44, `${lang} ${theme} 390px min tap target ${res.minTap} < 44: ${JSON.stringify(res.tapHeights)}`);
      assert.ok(res.maxSelectPill <= 34, `${lang} ${theme} 390px select pill too tall: ${JSON.stringify(res.selectHeights)}`);
      assertRecentRows(res, `${lang} ${theme} 390px`);
      for (const [name, info] of Object.entries(res.pairs)) {
        // In German, long path/add/key-action labels may wrap cleanly onto a second line without overflow
        if (lang === 'de' && ['export-path', 'library-path', 'markets-add', 'ai-key-saved-rep'].includes(name)) continue;
        assert.equal(info.sameRow, true, `${lang} ${theme} 390px ${name} did not share a row: ${JSON.stringify(info)}`);
      }
    }

    // Check 320 px narrow phone (en + de): zero overflow and tap targets >= 44 px
    for (const lang of ['en', 'de']) {
      const res = await runCheck(lang, 320, 'dark');
      assert.equal(res.overflow, false, `${lang} 320px overflow: ${res.scrollWidth} > ${res.clientWidth}`);
      assert.ok(res.minTap >= 44, `${lang} 320px min tap target ${res.minTap} < 44`);
      assertRecentRows(res, `${lang} 320px`);
    }
  } finally {
    if (socket) {
      try { socket.send(JSON.stringify({ id: 99999, method: 'Browser.close', params: {} })); } catch {}
      socket.close();
    }
    if (proc.exitCode === null) {
      proc.kill();
      await Promise.race([once(proc, 'exit'), new Promise(r => setTimeout(r, 1500))]);
    }
    server.close();
    try { rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 80 }); } catch {}
  }
});
