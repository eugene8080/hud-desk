// Usage: node scripts/settings-printout.mjs <output-directory> [--pdf] [--recommended | --after]
// Requires the repo and app npm dependencies and Chromium (override with CHROME_PATH).
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { PRESETS } from '../bridge/reader-news.mjs';

const [directory, ...flags] = process.argv.slice(2);
if (!directory || flags.some(flag => !['--pdf', '--recommended', '--after'].includes(flag)) ||
    (flags.includes('--after') && flags.includes('--recommended'))) {
  throw new Error('Usage: node scripts/settings-printout.mjs <output-directory> [--pdf] [--recommended | --after]');
}
const repo = fileURLToPath(new URL('..', import.meta.url));
const app = join(repo, 'app');
const out = resolve(directory);
const afterReview = flags.includes('--after');
const basename = afterReview ? 'hud-desk-settings-after' : 'hud-desk-settings-printout';
const scratch = mkdtempSync(join(tmpdir(), 'hud-settings-'));
const buildDir = join(scratch, 'app');
const read = file => readFileSync(join(repo, file), 'utf8');
const filename = name => join(out, basename + '.' + name);

// Extend the already isolated Demo API with the capabilities the stock Demo intentionally omits.
// These values are confined to the temporary build. They never enter the normal app.
function fixture(method, path, demo, body, presets) {
  const pathname = path.split('?')[0];
  const engines = [
    ['local', 'qwen3:8b', ['qwen3:8b', 'qwen3:14b']],
    ['claude', 'sonnet', ['sonnet', 'opus', 'haiku']],
    ['codex', 'auto', ['gpt-5.4', 'gpt-5.4-mini']],
    ['cursor', 'auto', ['sonnet-4.6', 'gpt-5.4']],
    ['antigravity', 'auto', ['gemini-4-neon', 'gemini-4-flash']],
    ['openrouter', 'example/sample:free', ['example/sample:free']],
    ['gemini', 'gemini-2.5-flash', ['gemini-2.5-flash', 'gemini-2.5-pro']],
  ];
  const calendarCommand = id => 'npm run calendar:connect -- --account ' + id;
  const provider = (id, name) => ({ id, name, source: name, where: 'bridge', company: true, intraday: true });
  switch (pathname) {
    case '/api/capabilities': {
      const original = demo();
      return { ...original, ai: engines.map(([id]) => id), aiCalendar: true, aiChatEngine: true,
        readerLibrary: true, readerNews: 1, readerPdfEngines: ['local', 'text', 'ask', 'claude', 'codex'] };
    }
    case '/api/ai/settings':
      return { keySources: { local: null, openrouter: null, gemini: null },
        engines: engines.map(([id, model, models]) => ({
          id, model, models, available: id !== 'antigravity', web: true, webEnabled: true,
          ...(id === 'codex' && { efforts: { auto: ['low', 'medium', 'high', 'xhigh'], 'gpt-5.4': ['low', 'medium', 'high', 'xhigh'] }, effort: 'medium',
            unavailableModels: ['gpt-5.4-mini'], missingModel: 'gpt-5.4-mini' }),
          ...(id === 'gemini' && { pricing: { models: { 'gemini-2.5-flash': { input: 0.3, output: 2.5 },
            'gemini-2.5-pro': { input: 1.25, output: 10, paidOnly: true, long: { above: 200000, input: 2.5, output: 15 } } },
          grounding: { perThousand: 35, monthlyAllowance: 1500 } } }),
        })) };
    case '/api/ai/engines/openrouter/models':
      return { recommended: ['example/sample:free', 'example/sample'], models: [
        { id: 'example/sample:free', name: 'Sample model' },
        { id: 'example/sample', name: 'Sample reasoning model', input: 1, output: 2, efforts: ['low', 'high'] },
      ] };
    case '/api/ai/calendar':
      return { default: { account: 'sample', calendar: 'sample' }, newChats: false, timeZone: 'UTC',
        windowDays: { past: 7, ahead: 30 }, accounts: [
          { id: 'sample', short: 'S', address: 'calendar@example.invalid', state: 'connected', canAdd: true,
            calendars: [{ id: 'sample', name: 'Sample calendar', timeZone: 'UTC', primary: true, writable: true, shown: true },
              { id: 'holidays', name: 'Holidays', timeZone: 'UTC', writable: false, shown: true }] },
          ...['not connected', 'sign in again', 'api off', 'unavailable'].map((state, index) => ({
            id: 'sample-' + index, short: 'S' + (index + 2), address: 'calendar-' + (index + 2) + '@example.invalid',
            state, canAdd: false, calendars: [], command: calendarCommand('sample-' + index),
          })),
        ] };
    case '/api/reader/library':
      return { ok: true, max: 8, roots: [{ id: 'sample', label: 'Sample folder', path: 'C:\\Example\\Library', available: false }],
        suggestions: [{ kind: 'documents', path: 'C:\\Example\\Documents', name: 'Documents', added: false }] };
    case '/api/reader/news':
      return { ok: true, preload: 10, unread: 0,
        feeds: [{ id: 'sample', name: 'Sample news feed', url: 'https://news.example.invalid/feed', onlyReadable: true,
          refreshedAt: 0, items: 0, access: 'metered', allowance: 10, preloadMode: 'open', chrome: false }],
        presets };
    case '/api/reader/settings':
      return { ...demo(), pdfEngine: 'local', browserSites: ['news.example.invalid'],
        cloudProxy: { proxy: 'proxy.example.invalid:8443', from: 'config' } };
    case '/api/reader/bookmarklet':
      // Deliberately blank the opaque values in the print snapshot, including the synthetic setup.
      return { ...demo(), setup: 'https://example.invalid/share/#key=' + 'x'.repeat(32) };
    case '/api/markets/settings': {
      const original = demo();
      return { ...original, providers: [...original.providers,
        provider('bloomberg', 'Bloomberg'), provider('capital-iq-mock', 'Capital IQ (simulated)')] };
    }
    case '/api/local-cloud-ai': {
      const original = demo();
      const voice = original.rows.find(row => row.task === 'voice');
      voice.choices.find(choice => choice.id === 'local-gpu').model = { bytes: 500 * 1048576, installed: false, downloadable: true };
      if (method === 'POST' && body?.task) {
        const row = original.rows.find(item => item.task === body.task);
        if (row) row.value = body.value;
      }
      return original;
    }
    default:
      return demo();
  }
}

const pauses = ms => new Promise(resolvePause => setTimeout(resolvePause, ms));
function browserPath() {
  const windows = process.env.ProgramFiles || 'C:/Program Files';
  const candidates = [process.env.CHROME_PATH, join(windows, 'Google/Chrome/Application/chrome.exe'),
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/chromium', '/usr/bin/google-chrome',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'];
  const browser = candidates.find(path => path && existsSync(path));
  if (!browser) throw new Error('Chromium not found. Set CHROME_PATH.');
  return browser;
}

async function launchBrowser(origin) {
  const processHandle = spawn(browserPath(), [
    '--headless', '--no-first-run', '--disable-extensions', '--disable-background-networking',
    '--disable-component-update', '--disable-sync', '--lang=en-US',
    '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1', '--remote-debugging-port=0',
    '--proxy-server=http://127.0.0.1:9', '--proxy-bypass-list=127.0.0.1',
    `--user-data-dir=${join(scratch, 'profile')}`, 'about:blank',
  ], { stdio: ['ignore', 'ignore', 'pipe'] });
  try {
    const devToolsFile = join(scratch, 'profile', 'DevToolsActivePort');
    for (let attempt = 0; !existsSync(devToolsFile); attempt++) {
      if (attempt === 200 || processHandle.exitCode !== null) throw new Error('Chromium did not start.');
      await pauses(50);
    }
    const [port] = readFileSync(devToolsFile, 'utf8').split(/\r?\n/);
    const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
    const socket = new WebSocket(targets.find(target => target.type === 'page').webSocketDebuggerUrl);
    await once(socket, 'open');
    let next = 0;
    const pending = new Map();
    socket.addEventListener('message', event => {
      const message = JSON.parse(event.data);
      if (message.method === 'Runtime.exceptionThrown') {
        console.error(message.params.exceptionDetails.exception?.description ?? message.params.exceptionDetails.text);
      }
      if (message.id) {
        const request = pending.get(message.id);
        pending.delete(message.id);
        if (message.error) request.reject(new Error(message.error.message));
        else request.fulfill(message.result);
      }
      if (message.method === 'Fetch.requestPaused') {
        const { requestId, request } = message.params;
        const allow = request.url.startsWith(origin + '/') || request.url.startsWith('data:');
        void send(allow ? 'Fetch.continueRequest' : 'Fetch.failRequest',
          allow ? { requestId } : { requestId, errorReason: 'BlockedByClient' });
      }
    });
    function send(method, params = {}) {
      return new Promise((fulfill, reject) => {
        const id = ++next;
        pending.set(id, { fulfill, reject });
        socket.send(JSON.stringify({ id, method, params }));
      });
    }
    const evaluate = async (fn, ...args) => {
      const result = await send('Runtime.evaluate', {
        expression: `(${fn})(...${JSON.stringify(args)})`, returnByValue: true, awaitPromise: true,
      });
      if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
      return result.result.value;
    };
    await send('Fetch.enable', { patterns: [{ urlPattern: '*' }] });
    await send('Runtime.enable');
    await send('Emulation.setTimezoneOverride', { timezoneId: 'UTC' });
    await send('Emulation.setLocaleOverride', { locale: 'en-US' });
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'light' }] });
    await send('Emulation.setDeviceMetricsOverride', { width: 416, height: 900, mobile: false, deviceScaleFactor: 1 });
    return { send, evaluate, close: async () => {
      void send('Browser.close').catch(() => {});
      if (processHandle.exitCode === null) await once(processHandle, 'exit');
      socket.close();
    } };
  } catch (error) {
    processHandle.kill();
    throw error;
  }
}

async function serve() {
  const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png',
    '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
  const server = createServer((req, res) => {
    const pathname = new URL(req.url, 'http://127.0.0.1').pathname;
    const file = resolve(buildDir, '.' + (pathname === '/' ? '/index.html' : pathname));
    if (!file.startsWith(buildDir + sep) || !existsSync(file)) { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'Content-Type': mime[extname(file)] || 'application/octet-stream' }).end(readFileSync(file));
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return server;
}

async function build() {
  const vite = await import(pathToFileURL(join(app, 'node_modules/vite/dist/node/index.js')).href);
  await vite.build({
    root: app, configFile: false, logLevel: 'warn', base: './',
    resolve: { alias: { '@evenrealities/even_hub_sdk': join(repo, 'scripts/phone-preview-sdk.ts') } },
    define: { __BRIDGE_ORIGIN__: '""', __RELAY_ORIGIN__: '""',
      __APP_VERSION__: JSON.stringify(JSON.parse(read('app/app.json')).version), __MARKETS_BRIDGE_ORIGIN__: '""' },
    build: { outDir: buildDir, emptyOutDir: true, minify: false, chunkSizeWarningLimit: 10000 },
    plugins: [{
      name: 'settings-printout-fixtures',
      enforce: 'pre',
      transform(source, id) {
        if (id.endsWith('/src/demo.ts')) {
          return source.replace('export function demoCall(', 'function stockDemoCall(') +
            `\nexport function demoCall(lang, method, path, body) {
              return (${fixture})(method, path, () => stockDemoCall(lang, method, path, body), body,
                ${JSON.stringify(Object.values(PRESETS).map(({ id, name, kind, paper, paywall, mode, access }) =>
                  ({ id, name, kind, paper, paywall, mode, access })))});
            }`;
        }
        if (id.endsWith('/src/i18n.ts')) {
          const translate = /return (dict\[lang\]\[key\]\.replace[^\r\n]+);/;
          if (!translate.test(source)) throw new Error('Cannot find the app’s English translation function.');
          return source.replace(translate, (_, value) => 'const rendered = ' + value + ';\n' +
              'globalThis.printTranslations ??= new Map();\n' +
              'globalThis.printTranslations.set(key + "\\0" + rendered, [key, rendered]);\nreturn rendered;') +
              '\nglobalThis.printDictionary = dict.en;';
        }
        if (id.endsWith('/src/main.ts')) {
          return source.replace('copyAvailable: () => !demoConnection', 'copyAvailable: () => true')
            .replace('copyStatus: () => offlineStore?.status() ?? null', 'copyStatus: () => ({ backend: "indexeddb", usedBytes: 0, limitBytes: 104857600, quotaBytes: null, persisted: null, lastSyncAt: null, docs: 0, pinned: 0, queued: 0 })')
            .replace("marketsBridgeOffered = connection.state === 'connected'", "marketsBridgeOffered = (connection.state === 'connected' || connection.state === 'demo')") +
            '\nglobalThis.printPhone = () => phone;\nglobalThis.printDiagnostics = () => { $("diag").textContent = tr("diagOk", 0, tr("viaDemo"), "-", 3, 0, 0, 0, 0); };';
        }
        return null;
      },
    }],
  });
}

// Mutually exclusive messages cannot coexist in a live settings card. Place each alternate
// next to the real control that owns it, using the same English resource as the app.
const variants = [
  ['#conn-text', 'connecting', 'connConnecting'],
  ['#conn-text', 'paired to a PC', 'connConnected'],
  ['#conn-text', 'not paired', 'connUnpaired'],
  ['#conn-text', 'the bridge is offline', ['connOffline', 'Connection unavailable']],
  ['#glasses-device-status', 'the glasses report their connection state', ['glassesDeviceStatus', 'connected · 80%']],
  ['#glasses-device-status', 'the glasses are disconnected', ['glassesDeviceStatus', 'disconnected']],
  ['#demo-note', 'an earlier pairing is saved', 'demoKept'],
  ['#demo-note', 'switching Demo mode fails', ['demoFailed', 'Sample error']],
  ['#key-awake-status', 'wake lock is active', 'keyAwakeWakeLock'],
  ['#key-awake-status', 'video keeps the phone awake', 'keyAwakeVideo'],
  ['#key-awake-status', 'neither wake method is available', 'keyAwakeNone'],
  ['#key-awake-status', 'the switch is off', 'keyAwakeOff'],
  ['#local-cloud-gpu', 'a GPU is found', ['localCloudGpuLine', 'Sample GPU', '200', '8192', 'Whisper']],
  ['#local-cloud-rows', 'the Whisper model needs manual installation', ['localCloudVoiceModelPlace', 'ggml-large-v3-turbo-q5_0.bin', '.local/voice', '500']],
  ['#local-cloud-status', 'a change saves successfully', 'localCloudSaved'],
  ['#ai-settings-status', 'settings are loading or saving', 'refreshing'],
  ['#ai-provider-gemini', 'the selected model has standard token pricing', ['aiGeminiStandardPrice', '$0.30 / $2.50 per 1M tokens']],
  ['#ai-provider-gemini', 'the request exceeds the long-context threshold', ['aiGeminiLongPrice', '200,000', '$2.50 / $15.00 per 1M tokens']],
  ['#calendar-accounts', 'no Gmail account is configured', 'calNoAccounts'],
  ['#calendar-accounts', 'adding events was not granted', 'calReadOnly'],
  ['#calendar-options', 'none of the calendars accept new events', 'calNoDefault'],
  ['#mail-accounts-list', 'there are no mailboxes', 'mailNoAccounts'],
  ['#mail-accounts-list', 'Gmail needs a fresh sign-in', ['mailNeedsSignIn', 'sample']],
  ['#mail-accounts-list', 'IMAP needs a fresh sign-in', ['mailImapNeedsSignIn', 'sample']],
  ['#mail-add-status', 'the command was copied', 'mailAddCopied'],
  ['#mail-add-status', 'automatic copy failed', 'mailAddCopyFailed'],
  ['#pdf-engine-note', 'force text-layer conversion', 'readerPdfTextNote'],
  ['#pdf-engine-note', 'ask which conversion to use', 'readerPdfAskNote'],
  ['#pdf-engine-note', 'Claude converts the PDF', 'readerPdfClaudeNote'],
  ['#pdf-engine-note', 'Codex converts the PDF', 'readerPdfCodexNote'],
  ['#pdf-engine-route', 'the PC connects directly', 'readerPdfDirect'],
  ['#pdf-engine-route', 'the configured proxy is invalid', 'readerPdfProxyInvalid'],
  ['#pdf-engine-status', 'the PDF setting was saved', 'readerPdfSaved'],
  ['#settings-folder .folder-state', 'the folder watcher is inactive', 'readerFolderPaused'],
  ['#settings-folder .folder-state', 'the Reader folder is missing', 'readerFolderMissingStatus'],
  ['#settings-folder .folder-status', 'the path was copied', 'readerFolderCopied'],
  ['#settings-folder .folder-status', 'automatic copy failed', 'readerFolderCopyFailed'],
  ['#reader-folder-error', 'a folder path fails validation', 'readerFolderAbsolute', 'readerFolderHidden',
    'readerFolderRoot', 'readerFolderProfile', 'readerFolderProfileData', 'readerFolderRepo', 'readerFolderSystem',
    'readerFolderUnreadable', 'readerFolderParent', 'readerFolderMissing', 'readerFolderLink', 'readerFolderDirectory',
    'readerFolderCreateFailed', 'readerFolderSaveFailed'],
  ['#library-roots', 'there are no library folders', 'libraryNoneSettings'],
  ['#library-settings-status', 'a library folder is removed', 'libraryRemoveNote'],
  ['#library-settings-status', 'the library settings are saved', 'librarySaved'],
  ['#library-error', 'a folder is already in the library', 'libraryAlready'],
  ['#library-error', 'the library folder limit is reached', 'libraryLimit'],
  ['#chat-settings-translation', 'the bridge lacks the translation model', 'chatTranslateUnavailable'],
  ['#news-list', 'there are no feeds', 'newsNone'],
  ['#news-list', 'a feed only returns summaries', 'newsSummaryStatus'],
  ['#news-list', 'the monthly free allowance is used up', 'newsMeterExhausted'],
  ['#news-url-label', 'Front page is selected', 'newsPageUrlLabel'],
  ['#news-status', 'feed settings were saved', 'newsSaved'],
  ['#news-status', 'the feed limit is reached', 'newsLimit'],
  ['#export-error', 'the export folder is inside the Reader folder', 'exportFolderInsideReader'],
  ['#export-state', 'the folder was chosen on the phone', 'exportStatePhone'],
  ['#export-state', 'the folder is in the PC config', 'exportStateConfig'],
  ['#send-status', 'the bookmark code was copied', 'readerSendCopied'],
  ['#send-status', 'automatic copy failed', 'readerSendCopyFailed'],
  ['#send-status', 'a new key is being made', 'readerSendMakingKey'],
  ['#send-status', 'a new key was made', 'readerSendNewKeyDone'],
  ['#send-status', 'the bookmark could not be loaded', 'readerSendUnavailable'],
  ['#send-share-status', 'the setup address was copied', 'readerShareCopied'],
  ['#send-share-status', 'automatic copy failed', 'readerSendCopyFailed'],
  ['#send-ext-status', 'the setup code was copied', 'readerExtCopied'],
  ['#send-ext-status', 'automatic copy failed', 'readerSendCopyFailed'],
  ['#send-browser-status', 'the site list was saved', 'readerBrowserSaved'],
  ['#send-browser-status', 'the site list contains invalid domains', 'readerBrowserInvalid'],
  ['#send-browser-status', 'the site list could not be loaded or saved', 'readerBrowserError'],
  ['#part-offline-fold', 'the Even app store is used', ['phoneCopyBackendSdk', 1000]],
  ['#part-offline-fold', 'storage could not start', ['phoneCopyBackendNone', 'Sample error']],
  ['#part-offline-fold', 'the phone copy is over its size limit', 'phoneCopyOver'],
  ['#part-offline-fold', 'the reader is syncing', 'phoneCopySyncing'],
  ['#part-offline-fold', 'the phone copy was cleared', 'phoneCopyCleared'],
  ['#markets-settings-status', 'market settings were saved', 'marketsSaved'],
];

const conditions = {
  '#bridge-update-notice': 'the bridge offers an update',
  '#glasses-device-status': 'glasses report their connection state',
  '#demo-note': 'Demo mode is on',
  '#key-awake-status': 'the keyboard awake state changes',
  '#local-cloud-ai-card': 'the bridge offers local or cloud AI',
  '#local-cloud-gpu': 'there is no supported GPU',
  '#ai-card': 'the bridge offers AI Chat',
  '.prov-warn': 'the engine needs setup',
  '#calendar-card': 'the bridge offers calendar access',
  '.cal-problem': 'the calendar reports this problem',
  '#mail-accounts-card': 'connected or in Demo',
  '#chat-settings-card': 'Messaging is available',
  '#settings-folder': 'the Reader folder is available',
  '#reader-folder-sheet': 'Change folder is open',
  '#library-folders': 'the bridge offers library folders',
  '#library-form': 'Add folder is open',
  '#news-feeds': 'the bridge offers News feeds',
  '#news-form': 'Add another feed is open',
  '#news-preset-note': 'the selected preset needs a subscription',
  '.news-allowance': 'the feed has a monthly allowance',
  '.news-open-chrome': 'the site is outside the Chrome fetch list',
  '#pdf-card': 'the bridge offers PDF settings',
  '#export-folder': 'the bridge offers Save on the PC',
  '#export-form': 'Change folder is open',
  '#export-default': 'a custom export folder is selected',
  '#offline-confirm': 'Clear phone copy is pressed',
  '#pdf-engine-route': 'the bridge reports the Claude and Codex connection route',
  '#send-pages': 'the bridge supports sending web pages',
  '#send-confirm': 'New key was pressed',
  '#send-share': 'the bridge provides a setup address',
  '#send-ext': 'the bridge provides a setup address',
  '#send-browser': 'the bridge supports a Chrome fetch list',
  '#markets-settings-card': 'Markets is available',
  '#markets-providers label:has(input[value=bloomberg])': 'the bridge offers Bloomberg',
  '#markets-providers label:has(input[value=capital-iq-mock])': 'the bridge offers Capital IQ',
};

async function waitFor(browser, selector) {
  for (let attempt = 0; attempt < 160; attempt++) {
    if (await browser.evaluate(selector => document.querySelector(selector) !== null, selector)) return;
    await pauses(75);
  }
  const state = await browser.evaluate(() => ({
    url: location.href, title: document.title, ready: document.readyState,
    app: typeof globalThis.printPhone, phone: !!globalThis.printPhone?.(),
    connection: document.querySelector('#conn-text')?.textContent,
    diagnostic: document.querySelector('#diag')?.textContent?.slice(-350),
    scripts: [...document.scripts].map(script => script.getAttribute('src')).filter(Boolean),
  }));
  throw new Error('Settings fixture did not render ' + selector + ' ' + JSON.stringify(state));
}

async function capture(browser, origin) {
  const navigation = await browser.send('Page.navigate', { url: origin + '/?code=demo' });
  if (navigation.errorText) throw new Error('Cannot open the local fixture: ' + navigation.errorText);
  await waitFor(browser, '#menu-font option');
  await browser.evaluate(() => document.querySelector('#tab-settings').click());
  for (const selector of ['#ai-settings .ai-provider', '#calendar-accounts .cal-account',
    '#markets-providers input[value="capital-iq-mock"]', '#library-roots .library-root', '#news-list .library-root',
    '#send-share:not([hidden])', '#settings-folder .reader-folder', '#hud-style select', '#pdf-engine option']) {
    await waitFor(browser, selector);
  }
  await browser.evaluate(async () => {
    document.querySelector('#theme-switch [data-theme-pref="light"]').click();
    const picker = document.querySelector('#hud-style select');
    if ([...picker.options].some(option => option.value === 'prism-chassis')) {
      picker.value = 'prism-chassis';
      picker.dispatchEvent(new Event('change', { bubbles: true }));
    }
    await document.fonts.ready;
  });
  await waitFor(browser, '#glasses-settings-canvas[aria-hidden=false]');
  return browser.evaluate((variants, conditions, afterReview) => {
    const main = document.querySelector('#page-settings');
    const element = selector => document.querySelector(selector);
    const make = (tag, className, text) => {
      const node = document.createElement(tag);
      node.className = className;
      if (text) node.textContent = text;
      return node;
    };
    const show = (node, why) => {
      node.hidden = false;
      if (why) node.dataset.when = why;
    };
    const click = selector => element(selector)?.click();
    // Use the app controls to reveal content that is built on demand.
    for (const button of main.querySelectorAll('.card-toggle[aria-expanded=false], #conn-toggle[aria-expanded=false]')) {
      button.click();
    }
    for (const id of [...main.querySelectorAll('.prov-h[aria-expanded=false]')].map(button => button.getAttribute('aria-controls'))) {
      click(`.prov-h[aria-controls="${id}"]`);
    }
    const folders = main.querySelectorAll('#hud-slots button[aria-expanded=false], #hud-slots summary');
    for (const button of folders) button.click();
    click('#library-add');
    click('#news-add');
    click('#export-change');
    click('#send-new');
    click('#offline-clear');
    const ticker = [...main.querySelectorAll('#hud-slots select')].find(select => [...select.options].some(option => option.value === '*type*'));
    if (ticker) {
      ticker.value = '*type*';
      ticker.dispatchEvent(new Event('change', { bubbles: true }));
    }
    globalThis.printPhone()?.setBridgeUpdate(true);
    globalThis.printDiagnostics();
    for (const details of main.querySelectorAll('details')) details.open = true;

    const sheet = element('#reader-folder-sheet').cloneNode(true);
    const sheetBlock = make('div', 'folder-sheet print-sheet');
    sheetBlock.id = sheet.id;
    sheetBlock.append(...sheet.childNodes);
    element('#settings-folder').after(sheetBlock);

    const provider = element('#mail-add-provider');
    const note = element('#mail-add-provider-note');
    const command = element('#mail-add-command');
    const alternates = make('div', 'print-alternates');
    command.closest('.folder-path-row').after(alternates);
    for (const choice of [...provider.options].slice(1)) {
      provider.value = choice.value;
      provider.dispatchEvent(new Event('change', { bubbles: true }));
      const box = make('div', 'print-variant');
      box.dataset.when = choice.textContent + ' is selected';
      box.append(note.cloneNode(true), command.cloneNode(true));
      for (const copy of box.querySelectorAll('[id]')) copy.removeAttribute('id');
      alternates.append(box);
    }
    provider.selectedIndex = 0;
    provider.dispatchEvent(new Event('change', { bubbles: true }));

    // Show model inputs and result pickers for their distinct selection states.
    for (const engine of main.querySelectorAll('.ai-provider')) {
      const id = engine.dataset.engine;
      const custom = engine.querySelector(`#ai-model-${id}-custom`);
      if (custom) show(custom, 'Other model is selected');
      const finder = engine.querySelector('input[type=search]')?.parentElement;
      if (finder && id === 'openrouter') {
        const model = engine.querySelector('#ai-model-openrouter');
        model.value = ':more';
        model.dispatchEvent(new Event('change', { bubbles: true }));
        show(finder, 'More models is selected');
        show(finder.querySelector('.note'), 'the search returns no models');
        show(custom, 'Other model is selected');
      }
      const save = engine.querySelector('.ai-model-row > button[hidden]');
      if (save) show(save, 'a custom or searched model is selected');
      const warning = engine.querySelector('.prov-h .prov-warn');
      if (warning) warning.dataset.when = 'the engine needs setup';
      if (id === 'antigravity') {
        const signIn = [...engine.querySelectorAll('.note')].find(node => /sign in/i.test(node.textContent));
        if (signIn) signIn.dataset.when = 'Antigravity is unavailable';
      }
    }
    const openAi = (id, key, when, ...args) => variants.push([`#ai-provider-${id}`, when, [key, ...args]]);
    for (const [id, name] of [['local', 'Ollama key'], ['openrouter', 'OpenRouter key'], ['gemini', 'Gemini API key']]) {
      openAi(id, 'aiKeyFromPhone', 'this engine has a key saved on the phone', name);
      openAi(id, 'aiKeyFromFile', 'this engine is using a key file on the PC', name, `.local/${id === 'local' ? 'ollama' : id}-key.txt`);
      openAi(id, 'aiReplaceKey', 'this engine already has a key');
      openAi(id, 'aiRemoveKey', 'this engine has a key saved on the phone');
    }
    openAi('local', 'aiOllamaNoCredits', 'the Ollama web search credit is exhausted');
    openAi('gemini', 'aiGeminiModels', 'a Gemini key is available');
    for (const [selector, why] of Object.entries(conditions)) {
      for (const node of main.querySelectorAll(selector)) show(node, why);
    }
    for (const form of main.querySelectorAll('form')) form.removeAttribute('action');
    // Opaque values do not carry UI copy. Include the control and its label, with the value blank.
    for (const id of ['code', 'bridge-origin', 'send-code', 'send-share-code', 'send-ext-code']) {
      element('#' + id).value = '';
    }
    const hudLists = new Map();
    for (const [index, select] of [...main.querySelectorAll('select')].entries()) {
      if (select.closest('[hidden]')) continue;
      if (afterReview && select.closest('.hud-unit')) {
        select.dataset.printOptionsOmitted = '';
        continue;
      }
      const list = make('div', 'print-options');
      list.dataset.picker = select.id || select.getAttribute('aria-label') || '';
      select.dataset.printPicker = String(index);
      list.dataset.printOptions = String(index);
      if (select.parentElement.matches('.hud-ctls') && select.parentElement.querySelectorAll('select').length > 1) {
        list.append(make('strong', 'option-group', select.getAttribute('aria-label')));
      }
      if (select.dataset.placeholder) list.append(make('span', 'print-option-placeholder', select.dataset.placeholder));
      for (const option of select.querySelectorAll('option, optgroup')) {
        if (option.tagName === 'OPTGROUP') {
          list.append(make('strong', 'option-group', option.label));
          continue;
        }
        const item = make('span', 'print-option', option.textContent);
        if (option.dataset.i18n) item.dataset.i18n = option.dataset.i18n;
        if (option.selected) item.classList.add('selected');
        option.toggleAttribute('selected', option.selected);
        list.append(item);
        if (option.title) {
          const hint = make('span', 'print-option-hint', option.title);
          hint.dataset.when = 'this choice is unavailable';
          list.append(hint);
        }
      }
      if (list.childElementCount) {
        const hud = select.parentElement.closest('.hud-ctls');
        if (hud) {
          if (!hudLists.has(hud)) hudLists.set(hud, make('div', 'print-hud-options'));
          hudLists.get(hud).append(list);
        } else {
          const row = select.closest('label, #news-presets');
          (row || select).after(list);
        }
      }
    }
    for (const [controls, lists] of hudLists) controls.after(lists);
    for (const node of main.querySelectorAll('input:not([type=checkbox],[type=radio]), textarea')) {
      const visibleText = node.value || node.placeholder ||
        (node.tagName === 'TEXTAREA' || node.closest('.hud-type') ? node.getAttribute('aria-label') : '');
      if (visibleText) node.dataset.printText = visibleText;
      if (node.tagName === 'TEXTAREA') node.textContent = node.value;
      else if (node.type !== 'password') node.setAttribute('value', node.value);
      else node.removeAttribute('value');
    }
    for (const input of main.querySelectorAll('input[type=checkbox], input[type=radio]')) {
      input.toggleAttribute('checked', input.checked);
    }
    for (const node of main.querySelectorAll('[hidden], script, iframe')) node.remove();
    for (const canvas of main.querySelectorAll('canvas')) {
      const img = make('img', 'glasses-sample');
      img.src = canvas.toDataURL();
      img.width = canvas.width;
      img.height = canvas.height;
      img.alt = canvas.getAttribute('aria-label') || '';
      canvas.replaceWith(img);
    }
    const words = (key, args) => {
      const value = globalThis.printDictionary[key];
      return value?.replace(/\{(\d)\}/g, (_, i) => String(args[Number(i)] ?? ''));
    };
    const anchorTails = new Map();
    const prepend = new Set(['#ai-provider-local', '#ai-provider-openrouter', '#ai-provider-gemini', '#part-offline-fold']);
    for (const [selector, when, ...messages] of variants) {
      const anchor = main.querySelector(selector);
      if (!anchor) continue;
      for (const message of messages) {
        const [key, ...args] = Array.isArray(message) ? message : [message];
        const value = words(key, args);
        if (!value) throw new Error('Unknown printout i18n key: ' + key);
        const block = make('p', 'note print-variant', value);
        block.dataset.i18n = key;
        block.dataset.when = when;
        block.dataset.anchor = selector;
        const previous = anchorTails.get(anchor);
        if (previous) previous.after(block);
        else if (prepend.has(selector)) anchor.append(block);
        else (anchor.closest('button') || anchor).after(block);
        anchorTails.set(anchor, block);
      }
    }
    // The status can be empty in Demo, with the fixture messages directly below it.
    if (!element('#glasses-device-status').textContent) element('#glasses-device-status').remove();
    main.hidden = false;
    const header = element('#app-header').cloneNode(true);
    const nav = element('#module-switch').cloneNode(true);
    for (const node of [...header.querySelectorAll('[hidden]'), ...nav.querySelectorAll('[hidden]')]) node.remove();
    for (const root of [header, main, nav]) {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_COMMENT);
      const comments = [];
      while (walker.nextNode()) comments.push(walker.currentNode);
      for (const comment of comments) comment.remove();
    }
    const rules = [...document.styleSheets].flatMap(sheet => [...sheet.cssRules]);
    const css = rules.map(rule => rule.cssText).join('\n');
    const forAfter = rule => {
      if (rule.selectorText?.includes('#')) {
        const selector = rule.selectorText.replace(/#([a-zA-Z][\w-]*)/g, '#after-$1');
        return selector + '{' + rule.style.cssText + '}';
      }
      if (rule.type === CSSRule.MEDIA_RULE) {
        return '@media ' + rule.conditionText + '{' + [...rule.cssRules].map(forAfter).join('\n') + '}';
      }
      return '';
    };
    const afterCss = rules.map(forAfter).join('\n');
    return { markup: main.outerHTML, header: header.outerHTML, legend: element('.mirror-key')?.outerHTML ?? '',
      nav: nav.outerHTML, css, afterCss, translations: [...globalThis.printTranslations.values()], dictionary: globalThis.printDictionary };
  }, variants, conditions, afterReview);
}

const css = `
@page { size: A4 portrait; margin: 10mm 10mm 10mm 13mm; }
body { margin: 0; padding: 0; background: #fff; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.print-phone { width: 416px; padding: 12px; background: var(--bg); }
.print-phone .app-bar { position: static; margin: 0 -12px -12px; }
.print-phone .pill, .print-phone .tag, .print-phone .row-v, .print-phone .prov-m { overflow: visible; }
.print-phone .row-v, .print-phone label.pick-row .row-l, .print-phone .prov-m { white-space: normal; overflow-wrap: anywhere; }
.print-phone input, .print-phone button, .print-phone select, .print-phone textarea, .print-phone summary { pointer-events: none; }
.print-phone .folder-sheet.print-sheet { position: static; width: auto; max-height: none; overflow: visible; margin: 8px 0; }
.print-phone .glasses-sample { display: block; width: 100%; height: auto; }
.print-phone .print-options {
  display: flex; flex-wrap: wrap; align-items: baseline; gap: 2px 8px; color: #535351;
  margin: 0 0 5px; padding: 3px 0 3px 7px; border-left: 1px solid var(--line);
  font: 10px/1.35 var(--font-body);
}
.print-phone .print-option, .print-phone .print-option-placeholder, .print-phone .print-option-hint {
  display: inline-block; max-width: 100%; overflow-wrap: anywhere; break-inside: avoid;
}
.print-option.selected { font-weight: 650; }
.print-option-hint { font-style: italic; }
.print-options > .option-group { width: 100%; }
.print-phone #hud-slots .hud-single .hud-slot-1 { display: grid; grid-template-columns: 52fr 46fr; gap: 2px 8px; }
.print-hud-options { grid-column: 1 / -1; display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; gap: 6px; }
.print-hud-options .print-options { min-width: 0; }
.print-variant { padding-inline-start: 8px; border-inline-start: 1px solid var(--line); }
.condition, .required { display: inline; color: #5b5b59; font-size: 10px; font-weight: 400; }
.condition { margin-inline-start: 5px; }
.required { margin-inline-start: 5px; }
.condition-block { display: block; margin: 1px 0 4px; }
.marker, .change-note {
  position: absolute; left: 0; z-index: 3; color: #515151;
  font: 10px/1.2 Arial, sans-serif; pointer-events: none;
}
.marker { width: 31px; border-radius: 3px; background: #efefee; text-align: center; white-space: nowrap; }
.change-note { width: 130px; color: #164885; background: white; padding: 2px 3px; }
.old { color: #a31c19; text-decoration: line-through; }
.new { color: #174f9c; margin-inline-start: 4px; }
.print-phone .prop-review { white-space: normal; overflow-wrap: anywhere; }
.review-head { margin: 0 0 12px; width: 416px; font: 11px/1.4 Arial, sans-serif; }
.review-head h1 { font-size: 19px; margin: 0 0 3px; }
.review-head .stats { border-collapse: collapse; width: 100%; }
.stats td, .stats th { padding: 2px 3px; border-bottom: 1px solid #dedede; text-align: right; }
.stats td:first-child, .stats th:first-child { text-align: left; }
.after-head { break-before: page; margin: 0 0 8px; }
.after-head h2 { font-size: 18px; margin: 0 0 4px; }
.after-head p { margin: 0; }
.print-phone.after .after-choice { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0 8px; }
.print-phone.after .after-choice .check { border: 0; }
.print-phone.after .advanced { margin: 8px 0; border-top: 1px solid var(--line); }
.print-phone .pick-row, .print-phone button, .print-phone p, .print-phone li,
.print-phone .print-variant, .print-phone .hud-ctls { break-inside: avoid; }
.print-phone h4, .print-phone h5, .print-phone summary, .print-phone .pick-row { break-after: avoid; }
@media screen {
  body { padding: 18px 0 18px 15px; min-width: 657px; }
}
@media print {
  .print-phone { box-decoration-break: clone; -webkit-box-decoration-break: clone; }
  .print-phone .card, .print-phone .ai-provider, .print-phone .cal-account { break-inside: avoid-page; }
  .print-phone #local-cloud-ai-card { break-inside: auto; }
  .print-phone .app-bar { display: none; }
}
`;
// Resolve English keys against the actual rendered strings, including substitutions. A static
// data-i18n always wins. Retain all plausible keys where identical wording is shared.
function annotate({ markup, translations, dictionary }, proposal, afterLayout = false) {
  const doc = new DOMParser().parseFromString(markup, 'text/html');
  const main = doc.querySelector('main');
  const clean = value => value.replace(/\s+/g, ' ').trim();
  const fragment = document.createElement('template');
  const textOf = html => {
    fragment.innerHTML = html;
    return clean(fragment.content.textContent);
  };
  const lookup = new Map();
  for (const [key, rendered] of [...Object.entries(dictionary), ...translations]) {
    const text = textOf(rendered);
    if (!text) continue;
    const keys = lookup.get(text) || new Set();
    keys.add(key);
    lookup.set(text, keys);
  }
  const metadata = [];
  const nodes = [];
  const wordCount = text => (text.match(/[\p{L}\p{N}]+(?:[’'./:-][\p{L}\p{N}]+)*/gu) || []).length;
  const cards = [...main.querySelectorAll(':scope > .card')];
  const title = card => clean(card.querySelector('.card-tt, #conn-text')?.textContent || '');
  const cardNames = Object.fromEntries(cards.map(card => [card.id, title(card)]));
  const mark = (node, text, owner, wrap = false) => {
    const id = 'S' + (metadata.length + 1);
    const localized = owner.closest('[data-i18n]')?.dataset.i18n ?? owner.dataset.i18nAria;
    const matches = [...(lookup.get(text) || [])];
    if (!matches.length && !localized) {
      for (const [value, keys] of lookup) {
        if (value.length >= 6 && text.includes(value) && /[\p{L}]/u.test(value)) matches.push(...keys);
      }
    }
    const card = owner.closest('.card').id;
    const when = owner.closest('[data-when]')?.dataset.when ?? null;
    const anchor = owner.closest('[id], [data-picker], [data-anchor]');
    const selector = anchor?.dataset.anchor || (anchor?.id ? '#' + anchor.id : anchor?.dataset.picker);
    const keys = localized ? [localized] : [...new Set(matches)];
    const marker = doc.createElement('span');
    marker.className = 'marker';
    marker.textContent = id;
    marker.id = id;
    let line = owner;
    if (wrap) {
      line = doc.createElement('span');
      node.replaceWith(line);
      line.append(node);
    }
    marker.dataset.block = id;
    if (line.matches('input, textarea')) line.before(marker);
    else line.prepend(marker);
    metadata.push({ marker: id, card, text, words: wordCount(text), i18nKeys: keys, shownWhen: when,
      selector: selector || null, element: owner.tagName.toLowerCase(), className: owner.className || '' });
    nodes.push({ line, marker, entry: metadata.at(-1) });
  };
  function walk(owner) {
    if (owner.matches('input, textarea')) {
      if (owner.dataset.printText) mark(owner, clean(owner.dataset.printText), owner);
      return;
    }
    if (owner.matches('svg, img, select, [hidden]')) return;
    const text = clean(owner.textContent || '');
    if (!text && !owner.querySelector('[data-print-text]')) return;
    const children = [...owner.children];
    const separate = children.some(child => child.matches('p, div, section, form, details, label, h4, h5, button, li, ol, ul, pre, summary, select, [data-i18n], [data-when], [data-print-text]')) ||
      (!owner.closest('[data-i18n]') && children.filter(child => child.matches('span') && clean(child.textContent)).length > 1);
    if (text && !owner.matches('main, section, ol, ul, form, details, .print-options') && !separate) {
      mark(owner, text, owner);
      return;
    }
    for (const node of [...owner.childNodes]) {
      if (node.nodeType === 1) walk(node);
      if (node.nodeType === 3 && clean(node.textContent)) mark(node, clean(node.textContent), owner, true);
    }
  }
  walk(main);
  const row = line => line.closest('.print-option, .print-option-placeholder, .print-option-hint, p, li, label, h4, h5, summary, button, pre, code, .print-input')
    || line.closest('.folder-meta, .row, [data-when]') || line;
  const logicalRows = new Set(nodes.map(({ line }) => row(line))).size;
  for (const node of main.querySelectorAll('[data-when]')) {
    if (!clean(node.textContent) && !node.querySelector('input, img')) continue;
    const tag = doc.createElement('span');
    tag.className = 'condition';
    tag.textContent = '(shown when ' + node.dataset.when + ')';
    const row = node.closest('.prov-h');
    if (row || node.matches('button')) {
      tag.classList.add('condition-block');
      (row || node).after(tag);
    } else if (node.matches('section, form, details, div')) {
      tag.classList.add('condition-block');
      node.prepend(tag);
    } else if (node.matches('input, textarea')) {
      tag.classList.add('condition-block');
      node.before(tag);
    } else node.append(tag);
  }
  for (const node of main.querySelectorAll('a, button, form')) {
    for (const attr of ['href', 'target', 'action', 'formaction']) node.removeAttribute(attr);
  }
  let summary = null;
  if (proposal) {
    const { edits, required, layouts } = proposal;
    const perCard = Object.fromEntries(cards.map(card => [card.id, {
      name: cardNames[card.id], beforeWords: 0, afterWords: 0, beforeRows: new Set(), afterRows: new Set(),
    }]));
    const create = (tag, className, text) => {
      const el = doc.createElement(tag);
      el.className = className;
      el.textContent = text;
      return el;
    };
    for (const { line, marker, entry } of nodes) {
      const stats = perCard[entry.card];
      const before = row(line);
      stats.beforeRows.add(before);
      stats.beforeWords += entry.words;
      const keep = entry.i18nKeys.some(key => required.includes(key)) ||
        /\b(?:leaves? the PC|Cloud adds a round trip|paid tier|per 1M tokens|out of credits|no .* key|subscription in the PC|provider terms|requires permission)\b/i.test(entry.text);
      const key = entry.i18nKeys.find(key => Object.hasOwn(edits, key));
      const after = key && (!keep || edits[key]) ? edits[key] : entry.text;
      if (keep && !afterLayout) line.append(create('small', 'required', '(kept: required)'));
      if (after !== entry.text && !line.matches('input, textarea')) {
        const previous = create('del', 'old', entry.text);
        const decorations = [...line.children].filter(child => child.matches('.condition, .required'));
        line.classList.add('prop-review');
        if (afterLayout) line.textContent = after;
        else line.replaceChildren(marker, previous, ...(after ? [create('span', 'new', after)] : []), ...decorations);
      }
      if (after) {
        stats.afterWords += wordCount(after);
        const compact = line.closest('.print-options, .seg, [role=group]:has(.check), .doc-actions, .btns');
        stats.afterRows.add(compact || before);
      }
    }
    for (const card of cards) {
      const layout = layouts[card.id];
      if (layout?.note && !afterLayout) card.prepend(create('p', 'change-note', layout.note));
      if (!afterLayout || !layout?.advanced || card.querySelector('.settings-advanced')) continue;
      const elements = [...new Set(layout.advanced.flatMap(selector => [...card.querySelectorAll(selector)]))];
      if (!elements.length) continue;
      const advanced = create('details', 'advanced', '');
      advanced.open = true;
      advanced.append(create('summary', '', 'Advanced'));
      elements[0].before(advanced);
      advanced.append(...elements);
    }
    if (afterLayout) {
      for (const element of main.querySelectorAll('.print-options, .print-hud-options, .print-variant, .print-alternates, .marker, .condition')) {
        element.remove();
      }
      for (const element of main.querySelectorAll('p.prop-review:empty')) element.remove();
      const language = main.querySelector('#lang-card');
      if (language) {
        main.querySelector('#appearance-card').append(language.querySelector('#set-language-fold'));
        language.remove();
      }
      main.querySelector('#markets-providers > div:has(> label.check)')?.classList.add('after-choice');
      for (const element of main.querySelectorAll('[id], [for], [aria-controls], [aria-labelledby], [aria-describedby]')) {
        for (const attribute of ['id', 'for', 'aria-controls', 'aria-labelledby', 'aria-describedby']) {
          if (element.hasAttribute(attribute)) {
            element.setAttribute(attribute, element.getAttribute(attribute).split(/\s+/).map(id => 'after-' + id).join(' '));
          }
        }
      }
      const after = create('section', '', '');
      after.id = 'after-page-settings';
      after.append(...main.childNodes);
      return after.outerHTML;
    }

    const table = create('table', 'stats', '');
    const headings = ['Card', 'Words before', 'Words after', 'Rows before', 'Rows after'];
    const trHead = table.createTHead().insertRow();
    trHead.append(...headings.map(text => create('th', '', text)));
    const body = table.createTBody();
    const totals = [0, 0, 0, 0];
    const byCard = [];
    for (const [id, stats] of Object.entries(perCard)) {
      const nums = [stats.beforeWords, stats.afterWords, stats.beforeRows.size, stats.afterRows.size];
      nums.forEach((value, index) => { totals[index] += value; });
      byCard.push({ card: id, wordsBefore: nums[0], wordsAfter: nums[1], rowsBefore: nums[2], rowsAfter: nums[3] });
      const name = id === 'lang-card' ? stats.name + ' (in Appearance)' : stats.name;
      body.insertRow().append(...[name, ...nums].map(text => create('td', '', text)));
    }
    const last = table.createTFoot().insertRow();
    last.append(...['Total', ...totals].map(text => create('th', '', text)));
    const intro = create('p', 'stats', 'Red strikeouts show proposed cuts. Blue text shows suggested wording. Margin notes describe layout changes. Counts show the effect of the proposal with all folds open.');
    summary = { html: intro.outerHTML + table.outerHTML, byCard,
      wordsBefore: totals[0], wordsAfter: totals[1], rowsBefore: totals[2], rowsAfter: totals[3] };
  }
  return { markup: main.outerHTML, blocks: metadata, cards: cardNames, logicalRows, summary };
}

const recommendation = {
  edits: {
    demoKept: 'Turn off Demo mode to restore your pairing. Saving a new code replaces it.',
    demoNoSlot: 'Turn off Demo mode to pair this phone.',
    pairHelp: 'In the HUD Desk folder on your PC, run npm run pair to copy the pairing code. Setup guide',
    readerSettingsNote: 'Background and Halo apply to pixel fonts.',
    extraDimmingNote: 'Darkens HUD Desk text beyond the Even app’s brightness setting.',
    extraDimmingNativeHint: 'Native has 4 levels. Pixel fonts dim further.',
    glassesPreviewNote: 'Native text is approximate. The preview omits the long-press menu and cursor.',
    hudStartNote: 'On: double-click from a module to return to the HUD. Off: start at the module list. Double-click on the start screen to close. Esc or Ctrl+0 opens the HUD.',
    hudSlotsNote: 'Changes appear on the glasses immediately and are saved on this phone.',
    keyAwakeNote: 'The screen stays on for 10 minutes after your last key. Locking the phone stops the keys.',
    localCloudIntro: 'Choose where each task runs. Cloud errors do not switch the task to another engine.',
    calIntro: 'AI Chat reads enabled calendars for the last 7 and next 30 days, only when Calendar is on in that chat. A cloud engine receives calendar data only when you select it for that chat.',
    calApiOff: 'Enable the Google Calendar API for this sign-in under Google Cloud → APIs & Services → Library. Then run:',
    calReadOnly: 'To grant permission to add events, run the command again and tick every box.',
    calNoAccounts: 'Connect Gmail in Email accounts first.',
    mailAccountsNote: '',
    mailAddRun: 'Run on your PC in the HUD Desk folder. Use a unique account name.',
    libraryFoldersNote: 'On the glasses, go to Reader → Browse PC folders. Files convert only when you open them. HUD Desk does not change files in these folders.',
    newsFeedsNote: 'Read feed articles in Reader → News. Each article fetch loads one page in the PC’s Chrome using your login.',
    newsModeNote: 'For metered sites, choose “When I open it” so preloading uses none of your allowance.',
    readerSendIntro: 'A Chrome bookmark sends the current page to Reader. HUD Desk sends what Chrome shows and never completes a verification check for you.',
    readerSendStep2: 'Set its URL to the code below. Name it HUD Desk.',
    readerSendStep3: 'On the page, type HUD Desk in Chrome’s address bar and choose the bookmark.',
    readerSendNewKeyNote: 'Replacing the key disables all older bookmarks, the Android share app and the Chrome extension. Set them up again with the new code.',
    readerSendKeyNote: 'The key can add pages and links and list, claim or report Chrome jobs. It cannot read Reader. Chrome may sync bookmarks to your Google account. If sending is blocked, copy and paste the page text.',
    readerShareIntro: 'Adds HUD Desk to Android’s share sheet. Your PC fetches shared links.',
    readerShareStep3: 'Choose Share → HUD Desk in any app.',
    readerExtIntro: 'Send a page or link from Chrome on your PC, including pages the bookmark cannot send.',
    readerExtUpdate: 'After updating the bridge, reload the extension in chrome://extensions.',
    readerBrowserHelp: 'Enter one domain per line. Parent domains include subdomains. Allow each site in the extension. Leave blank to use the bridge for every link.',
    phoneCopyNote: 'Offline documents and news stay in the Even app’s storage on this phone. They are sent nowhere.',
    languageNote: 'Also changes the glasses’ menu language.',
    settingsVoiceNote: '',
  },
  required: [
    'pairHelp', 'demoKept', 'localCloudIntro', 'aiKeyLabel', 'aiKeyFromPhone', 'aiKeyFromFile', 'aiKeyMissing',
    'aiOllamaNoCredits', 'aiOllamaWebCost', 'aiOpenRouterWebCost', 'aiGeminiGroundingPrice', 'aiPricePerMillion',
    'aiPriceInput', 'aiPriceOutput', 'aiGeminiPaidOnly', 'aiModelFree', 'calIntro', 'calNotConnected', 'calSignInAgain',
    'calApiOff', 'calReadOnly', 'calReadOnlyTag', 'mailSignatureNote', 'mailNeedsSignIn', 'mailImapNeedsSignIn',
    'readerPdfLocalNote', 'readerPdfTextNote', 'readerPdfClaudeNote', 'readerPdfCodexNote', 'readerPdfProxy',
    'readerPdfDirect', 'readerPdfProxyInvalid', 'readerFolderHidden',
    'readerFolderRoot', 'readerFolderProfile', 'readerFolderProfileData', 'readerFolderRepo', 'readerFolderSystem',
    'readerFolderLink', 'libraryFoldersNote', 'libraryRemoveNote', 'exportFolderInsideReader', 'newsFeedsNote', 'newsModeNote', 'newsPaywallNote',
    'newsMeterExhausted', 'newsNoChrome', 'readerSendIntro', 'readerSendNewKeyNote', 'readerSendNewKeyDone',
    'readerSendKeyNote', 'readerShareIntro', 'readerShareStep1', 'readerExtStep3', 'readerBrowserHelp',
    'readerBrowserSaved', 'phoneCopyNote', 'phoneCopyClearAsk', 'phoneCopyOver', 'marketsOwnKeysNote',
    'mailAddGmail', 'mailAddYahoo', 'mailAddIcloud', 'mailAddAol', 'mailAddFastmail', 'mailAddImap',
    'newsNoChrome', 'translateNote', 'chatTranslateUnavailable', 'localCloudVoiceModelNeed', 'localCloudVoiceModelPlace',
  ],
  layouts: {
    'conn-card': { note: 'Keep the connection and Demo switch up front. Put pairing fields and bridge notices in Advanced.',
      advanced: ['#conn', '#bridge-update-notice'] },
    'appearance-card': { note: 'Show theme choices in one row and put Language in this card.' },
    'reader-card': { note: 'Put each short choice beside its label. Group Background and Halo under Advanced.',
      advanced: ['label:has(#reader-background)', 'label:has(#reader-halo)'] },
    'glasses-preview-card': { note: 'Put scene choices on one line where they fit.' },
    'hud-card': { note: 'Keep the start switch and style first. Put slot editing and reset in Advanced.',
      advanced: ['#hud-slots', '#hud-reset'] },
    'keyboard-card': { note: 'Put wake-method status and the red keyboard warning switch in Advanced.',
      advanced: ['#key-awake-status', 'label:has(#key-warn)'] },
    'ai-card': { note: 'Put model and effort choices beside their labels. Keep a fold for each engine.' },
    'calendar-card': { note: 'Keep calendar switches and the default picker first. Put time-zone diagnostics in Advanced.', advanced: ['#calendar-zones'] },
    'mail-accounts-card': { note: 'Keep mailbox selection and signature first. Put Add a mailbox in Advanced.', advanced: ['details'] },
    'reader-settings-card': { note: 'Keep Reader folders, PDF conversion and News up front. Put offline storage, export and browser setup in Advanced.',
      advanced: ['#offline-copy', '#export-folder', '#send-pages'] },
    'markets-settings-card': { note: 'Put short source choices on shared lines. Keep provider terms with the key fields.' },
    'help-card': { note: 'Put Diagnostics in Advanced.', advanced: ['details:has(#diag)'] },
  },
};

function sourceMap(blocks) {
  const dictionary = 'app/src/i18n/en.ts';
  const files = ['app/index.html', ...readdirSync(join(app, 'src'), { recursive: true })
    .filter(file => file.endsWith('.ts') && !file.startsWith('i18n' + sep))
    .map(file => 'app/src/' + file.replaceAll('\\', '/')), 'bridge/reader-news.mjs'];
  const lines = new Map([...files, dictionary].map(file => [file, read(file).split(/\r?\n/)]));
  const byCard = {
    'conn-card': ['main', 'phone'], 'appearance-card': ['theme', 'main'], 'reader-card': ['main', 'phone', 'fine-text'],
    'glasses-preview-card': ['main', 'glasses-strip'], 'hud-card': ['hud-home/phone-hud', 'main'],
    'keyboard-card': ['main', 'key-awake'], 'local-cloud-ai-card': ['phone-local-cloud-ai', 'demo'],
    'ai-card': ['phone', 'ai-ui', 'demo'], 'calendar-card': ['phone-calendar'],
    'mail-accounts-card': ['phone', 'demo'], 'chat-settings-card': ['phone'],
    'reader-settings-card': ['reader-folder', 'phone-library', 'phone-news', 'reader-news', 'reader-send', 'phone-offline', 'phone', 'reader-module', 'demo'],
    'markets-settings-card': ['phone-markets', 'markets', 'markets-desk'], 'lang-card': ['i18n', 'main'], 'help-card': ['main', 'phone', 'share'],
  };
  const locate = (file, test) => {
    const index = lines.get(file)?.findIndex(test) ?? -1;
    return index < 0 ? null : { file, line: index + 1 };
  };
  return blocks.map(block => {
    const id = block.selector?.match(/^#([\w-]+)$/)?.[1];
    const candidates = (byCard[block.card] ?? ['phone']).map(name => 'app/src/' + name + '.ts').filter(file => lines.has(file));
    if (block.selector === 'news-preset') candidates.unshift('bridge/reader-news.mjs');
    const keys = block.i18nKeys;
    const translations = keys.map(key => ({ key, ...locate(dictionary, line => line.trimStart().startsWith(key + ':')) }));
    const exact = line => keys.some(key => line.includes(`'${key}'`) || line.includes(`"${key}"`)) ||
      (block.text.length > 3 && line.includes(block.text));
    const html = locate('app/index.html', line => id && line.includes(`id="${id}"`) && exact(line));
    const dynamic = [html, ...candidates.map(file => locate(file, line => !line.trimStart().startsWith('//') && exact(line)))].filter(Boolean);
    const htmlAnchor = id && locate('app/index.html', line => line.includes(`id="${id}"`));
    const dynamicAnchor = id && candidates.map(file => locate(file, line => !line.trimStart().startsWith('//') && line.includes(`'${id}'`))).find(Boolean);
    const fallback = candidates[0] ? { file: candidates[0], line: 1 } : null;
    return { ...block, translations, source: dynamic[0] || dynamicAnchor || htmlAnchor || fallback, relatedSources: dynamic.slice(1) };
  });
}

function inlineAssets(source) {
  const types = { '.woff2': 'font/woff2', '.png': 'image/png', '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml' };
  const encoded = new Map();
  return source.replace(/url\((?:"([^"]*)"|'([^']*)'|([^\s)]+))\)/g, (full, double, single, bare) => {
    const url = (double ?? single ?? bare).replace(/^&quot;|&quot;$/g, '');
    if (url.startsWith('data:')) return full;
    const file = resolve(buildDir, '.' + new URL(url, 'http://127.0.0.1/').pathname);
    if (!file.startsWith(buildDir + sep) || !types[extname(file)] || !existsSync(file)) {
      throw new Error('Cannot embed replica asset ' + url);
    }
    if (!encoded.has(file)) encoded.set(file, readFileSync(file).toString('base64'));
    return `url(data:${types[extname(file)]};base64,${encoded.get(file)})`;
  });
}

function page(title, markup, snapshot, route, summary = '', after = '') {
  const appCss = inlineAssets(snapshot.css + (after ? '\n' + snapshot.afterCss : ''));
  const phone = inlineAssets(snapshot.header + snapshot.legend + markup + snapshot.nav);
  return `<!doctype html>
<html lang="en" data-theme="light"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:; form-action 'none'; base-uri 'none'">
<title data-print="${route}">${title}</title><style>${appCss}\n${css}</style></head><body${summary ? ' class="proposal"' : ''}>
${summary ? '<header class="review-head"><h1>' + title + '</h1>' + summary + '</header>' : ''}
<div class="print-phone">${phone}</div>
${after ? '<header class="review-head after-head"><h2>After</h2><p>Compact layout preview with the proposed wording. Advanced folds are open for review.</p></header><div class="print-phone after">' + inlineAssets(after) + '</div>' : ''}
</body></html>\n`;
}

async function finishReplica(browser, origin, route, html, pdf) {
  writeFileSync(join(buildDir, route), html);
  await browser.send('Page.navigate', { url: origin + '/' + route });
  await waitFor(browser, `title[data-print="${route}"]`);
  const replica = await browser.evaluate(async () => {
    await document.fonts.ready;
    const phone = document.querySelector('.print-phone');
    const right = phone.getBoundingClientRect().right;
    const context = document.createElement('canvas').getContext('2d');
    for (const control of document.querySelectorAll('.print-phone select:not(.pick-row > select), .print-phone input:not([type=checkbox],[type=radio],[type=range])')) {
      const text = control.selectedOptions?.[0]?.textContent || control.value || control.placeholder;
      const style = getComputedStyle(control);
      const budget = control.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight) - 4;
      if (!text || budget <= 0 || !context) continue;
      context.font = style.font;
      const measured = context.measureText(text).width;
      if (measured > budget) control.style.fontSize = Math.max(8.5, parseFloat(style.fontSize) * budget / measured) + 'px';
    }
    const offsetLeft = (node, target) => {
      const parent = node.offsetParent;
      const origin = parent ? parent.getBoundingClientRect().left + parent.clientLeft : 0;
      node.style.left = (target - origin) + 'px';
    };
    // Absolute badges keep their static vertical positions as Chrome paginates each card.
    // The narrow lanes keep badges legible when several options share one line.
    const markers = [...phone.querySelectorAll('.marker')].map(node => ({ node, top: node.getBoundingClientRect().top }));
    markers.sort((a, b) => a.top - b.top);
    const lanes = [];
    let maxLanes = 0;
    for (const { node, top } of markers) {
      let lane = lanes.findIndex(bottom => bottom <= top);
      if (lane === -1) lane = lanes.length;
      lanes[lane] = top + 12;
      maxLanes = Math.max(maxLanes, lane + 1);
      offsetLeft(node, right + 5 + lane * 33);
    }
    for (const note of phone.querySelectorAll('.change-note')) {
      offsetLeft(note, right + 143);
    }
    const main = phone.querySelector('main');
    const controls = [...main.querySelectorAll('button, input, textarea, select')];
    const hidden = controls.filter(node => !node.getClientRects().length);
    const selectRows = controls.filter(node => node.matches('.pick-row > select'));
    const missingDisplay = selectRows.filter(node => !node.parentElement.querySelector('.chev') ||
      (!node.parentElement.querySelector('.row-v')?.textContent.trim() && node.options.length));
    const missingLists = controls.filter(node => node.tagName === 'SELECT' && (!node.options.length ||
      (!node.hasAttribute('data-print-options-omitted') &&
       !main.querySelector(`[data-print-options="${node.dataset.printPicker}"]`))));
    const describe = list => list.map(node => node.id || node.getAttribute('aria-label') || node.textContent.trim());
    const outOfPhone = controls.filter(node => {
      const rect = node.getBoundingClientRect();
      return rect.width && rect.right > right + 1;
    });
    return { html: '<!doctype html>\n' + document.documentElement.outerHTML + '\n',
      counts: { controls: controls.length, selects: main.querySelectorAll('select').length,
        toggles: main.querySelectorAll('input[role=switch]').length, markers: markers.length,
        buttons: main.querySelectorAll('button').length, maxLanes },
      hidden: describe(hidden), missingDisplay: describe(missingDisplay),
      missingLists: describe(missingLists), outOfPhone: describe(outOfPhone) };
  });
  if (replica.hidden.length || replica.missingDisplay.length || replica.missingLists.length || replica.outOfPhone.length) {
    const { html: _html, ...problems } = replica;
    throw new Error('Incomplete replica: ' + JSON.stringify(problems));
  }
  if (pdf) {
    const result = await browser.send('Page.printToPDF', { preferCSSPageSize: true, printBackground: true });
    writeFileSync(pdf, Buffer.from(result.data, 'base64'));
  }
  console.log(JSON.stringify(replica.counts));
  return replica.html;
}

let server;
let browser;
try {
  await build();
  server = await serve();
  const origin = `http://127.0.0.1:${server.address().port}`;
  browser = await launchBrowser(origin);
  const snapshot = await capture(browser, origin);
  const plain = await browser.evaluate(annotate, snapshot, null);
  const blocks = sourceMap(plain.blocks);
  const stats = { cards: Object.keys(plain.cards).length, blocks: blocks.length, rows: plain.logicalRows,
    words: blocks.reduce((sum, block) => sum + block.words, 0),
    longest: [...blocks].sort((a, b) => b.words - a.words).slice(0, 10).map(({ marker, words }) => ({ marker, words })) };
  if (stats.cards < 14 || stats.blocks < 250 || blocks.some(block => !block.source)) {
    throw new Error('Incomplete Settings printout: ' + JSON.stringify(stats));
  }
  mkdirSync(out, { recursive: true });
  const html = page(afterReview ? 'HUD Desk Settings after pen review' : 'HUD Desk Settings', plain.markup, snapshot, 'print.html');
  const saveOriginal = !flags.includes('--recommended') || !existsSync(filename('json'));
  if (saveOriginal) {
    const finished = await finishReplica(browser, origin, 'print.html', html, flags.includes('--pdf') ? filename('pdf') : null);
    writeFileSync(filename('html'), finished);
    if (!afterReview) writeFileSync(filename('json'), JSON.stringify({ stats, cards: plain.cards, blocks }, null, 2) + '\n');
  } else {
    const original = JSON.parse(readFileSync(filename('json'), 'utf8'));
    if (original.blocks.map(block => block.text).join('\0') !== blocks.map(block => block.text).join('\0')) {
      throw new Error('The saved original came from a different Settings snapshot. Regenerate it before making the proposal.');
    }
  }
  console.log(JSON.stringify(stats));
  if (flags.includes('--recommended')) {
    const proposed = await browser.evaluate(annotate, snapshot, recommendation);
    if (proposed.blocks.map(block => block.text).join('\0') !== plain.blocks.map(block => block.text).join('\0')) {
      throw new Error('Proposal markers no longer match the original.');
    }
    const { html: table, ...summary } = proposed.summary;
    const proposalFile = ext => join(out, 'hud-desk-settings-recommended.' + ext);
    const after = await browser.evaluate(annotate, snapshot, recommendation, true);
    const proposalHtml = page('HUD Desk Settings proposal', proposed.markup, snapshot, 'proposal.html', table, after);
    const finished = await finishReplica(browser, origin, 'proposal.html', proposalHtml, flags.includes('--pdf') ? proposalFile('pdf') : null);
    writeFileSync(proposalFile('html'), finished);
    console.log(JSON.stringify(summary));
  }
} finally {
  if (browser) await browser.close();
  if (server) server.close();
  rmSync(scratch, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 });
}
