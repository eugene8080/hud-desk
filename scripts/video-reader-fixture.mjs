// HUD Desk Reader tour video fixture serving the current main build with invented demo data + public-domain
// Reader documents (The Wealth of Nations, 1776; Federal Reserve Board Monetary Policy Report, July 2026) and real
// local Ollama/Whisper outputs from .local/store-assets/reader/. Storyboard: docs/video/storyboard-reader.md.
//
// Run in a named Orca terminal tab (CLAUDE.md Terminal policy):
//   $env:STORE_PREVIEW_PORT='8795'; node scripts/video-reader-fixture.mjs
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { structureFor } from '../bridge/reader-structure.mjs';
import { pdfToMarkdown } from '../bridge/reader-pdf.mjs';
import { BOOK_FILE, REPORT_FILE } from './video-reader-sources.mjs';

const repoRoot = fileURLToPath(new URL('..', import.meta.url));
const appRoot = resolve(process.env.APP_SRC || join(repoRoot, 'app'));
if (!existsSync(join(appRoot, 'app.json'))) {
  throw new Error(`Missing app/app.json at ${appRoot}`);
}
const version = JSON.parse(readFileSync(join(appRoot, 'app.json'), 'utf8')).version;

if (!existsSync(BOOK_FILE) || !existsSync(REPORT_FILE)) {
  throw new Error('Missing Reader video sources. Run: node scripts/video-reader-sources.mjs');
}

const viteEntry = existsSync(join(appRoot, 'node_modules', 'vite', 'dist', 'node', 'index.js'))
  ? join(appRoot, 'node_modules', 'vite', 'dist', 'node', 'index.js')
  : join(repoRoot, 'node_modules', 'vite', 'dist', 'node', 'index.js');
const { createServer } = await import(pathToFileURL(viteEntry).href);

// ---- Load public-domain documents & real local AI / Whisper outputs ------------------------------------------------
const readJson = rel => JSON.parse(readFileSync(join(repoRoot, '.local', 'store-assets', 'reader', rel), 'utf8'));
const askWealth = readJson('ask-wealth-joint-stock.json');
const askMpr = readJson('ask-mpr-inflation.json');
const voiceR16 = readJson('voice-r16.json');

const bookText = readFileSync(BOOK_FILE, 'utf8').replace(/\r\n?/g, '\n');
const bookStruct = structureFor(bookText);

const pdfBytes = new Uint8Array(readFileSync(REPORT_FILE));
const pdfConv = await pdfToMarkdown(pdfBytes);
const mprText = typeof pdfConv === 'string' ? pdfConv : (pdfConv.markdown ?? pdfConv.text);
const mprStruct = structureFor(mprText, pdfConv.structure);
console.log(`[reader-fixture] Wealth of Nations: ${bookText.length} chars, ${bookStruct.contents.length} contents`);
console.log(`[reader-fixture] Monetary Policy Report: ${mprText.length} chars, ${mprStruct.contents.length} contents, ${mprStruct.pages?.length ?? 0} PDF pages`);

// ---- Invented fixture data (strictly demo/public-domain) -----------------------------------------------------------
const now = Date.now();
const santaText = readFileSync(join(repoRoot, 'scripts', 'store-fixture-santa.md'), 'utf8').replace(/\r\n?/g, '\n').trimEnd();

// Lengthened multi-page Terminal Front Page lead story (R07)
const frontLead = [
  '# Harbour council backs the new ferry timetable', '', 'Terminal Front Page | staff report', '',
  'PORT ALDER - The council voted 7 to 2 on Monday to run the evening ferry every twenty minutes from March, ending a three-year wait for commuters on the north shore.',
  '', 'Councillors said the longer service pays for itself within two years. A second boat joins the route in February.',
  '', '> "People plan their whole evening around the last ferry," said one councillor. "That should stop."',
  '', '## A second boat in February', '',
  'The harbour board has leased a second ferry from the island service while its own new boat is built. The leased boat seats 120 and makes the crossing in eighteen minutes, two minutes slower than the current ferry.',
  '', 'Crews will train on the evening route through January. The first twenty-minute evening timetable starts on the first Monday of March, with a ferry leaving each side at the hour, twenty past and twenty to.',
  '', '## What commuters said', '',
  'At a public meeting last month, most of the forty speakers asked for a later last ferry rather than more frequent ones. The board answered that the last sailing will move from 22:10 to 23:30 on Fridays and Saturdays.',
  '', 'Cyclists asked for more room on deck. The leased boat has racks for twelve bicycles; the board will count how many are used and report in June.',
  '', '## The cost', '',
  'The longer service costs about 410,000 a year to run. The board expects fares from new evening riders to cover it within two years, and has kept the fare at 3.20 for a single trip and 54.00 for a monthly pass.',
  '', 'The autumn review will look at ridership, late arrivals and the bicycle count before the timetable is fixed for next year.',
  '', 'Fares stay the same through the winter schedule, and monthly pass holders will not need new cards.',
  '', '## Regional rail connection', '',
  'Planners also timed the north-shore departures to meet the coastal train six minutes after docking, cutting the combined evening trip into town by nearly a quarter of an hour.',
].join('\n');

const newsTexts = {
  'tfp-1': frontLead,
  'tfp-2': [
    '# Tide tables move to a shared calendar', '', 'Terminal Front Page | local desk', '',
    'PORT ALDER - The harbour office now publishes daily high and low tide times as an open calendar feed that anyone can subscribe to on a phone or desktop.',
    '', 'Harbour masters said walkers and small-boat crews had asked for a single feed that updates automatically when storm surges shift expected levels.',
  ].join('\n'),
  'tfp-3': [
    '# Lighthouse keepers’ cottage opens to visitors', '', 'Terminal Front Page | heritage', '',
    'ALDER POINT - The stone cottage below the Alder Point light opens on weekends from April, with a small exhibit built around the original keepers’ logbooks.',
    '', 'Volunteers spent two winters restoring the lamp room shutters and cataloguing sixty years of weather entries.',
  ].join('\n'),
  'tfp-4': '# Fish market adds a Sunday stall\n\nTraders at the quay will open a Sunday stall from next month, selling the morning’s catch until noon.',
  'tfp-5': '# Rowing club wins the estuary cup\n\nThe Port Alder crew took the cup by two lengths on a calm morning, their third win in five years.',
  'top-1': '# Why night ferries matter more than daytime frequency\n\nTerminal Opinion | editorial\n\nA single late sailing changes whether workers and families trust public transit for an evening out.',
  'nyt-1': '# Orchard growers brace for an early frost\n\nNew Yorkshire Times Top Stories | regional desk\n\nMILLBANK - Growers across the valley are covering young trees after a forecast of three nights below freezing, two weeks ahead of the usual date.',
  'bcb-1': '# A school garden turns four hundred meals into compost\n\nBCB Top Stories | community\n\nStudents at the Riverside school weigh every tray, and the garden beds now take the result.',
};

const newsDocs = [
  { id: 'tfp-1', title: 'Harbour council backs the new ferry timetable', kind: 'article', source: 'link', addedAt: now - 20 * 60000, status: 'ready', engine: 'readability', opened: false, position: 0, length: newsTexts['tfp-1'].length, news: 'terminal-front' },
  { id: 'tfp-2', title: 'Tide tables move to a shared calendar', kind: 'article', source: 'link', addedAt: now - 50 * 60000, status: 'ready', engine: 'readability', opened: true, position: 0, length: newsTexts['tfp-2'].length, news: 'terminal-front' },
  { id: 'tfp-3', title: 'Lighthouse keepers’ cottage opens to visitors', kind: 'article', source: 'link', addedAt: now - 3 * 3600000, status: 'ready', engine: 'readability', opened: false, position: 0, length: newsTexts['tfp-3'].length, news: 'terminal-front' },
  { id: 'tfp-4', title: 'Fish market adds a Sunday stall', kind: 'article', source: 'link', addedAt: now - 5 * 3600000, status: 'ready', engine: 'readability', opened: true, position: 0, length: newsTexts['tfp-4'].length, news: 'terminal-front' },
  { id: 'tfp-5', title: 'Rowing club wins the estuary cup', kind: 'article', source: 'link', addedAt: now - 8 * 3600000, status: 'ready', engine: 'readability', opened: true, position: 0, length: newsTexts['tfp-5'].length, news: 'terminal-front' },
  { id: 'top-1', title: 'Why night ferries matter more than daytime frequency', kind: 'article', source: 'link', addedAt: now - 40 * 60000, status: 'ready', engine: 'readability', opened: false, position: 0, length: newsTexts['top-1'].length, news: 'terminal-opinion' },
  { id: 'nyt-1', title: 'Orchard growers brace for an early frost', kind: 'article', source: 'link', addedAt: now - 70 * 60000, status: 'ready', engine: 'readability', opened: false, position: 0, length: newsTexts['nyt-1'].length, news: 'new-yorkshire' },
  { id: 'bcb-1', title: 'A school garden turns four hundred meals into compost', kind: 'article', source: 'link', addedAt: now - 90 * 60000, status: 'ready', engine: 'readability', opened: false, position: 0, length: newsTexts['bcb-1'].length, news: 'bcb-top' },
];

// Eugene's invented news + Reddit feed list (zero real outlet names; 12 ahead newspapers + 4 Reddit feeds)
const newsFeeds = [
  { id: 'terminal-front', name: 'Terminal Front Page', url: 'https://example.org/terminal/front.xml', kind: 'rss', onlyReadable: true, refreshedAt: now - 6 * 60000, items: 10, ready: 10, unread: 10, subscriber: 0, failed: 0, fetching: 0, error: '', chrome: true, preloadMode: 'ahead', access: 'subscription' },
  { id: 'terminal-opinion', name: 'Terminal Opinion', url: 'https://example.org/terminal/opinion.xml', kind: 'rss', onlyReadable: true, refreshedAt: now - 7 * 60000, items: 8, ready: 8, unread: 8, subscriber: 0, failed: 0, fetching: 0, error: '', chrome: true, preloadMode: 'ahead', access: 'subscription' },
  { id: 'terminal-explainers', name: 'Terminal Explainers', url: 'https://example.org/terminal/explainers.xml', kind: 'rss', onlyReadable: true, refreshedAt: now - 8 * 60000, items: 6, ready: 6, unread: 6, subscriber: 0, failed: 0, fetching: 0, error: '', chrome: true, preloadMode: 'ahead', access: 'subscription' },
  { id: 'new-yorkshire', name: 'New Yorkshire Times Top Stories', url: 'https://example.org/new-yorkshire/top.xml', kind: 'rss', onlyReadable: true, refreshedAt: now - 9 * 60000, items: 9, ready: 9, unread: 9, subscriber: 0, failed: 0, fetching: 0, error: '', chrome: true, preloadMode: 'ahead', access: 'free-stories' },
  { id: 'cmm-top', name: 'CMM Top Stories', url: 'https://example.org/cmm/top.xml', kind: 'rss', onlyReadable: true, refreshedAt: now - 10 * 60000, items: 7, ready: 7, unread: 7, subscriber: 0, failed: 0, fetching: 0, error: '', chrome: true, preloadMode: 'ahead', access: 'free-stories' },
  { id: 'bcb-top', name: 'BCB Top Stories', url: 'https://example.org/bcb/top.xml', kind: 'rss', onlyReadable: true, refreshedAt: now - 11 * 60000, items: 10, ready: 10, unread: 10, subscriber: 0, failed: 0, fetching: 0, error: '', chrome: false, preloadMode: 'ahead', access: 'free' },
  { id: 'protector-intl', name: 'The Protector International', url: 'https://example.org/protector/intl.xml', kind: 'page', onlyReadable: true, refreshedAt: now - 12 * 60000, items: 6, ready: 6, unread: 6, subscriber: 0, failed: 0, fetching: 0, error: '', chrome: false, preloadMode: 'ahead', access: 'free' },
  { id: 'gnn-front', name: 'GNN Front Page', url: 'https://example.org/gnn/front.xml', kind: 'rss', onlyReadable: true, refreshedAt: now - 13 * 60000, items: 5, ready: 5, unread: 5, subscriber: 0, failed: 0, fetching: 0, error: '', chrome: true, preloadMode: 'ahead', access: 'free-stories' },
  { id: 'reddit-even', name: 'r/EvenRealities', url: 'https://www.reddit.com/r/EvenRealities/', kind: 'reddit', sort: 'hot', canonicalSubreddit: 'EvenRealities', onlyReadable: true, refreshedAt: now - 14 * 60000, items: 25, ready: 0, unread: 0, subscriber: 0, failed: 0, fetching: 0, error: '', chrome: false, preloadMode: 'open', access: 'free' },
  { id: 'reddit-orca', name: 'r/OrcaADE', url: 'https://www.reddit.com/r/OrcaADE/', kind: 'reddit', sort: 'hot', canonicalSubreddit: 'OrcaADE', onlyReadable: true, refreshedAt: now - 15 * 60000, items: 18, ready: 0, unread: 0, subscriber: 0, failed: 0, fetching: 0, error: '', chrome: false, preloadMode: 'open', access: 'free' },
  { id: 'reddit-tennis', name: 'r/tennis', url: 'https://www.reddit.com/r/tennis/', kind: 'reddit', sort: 'hot', canonicalSubreddit: 'tennis', onlyReadable: true, refreshedAt: now - 16 * 60000, items: 25, ready: 0, unread: 0, subscriber: 0, failed: 0, fetching: 0, error: '', chrome: false, preloadMode: 'open', access: 'free' },
  { id: 'reddit-ski', name: 'r/ski', url: 'https://www.reddit.com/r/ski/', kind: 'reddit', sort: 'hot', canonicalSubreddit: 'ski', onlyReadable: true, refreshedAt: now - 17 * 60000, items: 20, ready: 0, unread: 0, subscriber: 0, failed: 0, fetching: 0, error: '', chrome: false, preloadMode: 'open', access: 'free' },
  { id: 'mercantile-brief', name: 'The Mercantile Brief', url: 'https://example.org/mercantile/brief.xml', kind: 'rss', onlyReadable: true, refreshedAt: now - 18 * 60000, items: 4, ready: 4, unread: 4, subscriber: 0, failed: 0, fetching: 0, error: '', chrome: true, preloadMode: 'ahead', access: 'subscription' },
  { id: 'pacific-wire', name: 'Pacific Wire Tech', url: 'https://example.org/pacific/tech.xml', kind: 'rss', onlyReadable: true, refreshedAt: now - 19 * 60000, items: 6, ready: 6, unread: 6, subscriber: 0, failed: 0, fetching: 0, error: '', chrome: false, preloadMode: 'ahead', access: 'free' },
  { id: 'northern-dispatch', name: 'Northern Dispatch', url: 'https://example.org/northern/dispatch.xml', kind: 'rss', onlyReadable: true, refreshedAt: now - 20 * 60000, items: 5, ready: 5, unread: 5, subscriber: 0, failed: 0, fetching: 0, error: '', chrome: false, preloadMode: 'ahead', access: 'free' },
  { id: 'harbour-chronicle', name: 'Harbour Chronicle', url: 'https://example.org/harbour/chronicle.xml', kind: 'rss', onlyReadable: true, refreshedAt: now - 21 * 60000, items: 4, ready: 4, unread: 4, subscriber: 0, failed: 0, fetching: 0, error: '', chrome: true, preloadMode: 'ahead', access: 'free-stories' },
];
const newsLists = {
  'terminal-front': [
    { key: 'h1', title: 'Harbour council backs the new ferry timetable', state: 'ready', id: 'tfp-1', opened: false, publishedAt: now - 20 * 60000 },
    { key: 'h2', title: 'Tide tables move to a shared calendar', state: 'ready', id: 'tfp-2', opened: true, publishedAt: now - 50 * 60000 },
    { key: 'h3', title: 'Lighthouse keepers’ cottage opens to visitors', state: 'ready', id: 'tfp-3', opened: false, publishedAt: now - 3 * 3600000 },
    { key: 'h4', title: 'Fish market adds a Sunday stall', state: 'ready', id: 'tfp-4', opened: true, publishedAt: now - 5 * 3600000 },
    { key: 'h5', title: 'Rowing club wins the estuary cup', state: 'ready', id: 'tfp-5', opened: true, publishedAt: now - 8 * 3600000 },
    { key: 'h6', title: 'Coastal rail adds late Friday service from March', state: 'ready', id: 'tfp-6', opened: false, publishedAt: now - 9 * 3600000 },
    { key: 'h7', title: 'Port warehouses convert loft space for small studios', state: 'ready', id: 'tfp-7', opened: false, publishedAt: now - 11 * 3600000 },
    { key: 'h8', title: 'Winter storm buoys log cleanest water data in a decade', state: 'ready', id: 'tfp-8', opened: false, publishedAt: now - 14 * 3600000 },
    { key: 'h9', title: 'Dry-dock crane gets a ten-year overhaul', state: 'ready', id: 'tfp-9', opened: true, publishedAt: now - 16 * 3600000 },
    { key: 'h10', title: 'North pier footbridge reopens ahead of spring regatta', state: 'ready', id: 'tfp-10', opened: false, publishedAt: now - 19 * 3600000 },
  ],
  'reddit-even': [
    { key: 're1', title: 'Pixel font comparison on bright midday walks', state: 'unopened', publishedAt: now - 45 * 60000, reddit: { subreddit: 'EvenRealities', score: 84, comments: 29 } },
  ],
  'reddit-orca': [
    { key: 'ro1', title: 'Parallel worktrees tip for multi-agent reviews', state: 'unopened', publishedAt: now - 80 * 60000, reddit: { subreddit: 'OrcaADE', score: 52, comments: 14 } },
  ],
  'reddit-tennis': [
    { key: 'rt1', title: 'Indoor hard court string tension notes for winter', state: 'unopened', publishedAt: now - 120 * 60000, reddit: { subreddit: 'tennis', score: 118, comments: 41 } },
  ],
  'reddit-ski': [
    { key: 'rs1', title: 'Early season base depth across the north ridge', state: 'unopened', publishedAt: now - 150 * 60000, reddit: { subreddit: 'ski', score: 96, comments: 33 } },
  ],
};

// Populate unique ready articles for all 12 ahead newspapers so offlineSync genuinely caches every paper into IndexedDB
const paperHeadlines = {
  'terminal-opinion': [
    'Why night ferries matter more than daytime frequency',
    'Quiet rooms should stay quiet on commuter trains',
    'Local timetables belong in open calendar formats',
    'Small ports need winter maintenance before summer crowds',
    'What municipal bond buyers look for in coastal transit',
    'The case for slower regional rail stops',
    'Why paper schedules still outlast kiosk screens',
    'Harbour zoning needs clearer shoreline rules',
  ],
  'terminal-explainers': [
    'How harbour lease contracts split fuel and maintenance',
    'Why battery ferries recharge between twenty-minute crossings',
    'Inside the seasonal tide chart calibration process',
    'How regional rail transfers are timed to ferry landings',
    'What storm-surge sensors measure along the breakwater',
    'How municipal transit passes divide fare revenue',
  ],
  'new-yorkshire': [
    'Orchard growers brace for an early frost',
    'Library extends its evening hours across six branches',
    'Market hall roofs add solar tiles ahead of summer',
    'Canal towpath repairs open twelve new miles to cyclists',
    'Regional museum catalogues two centuries of wool ledgers',
    'County bus network adds Sunday valley loop',
    'Hill farms test soil-moisture sensors after dry spring',
    'Historic mill courtyard hosts weekend book fair',
    'Grammar school choir prepares spring concert programme',
  ],
  'cmm-top': [
    'Grid battery sites double peak output along the coast',
    'Freight yards pilot quiet electric shunting locomotives',
    'Subsea cable landing station completes winter upgrade',
    'Regional airport trims turnaround times with new gates',
    'Steelworks signs ten-year wind power contract',
    'Water utility cuts main-line leaks by a fifth',
    'Bridge inspection drones finish span survey in two days',
  ],
  'bcb-top': [
    'A school garden turns four hundred meals into compost',
    'Ten walks for a long coastal weekend',
    'Local bakery switches to stone-ground heritage wheat',
    'Community orchestra opens rehearsals to young players',
    'Botanic garden catalogues thirty native fern species',
    'Public swim lanes add early-morning lap sessions',
    'Town archive digitises nineteenth-century harbour maps',
    'Volunteer trail crews rebuild timber footbridges',
    'Bookshop launches monthly history reading circle',
    'Bird sanctuary counts record spring tern arrivals',
  ],
  'protector-intl': [
    'Night market returns to the old canal depot',
    'Coastal cities trade notes on seawall design',
    'Rail operators align cross-border night train tickets',
    'Maritime museum restores nineteenth-century sextants',
    'Port authorities test shared shore-power plugs',
    'International cycling route links four ferry terminals',
  ],
  'gnn-front': [
    'Cycle lanes: the first year in ridership numbers',
    'City parks replace diesel mowers with quiet fleets',
    'Public transit contactless fares reach eighty percent',
    'Street-tree census maps canopy cover block by block',
    'Evening libraries report surge in student study visits',
  ],
  'mercantile-brief': [
    'Container dwell times fall across northern ports',
    'Regional lenders report steady small-business demand',
    'Timber prices ease as spring sawmill output rises',
    'Shipyards book three new hybrid coastal vessels',
  ],
  'pacific-wire': [
    'Low-power monochrome displays gain traction in wearables',
    'Local speech models run cleanly on midrange laptops',
    'Open-source readers adopt offline-first sync queues',
    'Small-grid bitmap fonts make a comeback on optics',
    'Battery telemetry improves cold-weather range estimates',
    'Compact mechanical keyboards add wireless multi-host',
  ],
  'northern-dispatch': [
    'Ferry crews complete winter fog-navigation drills',
    'Highland weather stations report clearer spring skies',
    'Rural clinics expand mobile pharmacy deliveries',
    'Timber bridges pass annual load-rating checks',
    'Harbour pilots welcome first spring cruise call',
  ],
  'harbour-chronicle': [
    'Quay merchants plan early-summer street market',
    'Sailing club opens youth dinghy lessons in May',
    'Old customs house facade restoration finishes on schedule',
    'Coastal path signs get weatherproof enamel plates',
  ],
};
for (let i = 6; i <= 10; i++) {
  const id = `tfp-${i}`;
  const title = newsLists['terminal-front'][i - 1].title;
  newsTexts[id] = `# ${title}\n\nTerminal Front Page | staff report\n\nPORT ALDER - Local officials released full schedule and budget notes on the project this week, with public briefings set for next month.`;
  newsDocs.push({ id, title, kind: 'article', source: 'link', addedAt: now - (i + 3) * 3600000, status: 'ready', engine: 'readability', opened: i === 9, position: 0, length: newsTexts[id].length, news: 'terminal-front' });
}
for (const [feedId, titles] of Object.entries(paperHeadlines)) {
  const feedName = newsFeeds.find(f => f.id === feedId)?.name || feedId;
  newsLists[feedId] = titles.map((title, idx) => {
    const id = `${feedId}-${idx + 1}`;
    if (!newsTexts[id]) {
      newsTexts[id] = `# ${title}\n\n${feedName} | desk report\n\nFull article preloaded ahead of time for offline reading on the phone and glasses.`;
    }
    if (!newsDocs.some(d => d.id === id)) {
      newsDocs.push({ id, title, kind: 'article', source: 'link', addedAt: now - (idx + 1) * 42 * 60000, status: 'ready', engine: 'readability', opened: false, position: 0, length: newsTexts[id].length, news: feedId });
    }
    return { key: `${feedId}-k${idx + 1}`, title, state: 'ready', id, opened: false, publishedAt: now - (idx + 1) * 42 * 60000 };
  });
}

// Clipped list items (R01 shows converting row when ?converting=1; R04 shows santa unopened)
const trailText = [
  '# The quiet craft of trail maintenance', '',
  'Water does the damage, so the work starts with drains. A blocked culvert turns a dry footpath into a stream bed by spring.',
  '', 'Small fixes done often save days of shovelling later.',
].join('\n');
const readerTexts = {
  santa: santaText,
  trail: trailText,
  wealth: bookText,
  mpr: mprText,
};
const readerUrls = {
  santa: 'https://eugene8080.github.io/hud-desk/demo/is-there-a-santa-claus.html',
  trail: 'https://example.org/trail-maintenance',
};
const readerItemsBase = [
  { id: 'santa', title: 'Is There a Santa Claus?', kind: 'article', source: 'link', addedAt: now - 60000, status: 'ready', engine: 'readability', opened: false, position: 0, length: santaText.length },
  { id: 'trail', title: 'The quiet craft of trail maintenance', kind: 'article', source: 'link', addedAt: now - 3 * 3600000, status: 'ready', engine: 'readability', opened: true, position: 0, length: trailText.length },
  { id: 'mpr', title: 'Monetary Policy Report - July 2026', kind: 'pdf', source: 'library', addedAt: now - 2 * 86400000, status: 'ready', engine: 'text', opened: true, position: 0, length: mprText.length },
];
const libDocs = {
  wealth: { id: 'wealth', title: 'The Wealth of Nations', kind: 'markdown', source: 'library', addedAt: now - 6 * 86400000, status: 'ready', engine: 'plain', opened: false, position: 0, length: bookText.length },
  mpr: { id: 'mpr', title: 'Monetary Policy Report - July 2026', kind: 'pdf', source: 'library', addedAt: now - 2 * 86400000, status: 'ready', engine: 'text', opened: false, position: 0, length: mprText.length },
};

// PC Library folders: Books and Reports as top-level roots (storyboard R09, R11)
const libRoots = [
  { id: '0a1b2c3d4e5f6071', label: 'Books', path: '/Users/sample/Documents/HUD Desk Reader/Books', available: true },
  { id: '1b2c3d4e5f607182', label: 'Reports', path: '/Users/sample/Documents/HUD Desk Reader/Reports', available: true },
];
const libEntries = {
  '0a1b2c3d4e5f6071': [
    { name: 'The Wealth of Nations.md', type: 'file', kind: 'markdown', size: Buffer.byteLength(bookText), modifiedAt: now - 6 * 86400000, doc: libDocs.wealth },
  ],
  '1b2c3d4e5f607182': [
    { name: 'Monetary Policy Report - July 2026.pdf', type: 'file', kind: 'pdf', size: pdfBytes.length, modifiedAt: now - 2 * 86400000, doc: libDocs.mpr },
  ],
};

// Chats for R15 (Send to a chat -> Jo) & R16 (Messaging: Jo's chat with the PDF on top -> Hold to talk)
const chats = [
  { id: 'jo', title: 'Jo', date: now - 6 * 60000, unread: true, unreadCount: 1, network: 'WhatsApp', hasPdf: true },
  { id: 'reading', title: 'Reading group', date: now - 35 * 60000, unread: true, unreadCount: 2, network: 'Signal' },
  { id: 'trail', title: 'Trail work', date: now - 2 * 3600000, unread: false, network: 'Telegram' },
];
const chatMessagesBase = {
  jo: [
    { id: 'j1', own: false, from: 'Jo', date: now - 41 * 60000, text: 'Did you get a chance to read the Fed report yet?' },
    { id: 'j2', own: true, from: '', date: now - 38 * 60000, text: 'Reading it on the glasses now. Will send it over.' },
  ],
  reading: [
    { id: 'r1', own: false, from: 'Sam', date: now - 35 * 60000, text: 'We are starting Book I of Wealth of Nations this week.' },
  ],
  trail: [
    { id: 't1', own: false, from: 'Alex', date: now - 2 * 3600000, text: 'East loop drainage work is set for Saturday.' },
  ],
};

const aiEngines = [
  { id: 'local', model: askWealth.model || 'qwen4-35b-a3b-ctx128k:latest', models: [askWealth.model || 'qwen4-35b-a3b-ctx128k:latest'], available: true, web: false, webEnabled: false },
  { id: 'claude-workspace', model: 'sonnet', models: ['sonnet', 'opus'], available: true, web: true, webEnabled: true },
  { id: 'codex-workspace', model: 'auto', models: [], available: true, web: true, webEnabled: true },
  { id: 'openrouter', model: 'deepseek/deepseek-chat', models: [], available: true, web: true, webEnabled: false },
];
const aiSettings = { engines: aiEngines, keySources: { openrouter: 'file', gemini: 'phone', local: 'phone' }, ollamaWebNeedsCredits: false };

const api = `
import { DEMO_MARKETS_PROVIDER, demoMarkets } from '/src/markets-demo.ts';
import { parseCompanyAnswer } from '/src/markets-company.ts';
import { parseIntradayAnswer } from '/src/markets-intraday.ts';
const params = new URLSearchParams(location.search);
const isOffline = params.get('offline') === '1';
const isConverting = params.get('converting') === '1';
const isShared = params.get('shared') === '1';
const away = async () => { throw new TypeError('Failed to fetch'); };
const guard = fn => (...args) => isOffline ? away() : fn(...args);

const aiSettings = ${JSON.stringify(aiSettings)};
const askWealth = ${JSON.stringify(askWealth)};
const askMpr = ${JSON.stringify(askMpr)};
const voiceR16 = ${JSON.stringify(voiceR16)};
const bookStruct = ${JSON.stringify(bookStruct)};
const mprStruct = ${JSON.stringify(mprStruct)};
const readerTexts = ${JSON.stringify({ ...readerTexts, ...newsTexts })};
const readerUrls = ${JSON.stringify(readerUrls)};
const libRoots = ${JSON.stringify(libRoots)};
const libEntries = ${JSON.stringify(libEntries)};
const libDocs = ${JSON.stringify(libDocs)};
const newsFeeds = ${JSON.stringify(newsFeeds)};
const newsLists = ${JSON.stringify(newsLists)};
const newsDocs = ${JSON.stringify(newsDocs)};
const readerItems = ${JSON.stringify(readerItemsBase)}.map(x => ({ ...x }));
if (isConverting) {
  readerItems.unshift({ id: 'conv-1', title: 'Quarterly credit outlook', kind: 'article', source: 'link', addedAt: Date.now() - 5000, status: 'converting', engine: 'readability', opened: false, position: 0, length: 0 });
}
const allDocs = () => [...readerItems, ...newsDocs, libDocs.wealth, libDocs.mpr];
const chats = ${JSON.stringify(chats)}.map(x => ({ ...x }));
const chatMessages = ${JSON.stringify(chatMessagesBase)};
if (isShared) {
  chatMessages.jo = [...chatMessages.jo, {
    id: 'j-shared-pdf', own: true, from: '', date: Date.now() - 30000,
    text: 'Monetary Policy Report - July 2026',
    pdfs: [{ name: 'Monetary Policy Report - July 2026.pdf' }],
  }];
}

window.__video = window.__video || { transcript: voiceR16.transcript, thinkMs: 1800 };
const pause = ms => new Promise(r => setTimeout(r, ms));
const videoChats = [];

const tick = c => {
  if (!c.working || Date.now() - c.startedAt < (window.__video.thinkMs ?? 1800)) return;
  c.working = false;
  const last = c.history.at(-1)?.content || '';
  if (c.item?.id === 'wealth' || /joint-stock|smith/i.test(last)) {
    c.history.push({ role: 'assistant', content: askWealth.answer, engine: c.engine, model: askWealth.model, documentMode: 'relevant' });
  } else if (c.item?.id === 'mpr' || /inflation|fed/i.test(last)) {
    c.history.push({ role: 'assistant', content: askMpr.answer, engine: c.engine, model: askMpr.model });
  } else {
    c.history.push({ role: 'assistant', content: askWealth.answer, engine: c.engine, model: askWealth.model, documentMode: 'relevant' });
  }
  c.unread = true; c.repliedAt = Date.now(); c.updatedAt = Date.now();
};
const summaryOf = ({ history, startedAt, ...row }) => row;

export const setDemo = () => {}, setApiLang = () => {}, setConnection = () => {};
export const isAiHandle = handle => handle.startsWith('ai:');
export const currentBase = () => 'reader video fixture (demo data)';

export const api = {
  threads: guard(async () => []),
  thread: guard(async () => ({ text: '', menu: null, progress: '', model: '' })),
  history: guard(async () => ({ text: '', source: '', model: '' })),
  activity: guard(async () => ({ state: 'waiting', elapsedSeconds: null })),
  health: guard(async () => ({ ok: true })),
  diagPage: async () => ({ ok: true }),
  capabilities: guard(async () => ({
    voice: true, images: true, imageRead: true, imageLabels: true,
    modules: ['coding', 'email', 'chat', 'reader', 'ai', 'markets'],
    ai: aiSettings.engines.map(e => e.id),
    chatFeatures: { transcribe: true, translate: true },
    readerEngines: { text: true, marker: true, claude: true, codex: true },
    readerArchive: true, readerPage: true, readerDelete: true, readerFiles: true,
    readerPdfEngines: ['local', 'text', 'ask', 'claude', 'codex'],
    readerCloudProxy: { proxy: null, from: 'none' },
    readerExport: true, readerLibrary: true, readerNews: newsFeeds.length,
    chatShare: true, chatSort: ['recent', 'unread'], codingSort: ['recent', 'activity'], aiCalendar: false,
    markets: { providers: [DEMO_MARKETS_PROVIDER] },
  })),
  analysisShare: {
    options: guard(async () => ({ ok: true, chats: [], accounts: [], canExport: true })),
    send: guard(async () => ({ ok: true })),
  },
  hud: {
    direct: () => true,
    changes: guard(async () => new Promise(() => {})),
    codingMessages: guard(async () => ({ ok: true, items: [] })),
    agenda: guard(async () => ({ ok: true, zone: 'UTC', events: [] })),
  },
  widgetKey: guard(async () => ({ ok: true, key: 'demo' })),
  localCloudAi: {
    get: guard(async () => ({ prefer: 'local', tasks: {}, engines: [] })),
    set: guard(async () => ({ prefer: 'local', tasks: {}, engines: [] })),
  },
  markets: {
    settings: guard(async () => demoMarkets('GET', '/api/markets/settings', new URLSearchParams(), {})),
    cacheStats: guard(async () => ({ ok: true, securities: 0, bytes: 0 })),
    clearCache: guard(async () => ({ ok: true, securities: 0, bytes: 0 })),
    saveSettings: guard(async body => demoMarkets('POST', '/api/markets/settings', new URLSearchParams(), body || {})),
    quotes: guard(async () => demoMarkets('GET', '/api/markets/quotes', new URLSearchParams(), {})),
    detail: guard(async s => demoMarkets('GET', '/api/markets/detail', new URLSearchParams({ symbol: s }), {})),
    lookup: guard(async () => []),
    lookupQuote: guard(async () => undefined),
    company: guard(async s => parseCompanyAnswer(demoMarkets('GET', '/api/markets/company', new URLSearchParams({ symbol: s }), {}))),
    intraday: guard(async s => parseIntradayAnswer(demoMarkets('GET', '/api/markets/intraday', new URLSearchParams({ symbol: s }), {}))),
    daily: guard(async () => { throw new Error('not-supported'); }),
  },
  ai: {
    engines: guard(async () => ({ engines: aiSettings.engines })),
    settings: guard(async () => aiSettings),
    setSettings: guard(async () => aiSettings),
    cursorModels: guard(async () => aiSettings),
    geminiModels: guard(async () => aiSettings),
    openRouterModels: guard(async () => ({ recommended: [], models: [] })),
    chats: guard(async (page = 0, item, size = 8) => {
      videoChats.forEach(tick);
      const mine = page ? [] : videoChats.filter(c => !item || JSON.stringify(c.item) === JSON.stringify(item)).map(summaryOf);
      return { items: mine.slice(0, size), total: mine.length, unread: mine.filter(c => c.unread).length, hasMore: false, size };
    }),
    create: guard(async (engine, item, title, model) => {
      const row = aiSettings.engines.find(e => e.id === engine);
      const c = {
        id: 'reader-ai-' + (videoChats.length + 1),
        item: item ?? null,
        title: title || '',
        engine: engine || 'local',
        model: model || row?.model || askWealth.model,
        updatedAt: Date.now(), history: [], working: false, unread: false, repliedAt: Date.now(),
      };
      videoChats.unshift(c);
      return { ...c, elapsedSeconds: null, calendarAvailable: false };
    }),
    detail: guard(async id => {
      const c = videoChats.find(x => x.id === id);
      if (!c) throw new Error('source unavailable');
      tick(c);
      return { ...c, history: [...c.history], elapsedSeconds: c.working ? Math.floor((Date.now() - c.startedAt) / 1000) : null, calendarAvailable: false };
    }),
    read: guard(async id => {
      const c = videoChats.find(x => x.id === id);
      if (c) c.unread = false;
      return { ok: true, working: !!c?.working, unread: false, listUnread: 0 };
    }),
    delete: guard(async () => ({ ok: true })),
    chatTools: guard(async id => { const c = videoChats.find(x => x.id === id); return c ? { ...c } : { ok: true }; }),
    chatEngine: guard(async id => { const c = videoChats.find(x => x.id === id); return c ? { ...c } : { ok: true }; }),
    chatMail: guard(async () => ({ ok: true })),
    calendar: guard(async () => ({ accounts: [] })),
    calendarContext: guard(async () => ({ text: '', rules: '', zone: 'UTC', at: Date.now(), count: 0 })),
    setCalendar: guard(async () => ({ accounts: [] })),
    chatCalendar: guard(async () => ({ ok: true })),
    addEvent: guard(async () => ({ ok: true })),
    cancelEvent: guard(async () => ({ ok: true })),
  },
  historyImage: guard(async () => { throw new Error('none'); }),
  imageIdle: async () => ({ ok: true }),
  mail: {
    accounts: guard(async () => [{ id: 'work', short: 'W', address: 'me@example.com', ok: true }]),
    labels: guard(async () => [{ id: 'INBOX', name: 'Inbox', unread: 0 }]),
    threads: guard(async () => ({ items: [], hasMore: false, unread: 0, loading: false, total: 0, totalExact: true })),
    thread: guard(async () => ({ subject: '', messages: [] })),
    pdf: guard(async () => { throw new Error('disabled'); }),
    read: guard(async () => ({ ok: true })),
    modify: guard(async () => ({ ok: true })),
    compose: guard(async () => ({ to: '', cc: '', subject: '' })),
    image: guard(async () => { throw new Error('disabled'); }),
    send: guard(async () => ({ ok: true })),
  },
  chat: {
    networks: guard(async () => ['WhatsApp', 'Signal', 'Telegram']),
    list: guard(async () => ({ items: chats, hasMore: false, unread: 2, total: chats.length, totalExact: true })),
    pdf: guard(async () => ({ ok: true, id: 'mpr', status: 'ready', title: 'Monetary Policy Report - July 2026', kind: 'pdf' })),
    messages: guard(async id => ({ messages: chatMessages[id] || [] })),
    translate: guard(async () => ({ items: [] })),
    transcribe: guard(async () => ({ text: '', language: '' })),
    image: guard(async () => { throw new Error('disabled'); }),
    read: guard(async () => ({ ok: true })),
    send: guard(async (id, text) => {
      if (chatMessages[id]) chatMessages[id].push({ id: 'sent-' + Date.now(), own: true, from: '', date: Date.now(), text });
      return { ok: true };
    }),
    share: guard(async (chatId, itemId, text) => {
      if (chatMessages[chatId]) {
        chatMessages[chatId].push({
          id: 'shared-' + Date.now(), own: true, from: '', date: Date.now(),
          text: text || 'Monetary Policy Report - July 2026',
          pdfs: itemId === 'mpr' ? [{ name: 'Monetary Policy Report - July 2026.pdf' }] : undefined,
        });
      }
      return { ok: true };
    }),
    shareImage: guard(async () => ({ ok: true })),
  },
  reader: {
    list: guard(async page => ({
      ok: true,
      items: page ? [] : readerItems,
      hasMore: false,
      total: readerItems.length,
      unread: readerItems.filter(i => !i.opened).length,
    })),
    doc: guard(async id => {
      const row = allDocs().find(i => i.id === id);
      if (!row) throw new Error('not found');
      if (row.status === 'converting') throw new Error('converting');
      const structure = id === 'wealth' ? bookStruct : id === 'mpr' ? mprStruct : undefined;
      return {
        ok: true, id, title: row.title, text: readerTexts[id] || '', engine: row.engine,
        position: row.position || 0, kind: row.kind,
        ...(readerUrls[id] ? { url: readerUrls[id] } : {}),
        ...(structure ? { structure } : {}),
      };
    }),
    item: guard(async id => {
      const item = allDocs().find(i => i.id === id);
      if (!item) throw new Error('not found');
      return { ok: true, item };
    }),
    bookmarks: guard(async () => ({ ok: true, items: [] })),
    changeBookmark: guard(async () => ({ ok: true, items: [] })),
    exports: guard(async () => ({ ok: true, folder: { path: '/Users/sample/Documents/HUD Desk exports', source: 'default', exists: true } })),
    setExportFolder: guard(async () => { throw new Error('disabled'); }),
    exportText: guard(async name => ({ ok: true, name: name + '.md' })),
    exportImage: guard(async name => ({ ok: true, name: name + '.png' })),
    share: guard(async id => {
      const row = allDocs().find(i => i.id === id);
      if (!row) throw new Error('not found');
      if (readerUrls[id]) return { ok: true, id, title: row.title, url: readerUrls[id] };
      const pdf = row.kind === 'pdf';
      return {
        ok: true, id, title: row.title,
        file: { name: row.title + (pdf ? '.pdf' : '.md'), type: pdf ? 'application/pdf' : 'text/markdown', size: pdf ? ${pdfBytes.length} : (readerTexts[id] || '').length },
      };
    }),
    news: guard(async () => ({ ok: true, preload: 10, feeds: newsFeeds, presets: [], unread: newsFeeds.reduce((n, f) => n + (f.unread || 0), 0) })),
    changeNews: guard(async () => { throw new Error('disabled'); }),
    newsList: guard(async (feed, page) => {
      const row = newsFeeds.find(f => f.id === feed);
      if (!row) throw new Error('not found');
      const items = newsLists[feed] || [];
      return { ok: true, feed: { id: row.id, name: row.name, access: row.access, allowance: row.allowance, meter: row.meter }, items: page ? [] : items, hasMore: false, total: items.length, refreshedAt: row.refreshedAt };
    }),
    newsOpen: guard(async (feed, key) => {
      const row = (newsLists[feed] || []).find(e => e.key === key);
      if (!row?.id) throw new Error('not ready');
      return { ok: true, id: row.id, state: 'ready' };
    }),
    newsRefetch: guard(async (feed, key) => {
      const row = (newsLists[feed] || []).find(e => e.key === key);
      if (!row?.id) throw new Error('not ready');
      return { ok: true, id: row.id, state: 'ready' };
    }),
    newsPreview: guard(async () => { throw new Error('disabled'); }),
    newsDismiss: guard(async () => ({ ok: true })),
    newsImage: guard(async () => { throw new Error('disabled'); }),
    find: guard(async () => ({ ok: true, items: [], hasMore: false })),
    library: guard(async () => ({ ok: true, roots: libRoots, suggestions: [], max: 8 })),
    changeLibrary: guard(async () => { throw new Error('disabled'); }),
    browse: guard(async (root, path = '', page = 0, sort = 'name') => {
      const rootRow = libRoots.find(r => r.id === root);
      if (!rootRow) throw new Error('not found');
      const items = path ? [] : (libEntries[rootRow.id] || []);
      return {
        ok: true, root: { id: rootRow.id, label: rootRow.label }, path,
        name: path.split('/').pop() || rootRow.label,
        parent: path ? path.split('/').slice(0, -1).join('/') : null,
        sort, page, size: Math.max(items.length, 8),
        items: page ? [] : items, total: items.length,
        folders: items.filter(i => i.type === 'folder').length,
        files: items.filter(i => i.type === 'file').length,
        hasMore: false,
      };
    }),
    open: guard(async (root, path) => {
      if (/Wealth of Nations/i.test(path)) return { ok: true, id: 'wealth', status: 'ready', title: 'The Wealth of Nations', kind: 'markdown', existing: true };
      if (/Monetary Policy Report/i.test(path)) return { ok: true, id: 'mpr', status: 'ready', title: 'Monetary Policy Report - July 2026', kind: 'pdf', existing: true };
      throw new Error('not found');
    }),
    recent: guard(async () => ({ ok: true, items: [], hasMore: false, total: 0 })),
    position: guard(async () => ({ ok: true })),
    settings: guard(async () => ({ ok: true, pdfEngine: 'text', options: ['local', 'text', 'ask', 'claude', 'codex'], cloudProxy: { proxy: null, from: 'none' } })),
    setSettings: guard(async () => ({ ok: true })),
    bookmarklet: guard(async () => ({ ok: true, origin: 'https://your-pc.example.ts.net:8443', code: 'javascript:void(0)' })),
    newBookmarklet: guard(async () => { throw new Error('disabled'); }),
    add: guard(async () => { throw new Error('disabled'); }),
    upload: guard(async () => { throw new Error('disabled'); }),
    convert: guard(async () => { throw new Error('disabled'); }),
    refetch: guard(async () => { throw new Error('disabled'); }),
    archive: guard(async () => { throw new Error('disabled'); }),
    delete: guard(async () => { throw new Error('disabled'); }),
    remove: guard(async () => { throw new Error('disabled'); }),
  },
  transcribe: guard(async () => { await pause(600); return { text: window.__video.transcript || voiceR16.transcript }; }),
  say: guard(async (handle, text) => {
    if (isAiHandle(handle)) {
      const c = videoChats.find(x => x.id === handle.slice(3));
      if (!c) throw new Error('unknown chat');
      c.history.push({ role: 'user', content: text });
      c.working = true; c.startedAt = Date.now(); c.updatedAt = Date.now();
      return { sent: text };
    }
    return { sent: text };
  }),
  choice: guard(async (_h, _m, v) => ({ sent: v })),
  usage: guard(async () => ({})),
  providers: guard(async () => [{ id: 'codex', models: ['default'], ok: true, note: 'Ready' }]),
  workspaces: guard(async () => []),
  prompts: guard(async () => ['Start without a prompt']),
  startSession: guard(async () => { throw new Error('disabled'); }),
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
    if (p?.method === 'audioControl') {
      if (JSON.stringify(p.data).includes('true')) {
        setTimeout(() => window.dispatchEvent(new CustomEvent('evenHubEvent', { detail: { audioEvent: { audioPcm: Array(32000).fill(0) } } })), 100);
      }
      return true;
    }
    return original(name, ...args);
  };
}, 10);
</script>`;

const port = Number(process.env.STORE_PREVIEW_PORT) || 8795;
const server = await createServer({
  root: appRoot,
  configFile: false,
  define: { __BRIDGE_ORIGIN__: '""', __APP_VERSION__: JSON.stringify(version) },
  server: { host: '127.0.0.1', port, strictPort: true, headers: { 'Cache-Control': 'no-store' } },
  plugins: [{
    name: 'video-reader-fixture',
    enforce: 'pre',
    resolveId(id) { if (id === './api') return '\0store-api'; },
    load(id) { if (id === '\0store-api') return api; },
    transformIndexHtml(html) { return html.replace('<head>', '<head>' + shim); },
    configureServer(dev) {
      dev.middlewares.use('/__store/mode', (_req, res) => {
        res.setHeader('content-type', 'application/json');
        res.setHeader('cache-control', 'no-store');
        res.end(JSON.stringify({ version, appRoot, readerVideo: true }));
      });
    },
  }],
});
await server.listen();
console.log(`HUD Desk ${version} Reader video fixture: http://127.0.0.1:${port}/?code=demo&lang=en`);
