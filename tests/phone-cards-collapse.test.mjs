// Shared collapsible-card component & connection card geometry tests (2026-12-14).
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { appLoader } from './app-loader.mjs';
import { loadI18n } from './load-i18n.mjs';

const { parseHTML } = createRequire(import.meta.url)('linkedom');
const html = readFileSync(new URL('../app/index.html', import.meta.url), 'utf8');
const { exports: i18n } = loadI18n();

test('phone-card: createCollapsibleCard and createCardController share one closed-by-default toggle pattern', () => {
  const { document } = parseHTML('<html><body><main id="m"></main></body></html>');
  const load = appLoader({ globals: { document } });
  const { createCollapsibleCard, createCardController } = load('phone-card');

  const main = document.getElementById('m');
  const a = createCollapsibleCard(document, {
    id: 'card-a', foldId: 'card-a-fold', toggleId: 'card-a-toggle', titleId: 'card-a-title', title: 'Alpha', chipId: 'card-a-chip',
  });
  const b = createCollapsibleCard(document, {
    id: 'card-b', foldId: 'card-b-fold', toggleId: 'card-b-toggle', titleId: 'card-b-title', title: 'Beta',
  });
  const innerDetails = document.createElement('details');
  const innerInput = document.createElement('input');
  innerInput.id = 'deep-target';
  innerDetails.append(innerInput);
  a.fold.append(innerDetails);
  main.append(a.section, b.section);

  const anchors = [];
  const ctrl = createCardController(document, {
    keepInPlace: (anchor, change) => { anchors.push(anchor.id); change(); },
  });

  assert.deepEqual([...ctrl.folds()], ['card-a-fold', 'card-b-fold']);
  assert.equal(ctrl.isOpen('card-a-fold'), false);
  assert.equal(a.toggle.getAttribute('aria-expanded'), 'false');
  assert.equal(a.fold.hidden, true);
  assert.ok(a.chip);

  a.toggle.dispatchEvent(new document.defaultView.Event('click'));
  assert.equal(ctrl.isOpen('card-a-fold'), true);
  assert.equal(a.toggle.getAttribute('aria-expanded'), 'true');
  assert.equal(a.fold.hidden, false);
  assert.deepEqual(anchors, ['card-a-toggle']);

  ctrl.collapseAll(main);
  assert.equal(ctrl.isOpen('card-a-fold'), false);
  assert.equal(a.fold.hidden, true);
  assert.equal(a.toggle.getAttribute('aria-expanded'), 'false');

  assert.equal(ctrl.reveal(innerInput), true);
  assert.equal(ctrl.isOpen('card-a-fold'), true);
  assert.equal(a.fold.hidden, false);
  assert.equal(innerDetails.open, true);

  ctrl.collapseAll(main);
  assert.equal(a.fold.hidden, true);
  assert.equal(innerDetails.open, false);
});

test('every <section class="card"> in app/index.html is collapsible and closed by default; On your glasses stays open', () => {
  const { document } = parseHTML(html);
  const cards = [...document.querySelectorAll('section.card')];
  assert.ok(cards.length >= 29, `expected all module and Settings cards, found ${cards.length}`);
  for (const card of cards) {
    const toggle = card.querySelector(':scope > h4.card-t > button.card-toggle, :scope > header.card-h > h4.card-t > button.card-toggle');
    assert.ok(toggle, `${card.id}: missing shared card-toggle`);
    const foldId = toggle.getAttribute('aria-controls');
    const fold = foldId && document.getElementById(foldId);
    assert.ok(fold, `${card.id}: missing fold #${foldId}`);
    assert.equal(toggle.getAttribute('aria-expanded'), 'false', `${card.id}: must start closed`);
    assert.equal(fold.hidden, true, `${card.id}: fold must start hidden`);
    assert.ok(toggle.querySelector('.chev[aria-hidden="true"]'), `${card.id}: must have 20 px chevron`);
    assert.equal(card.children.length, 2, `${card.id}: only header and fold direct children`);
    assert.equal(card.children[1], fold, `${card.id}: all content must live inside fold`);
  }
  const strip = document.getElementById('glasses-strip');
  assert.equal(strip.hidden, false, 'On your glasses preview stays open');
  assert.equal(strip.querySelector('.card-toggle'), null, 'On your glasses preview is not folded');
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

test('real browser 390 px: Connection card matches title font/weight/alignment, dot right before ms/chevron, glasses status only when expanded', async t => {
  const browserBin = findBrowser();
  if (!browserBin) { t.skip('no Chromium/Edge binary available'); return; }

  const profile = mkdtempSync(join(tmpdir(), 'hud-cards-geo-'));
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
    const devToolsFile = join(profile, 'DevToolsActivePort');
    for (let i = 0; !existsSync(devToolsFile); i++) {
      if (i === 200 || proc.exitCode !== null) throw new Error('Browser did not start');
      await new Promise(r => setTimeout(r, 50));
    }
    const [port] = readFileSync(devToolsFile, 'utf8').split(/\r?\n/);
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
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, mobile: true, deviceScaleFactor: 1 });
    await send('Page.navigate', { url: `${origin}/index.html` });
    await new Promise(r => setTimeout(r, 350));

    for (const lang of ['en', 'de', 'fr']) {
      const dict = i18n.dictionaryFor(lang);
      const geo = await evaluate(d => {
        document.getElementById('page-home').hidden = true;
        document.getElementById('page-settings').hidden = false;
        const ct = document.getElementById('conn-text');
        ct.textContent = d.connConnected;
        ct.classList.remove('chip');
        document.getElementById('conn-dot').className = 'dot ok';
        document.getElementById('conn-meta').textContent = '12 ms';
        const gs = document.getElementById('glasses-device-status');
        gs.hidden = false;
        gs.textContent = 'Glasses: connected · 81%';
        document.getElementById('conn-body').hidden = true;

        const connStyle = getComputedStyle(ct);
        const appTitle = document.getElementById('appearance-title');
        const appStyle = getComputedStyle(appTitle);
        const rConn = ct.getBoundingClientRect();
        const rApp = appTitle.getBoundingClientRect();
        const rDot = document.getElementById('conn-dot').getBoundingClientRect();
        const rMeta = document.getElementById('conn-meta').getBoundingClientRect();
        const rChev = document.getElementById('conn-chevron').getBoundingClientRect();
        const rGsClosed = gs.getBoundingClientRect();

        document.getElementById('conn-body').hidden = false;
        const rGsOpen = gs.getBoundingClientRect();
        document.getElementById('conn-body').hidden = true;

        // Also verify AI Chat Recent chats + New chat + chevron at 390 px
        document.getElementById('page-settings').hidden = true;
        document.getElementById('page-home').hidden = false;
        document.getElementById('ai-recent-card').hidden = false;
        document.getElementById('ai-recent-title').textContent = d.aiRecentTitle;
        document.getElementById('ai-new-phone').textContent = d.aiNew;
        document.getElementById('ai-new-phone').hidden = false;
        const rAiT = document.getElementById('ai-recent-title').getBoundingClientRect();
        const rAiB = document.getElementById('ai-new-phone').getBoundingClientRect();
        const rAiC = document.querySelector('#ai-recent-toggle .chev').getBoundingClientRect();
        const overflow = document.documentElement.scrollWidth > document.documentElement.clientWidth;
        return {
          connFontSize: connStyle.fontSize,
          appFontSize: appStyle.fontSize,
          connFontWeight: connStyle.fontWeight,
          appFontWeight: appStyle.fontWeight,
          connLeft: Math.round(rConn.left),
          appLeft: Math.round(rApp.left),
          dotLeft: Math.round(rDot.left),
          dotRight: Math.round(rDot.right),
          metaLeft: Math.round(rMeta.left),
          metaRight: Math.round(rMeta.right),
          chevLeft: Math.round(rChev.left),
          connRight: Math.round(rConn.right),
          gsClosedH: Math.round(rGsClosed.height),
          gsOpenH: Math.round(rGsOpen.height),
          aiOrder: rAiT.right <= rAiB.left && rAiB.right <= rAiC.left,
          aiChevAligned: Math.abs(rAiC.right - rChev.right) <= 1,
          overflow,
        };
      }, dict);
      assert.equal(geo.connFontSize, geo.appFontSize, `${lang}: connection title font size matches Appearance`);
      assert.equal(geo.connFontWeight, geo.appFontWeight, `${lang}: connection title font weight matches Appearance`);
      assert.equal(geo.connLeft, geo.appLeft, `${lang}: connection title left aligns with Appearance`);
      assert.ok(geo.connRight <= geo.dotLeft && geo.dotRight <= geo.metaLeft && geo.metaRight <= geo.chevLeft,
        `${lang}: title -> dot -> ms -> chevron order (${JSON.stringify(geo)})`);
      assert.equal(geo.gsClosedH, 0, `${lang}: glasses status hidden while collapsed`);
      assert.ok(geo.gsOpenH > 0, `${lang}: glasses status shown while expanded`);
      assert.equal(geo.aiOrder, true, `${lang}: Recent chats -> New chat -> chevron order`);
      assert.equal(geo.aiChevAligned, true, `${lang}: Recent chats chevron aligns flush right`);
      assert.equal(geo.overflow, false, `${lang}: zero horizontal overflow at 390 px`);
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
