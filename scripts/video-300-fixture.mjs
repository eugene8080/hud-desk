// Store/Demo fixture serving tag v1.0.300 (commit 4e6d481) for the 1.0.300 promo videos.
// Wraps the exact v1.0.300 app/ source from a clean detached checkout (default: .local/v1.0.300-src)
// without modifying the tag worktree. Every screen shows invented Demo/store data only; adds the
// synthetic Bloomberg provider option to capabilities/settings so phone Settings > Markets shows
// both the free Twelve Data + FMP phone sources (no PC needed) and Bloomberg (through your PC).
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const repoRoot = fileURLToPath(new URL('..', import.meta.url));
const v300Root = resolve(process.env.V300_SRC || join(repoRoot, '.local', 'v1.0.300-src'));
if (!existsSync(join(v300Root, 'app', 'app.json'))) {
  throw new Error(`Missing v1.0.300 worktree at ${v300Root}. Create with: git worktree add --detach .local/v1.0.300-src v1.0.300`);
}
const version = JSON.parse(readFileSync(join(v300Root, 'app', 'app.json'), 'utf8')).version;
if (version !== '1.0.300') {
  throw new Error(`Expected v1.0.300 at ${v300Root}, got ${version}`);
}

const { createServer } = await import(pathToFileURL(join(v300Root, 'app', 'node_modules', 'vite', 'dist', 'node', 'index.js')).href);
const { createImaging } = await import(pathToFileURL(join(v300Root, 'bridge', 'image.mjs')).href);

// Reuse the exact store-preview fixture data from v1.0.300, adding only the synthetic
// Bloomberg provider entry to capabilities & api.markets.settings() so Settings > Markets
// renders the real 1.0.300 four-radio picker while Demo mode keeps every quote/chart invented.
const assetsDir = join(v300Root, '.local', 'store-assets');
const sampleNow = Date.now();
const samples = [
  { handle: 'store-a12c34', title: 'Polish search UI', agent: 'cursor', state: 'busy', workspaceId: 'site', workspaceName: 'website' },
  { handle: 'store-b56d78', title: 'Review project', agent: 'pi', state: 'idle', workspaceId: 'docs', workspaceName: 'docs' },
  { handle: 'store-c90e12', title: 'Nightly sync retries', agent: 'claude', state: 'idle', unread: true, workspaceId: 'glass', workspaceName: 'orca-glass', finishedAt: sampleNow - 4 * 60000 },
  { handle: 'store-d34f56', title: 'Simplify sign-in', agent: 'codex', state: 'idle', unread: true, workspaceId: 'app', workspaceName: 'sample-app', needsYouAt: sampleNow - 2 * 60000 },
  { handle: 'store-e78a90', title: 'Retry the sync', agent: 'opencode', state: 'busy', workspaceId: 'app', workspaceName: 'sample-app' },
  { handle: 'store-f12g34', title: 'Architecture map', agent: 'openclaude', state: 'idle', workspaceId: 'glass', workspaceName: 'orca-glass' },
  { handle: 'store-g56h78', title: 'API sketch', agent: 'claude', state: 'busy', workspaceId: 'archive', workspaceName: 'archive' },
];
const workspaces = [
  { id: 'app', name: 'sample-app', lastActivityAt: 500 },
  { id: 'glass', name: 'orca-glass', lastActivityAt: 400 },
  { id: 'site', name: 'website', lastActivityAt: 300 },
  { id: 'docs', name: 'docs', lastActivityAt: 200 },
  { id: 'archive', name: 'archive', lastActivityAt: 100 },
];
const choiceText = [
  '/ The nightly sync stops when the vendor rate-limits us. Make it retry.',
  '> I read src/sync.ts and the vendor docs: they answer 429 with a Retry-After header.',
  '  There are a few ways to retry, and they change how long a run can take.',
].join('\n');
const choiceMenu = {
  id: 'store-choice-1',
  question: 'Which approach should I take for the retry logic?',
  options: [
    { value: '1', label: 'Exponential backoff with jitter' },
    { value: '2', label: 'Fixed delay between tries' },
    { value: '3', label: 'Queue and retry later' },
    { value: '4', label: 'Type something' },
    { value: '5', label: 'Chat about this option' },
  ],
};
const tableText = '/ Plan the rollout steps.\n> Here is a compact checklist:\n  | Step        | Owner  | Status |\n  |-------------|--------|--------|\n  | Unit tests  | Agent  | Pass   |\n  | Docs update | You    | Ready  |\n  | Beta upload | Script | Done   |';
const byHandle = {
  'store-a12c34': { text: tableText, model: 'Composer 2.5', menu: null, progress: 'Editing files' },
  'store-b56d78': { text: tableText, model: 'Qwopus-Pi-128k', menu: null },
  'store-c90e12': { text: choiceText, model: 'Opus 5.5', menu: choiceMenu },
  'store-d34f56': { text: tableText, model: 'GPT-6.1-Sol low', menu: null },
  'store-e78a90': { text: tableText, model: 'Qwopus3.8-27B-Coder-Flash', menu: null, progress: 'Running tests' },
  'store-f12g34': { text: tableText, model: 'GPT-5.6 Sol high', menu: null },
  'store-g56h78': { text: tableText, model: 'Opus 5.5', menu: null, progress: 'Editing files' },
};
const working = new Set(['store-a12c34', 'store-e78a90', 'store-g56h78']);
const limit = (usedPercent, minutes) => ({ usedPercent, resetsAt: Date.now() + minutes * 60000, computerResetDescription: 'Fri 9:00 AM', resetDescription: 'Fri 9:00 AM' });
const usage = {
  codex: { provider: 'codex', status: 'ok', session: limit(18, 135), weekly: limit(35, 6120) },
  claude: { provider: 'claude', status: 'ok', session: limit(12, 180), weekly: limit(28, 4320) },
  cursor: { provider: 'cursor', status: 'ok', monthly: limit(24, 20160) },
};

const imaging = createImaging({});
const fractalBytes = readFileSync(join(assetsDir, 'fractal.png'));
const fractalFit = await imaging.render('fractal', async () => fractalBytes, { view: 'fit' });
const readout = readFileSync(join(assetsDir, 'fractal-readout.txt'), 'utf8');

const now = Date.now();
const mailThreads = [
  { account: 'work', id: 'markets', from: 'Market Desk', subject: 'Evening wrap: Nimbus back above its offer price', date: now - 12 * 60000, unread: true, count: 1 },
  { account: 'work', id: 'news', from: 'Field Notes Daily', subject: 'Morning briefing', date: now - 25 * 60000, unread: true, count: 1 },
  { account: 'work', id: 'plan', from: 'Workshop Desk', subject: 'Workshop schedule for Thursday', date: now - 3 * 3600000, unread: true, count: 2, hasPdf: true },
  { account: 'work', id: 'pack', from: 'Trail Team', subject: 'Revised packing list', date: now - 7 * 3600000, unread: false, count: 1 },
];
const mailText = {
  news: 'Field Notes Daily\n[[img:0]]\nGood morning. This week: a fractal to stare at, the new trail map, and the spring workshop list is open.\n\nToday\n• Trail map: corrected routes for the east loop\n• Workshop sign-ups close on Friday\n• Volunteer meeting at 4 pm',
  markets: 'Market Desk\nNimbus Robotics finished its second week of trading at $44.70, back above its $40 offer price after closing below it on Mar. 10.',
  plan: 'Hi all,\n\nThursday runs 9:00 to 15:00 at the field station.',
};
const chats = [
  { id: 'jo', title: 'Jo', date: now - 6 * 60000, unread: true, unreadCount: 1, network: 'WhatsApp' },
  { id: 'site', title: 'Renovation: House B', date: now - 20 * 60000, unread: true, unreadCount: 3, network: 'WhatsApp' },
  { id: 'trail', title: 'Trail work', date: now - 2 * 3600000, unread: true, unreadCount: 1, network: 'Signal', hasPdf: true },
  { id: 'reading', title: 'Reading group', date: now - 5 * 3600000, unread: false, network: 'Telegram' },
];
const siteList = 'Site walk notes\n• 2/F 走廊窗好緊, 開唔到\n• G/F 廚房窗要換鉸\n• 1/F corridor window - cannot tilt\n• LG/F 泳池門鎖唔到';
const siteLines = [null, '2/F corridor window is very tight, cannot be opened', 'G/F kitchen window needs new hinges', null, 'LG/F pool door cannot be locked'];
const chatMessages = {
  jo: [
    { id: 'j1', own: false, from: 'Jo', date: now - 41 * 60000, text: 'Hey! What are you up to this weekend?' },
    { id: 'j2', own: true, from: '', date: now - 38 * 60000, text: 'Finishing a project on Friday, then nothing. You?' },
    { id: 'j3', own: false, from: 'Jo', date: now - 35 * 60000, text: 'Same. Coffee on Saturday?' },
  ],
  site: [
    { id: 's1', own: true, from: '', date: now - 40 * 60000, text: 'Can you list what still needs fixing?' },
    { id: 's2', own: false, from: 'Site team', date: now - 20 * 60000, text: siteList },
  ],
};
const harbourStory = [
  '# Harbour council backs the new ferry timetable', '', 'The Harbour Ledger | staff report', '',
  'PORT ALDER - The council voted 7 to 2 on Monday to run the evening ferry every twenty minutes from March, ending a three-year wait for commuters on the north shore.',
  '', 'Councillors said the longer service pays for itself within two years. A second boat joins the route in February.',
  '', '> "People plan their whole evening around the last ferry," said one councillor. "That should stop."',
  '', 'Fares stay the same. The council will review ridership in the autumn.',
].join('\n');
const readerItems = [
  { id: 'harbour-1', title: 'Harbour council backs the new ferry timetable', kind: 'article', source: 'link', addedAt: now - 15 * 60000, status: 'ready', engine: 'readability', opened: false, position: 0, length: harbourStory.length },
  { id: 'handbook', title: 'Field station handbook', kind: 'pdf', source: 'folder', addedAt: now - 2 * 3600000, status: 'ready', engine: 'marker', opened: true, position: 0, length: 420 },
];
const aiEngines = [
  { id: 'local', model: 'qwen3:32b', models: ['qwen3:32b'], available: true, web: true, webEnabled: true },
  { id: 'claude', model: 'sonnet', models: ['sonnet', 'opus'], available: true, web: true, webEnabled: true },
  { id: 'codex', model: 'auto', models: [], available: true, web: true, webEnabled: true },
  { id: 'cursor', model: 'auto', models: [], available: true, web: true, webEnabled: true },
  { id: 'antigravity', model: 'auto', models: ['auto'], available: true, web: true, webEnabled: true },
  { id: 'openrouter', model: 'deepseek/deepseek-chat', models: [], available: true, web: true, webEnabled: false },
  { id: 'gemini', model: 'gemini-flash-lite-latest', models: ['gemini-flash-lite-latest'], available: true, web: true, webEnabled: true },
];
const aiChats = [
  { id: 'concerts', item: null, title: 'Concerts in the next two months', engine: 'claude', model: 'sonnet', updatedAt: now - 45 * 60000, working: false, unread: true, repliedAt: now - 45 * 60000, history: [
    { role: 'user', content: 'Find me concerts in my area coming up in the next two months.' },
    { role: 'assistant', content: 'Four concerts near you:\n- Sat 5 Dec · Harbour Strings ($35)\n- Fri 11 Dec · Low Tide Trio ($28)\n- Sat 9 Jan · Northline ($45)\n- Sun 24 Jan · City Youth Orchestra ($20)' },
  ] },
  { id: 'trail-sum', item: { kind: 'reader', id: 'harbour-1' }, title: 'Evening ferry summary', engine: 'local', model: 'qwen3:32b', updatedAt: now - 14 * 60000, working: false, unread: false, repliedAt: now - 14 * 60000, history: [
    { role: 'user', content: 'Summarize this story.' },
    { role: 'assistant', content: 'The council approved 20-minute evening ferries starting March, adding a leased second boat in February.' },
  ] },
];
const aiSummaries = aiChats.map(({ history, ...rest }) => rest);
const aiSettings = { engines: aiEngines, keySources: { openrouter: 'file', gemini: 'phone', local: 'phone' }, ollamaWebNeedsCredits: false };

// Synthetic Bloomberg provider descriptor so phone Settings > Markets shows all four 1.0.300 sources
// (Twelve Data + FMP, FMP, Twelve Data, Bloomberg through your PC) while Demo mode serves 100% invented Demo data.
const BLOOMBERG_DESCRIPTOR = {
  id: 'bloomberg',
  name: 'Bloomberg',
  source: 'Bloomberg',
  delayNote: 'Delayed or real-time per your Bloomberg Terminal entitlements.',
  where: 'bridge',
  company: true,
  intraday: true,
};

const api = `
import { DEMO_MARKETS_PROVIDER, demoMarkets } from '/src/markets-demo.ts';
import { parseCompanyAnswer } from '/src/markets-company.ts';
import { parseIntradayAnswer } from '/src/markets-intraday.ts';
const BLOOMBERG = ${JSON.stringify(BLOOMBERG_DESCRIPTOR)};
const marketQuery = (symbol, provider, options) => new URLSearchParams(Object.assign({}, symbol ? { symbol } : {}, provider ? { provider } : {}, options && options.refresh ? { refresh: '1' } : {}));
const byHandle = ${JSON.stringify(byHandle)};
const working = new Set(${JSON.stringify([...working])});
const aiSettings = ${JSON.stringify(aiSettings)};
const aiSummaries = ${JSON.stringify(aiSummaries)};
const aiChats = ${JSON.stringify(aiChats)};
const fractalFit = ${JSON.stringify(fractalFit)};
const readout = ${JSON.stringify(readout)};
export const setDemo=()=>{}, setApiLang=()=>{}, setConnection=()=>{};
export const isAiHandle = handle => handle.startsWith('ai:');
export const currentBase = () => 'store preview (sample data)';
export const api = {
  threads: async () => ${JSON.stringify(samples)},
  thread: async handle => { const row = byHandle[handle] || byHandle['store-d34f56']; return { text: row.text, menu: row.menu ?? null, progress: row.progress ?? '', model: row.model }; },
  history: async handle => { const row = byHandle[handle] || byHandle['store-d34f56']; return { text: row.text, source: 'codex-transcript', model: row.model }; },
  activity: async handle => ({ state: working.has(handle) ? 'working' : 'waiting', elapsedSeconds: working.has(handle) ? 83 : null }),
  health: async () => ({ ok: true }),
  diagPage: async line => { console.log('Store preview: page rejected:', line); return { ok: true }; },
  capabilities: async () => ({
    voice: true, images: true, imageRead: true, imageLabels: true,
    modules: ['coding', 'email', 'chat', 'reader', 'ai', 'markets'],
    ai: ${JSON.stringify(aiEngines.map(e => e.id))},
    chatFeatures: { transcribe: true, translate: true },
    readerEngines: { text: true, marker: true, claude: true, codex: true },
    readerArchive: true, readerPage: true, readerDelete: true, readerFiles: true,
    readerPdfEngines: ['local', 'text', 'ask', 'claude', 'codex'],
    readerCloudProxy: { proxy: null, from: 'none' },
    readerExport: true, readerLibrary: true, readerNews: 1,
    chatShare: true, chatSort: ['recent', 'unread'], codingSort: ['recent', 'activity'], aiCalendar: false,
    markets: { providers: [DEMO_MARKETS_PROVIDER, BLOOMBERG] },
  }),
  markets: {
    settings: async () => {
      const s = demoMarkets('GET', '/api/markets/settings', new URLSearchParams(), {});
      return { ...s, watchlists: { ...s.watchlists, bloomberg: [...s.watchlist] }, providers: [...s.providers, BLOOMBERG] };
    },
    saveSettings: async body => {
      const s = demoMarkets('POST', '/api/markets/settings', new URLSearchParams(), body || {});
      return { ...s, watchlists: { ...s.watchlists, bloomberg: [...s.watchlist] }, providers: [...s.providers, BLOOMBERG] };
    },
    quotes: async (provider, options) => {
      const q = demoMarkets('GET', '/api/markets/quotes', marketQuery(undefined, provider, options), {});
      return provider ? { ...q, provider } : q;
    },
    detail: async (symbol, provider, options) => demoMarkets('GET', '/api/markets/detail', marketQuery(symbol, provider, options), {}),
    company: async (symbol, provider, options) => parseCompanyAnswer(demoMarkets('GET', '/api/markets/company', marketQuery(symbol, provider, options), {})),
    intraday: async (symbol, provider, options) => parseIntradayAnswer(demoMarkets('GET', '/api/markets/intraday', marketQuery(symbol, provider, options), {})),
    daily: async (symbol, provider, options) => demoMarkets('GET', '/api/markets/daily', marketQuery(symbol, provider, options), {}),
  },
  ai: {
    engines: async () => ({ engines: aiSettings.engines }),
    settings: async () => aiSettings,
    setSettings: async () => aiSettings,
    cursorModels: async () => aiSettings,
    geminiModels: async () => aiSettings,
    openRouterModels: async () => ({ recommended: [], models: [] }),
    chats: async (page = 0, item, size = 8) => ({ items: page ? [] : aiSummaries.slice(0, size), total: aiSummaries.length, unread: 1, hasMore: false, size }),
    create: async () => { throw new Error('engine unavailable'); },
    detail: async id => { const c = aiChats.find(r => r.id === id) || aiChats[0]; return { ...c, elapsedSeconds: null, calendarAvailable: false }; },
    read: async () => ({ ok: true, working: false, unread: false, listUnread: 0 }),
    delete: async () => { throw new Error('disabled'); },
    calendar: async () => ({ accounts: [] }),
    setCalendar: async () => { throw new Error('disabled'); },
    chatCalendar: async () => { throw new Error('disabled'); },
    addEvent: async () => { throw new Error('disabled'); },
    cancelEvent: async () => { throw new Error('disabled'); },
  },
  historyImage: async () => fractalFit,
  imageIdle: async () => ({ ok: true }),
  mail: {
    accounts: async () => [{ id: 'work', short: 'W', address: 'me@example.com', ok: true }],
    labels: async () => [{ id: 'INBOX', name: 'Inbox', unread: 3 }],
    threads: async (filter, page, size = 8) => ({ items: page ? [] : ${JSON.stringify(mailThreads)}.slice(0, size), hasMore: false, unread: 3, loading: false, total: ${mailThreads.length}, totalExact: true }),
    thread: async (account, id) => {
      const row = ${JSON.stringify(mailThreads)}.find(t => t.id === id) || ${JSON.stringify(mailThreads)}[1];
      const text = ${JSON.stringify(mailText)}[id] || ${JSON.stringify(mailText.news)};
      return { subject: row.subject, messages: [{ id: id + '-1', from: row.from, to: 'me@example.com', cc: '', date: row.date, text, images: id === 'news' ? [{ remote: 0, name: 'Field Notes Daily' }] : undefined }] };
    },
    pdf: async () => { throw new Error('disabled'); },
    read: async () => ({ ok: true }), modify: async () => ({ ok: true }),
    compose: async () => ({ to: '"Field Notes Daily" <desk@example.com>', cc: '', subject: 'Re: Morning briefing' }),
    image: async () => fractalFit,
    send: async () => ({ ok: true, id: 'video-sent' }),
  },
  chat: {
    networks: async () => ['Signal', 'Telegram', 'WhatsApp'],
    list: async () => ({ items: ${JSON.stringify(chats)}, hasMore: false, unread: 2, total: ${chats.length}, totalExact: true }),
    pdf: async () => { throw new Error('disabled'); },
    messages: async id => ({ messages: ${JSON.stringify(chatMessages)}[id] || ${JSON.stringify(chatMessages.site)} }),
    translate: async (chatId, ids) => ({ items: ids.map(id => id === 's2' ? { id, textLines: ${JSON.stringify(siteLines)} } : { id, textLines: null }) }),
    transcribe: async () => ({ text: '', language: '' }),
    image: async () => ({ text: readout }),
    read: async () => ({ ok: true }),
    send: async () => ({ ok: true }),
    share: async () => ({ ok: true }),
    shareImage: async () => ({ ok: true }),
  },
  reader: {
    list: async () => ({ ok: true, items: ${JSON.stringify(readerItems)}, hasMore: false, total: ${readerItems.length}, unread: 1 }),
    doc: async id => ({ ok: true, id, title: 'Harbour council backs the new ferry timetable', text: ${JSON.stringify(harbourStory)}, engine: 'readability', position: 0, kind: 'article' }),
    exports: async () => ({ ok: true, folder: { path: '/Users/sample/Documents/HUD Desk exports', source: 'default', exists: true } }),
    setExportFolder: async () => { throw new Error('disabled'); },
    exportText: async name => ({ ok: true, name: name + '.md' }),
    exportImage: async name => ({ ok: true, name: name + '.png' }),
    item: async () => ({ ok: true, item: ${JSON.stringify(readerItems[0])} }),
    share: async () => ({ ok: true, id: 'harbour-1', title: 'Harbour council', url: 'https://example.org/harbour' }),
    news: async () => ({ ok: true, preload: 10, feeds: [], presets: [], unread: 0 }),
    changeNews: async () => { throw new Error('disabled'); },
    newsList: async () => ({ ok: true, items: [], hasMore: false, total: 0 }),
    newsOpen: async () => { throw new Error('disabled'); },
    newsPreview: async () => { throw new Error('disabled'); },
    library: async () => ({ ok: true, roots: [], suggestions: [], max: 8 }),
    changeLibrary: async () => { throw new Error('disabled'); },
    browse: async () => ({ ok: true, items: [], hasMore: false, total: 0 }),
    open: async () => { throw new Error('disabled'); },
    recent: async () => ({ ok: true, items: [], hasMore: false, total: 0 }),
    position: async () => ({ ok: true }),
    settings: async () => ({ ok: true, pdfEngine: 'local', options: ['local', 'text'], cloudProxy: { proxy: null, from: 'none' } }),
    setSettings: async () => ({ ok: true }),
    bookmarklet: async () => ({ ok: true, origin: 'https://your-pc.example.ts.net:8443', code: 'javascript:void(0)' }),
    newBookmarklet: async () => { throw new Error('disabled'); },
    add: async () => { throw new Error('disabled'); },
    upload: async () => { throw new Error('disabled'); },
    convert: async () => { throw new Error('disabled'); },
    refetch: async () => { throw new Error('disabled'); },
    archive: async () => { throw new Error('disabled'); },
    delete: async () => { throw new Error('disabled'); },
    remove: async () => { throw new Error('disabled'); },
  },
  transcribe: async () => ({ text: 'Looks good.' }),
  say: async () => ({ sent: 'ok' }),
  choice: async () => ({ sent: '1' }),
  usage: async () => (${JSON.stringify(usage)}),
  providers: async () => [{ id: 'codex', models: ['default'], ok: true, note: 'Ready' }],
  workspaces: async () => ${JSON.stringify(workspaces)},
  prompts: async () => ['Start without a prompt'],
  startSession: async () => { throw new Error('disabled'); },
};
`;

const shim = `<script>
const timer = setInterval(() => {
  const host = window.flutter_inappwebview; if (!host?.callHandler) return; clearInterval(timer);
  const original = host.callHandler.bind(host);
  host.callHandler = async (name, ...args) => {
    let p; try { p = typeof args[0] === 'string' ? JSON.parse(args[0]) : args[0]; } catch {}
    const plainKey = typeof p?.data?.key === 'string' ? p.data.key.replace(/^demo:/, '') : undefined;
    if (p?.method === 'getLocalStorage' && ['ja', 'en'].includes(new URLSearchParams(location.search).get('lang')) && plainKey === 'lang' && !window.__langSeeded) {
      window.__langSeeded = true;
      const q = { ...p, method: 'setLocalStorage', data: { ...p.data, value: new URLSearchParams(location.search).get('lang') } };
      await original(name, typeof args[0] === 'string' ? JSON.stringify(q) : q, ...args.slice(1));
    }
    const seeds = window.__prefSeeds ??= Object.fromEntries((new URLSearchParams(location.search).get('prefs') || '').split(',')
      .map(pair => pair.split(':')).filter(kv => kv.length === 2 && kv.every(s => /^[a-z0-9-]{1,40}$/.test(s))));
    if (p?.method === 'getLocalStorage' && typeof plainKey === 'string' && Object.hasOwn(seeds, plainKey)) {
      const value = seeds[plainKey] === 'none' ? '' : seeds[plainKey]; delete seeds[plainKey];
      const q = { ...p, method: 'setLocalStorage', data: { ...p.data, value } };
      await original(name, typeof args[0] === 'string' ? JSON.stringify(q) : q, ...args.slice(1));
    }
    return original(name, ...args);
  };
}, 10);
</script>`;

const port = Number(process.env.STORE_PREVIEW_PORT) || 8794;
const anrFromMain = process.env.V300_ANR_FROM_MAIN === '1';
const server = await createServer({
  root: join(v300Root, 'app'),
  configFile: false,
  define: { __BRIDGE_ORIGIN__: '""', __APP_VERSION__: JSON.stringify(version) },
  server: { host: '127.0.0.1', port, strictPort: true, headers: { 'Cache-Control': 'no-store' } },
  plugins: [{
    name: 'video-300-fixture',
    enforce: 'pre',
    resolveId(id) { if (id === './api') return '\0store-api'; },
    load(id) {
      if (id === '\0store-api') return api;
      if (anrFromMain) {
        const norm = id.replace(/\\/g, '/').split('?')[0];
        if (norm.endsWith('/app/src/markets-company-glasses.ts')) {
          const src = readFileSync(join(repoRoot, 'app', 'src', 'markets-company-glasses.ts'), 'utf8');
          // v1.0.300 fine-text.ts exports scaleGlassPixels (not scaleGlassPixel); adapt cleanly in-memory.
          return src
            .replace('scaleGlassPixel,', 'scaleGlassPixels,')
            .replace("import { t } from './i18n';", "import { t } from './i18n';\nconst scaleGlassPixel = (byte: number, level: number): number => level === INK_MAX ? byte : scaleGlassPixels([byte], level)[0];");
        }
        if (norm.endsWith('/app/src/markets-company.ts')) {
          return readFileSync(join(repoRoot, 'app', 'src', 'markets-company.ts'), 'utf8');
        }
      }
    },
    transformIndexHtml(html) { return html.replace('<head>', '<head>' + shim); },
    configureServer(dev) {
      dev.middlewares.use('/__store/mode', (req, res) => {
        res.setHeader('content-type', 'application/json');
        res.setHeader('cache-control', 'no-store');
        res.end(JSON.stringify({ version, v300Root, video: true, anrFromMain }));
      });
    },
  }],
});
await server.listen();
console.log(`HUD Desk ${version} video fixture: http://127.0.0.1:${port}/?code=demo&lang=en${anrFromMain ? ' (main ANR option 04 renderer)' : ''}`);
console.log(`Serving tag v1.0.300 source from: ${v300Root}`);
