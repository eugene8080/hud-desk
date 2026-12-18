// Render the real app and native SDK with synthetic data for store screenshots.
// No real bridge, credentials, agent process, or microphone is used.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createServer } from '../app/node_modules/vite/dist/node/index.js';
import { createImaging } from '../bridge/image.mjs';

const version = JSON.parse(readFileSync(new URL('../app/app.json', import.meta.url), 'utf8')).version;
// Agent activity (2026-12-02): 'Simplify sign-in' asks a question (needsYouAt), 'Nightly sync retries' finished
// four minutes ago unread (finishedAt), as an Orca bridge marks them; Recent keeps this order.
const sampleNow = Date.now();
const samples = [
  { handle: 'store-a12c34', title: 'Polish search UI', agent: 'cursor', state: 'busy', workspaceId: 'site', workspaceName: 'website' },
  { handle: 'store-b56d78', title: 'Review project', agent: 'pi', state: 'idle', workspaceId: 'docs', workspaceName: 'docs' },
  { handle: 'store-c90e12', title: 'Nightly sync retries', agent: 'claude', state: 'idle', unread: true, workspaceId: 'glass', workspaceName: 'orca-glass', finishedAt: sampleNow - 4 * 60000 },
  { handle: 'store-d34f56', title: 'Simplify sign-in', agent: 'codex', state: 'idle', unread: true, workspaceId: 'app', workspaceName: 'sample-app', needsYouAt: sampleNow - 2 * 60000 },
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
// Claude Code asking a numbered question (Eugene, 2026-11-30: show that users can guide Claude Code from
// the G2). The menu is what bridge/choices.mjs parses from an AskUserQuestion prompt; invented content.
const choiceText = [
  '/ The nightly sync stops when the vendor rate-limits us. Make it retry.',
  '> I read src/sync.ts and the vendor docs: they answer 429 with a Retry-After header.',
  '  There are a few ways to retry, and they change how long a run can take.',
].join('\n'); // The reader adds the menu's question and options under this (no need to repeat them here).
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
const byHandle = Object.fromEntries([
  ['store-a12c34', { text: nativeText, model: 'Composer 2.5', menu: null, progress: 'Editing files' }],
  ['store-b56d78', { text: nativeText, model: 'Qwopus-Pi-128k', menu: null }],
  ['store-c90e12', { text: choiceText, model: 'Opus 5.5', menu: choiceMenu }],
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
// A fresh hunt worktree has no store assets, private config or local model. Feed
// the normal image renderer invented grayscale pixels and supply canned readouts.
const hunt = process.argv.includes('--bug-hunt');
const huntImage = hunt ? Buffer.alloc(640 * 360) : null;
if (huntImage) {
  for (let y = 0; y < 360; y++) {
    for (let x = 0; x < 640; x++) huntImage[y * 640 + x] = x % 80 < 12 || y % 60 < 10 ? 48 : 220;
  }
}
const imageBytes = file => huntImage ?? readFileSync(file);
const local = hunt ? {} : (() => { try { return JSON.parse(readFileSync(new URL('../bridge/config.local.json', import.meta.url), 'utf8')); } catch { return {}; } })();
// STORE_VISION_MODEL names the local Ollama vision model where this checkout has no bridge config (a worktree).
const imaging = createImaging({ ffmpeg: local.ffmpegPath ?? local.beeper?.ffmpegPath,
  model: hunt ? undefined : process.env.STORE_VISION_MODEL || local.visionModel || local.beeper?.translationModel,
  ...(hunt && { prefetch: false, codec: { decode: pixels => ({ width: 640, height: 360, pixels }) },
    transport: async () => { throw new Error('Bug hunt fixture has no model transport.'); } }),
});
const pictureBytes = imageBytes(pictureFile);
const load = async () => pictureBytes;
const views = { fit: await imaging.render('picture', load, { view: 'fit' }), zoom: [] };
const firstZoom = await imaging.render('picture', load, { view: 'zoom', region: 0 });
for (let region = 0; region < firstZoom.regions; region++) views.zoom.push(await imaging.render('picture', load, { view: 'zoom', region }));
const fractalBytes = imageBytes(pictureFile);
const fractalLoad = async () => fractalBytes;
const fractal = { fit: await imaging.render('fractal', fractalLoad, { view: 'fit' }), zoom: [] };
const fractalZoom = await imaging.render('fractal', fractalLoad, { view: 'zoom', region: 0 });
for (let region = 0; region < fractalZoom.regions; region++) fractal.zoom.push(await imaging.render('fractal', fractalLoad, { view: 'zoom', region }));
// A news-style line chart with invented data (scripts/make-store-chart.py). Eugene chose this
// look-alike over a newsletter's real chart for the README and store (2026-11-27): same genre, nothing
// copied. Views and the AI Readout come from the bridge's picture code and the local vision model; the
// readout is cached next to the chart.
const chartBytes = imageBytes(new URL('../.local/store-assets/markets-chart.png', import.meta.url));
const chartLoad = async () => chartBytes;
const chart = { fit: await imaging.render('chart', chartLoad, { view: 'fit' }), zoom: [] };
const chartZoom = await imaging.render('chart', chartLoad, { view: 'zoom', region: 0 });
for (let region = 0; region < chartZoom.regions; region++) chart.zoom.push(await imaging.render('chart', chartLoad, { view: 'zoom', region }));
const chartReadoutFile = new URL('../.local/store-assets/markets-chart-readout.txt', import.meta.url);
let chartReadout;
try { chartReadout = hunt ? 'A sample chart with grid lines.' : readFileSync(chartReadoutFile, 'utf8'); } catch {
  chartReadout = (await imaging.render('chart', chartLoad, { view: 'read' })).text;
  writeFileSync(chartReadoutFile, chartReadout);
}
// AI Labels (1.0.96): the chart's words drawn back on it in Scientifica. The answer (picture plus
// labels) is cached next to the chart like the readout, so later starts skip the model call.
const chartLabelsFile = new URL('../.local/store-assets/markets-chart-labels.json', import.meta.url);
try { chart.labels = hunt ? { ...chart.fit, view: 'labels', labels: [] } : JSON.parse(readFileSync(chartLabelsFile, 'utf8')); } catch {
  chart.labels = await imaging.render('chart', chartLoad, { view: 'labels' });
  writeFileSync(chartLabelsFile, JSON.stringify(chart.labels));
}
// An invented infographic (scripts/make-store-infographic.py; Eugene, 2026-11-30: the website's Pictures
// section shows one picture in all four views). Original Picture and Zoom come from the bridge's picture
// code; the AI Readout and AI Labels are the local vision model's answers, cached next to it like the chart's.
const infoBytes = imageBytes(new URL('../.local/store-assets/infographic.png', import.meta.url));
const infoLoad = async () => infoBytes;
const info = { fit: await imaging.render('infographic', infoLoad, { view: 'fit' }), zoom: [] };
const infoZoom = await imaging.render('infographic', infoLoad, { view: 'zoom', region: 0 });
for (let region = 0; region < infoZoom.regions; region++) info.zoom.push(await imaging.render('infographic', infoLoad, { view: 'zoom', region }));
const infoReadoutFile = new URL('../.local/store-assets/infographic-readout.txt', import.meta.url);
let infoReadout;
try { infoReadout = hunt ? 'A sample infographic with a grid.' : readFileSync(infoReadoutFile, 'utf8'); } catch {
  infoReadout = (await imaging.render('infographic', infoLoad, { view: 'read' })).text;
  if (typeof infoReadout !== 'string' || !infoReadout.trim()) throw new Error('The vision model gave no readout for the infographic.');
  writeFileSync(infoReadoutFile, infoReadout);
}
const infoLabelsFile = new URL('../.local/store-assets/infographic-labels.json', import.meta.url);
try { info.labels = hunt ? { ...info.fit, view: 'labels', labels: [] } : JSON.parse(readFileSync(infoLabelsFile, 'utf8')); } catch {
  info.labels = await imaging.render('infographic', infoLoad, { view: 'labels' });
  writeFileSync(infoLabelsFile, JSON.stringify(info.labels));
}
let readout;
try { readout = hunt ? 'An invented grayscale image with intersecting lines.' : readFileSync(readoutFile, 'utf8'); } catch {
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
// Jo (2026-11-30, Eugene: a friendly chat between two friends, so Tube 1/2 shows off the chat look): an
// invented one-to-one chat, newest in the list. No emoji (the glasses fonts lack them).
const chats = [
  { id: 'jo', title: 'Jo', date: now - 6 * 60000, unread: true, unreadCount: 1, network: 'WhatsApp' },
  { id: 'site', title: 'Renovation: House B', date: now - 20 * 60000, unread: true, unreadCount: 3, network: 'WhatsApp' },
  { id: 'trail', title: 'Trail work', date: now - 2 * 3600000, unread: true, unreadCount: 1, network: 'Signal', hasPdf: true },
  { id: 'gen', title: 'Generative art', date: now - 3 * 3600000, unread: false, network: 'Telegram' },
  { id: 'reading', title: 'Reading group', date: now - 5 * 3600000, unread: false, network: 'Telegram' },
  { id: 'garden', title: 'Garden planning', date: now - 26 * 3600000, unread: false, network: 'WhatsApp' },
  // The owner's own chat (2026-12-02): Beeper's title is the owner's number; the bridge sends the owner's name
  // (selfName), shown as 'Alex Sample (You)'. Invented name and number.
  { id: 'me', title: '+1 555 0100', selfName: 'Alex Sample', date: now - 30 * 3600000, unread: false, network: 'WhatsApp' },
  { id: 'equip', title: 'Equipment', date: now - 50 * 3600000, unread: false, network: 'Signal' },
];
const siteList = 'Site walk notes\n• 2/F 走廊窗好緊, 開唔到\n• G/F 廚房窗要換鉸\n• 1/F corridor window - cannot tilt\n• LG/F 泳池門鎖唔到';
const siteLines = [null, '2/F corridor window is very tight, cannot be opened', 'G/F kitchen window needs new hinges', null, 'LG/F pool door cannot be locked'];
const chatMessages = {
  jo: [
    { id: 'j1', own: false, from: 'Jo', date: now - 41 * 60000, text: 'Hey! What are you up to this weekend?' },
    { id: 'j2', own: true, from: '', date: now - 38 * 60000, text: 'Finishing a project on Friday, then nothing. You?' },
    { id: 'j3', own: false, from: 'Jo', date: now - 35 * 60000, text: 'Same. Coffee on Saturday?' },
    { id: 'j4', own: true, from: '', date: now - 30 * 60000, text: 'Yes! 10:00 at Tidewater Coffee? It is quiet, right by the harbour.' },
    { id: 'j5', own: false, from: 'Jo', date: now - 24 * 60000, text: 'Perfect. The one with the big window seats?' },
    { id: 'j6', own: true, from: '', date: now - 20 * 60000, text: 'That one. Whoever loses the crossword buys the second round.' },
    { id: 'j7', own: true, from: '', date: now - 19 * 60000, text: 'See you at 10!' },
    { id: 'j8', own: false, from: 'Jo', date: now - 6 * 60000, text: 'Deal. Bringing a pen and a strategy.' },
  ],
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
  reading: [
    { id: 'r0', own: false, from: 'Ana', date: now - 5 * 3600000 - 60000, text: 'Poster for Thursday: the wind farm talk.' },
    { id: 'r1', own: false, from: 'Ana', date: now - 5 * 3600000, text: 'Northwind Shoals fact sheet', media: 'Photo', image: true },
  ],
};
// Reader (2026-11-30): invented documents only. Articles (one a Wayback copy), PDFs made by Marker and by
// Claude, a PDF from a chat still converting, a pasted note and a Markdown agenda.
const readerTexts = {
  // A newspaper-style story (Eugene, 2026-11-30: the Reader picture should look like a newspaper article,
  // not the table again). Invented: no real publication, place, person or quote. Same facts as before, so
  // the AI Chat summary of this article (aiChats 'trail-sum') still matches it.
  trail: ['# The quiet craft of trail maintenance', '', 'Volunteers keep forty kilometres of valley paths open, one drain at a time.', '',
    'By a staff writer', '',
    'ELMBROOK VALLEY, 30 November - Most walkers never notice a well-kept trail. The drains carry the rain away, the steps sit level, and the signs point the right way. That is the point: good maintenance disappears.',
    '', 'Every crew learns the same rule in its first season. Water does the damage, so the work starts with water. A blocked drain sends the next storm down the path, and by spring the path is a stream bed.',
    '', '> "The best trail work is the work nobody sees," one crew leader said.',
    '', 'A loose step takes ten minutes to fix in May and a whole day in October. Crews walk their section every month and fix what they find, rather than waiting for a big repair.',
    '', 'Volunteers keep notes in a shared logbook: the date, the section, and what was done. Over a few years the logbook shows which drains block and which steps move.'].join('\n'),
  // The one real article in the fixture (2026-12-08, Eugene): 'Is There a Santa Claus?', the editorial by Francis P. Church in
  // The Sun (New York), 21 September 1897. Public domain (Wikisource tag PD-old; the author died in 1906, The Sun closed in 1950).
  // Words verbatim from Wikisource, in scripts/store-fixture-santa.md. Caption wherever it is shown: 'Public-domain example: The Sun
  // (New York), 21 September 1897.' Every other paper and story in this file is invented.
  santa: readFileSync(new URL('./store-fixture-santa.md', import.meta.url), 'utf8').split('\r\n').join('\n').trimEnd(),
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
// Web addresses of the link documents (2026-12-01: the source line of a shared copy). Invented, example.org.
const readerUrls = { santa: 'https://en.wikisource.org/wiki/Is_There_a_Santa_Claus%3F_(New_York_Sun)', trail: 'https://example.org/trail-maintenance', bridges: 'https://example.org/valley-footbridges' };
const readerItems = [
  { id: 'trail', title: 'The quiet craft of trail maintenance', kind: 'article', source: 'link', addedAt: now - 15 * 60000, status: 'ready', engine: 'readability', opened: false, position: 0, length: readerTexts.trail.length },
  { id: 'santa', title: 'Is There a Santa Claus?', kind: 'article', source: 'link', addedAt: now - 40 * 60000, status: 'ready', engine: 'readability', opened: true, position: 0, length: readerTexts.santa.length },
  { id: 'handbook', title: 'Field station handbook', kind: 'pdf', source: 'folder', addedAt: now - 2 * 3600000, status: 'ready', engine: 'marker', opened: true, position: 0, length: readerTexts.handbook.length },
  { id: 'map', title: 'East loop map', kind: 'pdf', source: 'chat', addedAt: now - 2 * 3600000 + 60000, status: 'converting', engine: null, convertingWith: 'marker', opened: false, position: 0, length: 0 },
  { id: 'logbook', title: 'Station logbook, spring', kind: 'pdf', source: 'folder', addedAt: now - 26 * 3600000, status: 'ready', engine: 'claude', opened: true, position: 0, length: readerTexts.logbook.length, versions: 2 },
  { id: 'packing', title: 'Packing list for the spring survey', kind: 'text', source: 'text', addedAt: now - 28 * 3600000, status: 'ready', engine: 'plain', opened: true, position: 0, length: readerTexts.packing.length },
  { id: 'bridges', title: 'Footbridges of the valley', kind: 'article', source: 'link', addedAt: now - 3 * 86400000, status: 'ready', engine: 'readability', opened: true, position: 0, length: readerTexts.bridges.length },
  { id: 'agenda', title: 'Workshop agenda', kind: 'markdown', source: 'folder', addedAt: now - 4 * 86400000, status: 'ready', engine: 'plain', opened: false, position: 0, length: readerTexts.agenda.length },
];

// News feeds and the PC library (2026-12-08, store refresh for 1.0.232). Every paper, story and folder is invented:
// no real publication, headline, person or logo (Eugene: no real news content in public material). Four papers
// show the four access types: a subscription, a metered paper with a monthly allowance, a free-stories paper
// and a free one. Their stories carry the headline markers ('/' not opened, '-' opened) and the |P phone-copy mark.
const newsTexts = {
  'harbour-1': ['# Harbour council backs the new ferry timetable', '', 'The Harbour Ledger | staff report', '',
    'PORT ALDER - The council voted 7 to 2 on Monday to run the evening ferry every twenty minutes from March, ending a three-year wait for commuters on the north shore.',
    '', 'Councillors said the longer service pays for itself within two years. A second boat joins the route in February.',
    '', '> "People plan their whole evening around the last ferry," said one councillor. "That should stop."',
    '', 'Fares stay the same. The council will review ridership in the autumn.'].join('\n'),
  'harbour-2': '# Tide tables move to a shared calendar\n\nThe harbour office now publishes tide times as a calendar anyone can add to a phone.',
  'harbour-3': '# Lighthouse keepers’ cottage opens to visitors\n\nThe cottage below the Alder Point light opens on weekends from April, with a small exhibit on the keepers’ logbooks.',
  'harbour-4': '# Fish market adds a Sunday stall\n\nTraders at the quay will open a Sunday stall from next month, selling the morning’s catch until noon.',
  'harbour-5': '# Rowing club wins the estuary cup\n\nThe Port Alder crew took the cup by two lengths on a calm morning, their third win in five years.',
  'courier-1': ['# Orchard growers brace for an early frost', '', 'Valley Courier | farm desk', '',
    'MILLBANK - Growers across the valley are covering young trees after a forecast of three nights below freezing, two weeks ahead of the usual date.',
    '', 'Extension officers advise watering the soil before dusk and keeping covers loose.'].join('\n'),
  'meridian-1': '# A school garden turns four hundred meals into compost\n\nOpen Meridian | community\n\nStudents at the Riverside school weigh every tray, and the garden beds now take the result.',
};
const newsDocs = [
  { id: 'harbour-1', title: 'Harbour council backs the new ferry timetable', kind: 'article', source: 'link', addedAt: now - 20 * 60000, status: 'ready', engine: 'readability', opened: false, position: 0, length: newsTexts['harbour-1'].length, news: 'harbour' },
  { id: 'harbour-2', title: 'Tide tables move to a shared calendar', kind: 'article', source: 'link', addedAt: now - 50 * 60000, status: 'ready', engine: 'readability', opened: true, position: 0, length: newsTexts['harbour-2'].length, news: 'harbour' },
  { id: 'harbour-3', title: 'Lighthouse keepers’ cottage opens to visitors', kind: 'article', source: 'link', addedAt: now - 3 * 3600000, status: 'ready', engine: 'readability', opened: false, position: 0, length: newsTexts['harbour-3'].length, news: 'harbour' },
  { id: 'harbour-4', title: 'Fish market adds a Sunday stall', kind: 'article', source: 'link', addedAt: now - 5 * 3600000, status: 'ready', engine: 'readability', opened: true, position: 0, length: newsTexts['harbour-4'].length, news: 'harbour' },
  { id: 'harbour-5', title: 'Rowing club wins the estuary cup', kind: 'article', source: 'link', addedAt: now - 8 * 3600000, status: 'ready', engine: 'readability', opened: true, position: 0, length: newsTexts['harbour-5'].length, news: 'harbour' },
  { id: 'courier-1', title: 'Orchard growers brace for an early frost', kind: 'article', source: 'link', addedAt: now - 70 * 60000, status: 'ready', engine: 'readability', opened: false, position: 0, length: newsTexts['courier-1'].length, news: 'courier' },
  { id: 'meridian-1', title: 'A school garden turns four hundred meals into compost', kind: 'article', source: 'link', addedAt: now - 90 * 60000, status: 'ready', engine: 'readability', opened: false, position: 0, length: newsTexts['meridian-1'].length, news: 'meridian' },
];
const newsMeterSeen = now - 14 * 60000;
const newsFeeds = [
  { id: 'harbour', name: 'The Harbour Ledger', url: 'https://example.org/harbour/feed.xml', kind: 'rss', onlyReadable: true, refreshedAt: now - 8 * 60000, items: 5, ready: 5, unread: 2, subscriber: 0, failed: 0, fetching: 0, error: '', chrome: true, preloadMode: 'ahead', access: 'subscription' },
  { id: 'courier', name: 'Valley Courier', url: 'https://example.org/courier/feed.xml', kind: 'rss', onlyReadable: true, refreshedAt: now - 9 * 60000, items: 5, ready: 2, unread: 2, subscriber: 0, failed: 0, fetching: 0, error: '', chrome: true, preloadMode: 'open', access: 'metered', allowance: 5, meter: { used: 3, total: 5, source: 'site', seenAt: newsMeterSeen } },
  { id: 'meridian', name: 'Open Meridian', url: 'https://example.org/meridian/', kind: 'page', onlyReadable: true, refreshedAt: now - 11 * 60000, items: 5, ready: 1, unread: 1, subscriber: 0, failed: 0, fetching: 0, error: '', chrome: true, preloadMode: 'ahead', access: 'free-stories' },
  { id: 'lantern', name: 'Daily Lantern', url: 'https://example.org/lantern/feed.xml', kind: 'rss', onlyReadable: true, refreshedAt: now - 12 * 60000, items: 5, ready: 0, unread: 0, subscriber: 0, failed: 0, fetching: 0, error: '', chrome: false, preloadMode: 'ahead', access: 'free' },
];
const newsLists = {
  harbour: [
    { key: 'h1', title: 'Harbour council backs the new ferry timetable', state: 'ready', id: 'harbour-1', opened: false, publishedAt: now - 20 * 60000 },
    { key: 'h2', title: 'Tide tables move to a shared calendar', state: 'ready', id: 'harbour-2', opened: true, publishedAt: now - 50 * 60000 },
    { key: 'h3', title: 'Lighthouse keepers’ cottage opens to visitors', state: 'ready', id: 'harbour-3', opened: false, publishedAt: now - 3 * 3600000 },
    { key: 'h4', title: 'Fish market adds a Sunday stall', state: 'ready', id: 'harbour-4', opened: true, publishedAt: now - 5 * 3600000 },
    { key: 'h5', title: 'Rowing club wins the estuary cup', state: 'ready', id: 'harbour-5', opened: true, publishedAt: now - 8 * 3600000 },
  ],
  courier: [
    { key: 'c1', title: 'Orchard growers brace for an early frost', state: 'ready', id: 'courier-1', opened: false, publishedAt: now - 70 * 60000 },
    { key: 'c2', title: 'New bus shelter for the Millbank crossroads', state: 'unopened', free: true, publishedAt: now - 4 * 3600000 },
    { key: 'c3', title: 'Beekeepers count a record spring', state: 'unopened', publishedAt: now - 6 * 3600000 },
    { key: 'c4', title: 'Library extends its evening hours', state: 'unopened', free: true, publishedAt: now - 9 * 3600000 },
    { key: 'c5', title: 'Bridge repairs to close one lane in May', state: 'unopened', publishedAt: now - 11 * 3600000 },
  ],
  meridian: [
    { key: 'm1', title: 'A school garden turns four hundred meals into compost', state: 'ready', id: 'meridian-1', opened: false, free: true, publishedAt: now - 90 * 60000 },
    { key: 'm2', title: 'Night market returns to the old depot', state: 'unopened', free: true, publishedAt: now - 3 * 3600000 },
    { key: 'm3', title: 'Council survey: what should the riverside become?', state: 'unopened', publishedAt: now - 5 * 3600000 },
    { key: 'm4', title: 'Cycle lanes: the first year in numbers', state: 'unopened', publishedAt: now - 7 * 3600000 },
    { key: 'm5', title: 'Choir seeks singers for the summer concert', state: 'unopened', free: true, publishedAt: now - 10 * 3600000 },
  ],
  lantern: [
    { key: 'l1', title: 'Ten walks for a long weekend', state: 'unopened', publishedAt: now - 2 * 3600000 },
    { key: 'l2', title: 'The bakery that opens at four', state: 'unopened', publishedAt: now - 6 * 3600000 },
    { key: 'l3', title: 'What the old maps got wrong', state: 'unopened', publishedAt: now - 9 * 3600000 },
  ],
};
const newsPresets = [{ id: 'invented-harbour', name: 'The Harbour Ledger', paper: 'The Harbour Ledger', kind: 'rss', access: 'subscription' }];
// PC library (Browse): two library folders, each with invented folders and files. Ids are 16 hex digits, as the bridge makes them.
const libRoots = [
  { id: '0a1b2c3d4e5f6071', label: 'Documents', path: '/Users/sample/Documents', available: true },
  { id: '1b2c3d4e5f607182', label: 'Field station', path: '/Users/sample/OneDrive/Field station', available: true, client: 'OneDrive' },
];
const libEntries = {
  '': [
    { name: 'Handbooks', type: 'folder', modifiedAt: now - 5 * 86400000 },
    { name: 'Reports', type: 'folder', modifiedAt: now - 12 * 86400000 },
    { name: 'Field station handbook.pdf', type: 'file', kind: 'pdf', size: 2400000, modifiedAt: now - 2 * 3600000, doc: { id: 'handbook', status: 'ready', engine: 'marker', opened: true, position: Math.round(readerTexts.handbook.length * 0.35), length: readerTexts.handbook.length } },
    { name: 'Spring survey notes.md', type: 'file', kind: 'markdown', size: 8200, modifiedAt: now - 3 * 86400000 },
    { name: 'Valley birds.epub', type: 'file', kind: 'epub', size: 1300000, modifiedAt: now - 20 * 86400000 },
  ],
};

// AI Chat (1.0.134 onwards; store refresh 2026-11-30). All six engines report available; every chat is
// invented. Model ids are public ones; no key, account or real answer appears (keys are never sent to the
// phone: it shows a fixed mask and where the key comes from).
const aiEngines = [
  { id: 'local', model: 'qwen3:32b', models: ['qwen3:32b', 'gemma3:27b', 'llama3.3:70b'], available: true, web: true, webEnabled: true },
  { id: 'claude', model: 'sonnet', models: ['sonnet', 'opus', 'haiku'], available: true, web: true, webEnabled: true },
  { id: 'codex', model: 'auto', models: [], available: true, web: true, webEnabled: true },
  { id: 'cursor', model: 'auto', models: [], available: true, web: true, webEnabled: true },
  { id: 'antigravity', model: 'auto', models: ['auto', 'gemini-4-hydrogen-high', 'gemini-4-hydrogen-xhigh', 'gemini-4-hydrogen-medium', 'gemini-4-hydrogen-low'],
    available: true, web: true, webEnabled: true },
  { id: 'openrouter', model: 'deepseek/deepseek-chat', models: [], available: true, web: true, webEnabled: false },
  { id: 'gemini', model: 'gemini-flash-lite-latest', models: ['gemini-flash-lite-latest', 'gemini-flash-latest', 'gemini-pro-latest'], available: true, web: true, webEnabled: true },
];
const aiCatalog = { recommended: ['deepseek/deepseek-chat', 'meta-llama/llama-3.3-70b-instruct:free', 'mistralai/mistral-small-3.2-24b-instruct'],
  models: [{ id: 'deepseek/deepseek-chat', name: 'DeepSeek: DeepSeek V3' }, { id: 'meta-llama/llama-3.3-70b-instruct:free', name: 'Meta: Llama 3.3 70B Instruct (free)' },
    { id: 'mistralai/mistral-small-3.2-24b-instruct', name: 'Mistral: Mistral Small 3.2 24B' }] };
// Google Calendar in AI Chat (2026-12-02, docs/calendar.md): two chats with the Calendar switch on. 'week' answered
// from the calendar and added an event; 'dentist' proposed one that waits for review (the glasses open its review
// page by itself; the phone shows Add to calendar). Invented calendars and events, relative to today in the PC's zone.
const dayAt = (days, hour, minute = 0) => { const d = new Date(now); d.setDate(d.getDate() + days); d.setHours(hour, minute, 0, 0); return d.getTime(); };
const wall = ms => { const d = new Date(ms); const p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`; };
const pcZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
const calendarEvent = (id, title, start, end, status, extra = {}) => ({ id, account: 'home', accountShort: 'H', calendar: 'sample.home@example.org',
  calendarName: 'Home', title, allDay: false, start: wall(start), end: wall(end), timeZone: pcZone, startAt: start, endAt: end, status, ...extra });
const calendarChats = [
  { id: 'dentist', item: null, title: 'Dentist appointment', engine: 'local', model: 'qwen3:30b', calendar: true, updatedAt: now - 2 * 60000, history: [
    { role: 'user', calendar: true, content: 'Book the dentist the day after tomorrow at 15:00 for an hour, at the Harbour Street clinic.' },
    { role: 'assistant', content: 'You are free then: your last event that day ends at 12:00. Here is the appointment for your Home calendar.',
      event: calendarEvent('fixture-dentist', 'Dentist check-up', dayAt(2, 15), dayAt(2, 16), 'proposed',
        { location: 'Harbour Street Dental, 12 Harbour Street', notes: 'Bring the insurance card. Arrive 10 minutes early.' }) },
  ] },
  { id: 'week', item: null, title: 'What is on tomorrow', engine: 'claude', model: 'sonnet', calendar: true, updatedAt: now - 20 * 60000, history: [
    { role: 'user', calendar: true, content: 'What is on my calendar tomorrow, and when am I free for an hour?' },
    { role: 'assistant', content: 'Tomorrow you have three events:\n- 09:30-10:00 Team stand-up [Work]\n- 12:30-13:30 Lunch with Sam @ Riverside Cafe [Home]\n- 16:00-17:00 Design review [Work]\n\nYou are free for an hour from 10:00 to 12:30 and from 13:30 to 16:00.' },
    { role: 'user', calendar: true, content: 'Put a focus block from 10:30 to 11:30.' },
    { role: 'assistant', content: 'Here is a focus block in the gap after the stand-up.',
      event: calendarEvent('fixture-focus', 'Focus block', dayAt(1, 10, 30), dayAt(1, 11, 30), 'added', { calendar: 'sample.work@example.com', calendarName: 'Work', account: 'work', accountShort: 'W' }) },
  ] },
];
const calendarStatus = { timeZone: pcZone, newChats: false, windowDays: { past: 7, ahead: 30 }, default: { account: 'home', calendar: 'sample.home@example.org' },
  accounts: [
    { id: 'work', short: 'W', address: 'sample.work@example.com', state: 'connected', canAdd: true, calendars: [
      { id: 'sample.work@example.com', name: 'Work', timeZone: pcZone, role: 'owner', primary: true, writable: true, shown: true },
      { id: 'team@group.calendar.example.com', name: 'Team rota', timeZone: pcZone, role: 'reader', primary: false, writable: false, shown: true },
      { id: 'holidays@group.calendar.example.com', name: 'Public holidays', timeZone: pcZone, role: 'reader', primary: false, writable: false, shown: false },
    ] },
    { id: 'home', short: 'H', address: 'sample.home@example.org', state: 'connected', canAdd: true, calendars: [
      { id: 'sample.home@example.org', name: 'Home', timeZone: pcZone, role: 'owner', primary: true, writable: true, shown: true },
      { id: 'family@group.calendar.example.org', name: 'Family', timeZone: pcZone, role: 'owner', primary: false, writable: true, shown: true },
    ] },
    { id: 'club', short: 'C', address: 'sample.club@example.net', state: 'not connected', canAdd: false, calendars: [], command: 'npm run calendar:connect -- --account club' },
  ] };
const aiChats = [
  ...calendarChats,
  // The concert search (Eugene, 2026-11-30: "AI chat should include the original prompt from the user ...
  // 'find me concerts in my area coming up in the next two months'"). The app starts the latest answer on a
  // new page, so a short follow-up turn keeps his prompt and the concert answer together on page 1.
  // Invented concerts, venues and sources (example domains); dates from 30 Nov 2026, weekdays checked.
  { id: 'concerts', item: null, title: 'Concerts in the next two months', engine: 'claude', model: 'sonnet', updatedAt: now - 45 * 60000, history: [
    { role: 'user', content: 'Find me concerts in my area coming up in the next two months.' },
    { role: 'assistant', content: ['I searched the web. Four concerts near you between now and the end of January:', '',
      '| Date | Concert | Venue | From |', '|---|---|---|---|',
      '| Sat 5 Dec | Harbour Strings: winter Bach | Quayside Hall | $35 |',
      '| Fri 11 Dec | The Low Tide Trio (jazz) | Lantern Room | $28 |',
      '| Sat 9 Jan | Northline (indie rock) | The Depot | $45 |',
      '| Sun 24 Jan | City Youth Orchestra: film music | Riverside Theatre | $20 |', '',
      'Tickets for Northline sell fast; the others still have seats.', '',
      'Sources: events.example.com/concerts, tickets.example.org/winter, listings.example.net/january'].join('\n') },
    { role: 'user', content: 'Which ones are under $30?' },
    { role: 'assistant', content: 'The Low Tide Trio on Friday 11 December ($28) and the City Youth Orchestra on Sunday 24 January ($20).' },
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
// Read marks (2026-12-02; Coding's marks on AI Chat rows): 'Renovation: House B' is making a reply (the moving
// dot), the concerts and the trail summary have replies not yet opened ('/'), the rest are read ('-').
const aiMarks = { concerts: { unread: true }, 'trail-sum': { unread: true }, 'site-fixes': { working: true, pending: 'Which of these need a contractor?' } };
for (const chat of aiChats) Object.assign(chat, { working: false, unread: false, repliedAt: chat.updatedAt }, aiMarks[chat.id]);
// Video mode (STORE_VIDEO=1, the promotional video: scripts/make-video.mjs, docs/video/storyboard-1.0.233.md). The same
// invented data, plus what the video's scenes need: the 1897 article arrives in Clipped just now (unopened), Jo sends a
// voice note, the PC library holds the public-domain book, and the answers the app asks for come from
// .local/store-assets/ (made on this PC by scripts/video-assets.mjs: the local Ollama model, local Whisper, the bridge's
// EPUB conversion). Sends, shares and choices answer 'ok' and go nowhere: this fixture has no bridge behind it.
const video = !hunt && process.env.STORE_VIDEO === '1';
// The lifestyle video (STORE_LIFESTYLE=1 with STORE_VIDEO=1; docs/video/storyboard-lifestyle.md): the same data plus Sam, an
// invented friend planning a film night (the couch scene), and the local model's Greek-yogurt answer (the supermarket
// scene). Off by default, so the 1.0.233 tour's Messaging list records as before.
const lifestyleMode = video && process.env.STORE_LIFESTYLE === '1';
const optionalJson = file => { try { return JSON.parse(readFileSync(new URL(`../.local/store-assets/${file}`, import.meta.url), 'utf8')); } catch { return null; } };
const yogurtAnswer = lifestyleMode ? optionalJson('video-yogurt-answer.json') : null;
const videoData = video ? {
  summary: optionalJson('video-santa-summary.json'),
  voices: Object.fromEntries(['coding-reply', 'jo-message', 'jo-reply'].map(id => [id, optionalJson(`video-voice-${id}.json`)?.transcript ?? null])),
  book: optionalJson('book/book.json'),
  // Only an answer that passed scripts/video-assets.mjs's plausibility check (check.ok) is ever shown.
  yogurt: yogurtAnswer?.check?.ok ? { question: yogurtAnswer.question, answer: yogurtAnswer.answer, model: yogurtAnswer.model } : null,
} : null;
if (video) {
  const santa = readerItems.find(item => item.id === 'santa');
  Object.assign(santa, { addedAt: now - 60000, opened: false });
  readerItems.sort((a, b) => b.addedAt - a.addedAt);
  chatMessages.jo.push({ id: 'j9', own: false, from: 'Jo', date: now - 2 * 60000, text: '', media: 'Voice', voice: { id: 'j9', duration: 7 } });
  Object.assign(chats.find(chat => chat.id === 'jo'), { date: now - 2 * 60000, unreadCount: 2 });
  if (videoData.book) {
    libEntries[''].splice(2, 0, { name: 'The Adventures of Sherlock Holmes.epub', type: 'file', kind: 'epub', size: 379503, modifiedAt: now - 6 * 86400000,
      doc: { id: 'book', status: 'ready', engine: 'plain', opened: false, position: 0, length: videoData.book.text.length } });
  }
  // The ferry story runs to several pages, so the video can turn them (invented, like the rest of the paper).
  newsTexts['harbour-1'] = [newsTexts['harbour-1'], '',
    '## A second boat in February', '',
    'The harbour board has leased a second ferry from the island service while its own new boat is built. The leased boat seats 120 and makes the crossing in eighteen minutes, two minutes slower than the current ferry.',
    '', 'Crews will train on the evening route through January. The first twenty-minute evening timetable starts on the first Monday of March, with a ferry leaving each side at the hour, twenty past and twenty to.',
    '', '## What commuters said', '',
    'At a public meeting last month, most of the forty speakers asked for a later last ferry rather than more frequent ones. The board answered that the last sailing will move from 22:10 to 23:30 on Fridays and Saturdays.',
    '', 'Cyclists asked for more room on deck. The leased boat has racks for twelve bicycles; the board will count how many are used and report in June.',
    '', '## The cost', '',
    'The longer service costs about 410,000 a year to run. The board expects fares from new evening riders to cover it within two years, and has kept the fare at 3.20 for a single trip and 54.00 for a monthly pass.',
    '', 'The autumn review will look at ridership, late arrivals and the bicycle count before the timetable is fixed for next year.'].join('\n');
  newsDocs.find(doc => doc.id === 'harbour-1').length = newsTexts['harbour-1'].length;
  // The local engine shows the model that wrote the cached answer.
  if (videoData.summary) Object.assign(aiEngines.find(engine => engine.id === 'local'), { model: videoData.summary.model, models: [videoData.summary.model] });
}
if (lifestyleMode) {
  // Sam (invented), newest in Messaging: a film night on Friday; the couch scene answers by voice.
  chats.unshift({ id: 'sam', title: 'Sam', date: now - 3 * 60000, unread: true, unreadCount: 1, network: 'Signal' });
  chatMessages.sam = [
    { id: 'm1', own: false, from: 'Sam', date: now - 34 * 60000, text: 'Film night at mine on Friday? Pizza at seven.' },
    { id: 'm2', own: true, from: '', date: now - 31 * 60000, text: 'Who else is coming?' },
    { id: 'm3', own: false, from: 'Sam', date: now - 3 * 60000, text: 'Ana and Leo. And it is your turn to pick the film!' },
  ];
  // Cafe POV (cafe-swipe, 2026-12-08): Nightly sync is already answered, long enough for Pg1/2 -> Pg2/2 on a phone
  // preview swipe (Coding opens through openReader, so flipReader pages it). Invented content, same session.
  byHandle['store-c90e12'] = {
    text: [
      '/ The nightly sync stops when the vendor rate-limits us. Make it retry.',
      '> I read src/sync.ts and the vendor docs: they answer 429 with a Retry-After header.',
      '  Plan: exponential backoff with jitter, honour Retry-After when it is present, and cap the wait.',
      '',
      '  In fetchPrices(region):',
      '  1. Wrap fetch in retry(() => fetch(url, { headers }), {',
      '       tries: 5, baseMs: 250, factor: 2, jitter: 0.2,',
      '       retryOn: (r) => r.status === 429 || r.status >= 500,',
      '       delayMs: (r, n) => {',
      '         const ra = Number(r.headers.get("Retry-After"));',
      '         if (Number.isFinite(ra) && ra >= 0) return Math.min(ra * 1000, 30_000);',
      '         return Math.min(250 * 2 ** n * (0.8 + Math.random() * 0.4), 30_000);',
      '       },',
      '     }).',
      '  2. On a final failure, log.warn("prices", region, status) and return the last partial list instead of',
      '     throwing, so one region cannot stop the whole nightly run.',
      '  3. Add tests/sync.retry.test.ts: a 429 with Retry-After: 1 is waited once; five 500s exhaust tries;',
      '     a 400 is not retried; jitter stays inside [0.8, 1.2] of the nominal delay.',
      '',
      '  Out of scope: queueing the region for a later job (that needs the worker table). Fixed delay is worse',
      '  under a shared vendor limit because every region wakes together.',
      '',
      '  Next: patch src/sync.ts, then npm test -- sync retry.',
    ].join('\n'),
    model: 'Opus 5.5',
    menu: null,
  };
  // The yogurt answer's model is the local engine's model (the summary's model when both exist: the same default).
  if (videoData.yogurt && !videoData.summary) Object.assign(aiEngines.find(engine => engine.id === 'local'), { model: videoData.yogurt.model, models: [videoData.yogurt.model] });
}
const aiSummaries = aiChats.map(({ history, pending, ...summary }) => summary);
const aiSettings = { engines: aiEngines, keySources: { openrouter: 'file', gemini: 'phone', local: 'phone' }, ollamaWebNeedsCredits: false };
const api = `
// Markets (2026-12-11): the same invented Demo companies as app/src/markets-demo.ts (never a live provider).
import { DEMO_MARKETS_PROVIDER, demoMarkets } from '/src/markets-demo.ts';
import { parseCompanyAnswer } from '/src/markets-company.ts';
import { parseIntradayAnswer } from '/src/markets-intraday.ts';
const marketQuery = (symbol, provider, options) => new URLSearchParams(Object.assign({}, symbol ? { symbol } : {}, provider ? { provider } : {}, options && options.refresh ? { refresh: '1' } : {}));
const aiSettings = ${JSON.stringify(aiSettings)};
const aiSummaries = ${JSON.stringify(aiSummaries)};
const aiChats = ${JSON.stringify(aiChats)};
const aiCalendar = ${JSON.stringify(calendarStatus)};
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
const info=${JSON.stringify(info)};
const infoReadout=${JSON.stringify(infoReadout)};
const infoView=(request)=>request.view==='read'?{text:infoReadout}:request.view==='labels'?info.labels:request.view==='zoom'?info.zoom[Math.min(request.region||0,info.zoom.length-1)]:info.fit;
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
  // A page the glasses rejected (app/src/main.ts logPageRejection, 2026-12-08): the sizes line goes to the console here.
  diagPage:async(line)=>{console.log('Store preview: page rejected:',line);return {ok:true};},
  capabilities:async()=>({voice:true,images:true,imageRead:true,imageLabels:true,modules:['coding','email','chat','reader','ai','markets'],ai:${JSON.stringify(aiEngines.map(engine => engine.id))},
    chatFeatures:{transcribe:true,translate:true},readerEngines:{text:true,marker:true,claude:true,codex:true},readerArchive:true,readerPage:true,readerDelete:true,readerFiles:true,
    readerPdfEngines:['local','text','ask','claude','codex'],readerCloudProxy:{proxy:null,from:'none'},readerExport:true,readerLibrary:true,readerNews:${newsFeeds.length},chatShare:true,chatSort:['recent','unread'],codingSort:['recent','activity'],aiCalendar:true,
    markets:{providers:[DEMO_MARKETS_PROVIDER]}}),
  markets:{
    settings:async()=>demoMarkets('GET','/api/markets/settings',new URLSearchParams(),{}),
    saveSettings:async body=>demoMarkets('POST','/api/markets/settings',new URLSearchParams(),body||{}),
    quotes:async(provider,options)=>demoMarkets('GET','/api/markets/quotes',marketQuery(undefined,provider,options),{}),
    detail:async(symbol,provider,options)=>demoMarkets('GET','/api/markets/detail',marketQuery(symbol,provider,options),{}),
    company:async(symbol,provider,options)=>parseCompanyAnswer(demoMarkets('GET','/api/markets/company',marketQuery(symbol,provider,options),{})),
    intraday:async(symbol,provider,options)=>parseIntradayAnswer(demoMarkets('GET','/api/markets/intraday',marketQuery(symbol,provider,options),{})),
  },
  ai:{
    engines:async()=>({engines:aiSettings.engines}),
    settings:async()=>aiSettings,
    setSettings:async()=>aiSettings,
    cursorModels:async()=>aiSettings,
    geminiModels:async()=>aiSettings,
    openRouterModels:async()=>(${JSON.stringify(aiCatalog)}),
    chats:async(page=0,item,size=8)=>{const rows=aiSummaries.filter(row=>!item||JSON.stringify(row.item)===JSON.stringify(item));
      return {items:rows.slice(page*size,page*size+size),total:rows.length,unread:rows.filter(row=>row.unread).length,hasMore:rows.length>(page+1)*size,size};},
    create:async()=>{throw new Error('engine unavailable');},
    detail:async(id)=>{const chat=aiChats.find(row=>row.id===id);if(!chat)throw new Error('source unavailable');
      const marks=aiSummaries.find(row=>row.id===id);return {...chat,...marks,elapsedSeconds:chat.working?12:null,calendarAvailable:true};},
    // Opened on the glasses: read in this page only (nothing is stored).
    read:async(id)=>{const row=aiSummaries.find(item=>item.id===id);if(row)row.unread=false;
      return {ok:true,working:!!row?.working,unread:false,listUnread:aiSummaries.filter(item=>item.unread).length};},
    delete:async()=>{throw new Error('Store preview: deleting is disabled.');},
    // Google Calendar (2026-12-02): Settings > Calendars and the review show; nothing is saved or added.
    calendar:async()=>aiCalendar,
    setCalendar:async()=>{throw new Error('Store preview: changing calendars is disabled.');},
    chatCalendar:async()=>{throw new Error('Store preview: changing calendars is disabled.');},
    addEvent:async()=>{throw new Error('Store preview: adding is disabled.');},
    cancelEvent:async()=>{throw new Error('Store preview: cancelling is disabled.');},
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
    // Unread first (2026-12-02): sorted as the bridge sorts (unread first, each part newest first).
    list:async(picks,page,size,sort)=>{const rows=${JSON.stringify(chats)};if(sort==='unread')rows.sort((a,b)=>Number(b.unread)-Number(a.unread)||b.date-a.date);
      if(${hunt} && size !== undefined){const filtered=picks.length?rows.filter(row=>picks.includes(row.network)):rows;
        return {items:filtered.slice(page*size,(page+1)*size),hasMore:(page+1)*size<filtered.length,
          unread:filtered.filter(row=>row.unread).length,total:filtered.length,totalExact:true,size};}
      return {items:page?[]:rows,hasMore:false,unread:2,total:rows.length,totalExact:true};},
    pdf:async()=>{throw new Error('Store preview: adding is disabled.');},
    messages:async id=>({messages:${JSON.stringify(chatMessages)}[id]||[{id:'x1',own:false,from:'Fixture sender',date:${now},text:'The sample schedule is ready for review.'}]}),
    translate:async(chatId,ids)=>({items:ids.map(id=>id==='s2'?{id,textLines:${JSON.stringify(siteLines)}}:{id,textLines:null})}),
    transcribe:async()=>({text:'',language:''}),
    image:async(chatId,messageId,request={})=>chatId==='gen'?pick(fractal,request):chatId==='reading'?infoView(request):view(request),
    read:async()=>({ok:true}),
    send:async()=>{throw new Error('Store preview: sending is disabled.');},
    // Send to a chat (2026-12-02): the picker and the review page show; sending is disabled.
    share:async()=>{throw new Error('Store preview: sending is disabled.');},
    shareImage:async()=>{throw new Error('Store preview: sending is disabled.');},
  },
  reader:{
    list:async(page)=>({ok:true,items:page?[]:${JSON.stringify(readerItems)},hasMore:false,total:${readerItems.length},unread:${readerItems.filter(item => !item.opened).length}}),
    doc:async(id)=>{const row=${JSON.stringify([...readerItems,...newsDocs])}.find(item=>item.id===id);if(!row)throw new Error('not found');if(row.status==='converting')throw new Error('converting');
      return {ok:true,id,title:row.title,text:${JSON.stringify({...readerTexts,...newsTexts})}[id]||'',engine:row.engine,position:row.position,kind:row.kind,...(${JSON.stringify(readerUrls)}[id]?{url:${JSON.stringify(readerUrls)}[id]}:{})};},
    // Save on the PC (2026-12-01): an invented folder; the fixture writes nothing.
    exports:async()=>({ok:true,folder:{path:'/Users/sample/Documents/HUD Desk exports',source:'default',exists:true}}),
    setExportFolder:async()=>{throw new Error('Store preview: changing the folder is disabled.');},
    exportText:async(name)=>({ok:true,name:name+'.md',folder:'/Users/sample/Documents/HUD Desk exports',path:'/Users/sample/Documents/HUD Desk exports/'+name+'.md'}),
    exportImage:async(name)=>({ok:true,name:name+'.png',folder:'/Users/sample/Documents/HUD Desk exports',path:'/Users/sample/Documents/HUD Desk exports/'+name+'.png'}),
    item:async(id)=>{const item=${JSON.stringify([...readerItems,...newsDocs])}.find(row=>row.id===id);if(!item)throw new Error('not found');return {ok:true,item};},
    // Send to a chat (2026-12-02): a web article's link, else the file the bridge would attach (an invented size).
    share:async(id)=>{const row=${JSON.stringify(readerItems)}.find(item=>item.id===id);if(!row)throw new Error('not found');const url=${JSON.stringify(readerUrls)}[id];
      if(url)return {ok:true,id,title:row.title,url};const pdf=row.kind==='pdf';
      return {ok:true,id,title:row.title,file:{name:row.title+(pdf?'.pdf':'.md'),type:pdf?'application/pdf':'text/markdown',size:pdf?1234567:(${JSON.stringify(readerTexts)}[id]||'').length}};},
    // News feeds and the PC library (2026-12-08): invented papers and folders (see newsFeeds, libRoots above).
    news:async()=>({ok:true,preload:10,feeds:${JSON.stringify(newsFeeds)},presets:${JSON.stringify(newsPresets)},unread:${newsFeeds.reduce((n, feed) => n + (feed.unread || 0), 0)}}),
    changeNews:async()=>{throw new Error('Store preview: changing feeds is disabled.');},
    newsList:async(feed,page)=>{const feeds=${JSON.stringify(newsFeeds)};const row=feeds.find(item=>item.id===feed);if(!row)throw new Error('not found');
      const items=${JSON.stringify(newsLists)}[feed]||[];
      return {ok:true,feed:{id:row.id,name:row.name,access:row.access,allowance:row.allowance,meter:row.meter},items:page?[]:items,hasMore:false,total:items.length,refreshedAt:row.refreshedAt};},
    newsOpen:async(feed,item)=>{const row=(${JSON.stringify(newsLists)}[feed]||[]).find(entry=>entry.key===item);if(!row?.id)throw new Error('Store preview: fetching is disabled.');return {ok:true,id:row.id,state:'ready'};},
    newsPreview:async()=>{throw new Error('Store preview: fetching is disabled.');},
    library:async()=>({ok:true,roots:${JSON.stringify(libRoots)},suggestions:[],max:8}),
    changeLibrary:async()=>{throw new Error('Store preview: changing folders is disabled.');},
    browse:async(root,path,page,sort)=>{const rootRow=${JSON.stringify(libRoots)}.find(item=>item.id===root);if(!rootRow)throw new Error('not found');
      const items=path?[]:${JSON.stringify(libEntries)}[''];
      return {ok:true,root:{id:rootRow.id,label:rootRow.label},path,name:path.split('/').pop()||rootRow.label,parent:path?path.split('/').slice(0,-1).join('/'):null,sort:sort||'name',page,size:items.length||8,items:page?[]:items,total:items.length,folders:items.filter(i=>i.type==='folder').length,files:items.filter(i=>i.type==='file').length,hasMore:false};},
    open:async(root,path)=>{if(/handbook/i.test(path))return {ok:true,id:'handbook',status:'ready',title:'Field station handbook',kind:'pdf',existing:true};throw new Error('Store preview: opening is disabled.');},
    recent:async()=>({ok:true,items:[],hasMore:false,total:0}),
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
};${video ? videoApi() : ''}`;
// The video mode's answers (see 'Video mode' above). State lives in the page: a reload starts every scene afresh.
// window.__video.transcript: the next hold-to-talk transcript, set by scripts/make-video.mjs before a recording.
function videoApi() {
  return `
const video=${JSON.stringify(videoData)};
window.__video=window.__video||{transcript:null,thinkMs:6000};
const pause=ms=>new Promise(r=>setTimeout(r,ms));
api.transcribe=async()=>{await pause(900);const text=window.__video.transcript;if(!text)throw new Error('Store preview: no cached transcript');return {text};};
api.say=async(handle,text)=>{if(isAiHandle(handle)){const c=videoChats.find(x=>x.id===handle.slice(3));if(!c)throw new Error('Store preview: unknown chat');
  c.history.push({role:'user',content:text});c.working=true;c.startedAt=Date.now();c.updatedAt=Date.now();return {sent:text};}
  return {sent:text};};
api.choice=async(handle,menuId,value)=>({sent:value});
api.mail.send=async()=>({ok:true,id:'video-sent'});
api.chat.send=async()=>({ok:true});
api.chat.share=async()=>({ok:true});
api.chat.shareImage=async()=>({ok:true});
api.chat.transcribe=async(chatId,messageId)=>{await pause(1500);if(chatId==='jo'&&messageId==='j9'&&video.voices['jo-message'])return {text:video.voices['jo-message'],language:'en'};throw new Error('Store preview: no cached transcript');};
// Ask AI: a new chat answers only with the local model's cached answer for its source and question; anything else fails.
// The lifestyle video's standalone chat (no source) answers the Greek-yogurt question with the cached local answer.
const videoChats=[];
const answerFor=c=>{const last=c.history.at(-1)?.content||'';
  if(c.item?.kind==='reader'&&c.item.id==='santa'&&video.summary&&/summar/i.test(last))return video.summary.answer;
  if(!c.item&&video.yogurt&&/yog/i.test(last))return video.yogurt.answer;
  return null;};
// ?offline=1 (the lifestyle video's plane scene): the PC cannot be reached, as in airplane mode. The app then opens the
// Reader on the phone's copy ('On phone'); needs a non-demo pairing code, since Demo mode keeps no copy (app/src/main.ts
// openOffline). Each call fails the way an unreachable bridge fails (a TypeError from fetch).
if(new URLSearchParams(location.search).get('offline')==='1'){
  const away=async()=>{throw new TypeError('Failed to fetch');};
  api.health=away;api.capabilities=away;api.threads=away;
}
const tick=c=>{if(!c.working||Date.now()-c.startedAt<window.__video.thinkMs)return;const answer=answerFor(c);c.working=false;
  if(!answer){c.error='Store preview: no cached answer';return;}
  c.history.push({role:'assistant',content:answer,engine:c.engine,model:c.model});c.unread=true;c.repliedAt=Date.now();c.updatedAt=Date.now();};
const summaryOf=({history,startedAt,...row})=>row;
const baseChats=api.ai.chats,baseDetail=api.ai.detail,baseRead=api.ai.read;
api.ai.create=async(engine,item,title,model)=>{const row=aiSettings.engines.find(e=>e.id===engine);
  const c={id:['3f2a9c1e-7b4d-4e8a-9c2f-1d6e8b0a4c57','8c41d0b2-5e6f-4a1c-b7d9-2e0f3a6c9b18'][videoChats.length%2],item,title:title||'',engine,model:model||row?.model||'',updatedAt:Date.now(),history:[],working:false,unread:false,repliedAt:Date.now()};
  videoChats.unshift(c);return {...c,elapsedSeconds:null,calendarAvailable:false};};
api.ai.chats=async(page=0,item,size=8)=>{const base=await baseChats(page,item,size);videoChats.forEach(tick);
  const mine=page?[]:videoChats.filter(c=>!item||JSON.stringify(c.item)===JSON.stringify(item)).map(summaryOf);
  return {...base,items:[...mine,...base.items].slice(0,size),total:base.total+mine.length,unread:(base.unread||0)+mine.filter(c=>c.unread).length};};
api.ai.detail=async id=>{const c=videoChats.find(x=>x.id===id);if(!c)return baseDetail(id);tick(c);
  return {...c,history:[...c.history],elapsedSeconds:c.working?Math.floor((Date.now()-c.startedAt)/1000):null,calendarAvailable:false};};
api.ai.read=async id=>{const c=videoChats.find(x=>x.id===id);if(!c)return baseRead(id);c.unread=false;return {ok:true,working:c.working,unread:false,listUnread:0};};
// The public-domain book in the PC library (bridge/reader-epub.mjs output, with its contents).
if(video.book){
  const bookItem={id:'book',title:video.book.title,kind:'epub',source:'library',addedAt:${now - 6 * 86400000},status:'ready',engine:'plain',opened:false,position:0,length:video.book.text.length};
  const baseDoc=api.reader.doc,baseItem=api.reader.item,baseOpen=api.reader.open;
  api.reader.doc=async id=>id==='book'?{ok:true,id,title:bookItem.title,text:video.book.text,engine:'plain',position:0,kind:'epub',structure:video.book.structure}:baseDoc(id);
  api.reader.item=async id=>id==='book'?{ok:true,item:bookItem}:baseItem(id);
  api.reader.open=async(root,path)=>/Sherlock/.test(path)?{ok:true,id:'book',status:'ready',title:bookItem.title,kind:'epub',existing:true}:baseOpen(root,path);
}
`;
}
// Intercept only microphone requests. Native rendering and gestures stay real.
const shim = `<script>
const timer=setInterval(()=>{
 const host=window.flutter_inappwebview;if(!host?.callHandler)return;clearInterval(timer);
 const original=host.callHandler.bind(host);
 host.callHandler=async(name,...args)=>{
  let p;try{p=typeof args[0]==='string'?JSON.parse(args[0]):args[0];}catch{}
  if(p?.method)console.log('Native call',JSON.stringify(p));
  // The app reads its language from storage, not the URL: seed it once from ?lang=ja|en.
  // With ?code=demo the app keeps its settings under 'demo:<key>' (demo-mode.ts, 1.0.148): both seeds
  // below match the key with or without that prefix (2026-12-01: they had stopped reaching the app).
  const plainKey=typeof p?.data?.key==='string'?p.data.key.replace(/^demo:/,''):undefined;
  if(p?.method==='getLocalStorage'&&['ja','en'].includes(new URLSearchParams(location.search).get('lang'))&&plainKey==='lang'&&!window.__langSeeded){
   window.__langSeeded=true;
   const q={...p,method:'setLocalStorage',data:{...p.data,value:new URLSearchParams(location.search).get('lang')}};
   await original(name,typeof args[0]==='string'?JSON.stringify(q):q,...args.slice(1));
  }
  // Seed saved settings once per page load from ?prefs=key:value,key:value (2026-11-30: the store pictures
  // use Menu font Blex, Reader font Terminus 6x12, Background Tube 1/2, Halo off). Each key is written just
  // before the app first reads it, so the app starts with it; a change made on the glasses afterwards stays
  // until the page reloads. Only [a-z0-9-] keys and values are accepted.
  const seeds=window.__prefSeeds??=Object.fromEntries((new URLSearchParams(location.search).get('prefs')||'').split(',')
   .map(pair=>pair.split(':')).filter(kv=>kv.length===2&&kv.every(s=>/^[a-z0-9-]{1,40}$/.test(s))));
  const seedKey=plainKey;
  if(p?.method==='getLocalStorage'&&typeof seedKey==='string'&&Object.hasOwn(seeds,seedKey)){
   // 'none' saves an empty value: the app's default, for a choice an earlier page load changed (the video's scenes).
   const value=seeds[seedKey]==='none'?'':seeds[seedKey];delete seeds[seedKey];
   const q={...p,method:'setLocalStorage',data:{...p.data,value}};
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
// A long poll, not a timer: the simulator's timer shim ('[ShadowTimers] ... queued') can starve a page
// interval, and keys then wait forever (2026-11-30). The fixture holds each request until a key arrives
// (or 20 s pass), so one fetch at a time carries the keys with no timer involved.
(async()=>{
 for(;;){
  let keys=[];
  try{keys=await (await fetch('/__store/keys?wait=1',{cache:'no-store'})).json();}
  catch{await new Promise(r=>setTimeout(r,1000));}
  for(const k of keys)window.dispatchEvent(new KeyboardEvent('keydown',{key:k.key,code:k.code||'',ctrlKey:!!k.ctrl,shiftKey:!!k.shift,altKey:!!k.alt,bubbles:true}));
 }
})();
</script>`;
// Keys waiting for the page's next poll (see the shim above), and the page's held request, if any.
let pendingKeys = [];
let heldPoll = null;
const answerKeys = response => {
  const keys = pendingKeys; pendingKeys = [];
  response.setHeader('content-type', 'application/json'); response.setHeader('cache-control', 'no-store');
  response.end(JSON.stringify(keys));
};
// --phone (store refresh 2026-11-30): the same sample data for the phone page in an ordinary browser, with
// the Even Hub SDK replaced by scripts/phone-preview-sdk.ts (as scripts/phone-preview.mjs does), on 8797.
const phone = process.argv.includes('--phone');
// STORE_PREVIEW_PORT: another port when the usual one is taken (2026-12-01: 8797 served the website).
const port = Number(process.env.STORE_PREVIEW_PORT) || (phone ? 8797 : 8792);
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
      // The fixture's mode, for scripts/make-video.mjs to check before it records (a JSON page on the app's own origin;
      // the lifestyle capture also opens it to clear the phone copy's database while no app page holds it open).
      dev.middlewares.use('/__store/mode', (request, response) => {
        response.setHeader('content-type', 'application/json'); response.setHeader('cache-control', 'no-store');
        response.end(JSON.stringify({ video, lifestyle: lifestyleMode, yogurt: !!videoData?.yogurt, book: !!videoData?.book }));
      });
      dev.middlewares.use('/__store/keys', (request, response) => {
        if (request.method === 'POST') {
          let body = '';
          request.on('data', chunk => { body += chunk; if (body.length > 4096) request.destroy(); });
          request.on('end', () => {
            try {
              const key = JSON.parse(body);
              if (typeof key?.key !== 'string' || key.key.length > 20) throw new Error('bad key');
              pendingKeys.push(key);
              // Hand the key to a waiting long poll at once.
              if (heldPoll) { const held = heldPoll; heldPoll = null; clearTimeout(held.timer); answerKeys(held.response); }
              response.statusCode = 204; response.end();
            } catch { response.statusCode = 400; response.end('Expected {"key":"?","ctrl"?:true,"shift"?:true}'); }
          });
          return;
        }
        // ?wait=1: hold the request until a key arrives or 20 s pass. One held request at a time: a newer
        // one (a page reload) answers the older with no keys.
        if (/[?&]wait=1\b/.test(request.url ?? '') && pendingKeys.length === 0) {
          if (heldPoll) { clearTimeout(heldPoll.timer); answerKeys(heldPoll.response); }
          const held = { response, timer: setTimeout(() => { if (heldPoll === held) heldPoll = null; answerKeys(response); }, 20000) };
          heldPoll = held;
          // The response's 'close' (not the request's, which fires once a GET has been read) tells
          // that the page went away before an answer.
          response.on('close', () => { if (heldPoll === held) { clearTimeout(held.timer); heldPoll = null; } });
          return;
        }
        answerKeys(response);
      });
    },
  }],
});
await server.listen();
console.log(`HUD Desk ${version} store preview${phone ? ' (phone page)' : ''}: http://127.0.0.1:${port}/?code=demo&lang=en`);
console.log(`Japanese preview URL: http://127.0.0.1:${port}/?code=demo&lang=ja`);
// The settings of the store pictures (Eugene, 2026-11-30): Menu font Blex, Reader font Terminus 6x12,
// Background Tube 1/2, Halo off. Pictures that show Native text or a comparison page change it on the glasses.
console.log(`Store pictures URL: http://127.0.0.1:${port}/?code=demo&lang=en&prefs=list-text:blex14,reader-text:terminus,reader-font:terminus,reader-turn-bg:tube,reader-halo:off`);
console.log('Synthetic data only. Sending and session creation are disabled.');
if (video) console.log(`Video mode (STORE_VIDEO=1): summary ${videoData.summary ? 'cached' : 'MISSING'}, transcripts ${Object.values(videoData.voices).filter(Boolean).length}/3, book ${videoData.book ? 'cached' : 'missing'} (scripts/video-assets.mjs). Sends answer ok and go nowhere.`);
if (lifestyleMode) console.log(`Lifestyle mode (STORE_LIFESTYLE=1): Sam's chat, yogurt answer ${videoData.yogurt ? 'cached' : 'MISSING (node scripts/video-assets.mjs --lifestyle)'}; ?offline=1 makes the PC unreachable.`);
