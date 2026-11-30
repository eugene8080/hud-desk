// Render the real app and native SDK with synthetic data for store screenshots.
// No real bridge, credentials, agent process, or microphone is used.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createServer } from '../app/node_modules/vite/dist/node/index.js';
import { createImaging } from '../bridge/image.mjs';

const version = JSON.parse(readFileSync(new URL('../app/app.json', import.meta.url), 'utf8')).version;
const samples = [
  { handle: 'store-a12c34', title: 'Polish search UI', agent: 'cursor', state: 'busy', workspaceId: 'site', workspaceName: 'website' },
  { handle: 'store-b56d78', title: 'Review project', agent: 'pi', state: 'idle', workspaceId: 'docs', workspaceName: 'docs' },
  { handle: 'store-c90e12', title: 'Release notes', agent: 'claude', state: 'idle', unread: true, workspaceId: 'glass', workspaceName: 'orca-glass' },
  { handle: 'store-d34f56', title: 'Simplify sign-in', agent: 'codex', state: 'idle', unread: true, workspaceId: 'app', workspaceName: 'sample-app' },
  { handle: 'store-e78a90', title: 'Retry the sync', agent: 'opencode', state: 'busy', workspaceId: 'app', workspaceName: 'sample-app' },
  { handle: 'store-f12g34', title: 'Architecture map', agent: 'openclaude', state: 'idle', workspaceId: 'glass', workspaceName: 'orca-glass' },
  { handle: 'store-g56h78', title: 'API sketch', agent: 'claude', state: 'busy', workspaceId: 'archive', workspaceName: 'archive' },
  { handle: 'hermes:r4f2a1', title: 'Research notes', agent: 'hermes', state: 'idle', workspaceId: 'hermes-bot:research', workspaceName: 'Research bot', hermesGroup: 'bot' },
  { handle: 'hermes:s7d3b9', title: 'Plan next steps', agent: 'hermes', state: 'idle', workspaceId: 'hermes-session:desktop', workspaceName: 'Desktop', hermesGroup: 'session' },
  { handle: 'hermes:j9c8e5', title: 'Morning summary', agent: 'hermes', state: 'idle', workspaceId: 'hermes-job:summary', workspaceName: 'Morning summary', hermesGroup: 'job' },
];
const workspaces = [
  { id: 'app', name: 'sample-app', lastActivityAt: 500 },
  { id: 'glass', name: 'orca-glass', lastActivityAt: 400 },
  { id: 'site', name: 'website', lastActivityAt: 300 },
  { id: 'docs', name: 'docs', lastActivityAt: 200 },
  { id: 'archive', name: 'archive', lastActivityAt: 100 },
  { id: 'hermes-bot:research', name: 'Research bot', hermes: 'bot' },
  { id: 'hermes-session:desktop', name: 'Desktop', hermes: 'session' },
  { id: 'hermes-job:summary', name: 'Morning summary', hermes: 'job' },
];
const nativeText = '/ Simplify sign-in and keep the existing behavior.\n> The sign-in flow now shares one session check.\n  Changes ready for review:\n  - Expired sessions show a clear message.\n  - Existing sessions stay signed in.\n  - The reset link works with keyboard input.\n  Validation:\n  1. All 42 tests pass.\n  2. No new dependencies.\n  3. Ready for your review.';
const tableText = '/ Plan the rollout steps.\n> Here is a compact checklist:\n  | Step        | Owner  | Status |\n  |-------------|--------|--------|\n  | Unit tests  | Agent  | Pass   |\n  | Docs update | You    | Ready  |\n  | Beta upload | Script | Done   |\n  Notes:\n  - Table columns stay aligned in every pixel font.\n  - Wrapped lines hang under the text after a marker, so long list items stay easy to follow on the glasses.\n  Next: confirm on G2 with fictional data only.';
const denseText = [
  '/ Review the API sketch and tell me what is left before the beta.',
  '> I read the sketch, the route table and the tests. The shape is good; four items are left.',
  '  | Route              | Method | Auth  | Tests | Status            |',
  '  |--------------------|--------|-------|-------|-------------------|',
  '  | /api/sessions      | GET    | token | 12    | Done              |',
  '  | /api/sessions/:id  | GET    | token | 9     | Done              |',
  '  | /api/reply         | POST   | token | 7     | Needs rate limit  |',
  '  | /api/export        | GET    | token | 0     | Not started       |',
  '  | /api/health        | GET    | none  | 2     | Done              |',
  '  Left before the beta:',
  '  1. Rate limit /api/reply: one send per request id, ten a minute per token.',
  '  2. Write /api/export and its tests; stream the file instead of reading it into memory.',
  '  3. Return 400 with a short reason for bad input; today some paths answer 500.',
  '  4. Move the page size (8) into the config so the glasses and the phone use the same value.',
  '  Not in scope: the admin routes and the old v1 paths; they stay as they are.',
  '  Messages from the team, with English:',
  '  - 明日の朝までにテストを直します。',
  '    (I will fix the tests by tomorrow morning.)',
  '  - 呢個 API 下個禮拜先上線，唔使急。',
  '    (This API only goes live next week, no rush.)',
  '/ Do 1 and 3 now, then run the tests.',
  '> Working on it: adding the rate limit first, then the error answers.',
].join('\n');
// The architecture page (store refresh 2026-11-30): AI Chat added as a sixth box and a table row. The
// cloud engines are reached only when the user picks one, with the user's own login or key (docs/ai-chat.md).
// Drawn for Terminus 6x12 (95 columns): the widest line is 85 characters, 21 rows fill one page.
const diagramText = [
  '/ Draw how a voice reply gets from the glasses to the agent.',
  '> Here is the path, end to end:',
  '  ┌──────────────┐         ┌──────────────┐         ┌──────────────┐',
  '  │ G2 glasses   │──BLE───▶│ Even app     │─Tailnet▶│ HUD Desk     │',
  '  │ 576x288 HUD  │         │ on the phone │  HTTPS  │ bridge on PC │',
  '  └──────────────┘         └──────────────┘         └───────┬──────┘',
  '        ┌─────────────┬─────────────┬─────────────┬─────────┴───┬─────────────┐',
  '  ┌─────┴─────┐ ┌─────┴─────┐ ┌─────┴─────┐ ┌─────┴─────┐ ┌─────┴─────┐ ┌─────┴─────┐',
  '  │ Orca      │ │ Gmail     │ │ Beeper    │ │ Whisper   │ │ Ollama    │ │ Cloud AI  │',
  '  │ agents    │ │ API       │ │ Desktop   │ │ voice     │ │ vision, EN│ │ you pick  │',
  '  └───────────┘ └───────────┘ └───────────┘ └───────────┘ └───────────┘ └───────────┘',
  '/ What leaves the PC?',
  '> Voice, pictures and translation stay on your PC. The rest goes only where it must:',
  '  | Part     | Runs on             | Talks to                                     |',
  '  |----------|---------------------|----------------------------------------------|',
  '  | Whisper  | your PC             | nothing outside                              |',
  '  | Ollama   | your PC             | nothing; web search only if you turn it on   |',
  '  | Gmail    | Google              | the bridge, with OAuth                       |',
  '  | Beeper   | Beeper Desktop      | your chat networks                           |',
  '  | AI Chat  | the engine you pick | Claude, Codex, Cursor, OpenRouter or Gemini, |',
  '  |          |                     | with your own login or key                   |',
].join('\n');
const diffText = "/ The sync job fails when the vendor rate-limits us. Add retry with backoff.\n> Found it: fetchPrices() throws on 429 and the whole run stops. Patching src/sync.ts:\n  ```diff\n  @@ -41,7 +41,12 @@ export async function fetchPrices(region: Region) {\n  -  const res = await fetch(url, { headers });\n  -  if (!res.ok) throw new Error(`HTTP ${res.status}`);\n  +  const res = await retry(() => fetch(url, { headers }), {\n  +    tries: 5, baseMs: 250, factor: 2, jitter: 0.2,\n  +    retryOn: (r) => r.status === 429 || r.status >= 500,\n  +  });\n  +  if (!res.ok) log.warn('prices', region, res.status);\n  ```\n  $ npm test -- sync\n  PASS  tests/sync.test.ts (12 tests)\n  PASS  tests/retry.test.ts (7 tests)\n  FAIL  tests/report.test.ts > totals match the vendor file\n  Tests: 41 passed, 1 failed, 42 total\n> One report test still expects the old error text; updating it now.";
const choiceMenu = {
  id: 'store-choice-1',
  question: 'How should we ship this UI refresh?',
  options: [
    { value: '1', label: 'Beta channel first' },
    { value: '2', label: 'Wait for G2 checks' },
    { value: '3', label: 'Type something' },
  ],
};
const byHandle = Object.fromEntries([
  ['store-a12c34', { text: nativeText, model: 'Composer 2.5', menu: null, progress: 'Editing files' }],
  ['store-b56d78', { text: nativeText, model: 'Qwopus-Pi-128k', menu: null }],
  ['store-c90e12', { text: nativeText, model: 'Opus 5.5', menu: choiceMenu }],
  ['store-d34f56', { text: tableText, model: 'GPT-6.1-Sol low', menu: null }],
  ['store-e78a90', { text: diffText, model: 'Qwopus3.8-27B-Coder-Flash', menu: null, progress: 'Running tests' }],
  ['store-f12g34', { text: diagramText, model: 'GPT-5.6 Sol high', menu: null }],
  ['store-g56h78', { text: denseText, model: 'Opus 5.5', menu: null, progress: 'Editing files' }],
  ['hermes:r4f2a1', { text: '/ Summarize the competitor notes.\n> Three themes stand out: pricing, onboarding and offline use.', model: 'Hermes Auto', menu: null }],
  ['hermes:s7d3b9', { text: '/ Draft the afternoon plan.\n> Focus on store screenshots, then description.', model: 'Hermes Auto', menu: null }],
  ['hermes:j9c8e5', { text: '/ Morning summary\n> Overnight tests passed. No live sessions touched.', model: 'Hermes Auto', menu: null }],
]);
const defaultThread = { text: nativeText, model: 'GPT-6.1-Sol low', menu: null };
const working = new Set(['store-a12c34', 'store-e78a90', 'store-g56h78']);
const limit = (usedPercent, minutes) => ({ usedPercent, resetsAt: Date.now() + minutes * 60000, computerResetDescription: 'Fri 9:00 AM', resetDescription: 'Fri 9:00 AM' });
const usage = {
  codex: { provider: 'codex', status: 'ok', session: limit(18, 135), weekly: limit(35, 6120) },
  claude: { provider: 'claude', status: 'ok', session: limit(12, 180), weekly: limit(28, 4320) },
  cursor: { provider: 'cursor', status: 'ok', monthly: limit(24, 20160) },
};
// Email, Chat and pictures (2026-11-27 store refresh). All fictional: a newsletter with pictures,
// a renovation checklist chat in Chinese with line-by-line English, and a product photo (below).
// The picture: a Mandelbrot set drawn by ffmpeg (Eugene swapped it in for a kettle product photo,
// 2026-11-27, so the listing carries no third-party image), kept in the gitignored .local/store-assets. Every view comes from the bridge's own picture code; the AI Readout
// is the local vision model's answer, cached next to the photo so later starts do not ask again.
const pictureFile = new URL('../.local/store-assets/fractal.png', import.meta.url);
const readoutFile = new URL('../.local/store-assets/fractal-readout.txt', import.meta.url);
const local = (() => { try { return JSON.parse(readFileSync(new URL('../bridge/config.local.json', import.meta.url), 'utf8')); } catch { return {}; } })();
const imaging = createImaging({ ffmpeg: local.ffmpegPath ?? local.beeper?.ffmpegPath, model: local.visionModel ?? local.beeper?.translationModel });
const pictureBytes = readFileSync(pictureFile);
const load = async () => pictureBytes;
const views = { fit: await imaging.render('picture', load, { view: 'fit' }), zoom: [] };
const firstZoom = await imaging.render('picture', load, { view: 'zoom', region: 0 });
for (let region = 0; region < firstZoom.regions; region++) views.zoom.push(await imaging.render('picture', load, { view: 'zoom', region }));
const fractalBytes = readFileSync(new URL('../.local/store-assets/fractal.png', import.meta.url));
const fractalLoad = async () => fractalBytes;
const fractal = { fit: await imaging.render('fractal', fractalLoad, { view: 'fit' }), zoom: [] };
const fractalZoom = await imaging.render('fractal', fractalLoad, { view: 'zoom', region: 0 });
for (let region = 0; region < fractalZoom.regions; region++) fractal.zoom.push(await imaging.render('fractal', fractalLoad, { view: 'zoom', region }));
// A news-style line chart with invented data (scripts/make-store-chart.py). Eugene chose this
// look-alike over a newsletter's real chart for the README and store (2026-11-27): same genre, nothing
// copied. Views and the AI Readout come from the bridge's picture code and the local vision model; the
// readout is cached next to the chart.
const chartBytes = readFileSync(new URL('../.local/store-assets/markets-chart.png', import.meta.url));
const chartLoad = async () => chartBytes;
const chart = { fit: await imaging.render('chart', chartLoad, { view: 'fit' }), zoom: [] };
const chartZoom = await imaging.render('chart', chartLoad, { view: 'zoom', region: 0 });
for (let region = 0; region < chartZoom.regions; region++) chart.zoom.push(await imaging.render('chart', chartLoad, { view: 'zoom', region }));
const chartReadoutFile = new URL('../.local/store-assets/markets-chart-readout.txt', import.meta.url);
let chartReadout;
try { chartReadout = readFileSync(chartReadoutFile, 'utf8'); } catch {
  chartReadout = (await imaging.render('chart', chartLoad, { view: 'read' })).text;
  writeFileSync(chartReadoutFile, chartReadout);
}
// AI Labels (1.0.96): the chart's words drawn back on it in Scientifica. The answer (picture plus
// labels) is cached next to the chart like the readout, so later starts skip the model call.
const chartLabelsFile = new URL('../.local/store-assets/markets-chart-labels.json', import.meta.url);
try { chart.labels = JSON.parse(readFileSync(chartLabelsFile, 'utf8')); } catch {
  chart.labels = await imaging.render('chart', chartLoad, { view: 'labels' });
  writeFileSync(chartLabelsFile, JSON.stringify(chart.labels));
}
let readout;
try { readout = readFileSync(readoutFile, 'utf8'); } catch {
  readout = (await imaging.render('picture', load, { view: 'read' })).text;
  writeFileSync(readoutFile, readout);
}
const now = Date.now();
// Subjects stay short of the time column: a row that just fills it runs into its time with no gap (the
// Email row-overlap bug in TODOS.md), so 'Field Notes Daily - Morning briefing' (2026-11-30 review).
const mailThreads = [
  { account: 'work', id: 'markets', from: 'Market Desk', subject: 'Evening wrap: Nimbus back above its offer price', date: now - 12 * 60000, unread: true, count: 1 },
  { account: 'work', id: 'news', from: 'Field Notes Daily', subject: 'Morning briefing', date: now - 25 * 60000, unread: true, count: 1 },
  { account: 'work', id: 'plan', from: 'Workshop Desk', subject: 'Workshop schedule for Thursday', date: now - 3 * 3600000, unread: true, count: 2, hasPdf: true },
  { account: 'work', id: 'pack', from: 'Trail Team', subject: 'Revised packing list', date: now - 7 * 3600000, unread: false, count: 1 },
  { account: 'work', id: 'room', from: 'Facilities', subject: 'A new meeting room', date: now - 26 * 3600000, unread: false, count: 1 },
  { account: 'work', id: 'map', from: 'Survey Office', subject: 'Map corrections', date: now - 50 * 3600000, unread: false, count: 3 },
];
const mailText = {
  markets: 'Market Desk\nNimbus Robotics finished its second week of trading at $44.70, back above its $40 offer price after closing below it on Mar. 10.\n\n[[img:0]]\nThe chart shows each daily close since the listing.',
  plan: 'Hi all,\n\nThursday runs 9:00 to 15:00 at the field station. The schedule is attached; please read the safety page before you come.\n\n- 9:00 Welcome and safety\n- 9:30 Reading the trail map\n- 10:30 Practice on the north loop\n- 14:00 Compare notes\n\nBring the packing list items. Lunch is at the station.\n\nWorkshop Desk',
  news: 'Field Notes Daily\n[[img:0]]\nGood morning. This week: a fractal to stare at, the new trail map, and the spring workshop list is open.\n\nPicture of the week\n[[img:1]]\nA Mandelbrot set at 1,000 iterations: zoom into any edge and the coastline never ends.\n\nToday\n• Trail map: corrected routes for the east loop\n• Workshop sign-ups close on Friday\n• Volunteer meeting at 4 pm',
};
const chats = [
  { id: 'site', title: 'Renovation: House B', date: now - 20 * 60000, unread: true, unreadCount: 3, network: 'WhatsApp' },
  { id: 'trail', title: 'Trail work', date: now - 2 * 3600000, unread: true, unreadCount: 1, network: 'Signal', hasPdf: true },
  { id: 'gen', title: 'Generative art', date: now - 3 * 3600000, unread: false, network: 'Telegram' },
  { id: 'reading', title: 'Reading group', date: now - 5 * 3600000, unread: false, network: 'Telegram' },
  { id: 'garden', title: 'Garden planning', date: now - 26 * 3600000, unread: false, network: 'WhatsApp' },
  { id: 'equip', title: 'Equipment', date: now - 50 * 3600000, unread: false, network: 'Signal' },
];
const siteList = 'Site walk notes\n• 2/F 走廊窗好緊, 開唔到\n• G/F 廚房窗要換鉸\n• 1/F corridor window - cannot tilt\n• LG/F 泳池門鎖唔到';
const siteLines = [null, '2/F corridor window is very tight, cannot be opened', 'G/F kitchen window needs new hinges', null, 'LG/F pool door cannot be locked'];
const chatMessages = {
  site: [
    { id: 's1', own: true, from: '', date: now - 40 * 60000, text: 'Can you list what still needs fixing?' },
    { id: 's2', own: false, from: 'Site team', date: now - 20 * 60000, text: siteList },
  ],
  trail: [
    { id: 't1', own: true, from: '', date: now - 3 * 3600000, text: 'Is the east loop map ready for Saturday?' },
    { id: 't2', own: false, from: 'Trail team', date: now - 2 * 3600000, text: 'Yes: corrected routes, new drain markers.', pdfs: [{ name: 'East loop map.pdf' }] },
  ],
  gen: [
    { id: 'g0', own: false, from: 'Mira', date: now - 3 * 3600000 - 60000, text: 'Rendered the whole set at 1600x800 tonight.' },
    { id: 'g1', own: false, from: 'Mira', date: now - 3 * 3600000, text: 'Mandelbrot, 1,000 iterations', media: 'Photo', image: true },
  ],
};
// Reader (2026-11-30): invented documents only. Articles (one a Wayback copy), PDFs made by Marker and by
// Claude, a PDF from a chat still converting, a pasted note and a Markdown agenda.
const readerTexts = {
  trail: ['# The quiet craft of trail maintenance', '', 'Most walkers never notice a well-kept trail. The drains carry the rain away, the steps sit level, and the signs point the right way. That is the point: good maintenance disappears.',
    '', '## Water first', '', 'Every crew learns the same rule in its first season. Water does the damage, so the work starts with water. A blocked drain sends the next storm down the path, and by spring the path is a stream bed.',
    '', '## Small repairs, often', '', 'A loose step takes ten minutes to fix in May and a whole day in October. Crews walk their section every month and fix what they find, rather than waiting for a big repair.',
    '', '> The best trail work is the work nobody sees.', '', 'Volunteers keep notes in a shared logbook: the date, the section, and what was done. Over a few years the logbook shows which drains block and which steps move.'].join('\n'),
  // A PDF converted by Marker with a table too wide for the glasses: the reader fits it (fitMarkdownTables,
  // 1.0.131) by wrapping the long Notes cells inside their column.
  handbook: ['# Field station handbook', '', 'Routine work on the east and north loops:', '', '| Task | Tools | Crew | Every | Notes |', '|---|---|:-:|---:|---|',
    '| Clear drains | Rake, spade | 2 | 2 weeks | After heavy rain and after leaf fall; record each drain in the log |',
    '| Cut back growth | Loppers | 2 | Month | Keep the path 1.5 m wide and every sign in view |',
    '| Check signs | Notebook | 1 | Month | Note missing arrows and faded paint for the next work day |',
    '| Repair steps | Saw, drill | 3 | Season | Reset loose steps level before the wet season starts |',
    '', '## Drains', '', 'Clear every drain after heavy rain and after leaf fall. Record each one in the log.'].join('\n'),
  logbook: '# Station logbook, spring\n\n| Date | Section | Work done |\n|---|---|---|\n| 3 Mar | East 2 | Cleared four drains |\n| 10 Mar | North 1 | Reset two steps |\n| 17 Mar | East 4 | New sign at the fork |',
  packing: 'Packing list for the spring survey\n\n- Notebook and two pencils\n- Survey cards (20)\n- Hand lens\n- Water and a snack\n- Rain jacket\n\nMeet at the field station at 8:30.',
  map: 'East loop map\n\nCorrected routes for the east loop, with the new drain markers.',
  agenda: '# Workshop agenda\n\n1. Welcome and safety\n2. Reading the trail map\n3. Practice on the north loop\n4. Compare notes',
  bridges: '# Footbridges of the valley\n\nThree timber footbridges cross the creek between the station and the upper meadow. The oldest dates from the first survey.',
};
// The engine column (1.0.133): [PDF|Marker|time], [PDF|Claude|time] (a cloud conversion the user picked),
// [PDF|Text|Converting…], a Wayback copy of a web page, a page sent from the phone's Chrome.
const readerItems = [
  { id: 'trail', title: 'The quiet craft of trail maintenance', kind: 'article', source: 'link', addedAt: now - 15 * 60000, status: 'ready', engine: 'readability', opened: false, position: 0, length: readerTexts.trail.length },
  { id: 'handbook', title: 'Field station handbook', kind: 'pdf', source: 'folder', addedAt: now - 2 * 3600000, status: 'ready', engine: 'marker', opened: true, position: 0, length: readerTexts.handbook.length },
  { id: 'map', title: 'East loop map', kind: 'pdf', source: 'chat', addedAt: now - 2 * 3600000 + 60000, status: 'converting', engine: null, convertingWith: 'marker', opened: false, position: 0, length: 0 },
  { id: 'logbook', title: 'Station logbook, spring', kind: 'pdf', source: 'folder', addedAt: now - 26 * 3600000, status: 'ready', engine: 'claude', opened: true, position: 0, length: readerTexts.logbook.length, versions: 2 },
  { id: 'packing', title: 'Packing list for the spring survey', kind: 'text', source: 'text', addedAt: now - 28 * 3600000, status: 'ready', engine: 'plain', opened: true, position: 0, length: readerTexts.packing.length },
  { id: 'bridges', title: 'Footbridges of the valley', kind: 'article', source: 'link', addedAt: now - 3 * 86400000, status: 'ready', engine: 'archive', opened: true, position: 0, length: readerTexts.bridges.length },
  { id: 'agenda', title: 'Workshop agenda', kind: 'markdown', source: 'folder', addedAt: now - 4 * 86400000, status: 'ready', engine: 'plain', opened: false, position: 0, length: readerTexts.agenda.length },
];

// AI Chat (1.0.134 onwards; store refresh 2026-11-30). All six engines report available; every chat is
// invented. Model ids are public ones; no key, account or real answer appears (keys are never sent to the
// phone: it shows a fixed mask and where the key comes from).
const aiEngines = [
  { id: 'local', model: 'qwen3:32b', models: ['qwen3:32b', 'gemma3:27b', 'llama3.3:70b'], available: true, web: true, webEnabled: true },
  { id: 'claude', model: 'sonnet', models: ['sonnet', 'opus', 'haiku'], available: true, web: true, webEnabled: true },
  { id: 'codex', model: 'auto', models: [], available: true, web: true, webEnabled: true },
  { id: 'cursor', model: 'auto', models: [], available: true, web: true, webEnabled: true },
  { id: 'openrouter', model: 'deepseek/deepseek-chat', models: [], available: true, web: true, webEnabled: false },
  { id: 'gemini', model: 'gemini-flash-lite-latest', models: ['gemini-flash-lite-latest', 'gemini-flash-latest', 'gemini-pro-latest'], available: true, web: true, webEnabled: true },
];
const aiCatalog = { recommended: ['deepseek/deepseek-chat', 'meta-llama/llama-3.3-70b-instruct:free', 'mistralai/mistral-small-3.2-24b-instruct'],
  models: [{ id: 'deepseek/deepseek-chat', name: 'DeepSeek: DeepSeek V3' }, { id: 'meta-llama/llama-3.3-70b-instruct:free', name: 'Meta: Llama 3.3 70B Instruct (free)' },
    { id: 'mistralai/mistral-small-3.2-24b-instruct', name: 'Mistral: Mistral Small 3.2 24B' }] };
const aiChats = [
  { id: 'jackets', item: null, title: 'Light rain jackets for trail work', engine: 'claude', model: 'sonnet', updatedAt: now - 6 * 60000, history: [
    { role: 'user', content: 'Compare three light rain jackets under $150 for trail work. Search the web and cite sources.' },
    { role: 'assistant', content: ['I searched the web and read three recent reviews. Three jackets come up for wet, brushy work:', '',
      '| Jacket | Weight | Price | Good for |', '|---|---|---|---|',
      '| Ridgeline Shell | 310 g | $129 | Pit zips; the hood fits over a helmet |', '| Cloudbreak 2 | 280 g | $145 | Breathes best on climbs |',
      '| Mistwalk Lite | 240 g | $99 | Lightest; thin fabric snags on thorns |', '',
      'For cutting back growth, pick the Ridgeline Shell: its face fabric held up best in the abrasion test.', '',
      'Sources: gear.example.org/rain-shells, trailcrew.example.com/kit-list, outdoors.example.net/jacket-test'].join('\n') },
  ] },
  { id: 'trail-sum', item: { kind: 'reader', id: 'trail' }, title: 'The quiet craft of trail maintenance', engine: 'local', model: 'qwen3:32b', updatedAt: now - 14 * 60000, history: [
    { role: 'user', content: 'Summarize this in three points for a new volunteer.' },
    { role: 'assistant', content: ['1. Water does the damage, so the work starts with drains: a blocked drain turns the path into a stream bed by spring.',
      '2. Fix small things often. A loose step takes ten minutes in May and a whole day in October.',
      '3. Write it down. The shared logbook shows, over a few years, which drains block and which steps move.', '',
      'Bring gloves, a rake or a spade, and the logbook page for your section.'].join('\n') },
  ] },
  { id: 'site-fixes', item: { kind: 'chat', id: 'site' }, title: 'Renovation: House B', engine: 'gemini', model: 'gemini-flash-lite-latest', updatedAt: now - 18 * 60000, history: [
    { role: 'user', content: 'Turn the site notes into a fix list by floor, in English.' },
    { role: 'assistant', content: '- LG/F: the pool door does not lock.\n- G/F: the kitchen window needs new hinges.\n- 1/F: the corridor window does not tilt.\n- 2/F: the corridor window is stiff and will not open.\n\nFix the pool door first: it is a safety item.' },
  ] },
  { id: 'workshop', item: { kind: 'email', account: 'work', id: 'plan' }, title: 'Workshop schedule for Thursday', engine: 'codex', model: 'auto', updatedAt: now - 2 * 3600000, history: [
    { role: 'user', content: 'What do I need to prepare, and by when?' },
    { role: 'assistant', content: 'Before Thursday 9:00: read the safety page in the attached schedule and pack the items on the packing list. Nothing is due earlier.' },
  ] },
  { id: 'backoff', item: null, title: 'Explain backoff with jitter', engine: 'openrouter', model: 'deepseek/deepseek-chat', updatedAt: now - 27 * 3600000, history: [
    { role: 'user', content: 'Explain exponential backoff with jitter in two sentences.' },
    { role: 'assistant', content: 'After each failure, wait twice as long as before, up to a limit. Jitter adds a random part to each wait, so many clients that failed together do not all retry at the same moment.' },
  ] },
  { id: 'menu', item: null, title: 'Picnic lunch for twelve volunteers', engine: 'cursor', model: 'auto', updatedAt: now - 50 * 3600000, history: [
    { role: 'user', content: 'Plan a simple picnic lunch for twelve volunteers, no cooking.' },
    { role: 'assistant', content: 'Two kinds of wraps (24), a large fruit bowl, crackers with cheese, and 12 litres of water. Buy on the morning of the work day.' },
  ] },
];
const aiSummaries = aiChats.map(({ history, ...summary }) => summary);
const aiSettings = { engines: aiEngines, keySources: { openrouter: 'file', gemini: 'phone', local: 'phone' }, ollamaWebNeedsCredits: false };
const api = `
const aiSettings = ${JSON.stringify(aiSettings)};
const aiSummaries = ${JSON.stringify(aiSummaries)};
const aiChats = ${JSON.stringify(aiChats)};
const byHandle = ${JSON.stringify(byHandle)};
const defaultThread = ${JSON.stringify(defaultThread)};
const working = new Set(${JSON.stringify([...working])});
export const setDemo=()=>{},setApiLang=()=>{},setConnection=()=>{};
export const isAiHandle=(handle)=>handle.startsWith('ai:'); // the same test as app/src/api.ts
const views=${JSON.stringify(views)};
const fractal=${JSON.stringify(fractal)};
const readout=${JSON.stringify(readout)};
const chart=${JSON.stringify(chart)};
const chartReadout=${JSON.stringify(chartReadout)};
const chartView=(request)=>request.view==='read'?{text:chartReadout}:request.view==='labels'?chart.labels:request.view==='zoom'?chart.zoom[Math.min(request.region||0,chart.zoom.length-1)]:chart.fit;
const pick=(v,request)=>request.view==='zoom'?v.zoom[Math.min(request.region||0,v.zoom.length-1)]:request.view==='read'?{text:'A Mandelbrot set: a black cardioid with a round bulb on its left and smaller bulbs around it, on a lighter background.'}:v.fit;
const view=(request)=>request.view==='read'?{text:readout}:request.view==='zoom'?views.zoom[Math.min(request.region||0,views.zoom.length-1)]:views.fit;
export const currentBase=()=> 'store preview (sample data)';
export const api={
  threads:async()=>${JSON.stringify(samples)},
  thread:async(handle)=>{const row=byHandle[handle]||defaultThread;return {text:row.text,menu:row.menu??null,progress:row.progress??'',model:row.model};},
  history:async(handle)=>{const row=byHandle[handle]||defaultThread;return {text:row.text,source:'codex-transcript',model:row.model};},
  activity:async(handle)=>({state:working.has(handle)?'working':'waiting',elapsedSeconds:working.has(handle)?83:null}),
  health:async()=>({ok:true}),
  capabilities:async()=>({voice:true,images:true,imageRead:true,imageLabels:true,modules:['coding','email','chat','reader','ai'],ai:${JSON.stringify(aiEngines.map(engine => engine.id))},
    chatFeatures:{transcribe:true,translate:true},readerEngines:{text:true,marker:true,claude:true,codex:true},readerArchive:true,readerPage:true,readerDelete:true,readerFiles:true,
    readerPdfEngines:['local','text','ask','claude','codex'],readerCloudProxy:{proxy:null,from:'none'}}),
  ai:{
    engines:async()=>({engines:aiSettings.engines}),
    settings:async()=>aiSettings,
    setSettings:async()=>aiSettings,
    cursorModels:async()=>aiSettings,
    geminiModels:async()=>aiSettings,
    openRouterModels:async()=>(${JSON.stringify(aiCatalog)}),
    chats:async(page=0,item,size=8)=>{const rows=aiSummaries.filter(row=>!item||JSON.stringify(row.item)===JSON.stringify(item));
      return {items:rows.slice(page*size,page*size+size),total:rows.length,hasMore:rows.length>(page+1)*size,size};},
    create:async()=>{throw new Error('engine unavailable');},
    detail:async(id)=>{const chat=aiChats.find(row=>row.id===id);if(!chat)throw new Error('source unavailable');return {...chat,working:false,elapsedSeconds:null};},
    delete:async()=>{throw new Error('Store preview: deleting is disabled.');},
  },
  historyImage:async(handle,n,request={})=>view(request),
  imageIdle:async()=>({ok:true}), // 1.0.99: the viewer tells the bridge it closed (stops background reading)
  mail:{
    accounts:async()=>[{id:'work',short:'W',address:'me@example.com',ok:true}],
    labels:async()=>[{id:'INBOX',name:'Inbox',unread:3},{id:'Label_1',name:'Newsletters',unread:1},{id:'Label_2',name:'Projects',unread:1}],
    threads:async(filter,page,size=8)=>({items:page?[]:${JSON.stringify(mailThreads)}.slice(0,size),hasMore:false,unread:3,loading:false,total:${mailThreads.length},totalExact:true}),
    thread:async(account,id)=>{const row=${JSON.stringify(mailThreads)}.find(t=>t.id===id);const text=${JSON.stringify(mailText)}[id]||'The updated notes are ready for the next meeting.';
      return {subject:row.subject,messages:[{id:id+'-1',from:row.from,to:'me@example.com',cc:'',date:row.date,text,images:id==='news'?[{remote:0,name:'Field Notes Daily'},{remote:1,name:'Picture of the week'}]:id==='markets'?[{remote:0,name:'Nimbus Robotics share price'}]:undefined,
        pdfs:id==='plan'?[{part:'2',name:'Thursday schedule.pdf'}]:undefined}]};},
    pdf:async()=>{throw new Error('Store preview: adding is disabled.');},
    read:async()=>({ok:true}),modify:async()=>({ok:true}),
    compose:async()=>({to:'"Field Notes Daily" <desk@example.com>',cc:'',subject:'Re: Morning briefing'}),
    image:async(account,message,ref,request={})=>message==='markets-1'?chartView(request):view(request),
    send:async()=>{throw new Error('Store preview: sending is disabled.');},
  },
  chat:{
    networks:async()=>['Signal','Telegram','WhatsApp'],
    list:async(picks,page)=>({items:page?[]:${JSON.stringify(chats)},hasMore:false,unread:2,total:${chats.length},totalExact:true}),
    pdf:async()=>{throw new Error('Store preview: adding is disabled.');},
    messages:async id=>({messages:${JSON.stringify(chatMessages)}[id]||[{id:'x1',own:false,from:'Fixture sender',date:${now},text:'The sample schedule is ready for review.'}]}),
    translate:async(chatId,ids)=>({items:ids.map(id=>id==='s2'?{id,textLines:${JSON.stringify(siteLines)}}:{id,textLines:null})}),
    transcribe:async()=>({text:'',language:''}),
    image:async(chatId,messageId,request={})=>chatId==='gen'?pick(fractal,request):view(request),
    read:async()=>({ok:true}),
    send:async()=>{throw new Error('Store preview: sending is disabled.');},
  },
  reader:{
    list:async(page)=>({ok:true,items:page?[]:${JSON.stringify(readerItems)},hasMore:false,total:${readerItems.length},unread:${readerItems.filter(item => !item.opened).length}}),
    doc:async(id)=>{const row=${JSON.stringify(readerItems)}.find(item=>item.id===id);if(!row)throw new Error('not found');if(row.status==='converting')throw new Error('converting');
      return {ok:true,id,title:row.title,text:${JSON.stringify(readerTexts)}[id]||'',engine:row.engine,position:row.position,kind:row.kind};},
    item:async(id)=>{const item=${JSON.stringify(readerItems)}.find(row=>row.id===id);if(!item)throw new Error('not found');return {ok:true,item};},
    position:async()=>({ok:true}),
    settings:async()=>({ok:true,pdfEngine:'local',options:['local','text','ask','claude','codex'],cloudProxy:{proxy:null,from:'none'}}),
    setSettings:async()=>({ok:true,pdfEngine:'local',options:['local','text','ask','claude','codex'],cloudProxy:{proxy:null,from:'none'}}),
    bookmarklet:async()=>({ok:true,origin:'https://your-pc.example.ts.net:8443',code:'javascript:void("HUD Desk store preview: no real bookmark")'}),
    newBookmarklet:async()=>{throw new Error('Store preview: keys are disabled.');},
    add:async()=>{throw new Error('Store preview: adding is disabled.');},
    upload:async()=>{throw new Error('Store preview: adding is disabled.');},
    convert:async()=>{throw new Error('Store preview: converting is disabled.');},
    refetch:async()=>{throw new Error('Store preview: fetching is disabled.');},
    archive:async()=>{throw new Error('Store preview: archiving is disabled.');},
    delete:async()=>{throw new Error('Store preview: deleting is disabled.');},
    remove:async()=>{throw new Error('Store preview: removing is disabled.');},
  },
  transcribe:async()=>({text:'Looks good. Add a test for expired sessions, then show me the diff before merging.'}),
  say:async()=>{throw new Error('Store preview: sending is disabled.');},
  choice:async()=>{throw new Error('Store preview: choices are disabled.');},
  usage:async()=>(${JSON.stringify(usage)}),
  providers:async()=>[{id:'codex',models:['default'],ok:true,note:'Ready'}],
  workspaces:async()=>${JSON.stringify(workspaces)},
  prompts:async()=>['Start without a prompt','Run tests and report','Summarize changes'],
  startSession:async()=>{throw new Error('Store preview: launching is disabled.');},
};`;
// Intercept only microphone requests. Native rendering and gestures stay real.
const shim = `<script>
const timer=setInterval(()=>{
 const host=window.flutter_inappwebview;if(!host?.callHandler)return;clearInterval(timer);
 const original=host.callHandler.bind(host);
 host.callHandler=async(name,...args)=>{
  let p;try{p=typeof args[0]==='string'?JSON.parse(args[0]):args[0];}catch{}
  if(p?.method)console.log('Native call',JSON.stringify(p));
  // The app reads its language from storage, not the URL: seed it once from ?lang=ja|en.
  if(p?.method==='getLocalStorage'&&['ja','en'].includes(new URLSearchParams(location.search).get('lang'))&&JSON.stringify(p.data).includes('"lang"')&&!window.__langSeeded){
   window.__langSeeded=true;
   const q={...p,method:'setLocalStorage',data:{...p.data,value:new URLSearchParams(location.search).get('lang')}};
   await original(name,typeof args[0]==='string'?JSON.stringify(q):q,...args.slice(1));
  }
  if(p?.method==='audioControl'){
   if(JSON.stringify(p.data).includes('true'))setTimeout(()=>window.dispatchEvent(new CustomEvent('evenHubEvent',{detail:{audioEvent:{audioPcm:Array(32000).fill(0)}}})),100);
   return true;
  }
  return original(name,...args);
 };
},10);
// A keyboard for the simulator (store refresh 2026-11-30): its automation API has only touchpad
// gestures, so the keys page ('?') and other keyboard screens were unreachable. A key POSTed to this
// fixture (curl -X POST -d '{"key":"?"}' http://127.0.0.1:8792/__store/keys) is dispatched here as a
// window keydown, the event a Bluetooth keyboard gives the app. Fixture only; the app is unchanged.
setInterval(async()=>{
 let keys=[];try{keys=await (await fetch('/__store/keys')).json();}catch{}
 for(const k of keys)window.dispatchEvent(new KeyboardEvent('keydown',{key:k.key,code:k.code||'',ctrlKey:!!k.ctrl,shiftKey:!!k.shift,altKey:!!k.alt,bubbles:true}));
},400);
</script>`;
// Keys waiting for the page's next poll (see the shim above).
let pendingKeys = [];
// --phone (store refresh 2026-11-30): the same sample data for the phone page in an ordinary browser, with
// the Even Hub SDK replaced by scripts/phone-preview-sdk.ts (as scripts/phone-preview.mjs does), on 8797.
const phone = process.argv.includes('--phone');
const port = phone ? 8797 : 8792;
const server = await createServer({
  root: fileURLToPath(new URL('../app/', import.meta.url)), configFile: false,
  define: { __BRIDGE_ORIGIN__: '""', __APP_VERSION__: JSON.stringify(version) },
  ...(phone && { resolve: { alias: { '@evenrealities/even_hub_sdk': fileURLToPath(new URL('./phone-preview-sdk.ts', import.meta.url)) } } }),
  server: { host: '127.0.0.1', port, strictPort: true, ...(phone && { fs: { allow: [fileURLToPath(new URL('..', import.meta.url))] } }) },
  plugins: [{
    name: 'store-sample-data', enforce: 'pre',
    resolveId(id) { if (id === './api') return '\0store-api'; },
    load(id) { if (id === '\0store-api') return api; },
    transformIndexHtml(html) { return html.replace('<head>', '<head>' + shim); },
    configureServer(dev) {
      dev.middlewares.use('/__store/keys', (request, response) => {
        if (request.method === 'POST') {
          let body = '';
          request.on('data', chunk => { body += chunk; if (body.length > 4096) request.destroy(); });
          request.on('end', () => {
            try {
              const key = JSON.parse(body);
              if (typeof key?.key !== 'string' || key.key.length > 20) throw new Error('bad key');
              pendingKeys.push(key);
              response.statusCode = 204; response.end();
            } catch { response.statusCode = 400; response.end('Expected {"key":"?","ctrl"?:true,"shift"?:true}'); }
          });
          return;
        }
        const keys = pendingKeys; pendingKeys = [];
        response.setHeader('content-type', 'application/json'); response.setHeader('cache-control', 'no-store');
        response.end(JSON.stringify(keys));
      });
    },
  }],
});
await server.listen();
console.log(`HUD Desk ${version} store preview${phone ? ' (phone page)' : ''}: http://127.0.0.1:${port}/?code=demo&lang=en`);
console.log(`Japanese preview URL: http://127.0.0.1:${port}/?code=demo&lang=ja`);
console.log('Synthetic data only. Sending and session creation are disabled.');
