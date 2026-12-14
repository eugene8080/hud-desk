// Send to HUD Desk, the desktop Chrome extension (extension/, 2026-12-04), without Chrome: the manifest's
// permissions and files, the service worker's sends (background.js) with a fake `chrome` whose injected functions
// run in linkedom pages, the options page (options.js), the kept setup, npm run send:code, and a page and a link
// sent end to end to a test bridge. Synthetic data only: no Chrome, no DNS lookup, no site request.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { request as httpRequest } from 'node:http';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import sharp from 'sharp';
import { COMMAND, LINK_MENU, PAGE_MENU, createSender, wire } from '../extension/background.js';
import { runOptions } from '../extension/options.js';
import { showFetchLog } from '../extension/fetch-log.js';
import { FETCH_LOG_STORE, appendFetchLog, readFetchLog } from '../extension/lib/fetch-log.js';
import { STORE, checkBridge, readSetup } from '../extension/lib/extension-store.js';
import { BROWSER_ALARM, BROWSER_FAILURE_STORE, BROWSER_ROUTE, createBrowserPoller, linksProbe, linksStep,
  wireBrowserPoller } from '../extension/lib/browser-jobs.js';
import { BROWSER_WAKE_ROUTE, JOB_AVAILABLE, KEEPALIVE } from '../extension/lib/browser-wake.js';
import { copyPage, LANGS, MAX_PAGE_HTML_BYTES, PAGE_DROP, textFor } from '../extension/lib/send-core.js';
import { isLoadingPlaceholder, pageAccess, PART_MIN_CHARS, partMissing } from '../extension/lib/page-access.js';
import { PAYWALL_OUTCOMES, PLACEHOLDER_OUTCOMES } from '../extension/lib/browser-sites.js';
import { articleFromHtml, teaserOf, TINY_ARTICLE } from '../bridge/reader-markdown.mjs';
import { sendCode } from '../scripts/send-code.mjs';
import { ARTICLE_HTML, PRIVATE_HOST, TOKEN, noEngines, serve, tempDir } from './reader-helpers.mjs';

const { parseHTML } = createRequire(import.meta.url)('linkedom');
const EXT = new URL('../extension/', import.meta.url);
const manifest = JSON.parse(readFileSync(new URL('manifest.json', EXT), 'utf8'));
const ORIGIN = `https://${PRIVATE_HOST}:8443`;
const KEY = 'AbCdEfGhIjKlMnOpQrStUvWxYz012-_9';
const PAGE = 'https://news.example.test/2026/11/29/tidal-gardens.html?unlocked_article_code=GIFT123';
const en = textFor('en');

test('the manifest: Manifest V3, host access only on request, files present, a valid shortcut', async () => {
  assert.equal(manifest.manifest_version, 3);
  assert.deepEqual([...manifest.permissions].sort(), ['activeTab', 'alarms', 'contextMenus', 'declarativeNetRequest', 'scripting', 'storage']);
  assert.equal(manifest.minimum_chrome_version, '120');
  assert.equal(manifest.host_permissions, undefined, 'no host access at install');
  assert.deepEqual(manifest.optional_host_permissions, ['https://*/*', 'http://localhost/*', 'http://127.0.0.1/*']);
  assert.doesNotMatch(JSON.stringify(manifest), /<all_urls>|"tabs"|"notifications"|content_scripts|externally_connectable|web_accessible_resources/);
  assert.match(manifest.version, /^\d+(\.\d+){0,3}$/);
  assert.deepEqual(manifest.background, { service_worker: 'background.js', type: 'module' });
  assert.equal(manifest.options_ui.page, 'options.html');
  // Every file it names exists; icons have their sizes.
  for (const file of ['background.js', 'options.html', 'options.js', 'options.css', 'lib/send-core.js', 'lib/extension-store.js',
    'lib/browser-jobs.js', 'lib/browser-sites.js', 'lib/browser-wake.js', 'lib/page-access.js']) assert.ok(existsSync(new URL(file, EXT)), file);
  assert.equal(manifest.version, '1.0.17');
  for (const [size, file] of [...Object.entries(manifest.icons), ...Object.entries(manifest.action.default_icon)]) {
    const meta = await sharp(readFileSync(new URL(file, EXT))).metadata();
    assert.deepEqual([meta.width, meta.height], [Number(size), Number(size)], file);
  }
  // The shortcut: at most four suggested keys (Chrome's limit), each with Ctrl or Alt.
  const keys = Object.values(manifest.commands).flatMap(command => Object.values(command.suggested_key ?? {}));
  assert.ok(keys.length <= 4);
  for (const key of keys) assert.match(key, /^(Ctrl|Alt)\+/, key);
  assert.ok(manifest.commands[COMMAND]);
  // Manifest V3 extension pages run no inline script and load no remote code.
  const options = readFileSync(new URL('options.html', EXT), 'utf8');
  assert.match(options, /href="fetch-log\.html"/);
  assert.doesNotMatch(options, /<script(?![^>]*\bsrc=)/i);
  assert.match(options, /<script type="module" src="options\.js"><\/script>/);
  for (const file of ['background.js', 'options.js', 'options.html', 'lib/extension-store.js']) {
    assert.doesNotMatch(readFileSync(new URL(file, EXT), 'utf8'), /import\s[^;]*['"]https?:/, file);
  }
});

test('the fetch log keeps 200 newest attempts and copies only sanitized fields from the selected filter', async () => {
  const fake = fakeChrome();
  const storage = fake.chrome.storage.local;
  for (let at = 1; at <= 202; at++) {
    await appendFetchLog(storage, { at, url: PAGE, result: at === 201 ? 'paywall' : 'full', profile: '012abc',
      code: at === 201 ? 'paywall-part-missing' : 'article-extracted', title: 'PRIVATE-TITLE', article: 'PRIVATE-TEXT',
      claim: 'PRIVATE-CLAIM', cookies: 'PRIVATE-COOKIE', queueMs: 13 });
  }
  const entries = await readFetchLog(storage);
  assert.equal(entries.length, 200);
  assert.deepEqual([entries[0].at, entries.at(-1).at], [202, 3]);
  assert.doesNotMatch(JSON.stringify(await storage.get(FETCH_LOG_STORE)), /PRIVATE-|GIFT123/);
  const { document } = parseHTML(readFileSync(new URL('fetch-log.html', EXT), 'utf8'));
  let report;
  fake.chrome.runtime.getManifest = () => manifest;
  await showFetchLog({ document, chrome: fake.chrome, clipboard: { async writeText(value) { report = value; } } });
  const click = id => document.getElementById(id).dispatchEvent(new document.defaultView.Event('click'));
  assert.equal(document.querySelectorAll('#jobs tr').length, 200);
  click('failed');
  assert.equal(document.getElementById('failed').getAttribute('aria-pressed'), 'true');
  assert.equal(document.querySelectorAll('#jobs tr').length, 1);
  click('copy');
  assert.match(report, /1970-01-01T00:00:00\.201Z.*news\.example\.test.*paywall \(paywall-part-missing\).*profile 012abc.*Queue 13 ms/);
  assert.doesNotMatch(report, /PRIVATE-|GIFT123|article-extracted/);
  click('all');
  assert.equal(document.querySelectorAll('#jobs tr').length, 200);
});

test('Chrome records both the bridge verdict and a fixed local capture failure', async () => {
  const successful = browserFake({ request: (path, input) => {
    if (input.action === 'poll-profile') return answer(200, {
      ok: true, pending: [{ id: 'job', host: 'news.example.test' }], sites: ['example.test'],
    })();
    if (input.action === 'claim') return answer(200, { ok: true, job: {
      id: 'job', claim: 'PRIVATE-CLAIM', url: PAGE, remainingMs: 90_000,
    }, sites: ['example.test'] })();
    assert.equal(path, '/api/reader/page');
    return answer(200, { ok: true, verdict: { outcome: 'partial', code: 'declared-word-count', queueMs: 400, parseMs: 85 } })();
  } });
  await successful.run();
  const [partial] = await readFetchLog(successful.chrome.storage.local);
  assert.equal(partial.result, 'partial');
  assert.equal(partial.verdict, 'declared-word-count');
  assert.deepEqual([partial.queueMs, partial.parseMs], [400, 85]);
  assert.match(partial.profile, /^[a-f0-9]{6}$/);
  assert.doesNotMatch(JSON.stringify(partial), /GIFT123|PRIVATE-CLAIM/);
  const bad = browserFake({ scriptError: 'PRIVATE-CHROME-ERROR' });
  await bad.run();
  const [failure] = await readFetchLog(bad.chrome.storage.local);
  assert.deepEqual([failure.result, failure.code, failure.verdict], ['failed', 'script-failed', 'unavailable']);
  assert.doesNotMatch(JSON.stringify(failure), /PRIVATE-CHROME-ERROR/);
});

test('options lists configured domains and asks for each grant only on a click', async () => {
  const { document } = parseHTML(readFileSync(new URL('options.html', EXT), 'utf8'));
  const fake = fakeChrome();
  fake.log.grants.add('https://*.example.org/*');
  await runOptions({ document, chrome: fake.chrome, fetch: async (_url, init) => {
    assert.deepEqual(JSON.parse(init.body), { action: 'sites' });
    return answer(200, { ok: true, sites: ['example.test', 'example.org'] })();
  } });
  await new Promise(resolve => setImmediate(resolve));
  const buttons = [...document.querySelectorAll('#browser-domains button')];
  assert.equal(buttons.length, 2);
  assert.equal(document.querySelector('[data-t="browserProfileHint"]').textContent, en.browserProfileHint);
  assert.equal(buttons[0].textContent, en.browserAllow);
  assert.equal(buttons[1].textContent, en.browserAllowed);
  assert.equal(buttons[1].disabled, true);
  assert.deepEqual(fake.log.requested, []);
  buttons[0].dispatchEvent(new document.defaultView.Event('click'));
  assert.deepEqual(fake.log.requested, [['https://*.example.test/*']]);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(buttons[0].textContent, en.browserAllowed);
  assert.equal(buttons[0].disabled, true);
});

// html: the page's markup, or a function of the fake clock (ms since the poll began) for a page that changes while the
// tab is open. The poller's delay() advances that clock by the time it asked for, so waits are exact and instant.
// links: a News front-page claim (extension 1.0.10+); html may also be (clock, { scrolls }) for lazy lists.
// height: scrollHeight of the fake page (number, or (clock, { scrolls }) => number). Default 4000 so a links job
// must scroll; pass a short height (e.g. 800) for a static page that is already at the bottom.
// budgetMs + abortBudget: abort the capture signal after budgetMs of fake clock (deadline hold).
function browserFake({ url = PAGE, tabUrl = url, grant = true, stuck = false, states, challenge = false, scriptError,
  navigationError, revoke = false, postStatus, legacy = false, ruleError, priorRules = [], tabIds = [27],
  setup, request, html = ARTICLE_HTML, remainingMs = 90_000, links = false, budgetMs, abortBudget = false,
  height = 4000 } = {}) {
  const fake = fakeChrome({ setup });
  const calls = [];
  const tabs = [];
  const rules = new Map(priorRules.map(rule => [rule.id, rule]));
  const ruleUpdates = [];
  let created = 0;
  const reads = [];
  // The functions injected into the page, with the clock at each injection.
  const injected = [];
  let clock = 0;
  let scrolls = 0;
  let state;
  let abortTimer;
  if (grant) fake.log.grants.add('https://*.example.test/*');
  fake.chrome.tabs = {
    create: async opts => { tabs.push(['create', opts]); return { id: tabIds[created++] }; },
    update: async (id, opts) => {
      assert.equal(rules.size, 3, 'session rules installed before navigation');
      tabs.push(['update', id, opts]);
      if (revoke) fake.log.grants.delete('https://*.example.test/*');
      if (navigationError) throw new Error(navigationError);
    },
    get: async () => {
      state = states?.[Math.min(reads.length, states.length - 1)] ??
        { status: stuck ? 'loading' : 'complete', readyState: stuck ? 'loading' : 'complete' };
      reads.push(state.status);
      return { url: tabUrl, status: state.status };
    },
    remove: async id => { tabs.push(['close', id]); },
  };
  fake.chrome.declarativeNetRequest = {
    getSessionRules: async () => [...rules.values()],
    updateSessionRules: async ({ addRules = [], removeRuleIds = [] }) => {
      for (const { id } of addRules) {
        assert.ok(Number.isInteger(id) && id >= 1 && id <= 2 ** 31 - 1);
        assert.equal(rules.has(id), false, 'a capture cannot overwrite another session rule');
      }
      ruleUpdates.push({ addRules, removeRuleIds });
      if (addRules.length && ruleError) throw new Error(ruleError);
      for (const id of removeRuleIds) rules.delete(id);
      for (const rule of addRules) rules.set(rule.id, rule);
    },
  };
  fake.chrome.scripting.executeScript = async ({ func, args }) => {
    if (scriptError) throw new Error(scriptError);
    injected.push([func.name, clock]);
    const source = typeof html === 'function' ? html(clock, { scrolls }) : html;
    const markup = challenge ? source.replace(/<title>.*?<\/title>/i, '<title>Just a moment...</title>') : source;
    const { document } = parseHTML(markup);
    document.readyState = state.readyState;
    if (func.name === 'linksProbe' && /xml/i.test(String(state.contentType || ''))) {
      Object.defineProperty(document, 'contentType', { value: state.contentType, configurable: true });
    }
    stubVisibility(document);
    // linkedom has no layout: a tall page and a scrollBy that records steps for lazy-list fixtures.
    const scrollHeight = typeof height === 'function' ? height(clock, { scrolls }) : height;
    const view = 800;
    let scrollY = Math.min(scrolls * view, Math.max(0, scrollHeight - view));
    const root = document.documentElement;
    Object.defineProperty(root, 'scrollHeight', { get: () => scrollHeight, configurable: true });
    Object.defineProperty(root, 'clientHeight', { get: () => view, configurable: true });
    Object.defineProperty(root, 'scrollTop', { get: () => scrollY, set: value => { scrollY = value; }, configurable: true });
    if (document.body) {
      Object.defineProperty(document.body, 'scrollHeight', { get: () => scrollHeight, configurable: true });
    }
    document.scrollingElement = root;
    const window = {
      innerHeight: view,
      get scrollY() { return scrollY; },
      scrollBy(_x, y) { scrolls += 1; scrollY = Math.min(scrollY + y, scrollHeight); },
      scrollTo(_x, y) { scrollY = Math.max(0, Math.min(y, Math.max(0, scrollHeight - view))); },
    };
    // As Chrome does: the function's source, run in the page with JSON copies of its arguments.
    const call = `(${func})(${(args ?? []).map(arg => JSON.stringify(arg)).join(', ')})`;
    // Chrome pages have XMLSerializer; Node's vm context does not unless a test provides one.
    return [{ result: vm.runInNewContext(call, { document, location: { href: tabUrl }, Blob, URL, window }) }];
  };
  let timer;
  const poller = createBrowserPoller(fake.chrome, { now: () => clock, delay: ms => {
    clock += ms;
    if (abortTimer && clock >= abortTimer.at) abortTimer.controller.abort(new Error('expired'));
    return new Promise(resolve => setImmediate(resolve));
  }, timeout: ms => {
    const controller = new AbortController();
    if (stuck) timer = setTimeout(() => controller.abort(new Error('expired')), 25);
    if (abortBudget) abortTimer = { controller, at: typeof ms === 'number' ? ms : budgetMs ?? 23_000 };
    return controller.signal;
  }, fetch: async (address, init) => {
    assert.equal(init.headers.authorization, `Bearer ${setup?.key ?? KEY}`);
    const path = new URL(address).pathname;
    const data = JSON.parse(init.body);
    calls.push([path, data]);
    if (request) return request(path, data);
    if (data.action === 'poll-profile') return answer(200, {
      ok: true, pending: [{ id: 'job', host: 'news.example.test' }], sites: ['example.test'],
    })();
    if (data.action === 'claim') return answer(200, { ok: true, job: {
      id: 'job', claim: 'claim', url, remainingMs, ...(links && { links: true }),
    }, sites: ['example.test'] })();
    if (path === '/api/reader/page' && postStatus === 0) throw new TypeError('Failed to fetch');
    if (path === '/api/reader/page' && postStatus) return answer(postStatus, { ok: false })();
    if (legacy && data.reason === 'script-failed') return answer(400, { ok: false })();
    return answer(200, { ok: true })();
  } });
  return { ...fake, tabs, calls, reads, rules, ruleUpdates, injected, get clock() { return clock; },
    get scrolls() { return scrolls; },
    get pagePost() { return calls.find(([path]) => path === '/api/reader/page'); },
    async run(wake) { await Promise.all([poller.poll(wake), poller.poll()]); clearTimeout(timer); } };
}

test('poller opens one inactive tab, captures, closes and sends with its claim', async () => {
  const fake = browserFake();
  await fake.run();
  assert.deepEqual(fake.tabs, [['create', { active: false, url: 'about:blank' }], ['update', 27, { url: PAGE }], ['close', 27]]);
  assert.deepEqual(fake.calls.map(([path, data]) => [path, data.action]),
    [[BROWSER_ROUTE, 'poll-profile'], [BROWSER_ROUTE, 'claim'], ['/api/reader/page', undefined], [BROWSER_ROUTE, 'poll-profile']]);
  const sent = fake.calls.at(-2)[1];
  assert.deepEqual([sent.jobId, sent.claim, sent.url], ['job', 'claim', PAGE]);
  assert.match(sent.html, /Tidal Gardens/);
  assert.equal(fake.rules.size, 0);
});

test('poller recovers from a missing current window using an existing regular window', async () => {
  const fake = browserFake();
  const create = fake.chrome.tabs.create;
  fake.chrome.windows = { getAll: async query => {
    assert.deepEqual(query, { windowTypes: ['normal'] });
    return [{ id: 1, incognito: true }, { id: 2, incognito: false }];
  } };
  fake.chrome.tabs.create = async opts => {
    if (!('windowId' in opts)) throw new Error('No current window');
    return create(opts);
  };
  await fake.run('push');
  assert.deepEqual(fake.tabs, [['create', { active: false, url: 'about:blank', windowId: 2 }],
    ['update', 27, { url: PAGE }], ['close', 27]]);
  assert.ok(fake.pagePost);
  assert.equal(fake.rules.size, 0);
});

test('poller retries a busy tab strip and reports only fixed codes if opening still fails', async () => {
  const busy = 'Tabs cannot be edited right now (user may be dragging a tab).';
  const recovered = browserFake();
  const create = recovered.chrome.tabs.create;
  let attempts = 0;
  recovered.chrome.tabs.create = async opts => {
    if (attempts++ < 2) throw new Error(busy);
    return create(opts);
  };
  await recovered.run();
  assert.equal(attempts, 3);
  assert.ok(recovered.pagePost);

  for (const [message, reason, tries] of [
    ['No current window', 'navigation-failed:no-window', 1],
    [busy, 'navigation-failed:tabs-busy', 3],
    [`Could not open ${PAGE}`, 'navigation-failed:open-tab', 1],
  ]) {
    const failed = browserFake();
    let failedAttempts = 0;
    failed.chrome.tabs.create = async () => { failedAttempts++; throw new Error(message); };
    failed.chrome.windows = { getAll: async () => [] };
    await failed.run();
    assert.equal(failedAttempts, tries);
    assert.equal(failed.kept.get(BROWSER_FAILURE_STORE).reason, reason);
    assert.deepEqual(failed.calls.find(([, data]) => data.action === 'fail')[1],
      { action: 'fail', jobId: 'job', claim: 'claim', diagnostics: true, reason });
    assert.deepEqual(failed.tabs, []);
  }
});

test('one push drains three jobs, polling again after success and failure', async () => {
  const ids = ['one', 'two', 'three'];
  const sites = ['example.test'];
  const finished = [];
  const fake = browserFake({ tabIds: [27, 28, 29], request: (path, data) => {
    if (data.action === 'poll-profile') {
      return answer(200, { ok: true, sites, pending: ids.filter(id => !finished.includes(id))
        .map(id => ({ id, host: 'news.example.test' })) })();
    }
    if (data.action === 'claim') {
      return answer(200, { ok: true, sites, job: {
        id: data.jobId, claim: 'claim', url: PAGE, remainingMs: data.jobId === 'two' ? 0 : 90_000,
      } })();
    }
    if (data.action === 'fail' || path === '/api/reader/page') finished.push(data.jobId);
    return answer(200, { ok: true })();
  } });
  await fake.run('push');
  assert.deepEqual(finished, ids);
  assert.deepEqual(fake.calls.map(([, data]) => data.action ?? 'page'),
    ['poll-profile', 'claim', 'page', 'poll-profile', 'claim', 'fail', 'poll-profile', 'claim', 'page', 'poll-profile']);
  assert.deepEqual(fake.calls.filter(([, data]) => data.action === 'claim').map(([, data]) => data.wake),
    ['push', 'push', 'push']);
});

test('poller waits through a second main-frame load and captures the new document', async () => {
  const fake = browserFake({ states: [
    { status: 'complete', readyState: 'complete' },
    { status: 'loading', readyState: 'loading' },
    { status: 'complete', readyState: 'complete' },
  ] });
  await fake.run();
  assert.deepEqual(fake.reads, ['complete', 'loading', 'complete']);
  assert.equal(fake.calls.at(-2)[0], '/api/reader/page');
  assert.match(fake.calls.at(-2)[1].html, /Sea kale/);
});

test('poller captures an interactive article while Chrome is still loading', async () => {
  const fake = browserFake({ states: [{ status: 'loading', readyState: 'interactive' }] });
  await fake.run();
  assert.deepEqual(fake.reads, ['loading', 'loading']);
  assert.equal(fake.calls.at(-2)[0], '/api/reader/page');
  assert.match(fake.calls.at(-2)[1].html, /Sea kale/);
});

// ---- Front-page links jobs (extension 1.0.10 / 1.0.11, 2026-12-07) ----------------------------------------------
// Sportsnet-style home pages stay 'loading' past the capture budget and fill article lists only after scroll.
const FRONT = 'https://news.example.test/hockey/teams/overview/';
const frontLink = (n) => `<a href="https://news.example.test/story-${n}">Harbour board adds ferry run ${n}</a>`;
const frontPage = (n) => `<!DOCTYPE html><html><head><title>Team overview</title></head>` +
  `<body><main><h1>Team overview</h1>${Array.from({ length: n }, (_, i) => frontLink(i + 1)).join('')}</main></body></html>`;
const articleLink = (n) =>
  `<a href="https://news.example.test/nhl/article/canucks-story-${n}/">Canucks insider notes story ${n} from the wire</a>`;

test('a links job copies an interactive front page before readyState complete', async () => {
  const fake = browserFake({
    url: FRONT, links: true, html: frontPage(3),
    states: [{ status: 'loading', readyState: 'interactive' }],
  });
  await fake.run();
  assert.equal(fake.calls.at(-2)[0], '/api/reader/page');
  const sent = fake.calls.at(-2)[1];
  assert.match(sent.html, /Team overview/);
  assert.equal(sent.linkCount, 3);
  assert.equal(sent.linksGrew, false);
  assert.ok(fake.injected.some(([name]) => name === 'linksProbe'));
  assert.ok(!fake.injected.some(([name]) => name === 'pageAccess'), 'front pages skip the article paywall probe');
  // Tall page scrolled: 1.0.11 waits the longer bottom quiet (4 s), not only 2 s.
  assert.ok(fake.clock >= 1200 + 4000, 'waits for the bottom quiet window after a scroll');
  assert.ok(fake.clock < 10_000, 'does not wait for complete');
});

test('a static short front page copies within the old 2 s quiet (no scroll)', async () => {
  const fake = browserFake({
    url: FRONT, links: true, html: frontPage(3), height: 800,
    states: [{ status: 'loading', readyState: 'interactive' }],
  });
  await fake.run();
  assert.equal(fake.pagePost[1].linkCount, 3);
  assert.equal(fake.scrolls, 0, 'already at the bottom');
  assert.ok(fake.clock >= 1200 + 2000, 'still waits the short quiet');
  assert.ok(fake.clock < 1200 + 4000, 'does not wait the longer bottom quiet');
});

test('scrolling a links job adds lazily loaded same-site links', async () => {
  const fake = browserFake({
    url: FRONT, links: true,
    states: [{ status: 'loading', readyState: 'interactive' }],
    html: (_clock, { scrolls }) => frontPage(scrolls === 0 ? 2 : 6),
  });
  await fake.run();
  const sent = fake.pagePost[1];
  assert.equal(sent.linkCount, 6);
  assert.equal(sent.linksGrew, true);
  assert.ok(fake.scrolls >= 1, 'scrolled the background tab');
  assert.match(sent.html, /ferry run 6/);
});

test('a list that appears 3 s after reaching the bottom is captured', async () => {
  // Tall page: settle + scroll steps reach the bottom, then article links land 3 s later (Sportsnet-style).
  let bottomAt = null;
  const fake = browserFake({
    url: FRONT, links: true,
    states: [{ status: 'loading', readyState: 'interactive' }],
    height: (clock, { scrolls }) => {
      const atBottom = scrolls * 800 + 800 >= 4000;
      if (atBottom) bottomAt ??= clock;
      // Height grows when the late list mounts so linksStep restarts the bottom quiet.
      return atBottom && bottomAt !== null && clock >= bottomAt + 3000 ? 5200 : 4000;
    },
    html: (clock, { scrolls }) => {
      const atBottom = scrolls * 800 + 800 >= 4000;
      if (atBottom) bottomAt ??= clock;
      const nav = frontPage(4);
      if (atBottom && bottomAt !== null && clock >= bottomAt + 3000) {
        return nav.replace('</main>', `${articleLink(1)}${articleLink(2)}</main>`);
      }
      return nav;
    },
  });
  await fake.run();
  assert.match(fake.pagePost[1].html, /nhl\/article\/canucks-story-1/);
  assert.match(fake.pagePost[1].html, /nhl\/article\/canucks-story-2/);
  assert.ok(fake.pagePost[1].linkCount >= 6, 'nav links plus the late articles');
  assert.equal(fake.pagePost[1].linksGrew, true);
  assert.ok(fake.clock >= (bottomAt ?? 0) + 3000 + 4000 - 500, 'waited past the late list and the bottom quiet');
});

test('an article job is unchanged when the claim has no links flag', async () => {
  const fake = browserFake({ states: [{ status: 'loading', readyState: 'interactive' }] });
  await fake.run();
  assert.deepEqual(fake.injected.map(([name]) => name), ['pageAccess', 'copyPage']);
  assert.equal(fake.pagePost[1].linkCount, undefined);
  assert.match(fake.pagePost[1].html, /Sea kale/);
});

test('a links job copies at the budget reserve when the link count keeps growing', async () => {
  const fake = browserFake({
    url: FRONT, links: true, remainingMs: 8_000, abortBudget: true,
    states: [{ status: 'loading', readyState: 'interactive' }],
    // A new same-site link every probe so the quiet window never opens.
    html: (clock) => frontPage(2 + Math.floor(clock / 250)),
  });
  await fake.run();
  assert.equal(fake.pagePost[0], '/api/reader/page');
  assert.ok(fake.clock >= 8_000 - 3_000, 'copied at the reserve');
  assert.ok(fake.clock < 8_000, 'stayed inside the job deadline');
  assert.ok(fake.pagePost[1].linkCount > 2);
  assert.equal(fake.pagePost[1].linksGrew, true);
});

test('linksProbe counts same-site https anchors and reports a scroll step', () => {
  const { document } = parseHTML(frontPage(2) + '<a href="https://other.example/x">away</a>');
  document.readyState = 'interactive';
  const root = document.documentElement;
  Object.defineProperty(root, 'scrollHeight', { get: () => 4000 });
  Object.defineProperty(root, 'clientHeight', { get: () => 800 });
  let y = 0;
  Object.defineProperty(root, 'scrollTop', { get: () => y, set: v => { y = v; } });
  document.scrollingElement = root;
  const window = { innerHeight: 800, get scrollY() { return y; }, scrollBy(_x, dy) { y += dy; },
    scrollTo(_x, top) { y = top; } };
  const result = vm.runInNewContext(`(${linksProbe})(${JSON.stringify(['example.test'])})`,
    { document, location: { href: FRONT }, URL, window });
  assert.equal(result.links, 2);
  assert.equal(result.scrolled, true);
  assert.equal(result.atBottom, false);
  assert.equal(result.height, 4000);
  assert.ok(y > 0);
});

test('linksStep: short quiet when never scrolled; longer quiet after a scroll reaches the bottom', () => {
  let t = 0;
  const short = { now: () => t, copyBy: 60_000, linkCount: null, firstLinks: null, scrolledGrew: false,
    everScrolled: false, bottomHeight: null, quietSince: null };
  assert.equal(linksStep({ links: 2, scrolled: false, atBottom: true, height: 800 }, short), null);
  t = 1999;
  assert.equal(linksStep({ links: 2, scrolled: false, atBottom: true, height: 800 }, short), null);
  t = 2000;
  assert.deepEqual(linksStep({ links: 2, scrolled: false, atBottom: true, height: 800 }, short), {},
    'short page: copy after the old 2 s quiet');

  t = 0;
  const tall = { now: () => t, copyBy: 60_000, linkCount: null, firstLinks: null, scrolledGrew: false,
    everScrolled: false, bottomHeight: null, quietSince: null };
  assert.equal(linksStep({ links: 2, scrolled: true, atBottom: false, height: 4000 }, tall), null);
  assert.equal(tall.everScrolled, true);
  t = 3000;
  assert.equal(linksStep({ links: 2, scrolled: false, atBottom: true, height: 4000 }, tall), null);
  assert.equal(tall.quietSince, 3000, 'bottom quiet starts when the bottom is first reached');
  t = 6999;
  assert.equal(linksStep({ links: 2, scrolled: false, atBottom: true, height: 4000 }, tall), null,
    'under 4 s from reaching the bottom');
  t = 7000;
  assert.deepEqual(linksStep({ links: 2, scrolled: false, atBottom: true, height: 4000 }, tall), {});
});

test('linksStep: a height growth at the bottom restarts the quiet window', () => {
  let t = 0;
  const grew = { now: () => t, copyBy: 60_000, linkCount: null, firstLinks: null, scrolledGrew: false,
    everScrolled: true, bottomHeight: null, quietSince: null };
  assert.equal(linksStep({ links: 4, scrolled: false, atBottom: true, height: 4000 }, grew), null);
  t = 2000;
  assert.equal(linksStep({ links: 10, scrolled: false, atBottom: true, height: 5200 }, grew), null);
  assert.equal(grew.bottomHeight, 5200);
  assert.equal(grew.scrolledGrew, true);
  assert.equal(grew.quietSince, 2000);
  t = 5000;
  assert.equal(linksStep({ links: 10, scrolled: false, atBottom: true, height: 5200 }, grew), null,
    'only 3 s since the height growth');
  t = 6000;
  assert.deepEqual(linksStep({ links: 10, scrolled: false, atBottom: true, height: 5200 }, grew), {});
});

test('Reddit links capture exposes the last card, then scrolls past it to reach a separate loader', () => {
  const posts = Array.from({ length: 9 }, (_, index) => ({
    scrollIntoView: () => moves.push(index),
  }));
  const moves = [];
  const document = { readyState: 'complete', querySelectorAll: () => posts, querySelector: () => null };
  const window = { innerHeight: 750, scrollBy: (_x, y) => moves.push(y) };
  const probe = (previous, scrolls, retry = false) => vm.runInNewContext(
    `(${linksProbe})(['reddit.com'], 'listing', ${JSON.stringify(previous)}, ${scrolls}, ${retry})`, { document, window });
  let at = 1000;
  const hold = { reddit: 'listing', redditScrolls: 0, now: () => at, copyBy: 30000, linkCount: null, firstLinks: null, quietSince: null };
  const initial = probe(null, 0);
  assert.deepEqual(moves, [8]);
  assert.equal(linksStep(initial, hold), null);
  at += 1500;
  assert.equal(linksStep(probe(9, 1, true), hold), null);
  assert.deepEqual(moves, [8, 750]);
  at += 1500;
  assert.equal(linksStep(probe(9, 2), hold), null, 'wait for the loader after the generic quiet window');
  assert.deepEqual(moves, [8, 750], 'do not keep scrolling the same list');
  posts.push(...Array.from({ length: 16 }, () => ({})));
  at += 1000;
  const full = probe(9, 2);
  assert.equal(full.links, 25);
  assert.equal(linksStep(full, hold), null);
  at += 2000;
  assert.deepEqual(linksStep(full, hold), {});
  assert.equal(hold.scrolledGrew, true);
  assert.equal(hold.redditScrolls, 2);
  assert.deepEqual(moves, [8, 750]);
});

test('Reddit thread capture copies JSON when complete and waits for late HTML comments', () => {
  let at = 1000, count = 0;
  const document = { readyState: 'interactive', contentType: 'application/json',
    querySelectorAll: () => Array(count), querySelector: () => ({ getAttribute: () => '15' }) };
  const probe = () => vm.runInNewContext(`(${linksProbe})(['reddit.com'], 'thread')`, { document });
  const hold = { reddit: 'thread', now: () => at, copyBy: 20_000, linkCount: null, firstLinks: null, quietSince: null };
  assert.equal(linksStep(probe(), hold), null);
  document.readyState = 'complete';
  assert.deepEqual(linksStep(probe(), hold), {});
  document.contentType = 'text/html';
  assert.equal(linksStep(probe(), hold), null);
  at += 5000;
  assert.equal(linksStep(probe(), hold), null);
  count = 15;
  assert.equal(linksStep(probe(), hold), null);
  at += 2000;
  assert.deepEqual(linksStep(probe(), hold), {});
});

// ---- A declared paywall (extension 1.0.6, 2026-12-05) ------------------------------------------------------------
// 2026-12-05 05:49 UTC: a subscriber's Chrome profile sent teasers (624 and 670 characters) for two articles; the
// same articles sent by hand from that profile, after the text showed, came in full. 1.0.5 copied before the site's
// script filled the paywalled part. Invented pages: the article's free start, then the part its markup names.
const TEASER_HTML = readFileSync(new URL('./fixtures/reader/paywall-jsonld.html', import.meta.url), 'utf8');
const LOCKED = '<p>The board also plans a night crossing for the busiest weekends, with the same crew rota and fares.</p>'.repeat(6);
const withPart = (html, part = LOCKED) => html.replace('</article>', `<div class="paywall">${part}</div></article>`);
const FREE_START = ['The harbour board of the invented port town added four winter ferry runs on Thursday, after a season of crowded crossings.',
  'The new runs start next month and keep the same fares, the board said in a statement that also promised a second ticket window.',
  'Ferry traffic grew by about a fifth this year, the board said, as more commuters chose the boats over the coast road.',
  'The road opens again in March, and the board expects the winter runs to stay on the timetable until then at least.',
  'Passengers at the north pier said the second ticket window would help most on the first crossing of the morning.']
  .map(text => `<p>${text}</p>`).join('');
// The same declaration in the shapes sites use: one JSON-LD item, an array of items, an @graph (with "False" strings and
// a list of selectors), and microdata.
const ld = data => `<script type="application/ld+json">${JSON.stringify(data)}</script>`;
const PART = { '@type': 'WebPageElement', isAccessibleForFree: false, cssSelector: '.paywall' };
const DECLARED = {
  item: { head: ld({ '@context': 'https://schema.org', '@type': 'NewsArticle', isAccessibleForFree: false, hasPart: PART }) },
  array: { head: ld([{ '@type': 'NewsMediaOrganization', name: 'Example Wire' }, { '@type': 'NewsArticle', isAccessibleForFree: false, hasPart: PART }]) },
  graph: { head: ld({ '@context': 'https://schema.org', '@graph': [{ '@type': 'WebSite', name: 'Example Wire' },
    { '@type': ['NewsArticle'], isAccessibleForFree: 'False', hasPart: [{ '@type': 'WebPageElement', isAccessibleForFree: 'False', cssSelector: ['.locked', '.paywall'] }] }] }) },
  microdata: { head: '', article: '<meta itemprop="isAccessibleForFree" content="false"><div itemprop="hasPart" itemscope itemtype="https://schema.org/WebPageElement"><meta itemprop="isAccessibleForFree" content="false"><meta itemprop="cssSelector" content=".paywall"></div>' },
};
function declaredPage({ head = '', article = '' }, part = '') {
  const scope = article ? ' itemscope itemtype="https://schema.org/NewsArticle"' : '';
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Harbour Board Adds Winter Ferry Runs</title>${head}</head>` +
    `<body><main><article${scope}>${article}<h1>Harbour Board Adds Winter Ferry Runs</h1>${FREE_START}${part}</article></main></body></html>`;
}
// pageAccess as Chrome runs it: its source alone, in a context that has only the page's document. A reference to any
// name of its module (or of this test) would throw here.
// linkedom has no layout: stub the visibility APIs pageAccess uses so display:none matches Chrome.
function stubVisibility(document) {
  const hidden = element => {
    for (let node = element; node && node.nodeType === 1; node = node.parentElement) {
      const style = String(node.getAttribute?.('style') ?? '').toLowerCase().replace(/\s+/g, '');
      if (style.includes('display:none')) return true;
    }
    return false;
  };
  for (const el of [document.documentElement, ...document.querySelectorAll('*')]) {
    el.checkVisibility = function checkVisibility() { return !hidden(this); };
    el.getClientRects = function getClientRects() { return this.checkVisibility() ? [{ width: 1, height: 1 }] : []; };
  }
}

function inPage(html, readyState = 'complete') {
  const { document } = parseHTML(html);
  document.readyState = readyState;
  stubVisibility(document);
  return vm.runInNewContext(`(${pageAccess})(null, ${JSON.stringify(PAGE_DROP)})`, { document });
}

test('the bridge and the fetch tab read a declared paywall with the same function, in every markup shape', () => {
  assert.equal(PART_MIN_CHARS, TINY_ARTICLE, 'the part counts from the bridge\'s 500-character rule');
  for (const [shape, declared] of Object.entries(DECLARED)) {
    for (const [state, part, missing] of [['teaser', '', true], ['filled', `<div class="paywall">${LOCKED}</div>`, false]]) {
      const html = declaredPage(declared, part);
      const bridge = pageAccess(parseHTML(html).document);
      const { loading, placeholder, ...page } = inPage(html);
      assert.equal(loading, false, `${shape} ${state}`);
      assert.equal(placeholder, false, `${shape} ${state}: no loading placeholder in the fixture`);
      assert.deepEqual(page, bridge, `${shape} ${state}: the same reading in the page and in the bridge`);
      assert.equal(bridge.notFree, true, `${shape} ${state}`);
      assert.equal(partMissing(bridge), missing, `${shape} ${state}`);
      assert.equal(teaserOf(articleFromHtml(html, PAGE)), missing ? 'part missing' : null, `${shape} ${state}: teaserOf agrees`);
    }
  }
  // While the document is still being parsed the page says so (its <head> JSON-LD may be incomplete).
  assert.equal(inPage(TEASER_HTML, 'loading').loading, true);
  // No declaration: nothing to wait for.
  assert.deepEqual(pageAccess(parseHTML(ARTICLE_HTML).document), { notFree: false, free: false, wordCount: null, partChars: null });
  // A part whose only bulk is a script: in the page it is measured without what the copy drops, so the page's
  // count equals the count the bridge then makes on the copy (and the copy is still a teaser).
  const scripted = withPart(TEASER_HTML, `<p>Read on.</p><script>${'window.state = 1;'.repeat(60)}</script>`);
  const { document } = parseHTML(scripted);
  const copy = vm.runInNewContext(`(${copyPage})(${MAX_PAGE_HTML_BYTES}, ${JSON.stringify(PAGE_DROP)})`, { document, location: { href: PAGE }, Blob, URL });
  const inTab = inPage(scripted);
  assert.equal(inTab.partChars, 'Read on.'.length);
  assert.equal(pageAccess(parseHTML(copy.html).document).partChars, inTab.partChars);
  assert.equal(partMissing(inTab), true);
  assert.ok(pageAccess(document).partChars > PART_MIN_CHARS, 'the bridge alone, on the raw page, counts the script');
});

test('a declared paywalled part that fills 2 s after the first reading is copied as soon as it is there', async () => {
  const fake = browserFake({ html: clock => (clock >= 3200 ? withPart(TEASER_HTML) : TEASER_HTML) });
  await fake.run();
  const [path, sent] = fake.pagePost;
  assert.equal(path, '/api/reader/page');
  assert.match(sent.html, /night crossing/);
  assert.deepEqual([sent.paywall, sent.paywallWaitMs], ['appeared', 2000]);
  assert.deepEqual(fake.injected.at(-1), ['copyPage', 3200], 'copied at the first reading that found the part');
  assert.equal(fake.injected.filter(([name]) => name === 'copyPage').length, 1, 'no copy while the part was missing');
  assert.ok(PAYWALL_OUTCOMES.includes(sent.paywall));
});

test('a declared part that never fills: the teaser goes after 4 s of a complete tab, so another profile can try', async () => {
  const fake = browserFake({ html: TEASER_HTML });
  await fake.run();
  const sent = fake.pagePost[1];
  assert.doesNotMatch(sent.html, /night crossing/);
  assert.deepEqual([sent.paywall, sent.paywallWaitMs], ['quiet', 4000]);
  assert.deepEqual(fake.injected.at(-1), ['copyPage', 1200 + 4000]);
  // A part that keeps changing restarts the quiet period: 120 characters at 2.2 s, 240 at 3.2 s, then no change.
  const growing = browserFake({ html: clock => (clock < 2200 ? TEASER_HTML : withPart(TEASER_HTML, 'x'.repeat(clock < 3200 ? 120 : 240))) });
  await growing.run();
  assert.deepEqual([growing.pagePost[1].paywall, growing.pagePost[1].paywallWaitMs], ['quiet', 3200 + 4000 - 1200]);
});

test('a declared part that never fills while Chrome keeps loading: copied 3 s before the capture budget ends', async () => {
  const loading = browserFake({ html: TEASER_HTML, states: [{ status: 'loading', readyState: 'interactive' }] });
  await loading.run();
  const [path, sent] = loading.pagePost;
  assert.equal(path, '/api/reader/page');
  // The budget is 23 s; readings every 250 ms after the first at 1.2 s; the first at or after 20 s copies.
  assert.deepEqual([sent.paywall, sent.paywallWaitMs], ['budget', 20_200 - 1200]);
  assert.ok(loading.clock < 23_000);
  // The budget follows the job's remaining time: 5 s left -> copied at the first reading after 2 s.
  const late = browserFake({ html: TEASER_HTML, remainingMs: 5000 });
  await late.run();
  assert.deepEqual([late.pagePost[1].paywall, late.pagePost[1].paywallWaitMs], ['budget', 1000]);
});

test('no added wait: an article without a declared paywall, and a declared part that is already there', async () => {
  const plain = browserFake();
  await plain.run();
  const sent = plain.pagePost[1];
  assert.equal(Object.hasOwn(sent, 'paywall') || Object.hasOwn(sent, 'paywallWaitMs'), false, 'nothing extra for the bridge');
  assert.equal(Object.hasOwn(sent, 'placeholder') || Object.hasOwn(sent, 'placeholderWaitMs'), false, 'no placeholder fields');
  assert.deepEqual(plain.injected, [['pageAccess', 1200], ['copyPage', 1200]]);
  const present = browserFake({ html: withPart(TEASER_HTML) });
  await present.run();
  assert.deepEqual([present.pagePost[1].paywall, present.pagePost[1].paywallWaitMs], ['present', 0]);
  assert.deepEqual(present.injected.at(-1), ['copyPage', 1200]);
});

// ---- A loading placeholder in the article region (extension 1.0.8, 2026-12-05) ------------------------------------
// Push wake can copy within about 2 s of navigation, before a late credit line's script replaces "Loading...".
// Invented credit text only. The toolbar / bookmark path (copyPage alone) does not wait.
const CREDIT = '— With assistance from Alex Example.';
const withCredit = (line, wrap = text => `<p><em class="credit">${text}</em></p>`) =>
  ARTICLE_HTML.replace('</article>', `${wrap(line)}</article>`);
const PLACEHOLDER_HTML = withCredit('Loading...');
const CREDIT_HTML = withCredit(CREDIT);

test('isLoadingPlaceholder: only a whole loading line, including light Markdown wrappers', () => {
  for (const text of ['Loading...', 'loading', 'LOADING…', '  Loading...  ', '*Loading...*', '_Loading..._']) {
    assert.equal(isLoadingPlaceholder(text), true, text);
  }
  for (const text of ['Still loading the page', 'loading more', 'Loading the ferry', 'About loading docks', '']) {
    assert.equal(isLoadingPlaceholder(text), false, text);
  }
});

test('a credit line that is Loading... for 1.5 s after the first reading is held until it fills', async () => {
  const fake = browserFake({ html: clock => (clock >= 2700 ? CREDIT_HTML : PLACEHOLDER_HTML) });
  await fake.run();
  const [, sent] = fake.pagePost;
  assert.match(sent.html, /With assistance from Alex Example/);
  assert.doesNotMatch(sent.html, />Loading\.\.\.</);
  assert.deepEqual([sent.placeholder, sent.placeholderWaitMs], ['filled', 1500]);
  assert.ok(PLACEHOLDER_OUTCOMES.includes(sent.placeholder));
  assert.equal(Object.hasOwn(sent, 'paywall'), false);
  assert.deepEqual(fake.injected.at(-1), ['copyPage', 2700]);
  assert.equal(fake.injected.filter(([name]) => name === 'copyPage').length, 1);
  assert.equal(inPage(PLACEHOLDER_HTML).placeholder, true);
  assert.equal(inPage(CREDIT_HTML).placeholder, false);
});

test('a loading placeholder that never fills: copied after 2.5 s of a complete tab; markdown drops it', async () => {
  const fake = browserFake({ html: PLACEHOLDER_HTML });
  await fake.run();
  const sent = fake.pagePost[1];
  assert.deepEqual([sent.placeholder, sent.placeholderWaitMs], ['quiet', 2500]);
  assert.deepEqual(fake.injected.at(-1), ['copyPage', 1200 + 2500]);
  assert.match(sent.html, /Loading\.\.\./);
  const md = articleFromHtml(sent.html, PAGE).markdown;
  assert.doesNotMatch(md, /^Loading\.\.\.$/m);
  assert.doesNotMatch(md, /^\*Loading\.\.\.\*$/m);
  // A paragraph that only mentions loading is kept.
  const kept = articleFromHtml(withCredit('Still loading the page.'), PAGE).markdown;
  assert.match(kept, /Still loading the page/);
});

test('a loading placeholder that never fills while the tab stays loading: copied at the 5 s cap', async () => {
  const loading = browserFake({ html: PLACEHOLDER_HTML, states: [{ status: 'loading', readyState: 'interactive' }] });
  await loading.run();
  assert.deepEqual([loading.pagePost[1].placeholder, loading.pagePost[1].placeholderWaitMs], ['cap', 5000]);
  assert.deepEqual(loading.injected.at(-1), ['copyPage', 1200 + 5000]);
  assert.ok(loading.clock < 10_000, 'must not wait for the capture budget');
  // A short remaining job can still hit budget before the cap.
  const late = browserFake({ html: PLACEHOLDER_HTML, remainingMs: 5000,
    states: [{ status: 'loading', readyState: 'interactive' }] });
  await late.run();
  assert.deepEqual([late.pagePost[1].placeholder, late.pagePost[1].placeholderWaitMs], ['budget', 1000]);
});

test('a hidden Loading... element does not hold the copy', async () => {
  const hidden = withCredit('Loading...', text => `<p style="display:none" class="credit">${text}</p>`);
  assert.equal(inPage(hidden).placeholder, false, 'display:none is not a visible placeholder');
  const fake = browserFake({ html: hidden });
  await fake.run();
  const sent = fake.pagePost[1];
  assert.equal(Object.hasOwn(sent, 'placeholder') || Object.hasOwn(sent, 'placeholderWaitMs'), false);
  assert.deepEqual(fake.injected, [['pageAccess', 1200], ['copyPage', 1200]]);
});

test('toolbar copyPage path does not wait on a loading placeholder', () => {
  const { document } = parseHTML(PLACEHOLDER_HTML);
  document.readyState = 'complete';
  const copy = vm.runInNewContext(`(${copyPage})(${MAX_PAGE_HTML_BYTES}, ${JSON.stringify(PAGE_DROP)})`,
    { document, location: { href: PAGE }, Blob, URL });
  assert.match(copy.html, /Loading\.\.\./);
  assert.equal(Object.hasOwn(copy, 'placeholder'), false);
});

test('end to end: a pushed subscriber job waits for its paywalled part and saves in full on its first attempt', async t => {
  const { copy, share, reader, items } = await browserProfiles(t);
  const subscriber = copy({ html: clock => (clock >= 2700 ? withPart(TEASER_HTML) : TEASER_HTML) });
  let socket;
  let running;
  class Socket {
    constructor() { socket = this; }
    send() {}
    close() {}
  }
  subscriber.chrome.alarms.create = async () => {};
  wireBrowserPoller(subscriber.chrome, { poll: wake => (running = subscriber.run(wake)) },
    { WebSocket: Socket, setTimeout: () => 0, clearTimeout: () => {} });
  await new Promise(resolve => setImmediate(resolve));
  socket.onopen();
  await running;
  await share();
  socket.onmessage({ data: JOB_AVAILABLE });
  await running;
  await reader.idle();
  const [saved] = await items();
  assert.deepEqual([saved.status, saved.engine, saved.partial ?? false], ['ready', 'browser', false]);
  assert.deepEqual(subscriber.calls.filter(([, data]) => data.action === 'claim').map(([, data]) => data.wake), ['push']);
  const [, sent] = subscriber.pagePost;
  assert.deepEqual([sent.paywall, sent.paywallWaitMs], ['appeared', 1500]);
  assert.match(sent.html, /night crossing/);
});

test('Chrome rules use small reusable IDs and recover a terminated worker’s tab', async () => {
  const priorTabId = 2 ** 31 - 3;
  const tabIds = [2 ** 30 + 1, 2 ** 31 - 1];
  const priorRules = [1, 2].map(id => ({ id, condition: { tabIds: [priorTabId] } }));
  const fake = browserFake({ priorRules, tabIds });
  await fake.run();
  await fake.run();
  assert.deepEqual(fake.tabs.filter(([action]) => action === 'close'),
    [['close', priorTabId], ...tabIds.map(id => ['close', id])]);
  assert.deepEqual(fake.ruleUpdates.map(({ addRules, removeRuleIds }) =>
    [addRules.map(rule => [rule.id, ...rule.condition.tabIds]), removeRuleIds]),
  [[[], [1, 2]], [[[1, tabIds[0]], [2, tabIds[0]], [3, tabIds[0]]], []], [[], [1, 2, 3]],
    [[[1, tabIds[1]], [2, tabIds[1]], [3, tabIds[1]]], []], [[], [1, 2, 3]]]);
  for (const { addRules } of fake.ruleUpdates.filter(update => update.addRules.length)) {
    assert.deepEqual(addRules[2], { id: 3, priority: 1, action: { type: 'block' },
      condition: { tabIds: addRules[0].condition.tabIds, resourceTypes: ['image', 'media', 'font'] } });
  }
  assert.equal(fake.rules.size, 0);
  assert.equal(fake.calls.filter(([path]) => path === '/api/reader/page').length, 2);
});

test('poller reports fixed capture codes and optional HTTP status, closing each opened tab', async () => {
  for (const [opts, reason, status] of [
    [{ scriptError: `Script raised on ${PAGE}` }, 'script-failed'],
    [{ scriptError: `Cannot access contents of url "${PAGE}"` }, 'no-host-access'],
    [{ revoke: true }, 'no-host-access'],
    [{ revoke: true, tabUrl: '' }, 'no-host-access'],
    [{ challenge: true }, 'login-or-challenge'],
    [{ tabUrl: 'https://other.example.org/article' }, 'navigation-blocked'],
    [{ navigationError: `net::ERR_BLOCKED_BY_CLIENT ${PAGE}` }, 'navigation-blocked'],
    [{ navigationError: 'tab closed' }, 'navigation-failed:start-navigation'],
    [{ tabUrl: 'chrome-error://chromewebdata/' }, 'navigation-failed:error-page'],
    [{ scriptError: 'Frame with ID 0 is showing error page' }, 'navigation-failed:error-page'],
    [{ ruleError: 'Chrome did not install the session rules' }, 'rule-failed'],
    [{ stuck: true }, 'load-timeout:status-loading'],
    [{ stuck: true, states: [{ status: 'complete', readyState: 'complete' }], html: '<html><body></body></html>' }, 'load-timeout:status-complete'],
    [{ html: `<html><body>${'x'.repeat(5 * 1024 * 1024)}</body></html>` }, 'page-too-large'],
    [{ postStatus: 413 }, 'page-too-large'],
    [{ postStatus: 503 }, 'post-failed', 503],
    [{ postStatus: 0 }, 'post-failed'],
  ]) {
    const fake = browserFake(opts);
    await fake.run();
    assert.deepEqual(fake.tabs.at(-1), ['close', 27]);
    const details = status === undefined ? { reason } : { reason, status };
    assert.deepEqual(fake.calls.at(-2), [BROWSER_ROUTE, { action: 'fail', jobId: 'job', claim: 'claim', diagnostics: true, ...details }]);
    const { at, ...stored } = fake.kept.get(BROWSER_FAILURE_STORE);
    assert.ok(Number.isSafeInteger(at) && at <= Date.now());
    assert.deepEqual(stored, details);
    assert.equal(fake.rules.size, 0);
  }
});

test('poller retries a diagnostic report with the original reason when an older bridge refuses it', async () => {
  const fake = browserFake({ scriptError: 'execution failed', legacy: true });
  await fake.run();
  assert.deepEqual(fake.calls.slice(-3, -1).map(([, data]) => data.reason), ['script-failed', 'capture failed']);
  assert.equal(fake.kept.get(BROWSER_FAILURE_STORE).reason, 'script-failed');
});

test('poller refuses changed claim URLs that are unlisted or non-HTTPS before opening a tab', async () => {
  for (const opts of [{ url: 'https://example.test.other.test/' }, { url: 'http://example.test/' }]) {
    const fake = browserFake(opts);
    await fake.run();
    assert.deepEqual(fake.tabs, []);
    assert.equal(fake.calls.at(-2)[1].reason, 'navigation-blocked');
  }
});

test('only the granted Chrome profile claims a job on a shared bridge', async t => {
  const { copy, share, reader, items } = await browserProfiles(t);
  const allowed = copy();
  const ungranted = copy({ grant: false });
  await allowed.run();
  await share();
  await ungranted.run();
  assert.deepEqual(ungranted.calls.map(([, data]) => data.action), ['poll-profile', 'grants']);
  assert.deepEqual(ungranted.calls.find(([, data]) => data.action === 'grants')[1].sites, []);
  assert.deepEqual(ungranted.tabs, []);
  await allowed.run();
  await reader.idle();
  assert.deepEqual(allowed.calls.find(([, data]) => data.action === 'grants')[1].sites, ['example.test']);
  assert.equal(allowed.calls.filter(([, data]) => data.action === 'claim').length, 1);
  assert.equal((await items())[0].engine, 'browser');
});

test('a teaser releases the job and a full capture from another Chrome profile wins', async t => {
  const { copy, share, reader, items } = await browserProfiles(t);
  const teaser = copy({ html: await readFile(new URL('./fixtures/reader/paywall-jsonld.html', import.meta.url), 'utf8') });
  const full = copy();
  await teaser.run();
  await share();
  await teaser.run();
  assert.equal(teaser.calls.at(-2)[0], '/api/reader/page');
  assert.equal((await items())[0].status, 'converting');
  await teaser.run();
  assert.equal(teaser.calls.filter(([, data]) => data.action === 'claim').length, 1);
  assert.equal(new Set(teaser.calls.map(([, data]) => data.profileId).filter(Boolean)).size, 1);
  await full.run();
  await reader.idle();
  assert.notEqual(full.calls[0][1].profileId, teaser.calls[0][1].profileId);
  const [saved] = await items();
  assert.equal(saved.status, 'ready');
  assert.equal(saved.engine, 'browser');
  assert.match(saved.title, /Tidal Gardens/);
});

async function browserProfiles(t) {
  const fetched = [];
  const h = await serve(t, { readerOptions: { dir: tempDir(t), engines: noEngines,
    checkPublic: async () => {}, fetch: async url => { fetched.push(url); throw new Error('unexpected fallback'); },
  } });
  t.after(() => assert.deepEqual(fetched, []));
  await h.post('/api/reader/settings', { browserSites: ['example.test'] });
  const { setup: code } = (await h.get(`/api/reader/bookmarklet?origin=${ORIGIN}`)).data;
  const key = new URLSearchParams(new URL(code).hash.slice(1)).get('key');
  const send = (path, body) => h.call(path, { method: 'POST', body, token: key });
  const request = async (path, body) => {
    const { status, data } = await send(path, body);
    return answer(status, data)();
  };
  return { reader: h.reader, copy: opts => browserFake({ setup: { origin: ORIGIN, key }, request, ...opts }),
    share: () => send('/api/reader/link', { url: PAGE }), items: async () => (await h.get('/api/reader/list')).data.items };
}

test('socket notices wake in the same turn, with keepalive, reconnect and a polling alarm fallback', async () => {
  const { chrome, listeners, log } = fakeChrome();
  const created = [];
  const sockets = [];
  const timers = new Map();
  const calls = [];
  class Socket {
    sent = [];
    constructor(url) { this.url = url; sockets.push(this); }
    send(message) { this.sent.push(message); }
    close() { this.closed = true; }
  }
  chrome.alarms.create = async (...args) => { created.push(args); };
  wireBrowserPoller(chrome, { poll: async wake => { calls.push(wake); } }, {
    WebSocket: Socket,
    setTimeout(fn, delay) { timers.set(fn, delay); return fn; },
    clearTimeout(fn) { timers.delete(fn); },
  });
  const turns = () => new Promise(resolve => setImmediate(resolve));
  const fire = delay => {
    const [fn] = [...timers].find(([, ms]) => ms === delay);
    timers.delete(fn);
    fn();
  };
  await turns();
  assert.deepEqual(created, [[BROWSER_ALARM, { periodInMinutes: 0.5 }]]);
  assert.equal(sockets[0].url, `wss://${new URL(ORIGIN).host}${BROWSER_WAKE_ROUTE}`);
  sockets[0].onopen();
  sockets[0].onmessage({ data: 'unrecognized' });
  sockets[0].onmessage({ data: JOB_AVAILABLE });
  assert.deepEqual(calls, [undefined, 'push']);
  fire(20_000);
  assert.deepEqual(sockets[0].sent, [KEY, KEEPALIVE]);
  sockets[0].onclose();
  fire(1000);
  await turns();
  assert.equal(sockets.length, 2);
  sockets[1].onerror();
  listeners.alarm({ name: 'other' });
  listeners.alarm({ name: BROWSER_ALARM });
  assert.deepEqual(calls, [undefined, 'push', 'alarm']);
  await turns();
  assert.equal(sockets.length, 3, 'the alarm reopens a dropped socket during backoff');
  log.grants.clear();
  listeners.permissionRemoved();
  await turns();
  assert.equal(sockets[2].closed, true, 'revoking the bridge grant closes the socket');
});

// ---- A fake chrome: storage, permissions, action, menus, commands; executeScript runs the function's source
// in a linkedom page (as Chrome serialises `func`) and returns a JSON copy of the result. ----
function fakeChrome({ lang = 'en-US', setup = { origin: ORIGIN, key: KEY }, granted = true, pages = {} } = {}) {
  const listeners = {};
  const on = name => ({ addListener: fn => { listeners[name] = fn; } });
  const kept = new Map(setup ? [[STORE, setup]] : []);
  const log = { badges: [], titles: [], menus: [], options: 0, requested: [], removed: [], grants: new Set(granted && setup ? [`https://${PRIVATE_HOST}/*`] : []) };
  const tabs = new Map();
  const tab = (id, url, html = ARTICLE_HTML) => {
    const { document } = parseHTML(html);
    const context = vm.createContext({ window: {}, document, location: { href: url }, Blob, JSON, String, setTimeout: () => 0 });
    tabs.set(id, { url, document, context });
    return { id, url };
  };
  for (const [id, page] of Object.entries(pages)) tab(Number(id), page.url, page.html);
  const chrome = {
    runtime: { id: 'fake', onInstalled: on('installed'), onStartup: on('startup'), openOptionsPage: async () => { log.options++; } },
    alarms: { get: async () => undefined, onAlarm: on('alarm') },
    i18n: { getUILanguage: () => lang },
    storage: { onChanged: on('storageChanged'), local: {
      get: async key => (kept.has(key) ? { [key]: structuredClone(kept.get(key)) } : {}),
      set: async values => { for (const [key, value] of Object.entries(values)) kept.set(key, structuredClone(value)); },
      remove: async key => { kept.delete(key); },
    } },
    permissions: {
      onAdded: on('permissionAdded'), onRemoved: on('permissionRemoved'),
      getAll: async () => ({ origins: [...log.grants], permissions: [...manifest.permissions] }),
      contains: async ({ origins }) => origins.every(origin => log.grants.has(origin)),
      request: ({ origins }) => { log.requested.push(origins); if (granted) origins.forEach(origin => log.grants.add(origin)); return Promise.resolve(granted); },
      remove: async request => {
        assert.deepEqual(Object.keys(request), ['origins'], 'API permissions must never be part of a removal');
        log.removed.push(request.origins);
        request.origins.forEach(origin => log.grants.delete(origin));
        return true;
      },
    },
    action: { onClicked: on('clicked'), setBadgeText: async value => { log.badges.push(value.text); }, setBadgeBackgroundColor: async () => {},
      setTitle: async value => { log.titles.push(value.title); } },
    contextMenus: { onClicked: on('menu'), removeAll: async () => { log.menus.length = 0; }, create: item => { log.menus.push(item); } },
    commands: { onCommand: on('command') },
    scripting: { executeScript: async ({ target, func, args }) => {
      const page = tabs.get(target.tabId);
      if (!page || !/^https?:/.test(page.url)) throw new Error('Cannot access contents of the page');
      const value = vm.runInContext(`(${func.toString()})(...${JSON.stringify(args)})`, page.context);
      return [{ result: value === undefined ? null : JSON.parse(JSON.stringify(value)) }];
    } },
  };
  const note = id => tabs.get(id)?.document.getElementById('hud-desk-note')?.textContent ?? null;
  return { chrome, listeners, log, kept, tab, note };
}
const answer = (status, body) => async () => ({ ok: status >= 200 && status < 300, status, json: async () => body });
function sender(fake, reply, extra = {}) {
  const calls = [], timers = [];
  const fetch = async (url, options) => { calls.push({ url, options, body: JSON.parse(options.body) }); return reply(url, options); };
  return { calls, timers, send: createSender(fake.chrome, { fetch, setTimeout: (fn, ms) => { timers.push({ fn, ms }); }, ...extra }) };
}

test('send the page: the cleaned DOM to /api/reader/page with the key; the note and the badge say it was sent', async () => {
  const html = ARTICLE_HTML.replace('</head>', '<script>window.secretState = 1</script><script type="application/ld+json">{"@type":"NewsArticle"}</script></head>');
  const fake = fakeChrome({ pages: { 7: { url: PAGE, html } } });
  const s = sender(fake, answer(200, { ok: true, id: '0123456789abcdef', title: 'Tidal Gardens of the North Coast' }));
  assert.equal(await s.send.sendPage({ id: 7, url: PAGE }), 'sent');
  assert.equal(s.calls.length, 1);
  const [{ url, options, body }] = s.calls;
  assert.equal(url, `${ORIGIN}/api/reader/page`);
  assert.deepEqual([options.method, options.credentials, options.referrerPolicy], ['POST', 'omit', 'no-referrer']);
  assert.equal(options.headers.authorization, `Bearer ${KEY}`);
  assert.equal(body.url, PAGE);
  assert.match(body.html, /Sea kale/);
  assert.equal(body.html.includes('secretState'), false, 'page scripts are not sent');
  assert.match(body.html, /application\/ld\+json/);
  assert.equal(fake.note(7), `${en.done}\nTidal Gardens of the North Coast`);
  assert.deepEqual(fake.log.badges, ['…', 'OK']);
  assert.equal(fake.log.titles.at(-1), `${en.done}\nTidal Gardens of the North Coast`, 'the tooltip carries the message');
  // The badge goes after a while.
  assert.equal(s.timers.length, 1);
  s.timers[0].fn();
  assert.equal(fake.log.badges.at(-1), '');
  assert.equal(fake.log.titles.at(-1), en.menuPage);
});

test('send the page: not set up, access taken back, not https, a chrome:// page, over 5 MB, a replaced key, no answer, a refusal, a double click', async () => {
  const none = fakeChrome({ setup: null, pages: { 1: { url: PAGE } } });
  const a = sender(none, answer(200, { ok: true }));
  assert.equal(await a.send.sendPage({ id: 1 }), 'not-set-up');
  assert.equal(none.log.options, 1, 'the options page opens');
  assert.equal(none.note(1), en.notSetUp);
  assert.equal(a.calls.length, 0);
  const revoked = fakeChrome({ granted: false, pages: { 1: { url: PAGE } } });
  assert.equal(await sender(revoked, answer(200, { ok: true })).send.sendPage({ id: 1 }), 'not-set-up');

  const fake = fakeChrome({ pages: { 1: { url: 'http://www.example.test/a' }, 2: { url: 'chrome://settings/' },
    3: { url: PAGE, html: `<html><body><p>${'b'.repeat(5 * 1024 * 1024 + 10)}</p></body></html>` }, 4: { url: PAGE }, 5: { url: PAGE }, 6: { url: PAGE }, 8: { url: PAGE } } });
  const quiet = sender(fake, answer(200, { ok: true }));
  assert.equal(await quiet.send.sendPage({ id: 1 }), 'https');
  assert.equal(fake.note(1), en.https);
  assert.equal(await quiet.send.sendPage({ id: 2 }), 'https', 'Chrome lets no extension read a chrome:// page');
  assert.equal(await quiet.send.sendPage({ id: 3 }), 'big');
  assert.equal(fake.note(3), en.big);
  assert.equal(quiet.calls.length, 0, 'nothing sent');
  assert.equal(await sender(fake, answer(401, { ok: false, error: 'unauthorized' })).send.sendPage({ id: 4 }), 'key');
  assert.equal(fake.note(4), en.extKey);
  assert.equal(await sender(fake, () => { throw new TypeError('Failed to fetch'); }).send.sendPage({ id: 5 }), 'offline');
  assert.equal(fake.note(5), en.offline);
  assert.equal(await sender(fake, answer(422, { ok: false, error: 'no article text on the page' })).send.sendPage({ id: 6 }), 'failed');
  assert.equal(fake.note(6), `${en.failed} no article text on the page`);
  assert.equal(fake.log.badges.at(-1), '!');
  // One send at a time per tab.
  let release;
  const slow = sender(fake, () => new Promise(resolve => { release = resolve; }));
  const first = slow.send.sendPage({ id: 8 });
  assert.equal(await slow.send.sendPage({ id: 8 }), 'busy');
  await new Promise(resolve => setImmediate(resolve));
  release({ ok: true, status: 200, json: async () => ({ ok: true }) });
  assert.equal(await first, 'sent');
  assert.equal(slow.calls.length, 1);
  assert.equal(await slow.send.sendPage(undefined), 'no-tab');
});

test('send a link: { url, wait } to /api/reader/link; already there; not a web link; a refused address', async () => {
  const fake = fakeChrome({ pages: { 3: { url: 'https://www.example.test/list' } } });
  // A bridge from before 2026-12-04 answers without a status: 'Link sent, your PC is fetching it'.
  const s = sender(fake, answer(200, { ok: true, id: '0123456789abcdef', title: 'news.example.test' }));
  assert.equal(await s.send.sendLink(PAGE, { id: 3 }), 'sent');
  assert.deepEqual([s.calls[0].url, s.calls[0].body], [`${ORIGIN}/api/reader/link`, { url: PAGE, wait: true }]);
  assert.equal(fake.note(3), `${en.linkSent}\nnews.example.test`);
  assert.equal(await sender(fake, answer(200, { ok: true, id: '0123456789abcdef', title: 'T', existing: true })).send.sendLink(PAGE, { id: 3 }), 'already');
  assert.equal(fake.note(3), `${en.already}\nT`);
  // http goes as https (the bridge fetches https only).
  const http = sender(fake, answer(200, { ok: true, id: '0123456789abcdef', title: 'T', status: 'ready' }));
  assert.equal(await http.send.sendLink('http://news.example.test/plain', { id: 3 }), 'sent');
  assert.deepEqual(http.calls[0].body, { url: 'https://news.example.test/plain', wait: true });
  const none = sender(fake, answer(200, { ok: true }));
  assert.equal(await none.send.sendLink('mailto:someone@example.org', { id: 3 }), 'refused');
  assert.equal(await none.send.sendLink('javascript:alert(1)', { id: 3 }), 'refused');
  assert.equal(none.calls.length, 0);
  assert.equal(await sender(fake, answer(400, { ok: false, error: 'address refused: public https sites only' })).send.sendLink('https://intranet.example.test/', { id: 3 }), 'refused');
  assert.equal(fake.note(3), en.refused);
  assert.equal(await sender(fake, answer(500, { ok: false, error: 'internal' })).send.sendLink(PAGE, { id: 3 }), 'failed');
  assert.equal(fake.note(3), `${en.linkFailed} internal`);
});

test('send a link: the waited answer says ready, only the start (paywall), nothing, or still fetching', async () => {
  const fake = fakeChrome({ pages: { 3: { url: 'https://www.example.test/list' } } });
  const reply = body => sender(fake, answer(200, { ok: true, id: '0123456789abcdef', title: 'The harbour reopens', ...body }));
  const cases = [
    [{ status: 'ready' }, 'sent', `${en.added}\nThe harbour reopens`, 'OK'],
    [{ status: 'ready', existing: true }, 'already', `${en.already}\nThe harbour reopens`, 'OK'],
    [{ status: 'partial', reason: 'paywalled, no archive copy' }, 'partial', `${en.partial}\nThe harbour reopens\n${en.sendPageExt}`, '!'],
    [{ status: 'failed', reason: 'site refused the fetch, no archive copy' }, 'fetch-failed',
      `${en.fetchFailed} site refused the fetch, no archive copy\nThe harbour reopens\n${en.sendPageExt}`, '!'],
    [{ status: 'pending' }, 'pending', `${en.linkSent}\nThe harbour reopens`, 'OK'],
  ];
  for (const [body, state, note, badge] of cases) {
    assert.equal(await reply(body).send.sendLink(PAGE, { id: 3 }), state, JSON.stringify(body));
    assert.equal(fake.note(3), note, JSON.stringify(body));
    assert.equal(fake.log.badges.at(-1), badge, JSON.stringify(body));
  }
  // In Chrome's language.
  const ja = fakeChrome({ lang: 'ja', pages: { 3: { url: 'https://www.example.test/list' } } });
  await sender(ja, answer(200, { ok: true, id: '0123456789abcdef', title: 'T', status: 'partial', reason: 'paywalled, no archive copy' })).send.sendLink(PAGE, { id: 3 });
  assert.equal(ja.note(3), `${textFor('ja').partial}\nT\n${textFor('ja').sendPageExt}`);
});

test('wire: the button, both menus and the shortcut reach the sender; the menus are made in Chrome\'s language', async () => {
  const fake = fakeChrome({ lang: 'ja' });
  const seen = [];
  const stub = { sendPage: async tab => { seen.push(['page', tab.id]); }, sendLink: async (url, tab) => { seen.push(['link', url, tab.id]); },
    menus: () => createSender(fake.chrome).menus() };
  wire(fake.chrome, stub);
  fake.listeners.clicked({ id: 1 });
  fake.listeners.menu({ menuItemId: PAGE_MENU }, { id: 2 });
  fake.listeners.menu({ menuItemId: LINK_MENU, linkUrl: PAGE }, { id: 3 });
  fake.listeners.menu({ menuItemId: 'other' }, { id: 4 });
  fake.listeners.command(COMMAND, { id: 5 });
  fake.listeners.command('other', { id: 6 });
  assert.deepEqual(seen, [['page', 1], ['page', 2], ['link', PAGE, 3], ['page', 5]]);
  fake.listeners.installed({ reason: 'install' });
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(fake.log.menus, [{ id: PAGE_MENU, title: textFor('ja').menuPage, contexts: ['page'] }, { id: LINK_MENU, title: textFor('ja').menuLink, contexts: ['link'] }]);
  // Again on an update: made once, not twice.
  fake.listeners.installed({ reason: 'update' });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(fake.log.menus.length, 2);
});

test('the options page: paste, Chrome\'s grant asked in the click, kept in local storage, the bridge checked; Remove', async () => {
  const html = readFileSync(new URL('options.html', EXT), 'utf8');
  async function open({ granted = true, reply = answer(400, { ok: false, error: 'url' }), lang } = {}) {
    const { document } = parseHTML(html);
    const fake = fakeChrome({ setup: null, granted, lang });
    const calls = [];
    const page = await runOptions({ document, chrome: fake.chrome, fetch: async (url, options) => { calls.push({ url, options }); return reply(); } });
    const el = id => document.getElementById(id);
    const submit = async value => {
      el('code').value = value;
      el('form').dispatchEvent(new document.defaultView.Event('submit', { cancelable: true }));
      const askedInClick = fake.log.requested.length;
      await page.saved();
      return askedInClick;
    };
    return { fake, calls, el, submit, document, page };
  }
  const o = await open();
  assert.equal(o.el('current').textContent, en.none);
  assert.equal(o.el('remove').hidden, true);
  assert.equal(o.el('code').getAttribute('type'), 'text');
  await o.submit('not a code');
  assert.equal(o.el('status').textContent, en.badCode);
  assert.equal(o.fake.log.requested.length, 0);
  assert.equal(await o.submit(`${ORIGIN}/share/#key=${KEY}`), 1, 'the grant is asked in the click, before any await');
  assert.deepEqual(o.fake.log.requested, [[`https://${PRIVATE_HOST}/*`]]);
  assert.deepEqual(o.fake.kept.get(STORE), { origin: ORIGIN, key: KEY });
  assert.equal(o.el('code').value, '', 'the key leaves the field');
  assert.equal(o.el('current').textContent, `Set up for ${ORIGIN}.`);
  assert.equal(o.el('current').textContent.includes(KEY), false, 'the key is never shown');
  assert.equal(o.el('status').textContent, en.optWorks);
  // The key check (2026-12-04): { check: true } adds nothing; an older bridge's 400 'url' also means the key works.
  assert.deepEqual([o.calls[0].url, o.calls[0].options.body, o.calls[0].options.headers.authorization], [`${ORIGIN}/api/reader/link`, '{"check":true}', `Bearer ${KEY}`]);
  const current = await open({ reply: answer(200, { ok: true, check: true }) });
  await current.submit(`${ORIGIN}/share/#key=${KEY}`);
  assert.equal(current.el('status').textContent, en.optWorks);
  // Remove: the setup and Chrome's grant go.
  o.el('remove').dispatchEvent(new o.document.defaultView.Event('click'));
  await o.page.saved();
  assert.equal(o.fake.kept.has(STORE), false);
  assert.deepEqual(o.fake.log.removed, [[`https://${PRIVATE_HOST}/*`]]);
  assert.equal(o.el('status').textContent, en.removed);
  assert.equal(o.el('current').textContent, en.none);
  // Refused grant: nothing kept.
  const denied = await open({ granted: false });
  await denied.submit(`${ORIGIN}/share/#key=${KEY}`);
  assert.equal(denied.el('status').textContent, en.optDenied);
  assert.equal(denied.fake.kept.has(STORE), false);
  // The check's other answers; the page in Chrome's language.
  for (const [reply, expected] of [[answer(401, { ok: false, error: 'unauthorized' }), en.optRefused], [answer(403, { ok: false, error: 'private-route' }), en.optGate],
    [() => { throw new TypeError('Failed to fetch'); }, en.optNoAnswer], [answer(500, { ok: false, error: 'internal' }), `${en.linkFailed} HTTP 500`]]) {
    const other = await open({ reply });
    await other.submit(`${ORIGIN}/share/#key=${KEY}`);
    assert.equal(other.el('status').textContent, expected);
  }
  const de = await open({ lang: 'de' });
  assert.equal(de.el('current').textContent, textFor('de').none);
  assert.equal(de.document.querySelector('[data-t="optUse"]').textContent, textFor('de').optUse);
});

test('options Save, site refresh and Remove the key reconcile only host grants', async () => {
  const { document } = parseHTML(readFileSync(new URL('options.html', EXT), 'utf8'));
  const fake = fakeChrome({ setup: null });
  const bridge = `https://${PRIVATE_HOST}/*`;
  const site = 'https://*.example.org/*';
  const stale = ['https://garbled-one/*', 'https://garbled-two/*'];
  for (const pattern of [site, ...stale]) fake.log.grants.add(pattern);
  const page = await runOptions({ document, chrome: fake.chrome, fetch: async (url) =>
    url.endsWith(BROWSER_ROUTE) ? answer(200, { ok: true, sites: ['example.org'] })()
      : answer(200, { ok: true, check: true })() });
  const el = id => document.getElementById(id);
  el('code').value = `${ORIGIN}/share/#key=${KEY}`;
  el('form').dispatchEvent(new document.defaultView.Event('submit', { cancelable: true }));
  await page.saved();
  assert.deepEqual(fake.log.removed, [stale]);
  assert.deepEqual([...fake.log.grants], [site, bridge]);
  assert.equal(el('access-status').textContent, 'Removed access to 2 old addresses.');
  for (const lang of LANGS) {
    assert.ok(textFor(lang).accessRemovedOne);
    assert.match(textFor(lang).accessRemoved, /\{0\}/);
  }

  const obsoleteSite = 'https://*.example.net/*';
  fake.log.grants.add(obsoleteSite);
  el('browser-refresh').dispatchEvent(new document.defaultView.Event('click'));
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(fake.log.removed.at(-1), [obsoleteSite]);
  assert.equal(el('access-status').textContent, en.accessRemovedOne);
  el('remove').dispatchEvent(new document.defaultView.Event('click'));
  await page.saved();
  assert.equal(fake.kept.has(STORE), false);
  assert.deepEqual(fake.log.removed.at(-1), [bridge]);
  assert.deepEqual(await fake.chrome.permissions.getAll(), { origins: [site], permissions: manifest.permissions });
});

test('opening options with a failed site read retains existing site grants and the bridge', async () => {
  const fake = fakeChrome();
  const html = readFileSync(new URL('options.html', EXT), 'utf8');
  const open = async fetch => {
    const { document } = parseHTML(html);
    await runOptions({ document, chrome: fake.chrome, fetch });
    await new Promise(resolve => setImmediate(resolve));
    return document;
  };
  const bridge = `https://${PRIVATE_HOST}/*`;
  const site = 'https://*.example.org/*';
  const stale = 'https://garbled/*';
  fake.log.grants.add(site).add(stale);
  await open(async () => { throw new TypeError('Failed to fetch'); });
  assert.deepEqual(fake.log.removed, [[stale]], 'an upgrade may have site grants and no cache');
  await open(answer(200, { ok: true, sites: ['example.org'] }));
  const unlisted = 'https://*.example.net/*';
  fake.log.grants.add(stale).add(unlisted);
  const document = await open(answer(200, { ok: true, sites: ['invalid'] }));
  assert.deepEqual(fake.log.removed, [[stale], [stale, unlisted]]);
  assert.deepEqual([...fake.log.grants], [bridge, site]);
  assert.equal(document.getElementById('browser-status').textContent, en.browserSitesUnavailable);
  await open(answer(200, { ok: true, sites: [] }));
  assert.deepEqual(fake.log.removed.at(-1), [site], 'a confirmed empty list revokes obsolete site access');
});

test('options shows only the last Chrome failure code, status and UTC time', async () => {
  const { document } = parseHTML(readFileSync(new URL('options.html', EXT), 'utf8'));
  const fake = fakeChrome();
  let changed;
  fake.chrome.storage.onChanged = { addListener: listener => { changed = listener; } };
  const at = Date.parse('2026-12-04T14:00:30Z');
  fake.kept.set(BROWSER_FAILURE_STORE, { reason: 'post-failed', status: 503, at, extra: PAGE });
  await runOptions({ document, chrome: fake.chrome, fetch: answer(200, { ok: true, sites: [] }) });
  const failure = document.getElementById('browser-failure');
  assert.equal(failure.textContent, 'Last Chrome fetch failure at 2026-12-04 14:00:30 UTC — post-failed (HTTP 503)');
  changed({ [BROWSER_FAILURE_STORE]: { newValue: { reason: PAGE, at } } }, 'local');
  assert.equal(failure.textContent, '');
});

test('the kept setup is read through the setup rules again; checkBridge maps the answers', async () => {
  for (const tampered of [{ origin: 'http://device.example.test', key: KEY }, { origin: ORIGIN, key: 'short' }, { origin: ORIGIN }, 'x', null]) {
    const fake = fakeChrome({ setup: tampered });
    assert.equal(await readSetup(fake.chrome), null, JSON.stringify(tampered));
  }
  assert.deepEqual(await readSetup(fakeChrome().chrome), { origin: ORIGIN, key: KEY });
  assert.equal(await checkBridge(async () => ({ status: 400 }), { origin: ORIGIN, key: KEY }), 'works');
  assert.equal(await checkBridge(async () => ({ status: 200, json: async () => ({ ok: true, check: true }) }), { origin: ORIGIN, key: KEY }), 'works');
  assert.equal(await checkBridge(async () => ({ status: 200, json: async () => ({ ok: true }) }), { origin: ORIGIN, key: KEY }), 'HTTP 200');
  assert.equal(await checkBridge(async () => ({ status: 404 }), { origin: ORIGIN, key: KEY }), 'HTTP 404');
});

test('npm run send:code: the setup code from publicOrigin and the Reader\'s key; it never makes a key', t => {
  const dir = tempDir(t, 'hud-send-code-');
  const keyFile = join(dir, 'reader', 'page-key');
  assert.throws(() => sendCode({ config: { publicOrigin: ORIGIN }, keyFile }), /No add-only key yet/);
  assert.equal(existsSync(keyFile), false, 'no key made');
  mkdirSync(join(dir, 'reader'));
  writeFileSync(keyFile, `${KEY}\n`);
  assert.equal(sendCode({ config: { publicOrigin: ORIGIN }, keyFile }), `${ORIGIN}/share/#key=${KEY}`);
  assert.equal(sendCode({ config: null, keyFile, origin: 'https://pc.example.net:8443' }), `https://pc.example.net:8443/share/#key=${KEY}`);
  assert.throws(() => sendCode({ config: {}, keyFile }), /No bridge address/);
  assert.throws(() => sendCode({ config: { publicOrigin: 'http://pc.example.net' }, keyFile }), /No bridge address/);
  writeFileSync(keyFile, 'not-a-key');
  assert.throws(() => sendCode({ config: { publicOrigin: ORIGIN }, keyFile }), /No add-only key yet/);
});

test('end to end: the extension sends a page and a link to a test bridge; the bridge token in its place is refused', async t => {
  const dir = tempDir(t);
  const served = await serve(t, { readerOptions: { dir, engines: noEngines, log: () => {}, archivePolls: [0], sleep: async () => {},
    checkPublic: async url => { if (!/^https:\/\/[a-z.]+\.example\.test\//.test(url)) throw new Error('remote-refused'); },
    fetch: async () => { throw Object.assign(new Error('remote-failed'), { status: 403 }); } } });
  const { port } = served.server.address();
  const key = /#key=([A-Za-z0-9_-]{32})$/.exec((await served.call(`/api/reader/bookmarklet?origin=${encodeURIComponent(ORIGIN)}`)).data.setup)[1];
  // fetch as the service worker's request reaches the bridge through the tailnet name.
  const fetch = (url, options) => new Promise((resolve, reject) => {
    const target = new URL(url);
    const data = Buffer.from(options.body);
    const req = httpRequest({ host: '127.0.0.1', port, path: target.pathname, method: options.method,
      headers: { ...options.headers, host: PRIVATE_HOST, origin: 'chrome-extension://abcdefghijklmnopabcdefghijklmnop', 'content-length': data.length } }, res => {
      const chunks = [];
      res.on('data', chunk => chunks.push(chunk));
      res.on('end', () => resolve({ ok: res.statusCode < 300, status: res.statusCode, json: async () => JSON.parse(Buffer.concat(chunks).toString('utf8')) }));
    });
    req.on('error', reject);
    req.end(data);
  });
  const fake = fakeChrome({ setup: { origin: ORIGIN, key }, pages: { 1: { url: PAGE }, 2: { url: 'https://www.example.test/list' } } });
  const send = createSender(fake.chrome, { fetch, setTimeout: () => {} });
  assert.equal(await send.sendPage({ id: 1 }), 'sent');
  assert.equal(fake.note(1), `${en.done}\nTidal Gardens of the North Coast`);
  // The bridge waits for the link's fetch: the site refuses it and there is no archive copy.
  assert.equal(await send.sendLink('https://news.example.test/other-story', { id: 2 }), 'fetch-failed');
  assert.equal(fake.note(2), `${en.fetchFailed} site refused the fetch, no archive copy\nnews.example.test\n${en.sendPageExt}`);
  const items = (await served.call('/api/reader/list?page=0')).data.items;
  // The page is in the library (read from the DOM: engine browser); the link is in, as a failed link.
  assert.deepEqual(items.map(item => item.source), ['link', 'link']);
  assert.deepEqual(items.map(item => item.engine === 'browser').sort(), [false, true]);
  assert.ok(items.some(item => item.title === 'news.example.test' && item.status === 'failed'), 'the link, named by its host');
  // The options page's check against this bridge: works, nothing added.
  assert.equal(await checkBridge(fetch, { origin: ORIGIN, key }), 'works');
  assert.equal((await served.call('/api/reader/list?page=0')).data.items.length, 2);
  await served.reader.idle();
  const wrong = createSender(fakeChrome({ setup: { origin: ORIGIN, key: TOKEN.padEnd(32, 'x').slice(0, 32) }, pages: { 1: { url: PAGE } } }).chrome, { fetch, setTimeout: () => {} });
  assert.equal(await wrong.sendPage({ id: 1 }), 'key');
});
