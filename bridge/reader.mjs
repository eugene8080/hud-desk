// HUD Desk Reader, bridge side (Eugene, 2026-11-30: "can we just build the reader now").
// Documents come in two ways: a link or text pasted on HUD Desk's phone page (POST /api/reader/add),
// and a folder on the PC (bridge/reader-folder.mjs). Each becomes Markdown in a library on this PC:
// .local/reader/index.json (one record per document) and .local/reader/docs/<id>.md, plus
// .local/reader/files/<id>.pdf for a PDF that came from a link (kept for a later conversion).
// The routes follow the contract shared with the app (docs/reader.md, "Bridge API").
// Logs carry ids, kinds, engines, times and short reasons, never a title, a path, a URL or text.
import { createHash, randomBytes } from 'node:crypto';
import { watch } from 'node:fs';
import { mkdir, readFile, realpath, rename, rm, stat, writeFile } from 'node:fs/promises';
import { isAbsolute, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertPublicUrl, fetchPublic } from './remote-image.mjs';
import { ImageError, MAX_IMAGE_BYTES, readView } from './image.mjs';
import { archiveTeaserWhy, countWords, declaredFull, decodeHtml, decodeText, fullLengthText, hostOf, MAX_HTML_BYTES, teaserOf, TINY_ARTICLE, titleFromText } from './reader-markdown.mjs';
import { runInWorker } from './reader-worker.mjs';
import { bookmarkLabel, findInDocument, markerPages, moveBookmarks, pdfHeadingStructure, STRUCTURE_VERSION, structureFor, textDigest } from './reader-structure.mjs';
import { createEngines } from './reader-engines.mjs';
import { processingModelLabel } from './reader-text.mjs';
import { createExports, exportFileName } from './reader-export.mjs';
import { articleChatText, articleTextFile } from '../app/src/chat-article.mjs';
import { ACCEPTED, availableReaderRoot, defaultReaderFolder, inside, kindOf, MAX_FILE_BYTES, moveToTrash, readerFolderSuggestions, readFolderFile, scanFolder, TrashError } from './reader-folder.mjs';
import { FolderError, validateReaderFolder } from './reader-folder-settings.mjs';
import { bookmarkletCode, bookmarkletOrigin, createPageKey, MAX_PAGE_HTML_BYTES } from './reader-page.mjs';
// The setup code of the Android share target and the desktop extension (2026-12-04): one shared browser module.
import { BROWSER_PENDING, setupAddress } from '../extension/lib/send-core.js';
import { allowedBrowserUrl, browserFailure, browserSites, isBrowserProfileId, PAYWALL_OUTCOMES, PLACEHOLDER_OUTCOMES } from '../extension/lib/browser-sites.js';
import { createBrowserJobs } from './reader-browser.mjs';
import { createBrowserWake } from './reader-browser-wake.mjs';
// Library folders (2026-12-05): browsed, and a file opened on demand (bridge/reader-library.mjs).
import { createLibrary, libraryRel, readLibraryRoots } from './reader-library.mjs';
// News feeds (2026-12-07): bridge/reader-news.mjs.
import { createNews, DEFAULT_PRELOAD, isRedditFeed, parseMeter, parsePage, readNews, starterNews } from './reader-news.mjs';
import { parseRedditListing, parseRedditThread, REDDIT_AGENT, redditDocument, redditMedia, redditMediaUrl, redditPostUrl } from './reader-reddit.mjs';
import { MAX_RESULTS, matchesWords, pageOf, readSearch, resultCache, snippetOf } from './search.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
export const DEFAULT_LIBRARY = join(ROOT, '.local', 'reader');
export const PAGE_SIZE = 8;
export const MAX_TEXT_BYTES = 2 * 1024 * 1024;
// The least article text a page from the browser may have (Readability's own characters).
export const MIN_PAGE_TEXT = 100;
// A POST body: 2 MB of text can grow when JSON escapes it (\n, \", \uXXXX).
export const MAX_BODY_BYTES = 12 * 1024 * 1024;
const ID = /^[0-9a-f]{16}$/;
const KINDS = new Set(['article', 'pdf', 'text', 'markdown', 'epub']);
// chat, mail, upload (2026-11-30): a PDF from a Chat or Email attachment, a file uploaded from the phone.
// library (2026-12-05): a file in a library folder, opened from Browse (bridge/reader-library.mjs).
const SOURCES = new Set(['link', 'text', 'folder', 'chat', 'mail', 'upload', 'library']);
const FILE_SOURCES = new Set(['chat', 'mail', 'upload']);
// waiting (2026-11-30, 'Ask each time'): a PDF that is not converted until the user picks an engine.
const STATUSES = new Set(['ready', 'converting', 'failed', 'waiting']);
// browser (2026-11-30): a page sent from the phone's Chrome ('Send to HUD Desk'), read with Readability.
const ENGINE_NAMES = new Set(['readability', 'archive', 'browser', 'text', 'marker', 'claude', 'codex', 'plain']);
const BROWSER_PAYWALL = new Set(PAYWALL_OUTCOMES);
const BROWSER_PLACEHOLDER = new Set(PLACEHOLDER_OUTCOMES);
const CONVERT_ENGINES = new Set(['text', 'marker', 'claude', 'codex']);
// The 'PDF conversion' setting (Eugene, 2026-11-30: "It's also not clear what is doing the PDF
// transcription, whether it's the local AI, cloud, or codecs. I think you need to give the user the
// option to choose instead of just doing it. Some people might not want to pay tokens."). It decides
// how a NEW PDF is converted (folder, link, Chat, Email, upload), on the bridge, so a folder file that
// arrives while no phone is open follows it too:
//   local   Marker when it is set up and runs, else the PDF's text layer (the default; free, this PC)
//   text    the text layer only (fastest; free, this PC)
//   ask     no conversion: the document waits (status 'waiting') until the user picks an engine
//   claude  Claude Code through the PC's login (the PDF goes to Anthropic; counts against that plan)
//   codex   Codex through the PC's login (pictures of the pages go to OpenAI; counts against that plan)
export const PDF_SETTINGS = Object.freeze(['local', 'text', 'ask', 'claude', 'codex']);
const CLOUD = new Set(['claude', 'codex']);
const DEFAULT_PREFS = Object.freeze({ pdfEngine: 'local', pdfEngineSince: 0, browserSites: Object.freeze([]) });
// The reason a 'claude' or 'codex' setting leaves a new PDF waiting: that CLI is not on the PC now.
const UNAVAILABLE = { claude: 'Claude Code is not available', codex: 'Codex is not available' };
// What a link may answer with: a page, a PDF, plain text or Markdown (octet-stream for PDFs
// served without a proper type; the bytes decide).
const LINK_TYPES = /^(?:text\/html|application\/xhtml\+xml|application\/pdf|application\/x-pdf|application\/epub\+zip|text\/plain|text\/markdown|text\/x-markdown|application\/octet-stream)\b/i;
const WAYBACK = 'https://archive.org/wayback/available?url=';
// Save Page Now (2026-11-30, 'Save to Wayback'): an anonymous GET of this prefix + the page's URL asks
// the Wayback Machine to capture the page. The capture is public: the app asks first, per document.
const WAYBACK_SAVE = 'https://web.archive.org/save/';
const CAPTURE = /^https:\/\/web\.archive\.org\/web\/(\d{14})(?:id_)?\//;
// The waits before each availability check after the save request: five checks in about three
// minutes (a capture can take a minute or more to show in the availability API).
export const ARCHIVE_POLLS_MS = [10_000, 20_000, 30_000, 50_000, 70_000];
// Paywalled links (2026-12-04; Eugene: "the Android version only saved the first two paragraphs of the article").
// The reason a link keeps only the start of its article: the site gave a teaser (teaserOf in
// bridge/reader-markdown.mjs) and no archive copy was longer. The document stays 'failed' with that text kept
// (`partial` on the record, and on the list item for the phone and the glasses).
export const PAYWALLED = 'paywalled, no archive copy';
// Previews completed when Chrome returns (2026-12-05; Eugene: share from the phone while the PC's Chrome is closed and
// get the full text once he opens it). A link from a site on the 'Fetch through the PC's Chrome' list whose bridge
// fetch ended with one of these reasons while no Chrome profile took it is marked: record.chromeRetry, the time it was
// saved, kept in index.json. When a profile next checks in after an absence, the Reader asks Chrome for it once more
// (chromeReturned). The reasons are the ones a signed-in Chrome can do better than: a paywall preview, and a site that
// refused or failed the bridge's own request with no archive copy. A 404, a refused address or an empty file is not.
const CHROME_CAN_FIX = new Set([PAYWALLED, 'site refused the fetch, no archive copy', 'fetch failed, no archive copy']);
// How long a mark lasts: 24 h. It covers a share in the evening or on the way home and the PC's Chrome opened the next
// working day. Longer, and Chrome would open articles the user has probably read elsewhere or dropped, each one a page
// load in his signed-in profile that he did not ask for at that moment; 'Fetch again' still works by hand after it.
export const CHROME_RETRY_WINDOW_MS = 24 * 60 * 60_000;
// At most this many marked links per pass. Retries run one at a time (each waits for its Chrome job, at most the 90 s
// job deadline), so a new share never waits behind more than one retry in Chrome's queue (MAX_PENDING is 20). Ten is
// more than a day of phone shares from listed sites; the rest wait for the next return.
export const CHROME_RETRY_BATCH = 10;
// An archive copy replaces a teaser only when it holds at least this many times the teaser's text: a capture of
// the same teaser with one more box around it is not 'longer'.
export const ARCHIVE_GAIN = 1.2;
// POST /api/reader/link with { wait: true }: how long the answer waits for that link's own fetch. Under the share
// page's and the extension's 30-second limit (bridge/share/receive.js, extension/background.js), so the bridge
// answers 'pending' before either side gives up. Most links take 1-10 s (the site, then at most one Wayback
// lookup and one snapshot).
export const LINK_WAIT_MS = 15_000;

export class ReaderError extends Error {
  constructor(code, status) {
    super(code);
    this.code = code;
    this.status = status;
  }
}

const bad = code => new ReaderError(code, 400);

function bounded(value, fallback, min, max) {
  return Number.isInteger(value) ? Math.min(max, Math.max(min, value)) : fallback;
}

// The `reader` block of bridge/config.local.json. Null when the Reader is off.
//   enabled: false     turns the Reader off (it is on by default)
//   folder             absolute folder to watch; false = no folder; default Documents/HUD Desk Reader
//   markerPath         absolute path to Marker's marker_single executable
//   claude, codex      false hides that engine; claudeModel, codexModel pick a model
//   cloudProxy         the proxy for Claude and Codex runs: an http(s) URL, or false for direct;
//                      absent: Claude Code's settings.json env proxy (bridge/reader-engines.mjs)
//   scanSeconds        the folder's backstop scan, 10..3600 (default 60)
//   exportFolder       absolute folder for 'Save on the PC' (bridge/reader-export.mjs); default
//                      'HUD Desk exports' next to the Reader folder. Never inside the Reader folder.
export function readReaderConfig(input) {
  if (input === false || input?.enabled === false) return null;
  const value = input && typeof input === 'object' ? input : {};
  const path = v => typeof v === 'string' && isAbsolute(v.trim()) ? v.trim() : null;
  const model = v => typeof v === 'string' && /^[\w.:-]{1,64}$/.test(v) ? v : null;
  let folder = null;
  if (value.folder === false) folder = false;
  else if (value.folder !== undefined) folder = path(value.folder) ?? false;
  return {
    folder, folderInvalid: value.folder !== undefined && value.folder !== false && !path(value.folder),
    markerPath: path(value.markerPath), claude: value.claude !== false, codex: value.codex !== false,
    claudeModel: model(value.claudeModel), codexModel: model(value.codexModel),
    // undefined: not set (the Claude Code settings' proxy); false: direct; anything else is checked as a URL.
    cloudProxy: value.cloudProxy === undefined ? undefined : value.cloudProxy === false ? false : String(value.cloudProxy),
    scanSeconds: bounded(value.scanSeconds, 60, 10, 3600),
    exportFolder: path(value.exportFolder),
  };
}

// A record loaded from index.json is used only if every field has the expected shape; the file
// path of a folder document must stay inside the folder (no '..', no absolute path).
function validRecord(r) {
  return r && typeof r === 'object' && ID.test(r.id) && typeof r.title === 'string' && KINDS.has(r.kind) &&
    SOURCES.has(r.source) && STATUSES.has(r.status) && Number.isFinite(r.addedAt) &&
    (r.engine === null || ENGINE_NAMES.has(r.engine)) && Number.isInteger(r.position) && Number.isInteger(r.length) &&
    (r.source !== 'folder' || (typeof r.file === 'string' && r.file.split('/').every(part => part && part !== '.' && part !== '..') && !isAbsolute(r.file) &&
      (process.platform !== 'win32' || !/[\\:]/.test(r.file)) && (r.folderPath == null || (typeof r.folderPath === 'string' && isAbsolute(r.folderPath))))) &&
    (r.source !== 'link' || typeof r.url === 'string') && (r.pdfId === undefined || ID.test(r.pdfId)) &&
    // A library document: its root's id and a plain relative path ('/' steps, never '..' or a hidden step).
    (r.source !== 'library' || (typeof r.libraryRoot === 'string' && ID.test(r.libraryRoot) && !!libraryRel(r.file)));
}

// Versions (Eugene, 2026-11-30: "the new transcription should not overwrite the old one it should just
// add to the list of transcriptions"): converting a PDF that has text adds a NEW document with the same
// title and source; the old one keeps its text. Versions share their source: a folder file (its
// absolute path), or the one stored PDF, files/<pdfId>.pdf (pdfId: the id the file was stored under; a
// record's own id when absent), so no second copy is kept. sourceKey groups a record with its versions.
const pdfIdOf = r => r.pdfId ?? r.id;
const folderFile = record => record.folderPath && join(record.folderPath, ...record.file.split('/'));
const fileKey = path => process.platform === 'win32' ? path.toLowerCase() : path;
const sourceKey = r => r.source === 'folder' && r.folderPath ? `folder:${fileKey(folderFile(r))}`
  : r.source === 'library' ? `library:${r.libraryRoot}:${fileKey(r.file)}`
    : r.stored ? `pdf:${pdfIdOf(r)}` : `id:${r.id}`;
const newestOf = list => list.reduce((best, r) => (!best || r.addedAt > best.addedAt ? r : best), null);
const bookmarksOf = record => (record.bookmarks ?? []).map(({ id, offset, label }) => ({ id, offset, label }));

// convertingWith (2026-11-30): while a PDF converts, the engine running it ('marker' also when Marker
// may still fall back to the text layer), so the phone and the glasses can say who is converting it.
// versions (2026-11-30): how many documents share this one's source, itself included, when more than one
// (the app's Delete page then says the PC file stays for the others).
// partial (2026-12-04): a failed link that kept the start of its article (a paywall teaser): the phone and the
// glasses mark it 'Paywall' instead of 'Failed'. A teaser kept before 2026-12-04 has no flag but has its reason.
const isPartial = r => r.status === 'failed' && r.length > 0 && (r.partial === true || r.error === PAYWALLED);
const chromeCanFix = r => r.status === 'failed' && (isPartial(r) || CHROME_CAN_FIX.has(r.error));
// chromeRetry (2026-12-05): marked for the PC's Chrome (see CHROME_CAN_FIX); the phone's list says it is fetched again
// when that Chrome is open. A flag only: the time stays on the bridge.
const toItem = (r, versions = 1, chromeLater = false) => ({
  id: r.id, title: r.title, kind: r.kind, source: r.source, addedAt: r.addedAt, status: r.status,
  engine: r.engine ?? null, opened: !!r.opened, position: r.position, length: r.length,
  ...(r.status === 'converting' && CONVERT_ENGINES.has(r.running) ? { convertingWith: r.running } : {}),
  ...((r.status === 'converting' || r.upgrading) && r.processing && { processing: r.processing }),
  ...(versions > 1 ? { versions } : {}),
  ...(r.error ? { error: r.error } : {}),
  ...(isPartial(r) ? { partial: true } : {}),
  ...(chromeLater ? { chromeRetry: true } : {}),
  // Library documents (2026-12-05): when it was last opened (the Recent view), the better engine running in the
  // background while the text layer's text can be read, and the sync client an online-only file downloads from.
  ...(r.source === 'library' && Number.isFinite(r.openedAt) ? { openedAt: r.openedAt } : {}),
  ...(r.upgrading && CONVERT_ENGINES.has(r.upgrading) ? { upgrading: r.upgrading } : {}),
  ...(r.status === 'converting' && typeof r.downloading === 'string' ? { downloading: r.downloading } : {}),
});

// settings.json in the library: { version: 1, pdfEngine, pdfEngineSince, folder?, browserSites? }. pdfEngineSince
// is when the setting last changed (ms): a 'claude' or 'codex' setting applies only to documents added
// from then on. Anything unreadable or of another shape gives the default.
function readPrefs(value) {
  const pdfEngine = PDF_SETTINGS.includes(value?.pdfEngine) ? value.pdfEngine : DEFAULT_PREFS.pdfEngine;
  const since = Number.isSafeInteger(value?.pdfEngineSince) && value.pdfEngineSince >= 0 ? value.pdfEngineSince : 0;
  return { pdfEngine, pdfEngineSince: pdfEngine === value?.pdfEngine ? since : 0, browserSites: browserSites(value?.browserSites) ?? [],
    ...(typeof value?.folder === 'string' && isAbsolute(value.folder) && { folder: value.folder }),
    // Library folders (2026-12-05): [{ id, label, path, addedAt, client? }].
    ...(Array.isArray(value?.library) && { library: readLibraryRoots(value.library) }),
    // Keep an existing News block even if all its feeds were removed.
    ...(value?.news !== undefined && { news: readNews(value.news) }) };
}

// Short English reasons for the list; anything unexpected becomes a fixed phrase.
function reasonOf(error) {
  const code = typeof error?.code === 'string' ? error.code : '';
  if (code === 'timeout') return 'conversion timed out';
  if (/^E[A-Z]+$/.test(code)) return 'file not readable';
  if (code && code.length <= 80 && /^[\w .,:'()/-]+$/.test(code)) return code;
  return 'conversion failed';
}

function serial() {
  let tail = Promise.resolve();
  return job => {
    const run = tail.then(job, job);
    tail = run.catch(() => {});
    return run;
  };
}

const normalizeText = text => text.replace(/\r\n?/g, '\n');
const single = text => String(text ?? '').replace(/\s+/g, ' ').trim();
const stripHash = url => { const u = new URL(url); u.hash = ''; return u.href; };

function urlTitle(url) {
  try {
    const name = decodeURIComponent(new URL(url).pathname.split('/').filter(Boolean).at(-1) ?? '');
    return name.replace(/\.(pdf|txt|md|markdown|html?)$/i, '').replace(/[-_]+/g, ' ').trim() || hostOf(url) || 'Link';
  } catch { return hostOf(url) || 'Link'; }
}

const isPdf = (type, bytes) => /^application\/(?:x-)?pdf\b/i.test(type) ||
  (bytes.length > 4 && bytes.subarray(0, 5).toString('latin1') === '%PDF-');

// A UTC time as the Wayback Machine writes it: YYYYMMDDhhmmss.
const waybackStamp = time => new Date(time).toISOString().replace(/\D/g, '').slice(0, 14);

// options: { dir, folder, folderContext, watch, fetch, readFile, engines, commands, agentCli, localAgents, now, log,
//   checkPublic (url -> rejects for a non-public address), archivePolls (ms waits), sleep (ms -> Promise),
//   allowedHost (host -> may a bookmark point at it: the bridge's private-host gate),
//   trash ((root, rel) -> moves a folder file to the Recycle Bin; tests stub it),
//   library (2026-12-05: bridge/reader-library.mjs options: syncFolders, onlineOnly, openWaitMs, noticeMs, attemptMs,
//   retryMs, limitMs, sleep, validate) }
export function createReader(input, options = {}) {
  const settings = readReaderConfig(input);
  if (!settings) return null;
  const dir = options.dir ?? DEFAULT_LIBRARY;
  const docsDir = join(dir, 'docs');
  const filesDir = join(dir, 'files');
  const now = options.now ?? Date.now;
  const fetchFn = options.fetch ?? fetchPublic;
  const readFileFn = options.readFile ?? (path => readFile(path));
  const log = options.log ?? (line => console.log(`[reader] ${line}`));
  const checkPublic = options.checkPublic ?? (url => assertPublicUrl(url));
  const archivePolls = options.archivePolls ?? ARCHIVE_POLLS_MS;
  const sleep = options.sleep ?? (ms => new Promise(resolve => setTimeout(resolve, ms)));
  const allowedHost = options.allowedHost ?? (() => true);
  const trash = options.trash ?? ((root, rel) => moveToTrash(root, rel));
  // The add-only key of 'Send to HUD Desk' (bridge/reader-page.mjs), kept with the library.
  const pageKey = createPageKey(join(dir, 'page-key'));
  const engines = options.engines ?? createEngines({
    ...settings, claudeCommand: options.localAgents?.claude?.command, codexCommand: options.localAgents?.codex?.command,
  }, { commands: options.commands, agentCli: options.agentCli, log,
    ...(options.claudeSettingsFile && { claudeSettingsFile: options.claudeSettingsFile }),
    ...(options.routeFile !== undefined && { routeFile: options.routeFile }),
    ...(options.proxyReachable && { reachable: options.proxyReachable }) });
  // The cloud runs' route (proxy host:port or null) for the capability and the settings answer.
  const cloudProxy = async () => (engines.cloudProxy ? engines.cloudProxy() : { proxy: null, from: 'none' });

  const records = [];
  const byId = new Map();
  const jobs = new Map();
  // Convert requests between their checks and their job being queued (two quick taps).
  const starting = new Set();
  const retries = new Map();
  const light = serial();
  const heavy = serial();
  // Wayback saves wait minutes for the capture: their own lane, so links and text layers go on.
  const archiving = serial();
  let loaded = null;
  // The 'PDF conversion' setting, read from settings.json by load() (survives a bridge restart).
  let prefs = { ...DEFAULT_PREFS };
  const browserWake = createBrowserWake({ checkKey: pageKey.check, hasAvailable: () => browser.hasAvailable(),
    checkedIn: () => browser.checkIn('wake') });
  // Reddit's optional Chrome host grant is advertised while a Reddit feed is configured. The user's paper site list
  // remains independent, so adding Reddit does not change how manually shared links are handled.
  const jobSites = () => {
    if (!prefs.news?.feeds.some(isRedditFeed)) return prefs.browserSites;
    return [...new Set([...prefs.browserSites, 'reddit.com', 'redd.it', 'i.imgur.com'])].slice(0, 40);
  };
  const browser = createBrowserJobs({ sites: jobSites, now, log, available: browserWake.available,
    returned: how => chromeReturned(how), freshnessMs: options.browserFreshnessMs, deadlineMs: options.browserDeadlineMs });
  // Chrome's returns (2026-12-05): chromeVisit counts them; triedOnVisit holds, per record id, the return its last
  // automatic retry belonged to, so each record is asked of Chrome at most once per return. In memory: a bridge
  // restart is itself a return (no profile has checked in with the new process).
  let chromeVisit = 0, chromePass = null, chromePassAgain = null;
  const triedOnVisit = new Map();
  const updateSettings = serial();
  const validateFolder = (path, create) => validateReaderFolder(path, { repo: ROOT, create });
  const configuredSource = options.folder !== undefined || settings.folder !== null ? 'config' : 'default';
  const configuredFolder = async () => options.folder ?? (settings.folder === null ? await defaultReaderFolder(options.folderContext) : settings.folder || null);
  let folderRoot = null, folderCount = 0, switchingFolder = false;
  let suggestions;
  let watcher = null, scanTimer = null, soonTimer = null, scanning = null, started = false, closed = false;
  // scanAgain: a scan was asked for while one ran; that running scan does one more pass (see scan()).
  let scanAgain = false;
  // 'Save on the PC' (2026-12-01; bridge/reader-export.mjs): never inside the folder this Reader watches.
  const exporter = createExports({ dir, readerFolder: () => folderRoot, configured: options.exportFolder ?? settings.exportFolder,
    repo: ROOT, folderContext: options.folderContext, log, ...(options.validateExport && { validate: options.validateExport }),
    fail: (code, status, folderIssue) => Object.assign(new ReaderError(code, status), folderIssue ? { folderIssue } : {}) });
  // Library folders (2026-12-05; bridge/reader-library.mjs): listed on request, a file opened into this library on
  // demand. It shares the records, the lanes and convert(); its roots are saved in settings.json with the other
  // settings (serialized by updateSettings). options.library: test hooks (syncFolders, onlineOnly, timings, validate).
  const library = createLibrary({
    load: () => load(), records, newRecord: fields => newRecord(fields), save: () => save(), log, now,
    schedule: (record, lane, job) => schedule(record, lane, job), convert: (...args) => convert(...args),
    light, heavy, jobs, starting, engines, prefs: () => prefs,
    saveRoots: roots => updateSettings(async () => {
      const next = { ...prefs, library: roots };
      try { await savePrefs(next); } catch (error) {
        log(`setting not saved (${error?.code ?? 'error'})`);
        throw new ReaderError('setting not saved', 500);
      }
      prefs = next;
    }),
    toItem: record => toItem(record, versionsOf(record).length, chromeLater(record)),
    // The converters (2026-12-05, merged with reader-navigate): a PDF's text layer with its page structure, Marker /
    // Claude / Codex with their page markers turned into structure, an EPUB book (bridge/reader-epub.mjs).
    textLayer: textLayerPdf,
    transcribe: transcribedPdf,
    convertEpub: bytes => convertEpub(bytes),
    fail: (code, status, extra) => Object.assign(new ReaderError(code, status), extra ?? {}),
    validate: options.library?.validate ?? (path => validateReaderFolder(path, { repo: ROOT, library: true })),
    readFile: path => readFileFn(path),
  }, { folderContext: options.folderContext, ...options.library });

  // ---- Index and text files ----------------------------------------------------------------------

  let dirty = false, saveTimer = null, saving = Promise.resolve();
  function flush() {
    clearTimeout(saveTimer);
    saveTimer = null;
    saving = saving.then(async () => {
      if (!dirty) return true;
      dirty = false;
      await mkdir(dir, { recursive: true });
      const file = join(dir, 'index.json');
      const temporary = `${file}.${process.pid}.tmp`;
      await writeFile(temporary, JSON.stringify({ version: 1, items: records }, null, 1));
      // Replacing the index can briefly fail on Windows while another program has it open.
      for (let attempt = 0; ; attempt++) {
        try { await rename(temporary, file); break; } catch (error) {
          if (attempt >= 4) throw error;
          await new Promise(resolve => setTimeout(resolve, 50 * (attempt + 1)));
        }
      }
      return true;
    }).catch(error => {
      dirty = true;
      log(`index not saved (${error?.code ?? 'error'})`);
      return false;
    });
    return saving;
  }
  function save() {
    dirty = true;
    if (!saveTimer && !closed) {
      saveTimer = setTimeout(() => { saveTimer = null; flush(); }, 300);
      saveTimer.unref?.();
    }
  }

  const sidecarPath = id => join(docsDir, `${id}.json`);
  const sidecarData = (digest, structure) => JSON.stringify({ version: STRUCTURE_VERSION, digest, ...structure });
  async function writeText(id, text, structure) {
    await mkdir(docsDir, { recursive: true });
    const file = join(docsDir, `${id}.md`);
    const sidecar = sidecarPath(id);
    try {
      await writeFile(`${file}.tmp`, text, 'utf8');
      await writeFile(`${sidecar}.tmp`, sidecarData(textDigest(text), structureFor(text, structure)));
      // Publish the sidecar first. Readers check the digest, so an interrupted two-file write
      // falls back to headings instead of applying offsets from a different transcription.
      await rename(`${sidecar}.tmp`, sidecar);
      await rename(`${file}.tmp`, file);
    } finally {
      await Promise.all([file, sidecar].map(path => rm(`${path}.tmp`, { force: true }).catch(() => {})));
    }
  }
  // Settings writes run in updateSettings, which also serializes the state change and watcher swap.
  async function savePrefs(next) {
    await mkdir(dir, { recursive: true });
    const file = join(dir, 'settings.json');
    const temporary = `${file}.${process.pid}.tmp`;
    await writeFile(temporary, JSON.stringify({ version: 1, ...next }, null, 1));
    for (let attempt = 0; ; attempt++) {
      try { await rename(temporary, file); break; } catch (error) {
        if (attempt >= 4) { await rm(temporary, { force: true }).catch(() => {}); throw error; }
        await new Promise(resolve => setTimeout(resolve, 50 * (attempt + 1)));
      }
    }
  }
  const readText = id => readFile(join(docsDir, `${id}.md`), 'utf8').catch(() => '');
  const rebuilding = new Map();
  function reportPdfContents(result) {
    if (result?.printedOffsetUnresolved) log('PDF printed contents: no consistent page offset, using headings');
    return result;
  }
  async function rebuildStructure(record, text, previous) {
    if (record.kind !== 'pdf') return structureFor(text, previous);
    if (previous?.contentsSource === 'outline' || previous?.contentsSource === 'headings') return previous;
    try {
      const bytes = await pdfBytes(record, { unchanged: true });
      if (previous?.pages.length) {
        const result = reportPdfContents(await runInWorker('pdfStructure', {
          bytes, starts: previous.pages, markdown: text, engine: record.engine,
        }));
        if (result) return result.structure;
      } else if (record.engine === 'text') {
        const result = reportPdfContents(await runInWorker('pdfText', { bytes }, { timeoutMs: 5 * 60_000 }));
        if (result.markdown === text) return result.structure;
      }
    } catch {
      // If the original is unavailable, the saved text and its verified page map still work.
    }
    if (previous?.contentsSource === 'printed') return previous;
    if (previous?.contents.length && JSON.stringify(previous.contents) !== JSON.stringify(structureFor(text).contents)) {
      // Version 1 used either a resolved PDF outline or the unfiltered Markdown headings.
      return { ...previous, contentsSource: 'outline' };
    }
    return pdfHeadingStructure(text, record.engine, previous);
  }
  async function readStructure(record, text, digest = textDigest(text)) {
    const { id } = record;
    const metadata = await readFile(sidecarPath(id), 'utf8').then(JSON.parse).catch(() => null);
    let previous;
    if (metadata?.digest === digest &&
        Array.isArray(metadata.pages) && Array.isArray(metadata.contents) && Array.isArray(metadata.links)) {
      const { pages, contents, links, contentsSource } = metadata;
      previous = { pages, contents, links, ...(contentsSource && { contentsSource }) };
      if (metadata.version === STRUCTURE_VERSION) return previous;
    }
    const key = id + ':' + digest;
    if (!rebuilding.has(key)) {
      rebuilding.set(key, (async () => {
        const structure = await rebuildStructure(record, text, previous);
        const temporary = sidecarPath(id) + '.' + randomBytes(6).toString('hex') + '.tmp';
        try {
          await writeFile(temporary, sidecarData(digest, structure));
          if (await readText(id) === text && record.status === 'ready' && !record.removed) {
            await rename(temporary, sidecarPath(id));
          }
        } catch {
          // A read-only cache or an overlapping conversion can still serve this request.
        } finally {
          await rm(temporary, { force: true }).catch(() => {});
        }
        return structure;
      })().finally(() => rebuilding.delete(key)));
    }
    return rebuilding.get(key);
  }
  const findCache = resultCache({ max: 8 });
  const pdfPath = record => join(filesDir, `${pdfIdOf(record)}.pdf`);
  // The record's stored PDF, unless another record (a version) still uses it.
  async function dropPdf(record) {
    if (records.some(other => other !== record && other.stored && pdfIdOf(other) === pdfIdOf(record))) return;
    await rm(pdfPath(record), { force: true }).catch(() => {});
  }
  // The record's text, and its stored PDF unless a version shares it.
  const dropFiles = record => Promise.all([join(docsDir, `${record.id}.md`), sidecarPath(record.id)]
    .map(file => rm(file, { force: true }).catch(() => {})).concat(dropPdf(record)));
  // The documents that share a record's source (itself included), not hidden.
  const versionsOf = record => records.filter(other => !other.removed && sourceKey(other) === sourceKey(record));
  // A new version of `from`: the same title and source (folder file, link, attachment key, stored PDF),
  // added now, no text yet. Converted by its own job; `from` is not touched.
  function newVersion(from) {
    return newRecord({ source: from.source, kind: from.kind, title: from.title, status: 'converting',
      ...(Array.isArray(from.bookmarks) && from.bookmarks.length && { bookmarks: from.bookmarks, bookmarkLength: from.length }),
      ...(from.source === 'folder' ? { file: from.file, folderPath: from.folderPath } : {}),
      ...(from.source === 'library' ? { file: from.file, libraryRoot: from.libraryRoot, openedAt: now() } : {}),
      ...(typeof from.url === 'string' ? { url: from.url } : {}), ...(from.archiveUrl ? { archiveUrl: from.archiveUrl } : {}),
      ...(from.attachment ? { attachment: from.attachment } : {}),
      ...(from.stored ? { stored: true, pdfId: pdfIdOf(from) } : {}) });
  }
  // A fresh name for a stored PDF (a version that stores a PDF of its own while others share its old one).
  function freePdfId() {
    let id;
    do id = randomBytes(8).toString('hex'); while (byId.has(id) || records.some(record => record.pdfId === id));
    return id;
  }

  function load() {
    return loaded ??= (async () => {
      let data = null;
      try {
        data = JSON.parse(await readFile(join(dir, 'index.json'), 'utf8'));
      } catch (error) {
        if (error?.code !== 'ENOENT') {
          // Keep the unreadable index for inspection; the documents' text files stay where they are.
          await rename(join(dir, 'index.json'), join(dir, `index.json.bad-${now()}`)).catch(() => {});
          log('index unreadable, kept as index.json.bad-*');
        }
      }
      // The 'PDF conversion' setting (2026-11-30); missing or unreadable: the default (local).
      let settingsReadable = true;
      try {
        prefs = readPrefs(JSON.parse(await readFile(join(dir, 'settings.json'), 'utf8')));
      } catch (error) {
        if (error?.code !== 'ENOENT') {
          settingsReadable = false;
          log('settings unreadable, using the default');
        }
      }
      if (settingsReadable && !prefs.news) {
        const next = { ...prefs, news: starterNews(newFeedId, now) };
        try {
          // Persist the starter configuration before it can be used or edited.
          await savePrefs(next);
          prefs = next;
        } catch (error) { log(`starter feeds not saved (${error?.code ?? 'error'})`); }
      }
      const stored = Array.isArray(data?.items) ? data.items : [];
      const legacy = !prefs.folder || stored.some(record => record?.source === 'folder' && record.folderPath === undefined)
        ? await configuredFolder() : null;
      const original = legacy ? await realpath(legacy).catch(() => legacy) : null;
      folderRoot = prefs.folder ?? original;
      for (const record of stored) {
        if (!validRecord(record) || byId.has(record.id)) continue;
        if (record.chromeRetry !== undefined && !(Number.isSafeInteger(record.chromeRetry) && record.chromeRetry >= 0)) delete record.chromeRetry;
        if (record.source === 'folder' && record.folderPath === undefined) {
          record.folderPath = original;
          save();
        }
        records.push(record);
        byId.set(record.id, record);
      }
      // A conversion cut off by a bridge stop: an earlier text stays readable (a failed document's
      // teaser stays failed: `prior`); a link is fetched again (an interrupted Wayback save is never
      // sent again by itself: the plain fetch finds its capture if there is one); a folder file is
      // read again by the next scan. A PDF that Claude or Codex was converting (2026-11-30) is never
      // sent to the cloud again by itself: it waits for the user's choice (the run was paid for).
      // A stored PDF's job is queued once its lane is known: waited for here, so idle() sees it.
      const starts = [];
      for (const record of records) {
        const running = record.running;
        delete record.running;
        delete record.processing;
        // A library document's background engine and download notice belong to the stopped process.
        if (record.upgrading !== undefined || record.downloading !== undefined) {
          delete record.upgrading;
          delete record.downloading;
          save();
        }
        if (record.status !== 'converting' || record.removed) continue;
        // A library file's conversion cut off (2026-12-05): its next open converts the file again (the version the
        // job read may never have been converted).
        if (record.source === 'library') {
          delete record.fileSize;
          delete record.fileMtimeMs;
        }
        if (record.length > 0) {
          record.status = record.prior === 'failed' ? 'failed' : 'ready';
          delete record.prior;
          record.error = 'conversion interrupted';
        } else if (CLOUD.has(running) && record.kind === 'pdf') {
          // A folder file keeps the version stamp its job read, so the scan leaves it waiting.
          record.status = 'waiting';
          delete record.prior;
          record.error = 'conversion interrupted';
        } else if ((record.source === 'link' || FILE_SOURCES.has(record.source)) && record.stored) {
          // The same local engine again: the text layer for a text-layer run, else the default order.
          starts.push(schedulePdf(record, running === 'text' ? 'text' : null).catch(() => {}));
        } else if (record.source === 'link') {
          // No profile has checked in with this process yet: a listed site's preview is marked for Chrome's return.
          scheduleLink(record, { away: awayNow() });
        } else if (record.source === 'folder') {
          delete record.fileSize;
          delete record.fileMtimeMs;
        } else {
          record.status = 'failed';
          record.error = 'conversion interrupted';
        }
        save();
      }
      await Promise.all(starts);
      await recheckPartials();
    })();
  }

  // Saved partial News documents that are in fact whole (2026-12-07): the Province's stories were saved as 'paywalled, no
  // archive copy' although their texts were full. Also a link added by hand (POST /api/reader/link; Eugene's Canucks
  // article, 2026-12-07). The saved text is read again with the rule for a page that declares
  // itself not free (fullLengthText: 800 words and no subscribe / sign-in / log-in prompt at the end); a text that passes
  // becomes ready without a page load. Only a link record the bridge's own fetch or the PC's Chrome kept as a partial:
  // an archive teaser or a short text never reaches 800 words with a clean ending.
  // Ready archive copies of a paywall page (2026-12-07): FT Wayback snapshots with 'Subscribe to unlock this article'
  // were saved as ready. The saved text is judged with archiveTeaserWhy (short / paywall wording); a failing one is
  // re-marked partial with no page load, so News leaves 'ready' for that item.
  async function recheckPartials() {
    let changed = 0;
    for (const record of records) {
      if (record.removed || record.source !== 'link' || record.kind !== 'article') continue;
      if (jobs.has(record.id) || starting.has(record.id) || browser.pending(record.id)) continue;
      const text = await readText(record.id);
      if (!text) continue;
      if (record.status === 'ready' && record.engine === 'archive') {
        const words = countWords(text);
        const why = archiveTeaserWhy({ markdown: text, length: text.length, words });
        if (!why) continue;
        record.status = 'failed';
        record.error = PAYWALLED;
        record.partial = true;
        delete record.accessibleForFree;
        record.updatedAt = now();
        changed += 1;
        log(`link id=${record.id} archive=teaser (${why}, saved text re-checked)`);
        continue;
      }
      if (!isPartial(record)) continue;
      if (!fullLengthText(text, countWords(text))) continue;
      record.status = 'ready';
      delete record.error;
      delete record.partial;
      delete record.chromeTeaser;
      delete record.chromeRetry;
      record.updatedAt = now();
      changed += 1;
      log(`link id=${record.id} paywall=declared-full (${countWords(text)} words, saved text re-checked)`);
    }
    if (changed) save();
    return changed;
  }

  function newRecord(fields) {
    let id;
    do id = randomBytes(8).toString('hex'); while (byId.has(id));
    const record = { id, title: 'Untitled', engine: null, opened: false, position: 0, length: 0, addedAt: now(), ...fields };
    records.push(record);
    byId.set(id, record);
    return record;
  }

  function visible(id) {
    const record = typeof id === 'string' && ID.test(id) ? byId.get(id) : null;
    if (!record || record.removed) throw new ReaderError('not found', 404);
    return record;
  }

  // Refetch and archive: a link document that is not converting now.
  function linkRecord(id) {
    const record = visible(id);
    if (record.source !== 'link' || typeof record.url !== 'string') throw bad('links only');
    if (jobs.has(record.id) || starting.has(record.id) || record.status === 'converting') throw new ReaderError('converting', 409);
    return record;
  }

  // ---- Conversions ---------------------------------------------------------------------------------

  function schedule(record, lane, job) {
    const run = lane(async () => {
      try { await job(); } catch (error) { log(`job error id=${record.id} (${reasonOf(error)})`); }
    }).finally(() => { if (jobs.get(record.id) === run) jobs.delete(record.id); });
    jobs.set(record.id, run);
    return run;
  }

  // Where a link's fetch ended after redirects (2026-12-04), kept when it differs from the link: a shortened
  // link (a share sheet's t.co, bit.ly or reddit /s/ address) then still matches the page the bookmark or the
  // extension sends later from the article's own address (matchPage).
  function landedAt(record, landed) {
    if (record.source !== 'link' || typeof landed !== 'string') return;
    let href;
    try { href = stripHash(landed); } catch { return; }
    if (href !== record.url && /^https:/i.test(href) && href.length <= 4096) record.landed = href;
    else delete record.landed;
  }

  // Runs one conversion and records its result. On failure an earlier text stays (status 'ready'
  // with the reason in `error`); a first conversion becomes 'failed'.
  async function convert(record, before, work, label) {
    const started = now();
    let deferred = false;
    try {
      const result = await work();
      // { deferred: true }: the work handed the record on to another conversion (a link that was a PDF).
      deferred = !!result?.deferred;
      if (record.removed === 'user' || deferred) return;
      const markdown = normalizeText(result.markdown);
      // A paywall preview is the start of the same article (2026-12-05): the reader's place stays on the same
      // character, not moved in proportion to the new length (a place 400 characters into a 900-character preview
      // would otherwise land 2,700 characters into a 6,000-character article, past text never read). The `partial` flag
      // stays on while a preview is fetched again (status 'converting'); isPartial covers one kept before the flag.
      const fromStart = (record.partial === true && record.length > 0) || isPartial(record);
      await writeText(record.id, markdown, result.structure);
      if (record.removed === 'user') { await dropFiles(record); return; }
      const previous = record.length;
      if (Array.isArray(record.bookmarks)) record.bookmarks = moveBookmarks(record.bookmarks, markdown, record.bookmarkLength ?? previous);
      delete record.bookmarkLength;
      record.length = markdown.length;
      record.position = fromStart ? Math.min(record.position, record.length)
        : previous > 0 ? Math.min(record.length, Math.round(record.position * record.length / previous)) : 0;
      record.engine = result.engine;
      if (Array.isArray(result.redditMedia)) record.redditMedia = result.redditMedia;
      if (Number.isSafeInteger(result.redditThreadAt)) {
        record.redditThreadAt = result.redditThreadAt;
        record.redditThreadFull = true;
      }
      if (result.title) record.title = result.title.slice(0, 200);
      // A link fetched again can come back as another kind (a page that is now a text file); a link
      // that was a PDF and is now a page drops its stored PDF.
      if (result.kind && KINDS.has(result.kind)) record.kind = result.kind;
      if (record.stored && record.kind !== 'pdf') {
        await dropPdf(record);
        delete record.stored;
        delete record.pdfId;
      }
      record.status = 'ready';
      delete record.error;
      delete record.partial;
      delete record.chromeRetry;
      // News meter (2026-12-07): schema.org free and a site meter banner from the captured HTML.
      if (result.accessibleForFree === true) record.accessibleForFree = true;
      else delete record.accessibleForFree;
      if (result.meter && typeof result.meter === 'object') record.meter = result.meter;
      else delete record.meter;
      landedAt(record, result.landed);
      // result.note: the Chrome job's profile tag and paywall wait (browserNote), for a page from the extension.
      log(`${label} id=${record.id} kind=${record.kind} engine=${record.engine} ready ${now() - started}ms${typeof result.note === 'string' && result.note ? ` ${result.note}` : ''}`);
    } catch (error) {
      if (record.removed === 'user') return;
      record.error = reasonOf(error);
      if (error?.partial && before !== 'ready') {
        // A paywall teaser: kept so the reader can still open what the page showed, marked `partial` (2026-12-04)
        // with the engine that read it (the site's page, or a short archive copy).
        const markdown = normalizeText(error.partial.markdown);
        await writeText(record.id, markdown).catch(() => {});
        record.length = markdown.length;
        record.position = Math.min(record.position, record.length);
        if (error.partial.title) record.title = error.partial.title.slice(0, 200);
        if (ENGINE_NAMES.has(error.partial.engine)) record.engine = error.partial.engine;
        record.partial = true;
        landedAt(record, error.partial.landed);
      }
      record.status = before === 'ready' ? 'ready' : 'failed';
      // A failed document whose text file is gone (a deleted file that came back unreadable) shows
      // an empty text, not a stale length.
      if (record.status === 'failed' && !error?.partial && !await readFile(join(docsDir, `${record.id}.md`)).then(() => true, () => false)) {
        record.length = 0;
        record.position = 0;
        delete record.partial;
      }
      log(`${label} id=${record.id} kind=${record.kind} failed (${record.error}) ${now() - started}ms`);
    } finally {
      if (!deferred) {
        delete record.prior;
        delete record.processing;
      }
      record.updatedAt = now();
      save();
    }
  }

  // The default for a PDF: Marker when it is set up and runs, else the PDF's own text layer.
  async function defaultPdf(bytes, record) {
    if (await engines.ready('marker')) {
      try { return await transcribedPdf(bytes, 'marker', record); }
      catch (error) { log(`marker failed (${reasonOf(error)}), using the text layer`); }
    }
    const result = await textLayerPdf(bytes, record);
    return { ...result, engine: 'text', pdfTitle: result.title };
  }

  async function transcribedPdf(bytes, engine, record) {
    const model = CLOUD.has(engine) ? engines.modelFor?.(engine) ?? null : undefined;
    const processing = record.processing = { engine, model, modelLabel: processingModelLabel(model) };
    const output = await engines[engine](bytes, { model, onGpu: () => { processing.gpu = true; } });
    const { markdown, pages } = markerPages(output);
    const result = pages.length ? reportPdfContents(await runInWorker('pdfStructure', {
      bytes, starts: pages, markdown, engine,
    }).catch(() => null)) : null;
    const structure = result?.structure ?? pdfHeadingStructure(markdown, engine);
    return { markdown, engine, structure };
  }

  const convertEpub = bytes => runInWorker('epub', { bytes }, { memoryMb: 512 });

  async function textLayerPdf(bytes, record) {
    record.processing = { engine: 'text' };
    return reportPdfContents(await runInWorker('pdfText', { bytes }, { timeoutMs: 5 * 60_000 }));
  }

  async function pdfBytes(record, { unchanged = false } = {}) {
    if (record.source === 'library') return library.readBytes(record, { unchanged });
    if (record.source === 'folder') {
      if (!record.folderPath) throw new ReaderError('folder not available', 409);
      const read = await readFolderFile(record.folderPath, folderFile(record), readFileFn);
      if (unchanged) {
        if (record.fileSize !== read.size || record.fileMtimeMs !== read.mtimeMs) throw new ReaderError('file changed', 409);
        return read.bytes;
      }
      // The version converted: the scan converts the file again only when it differs from this.
      record.fileSize = read.size;
      record.fileMtimeMs = read.mtimeMs;
      return read.bytes;
    }
    return readFile(pdfPath(record));
  }

  async function pdfLane() {
    return await engines.ready('marker') ? heavy : light;
  }

  // ---- Send to a chat (2026-12-02; POST /api/chat/share in bridge/server.mjs) ----------------------
  // What goes with a document's chat message (Eugene, 2026-12-02: 'share the article to the messaging
  // module so you can share directly to friends'). A web article goes as its link: record.url, the
  // original article (a page sent from an archive snapshot keeps the snapshot as archiveUrl and the
  // original as url; only an original that is not https leaves the snapshot as url). Anything else goes
  // as its original file: the PDF (the folder file or the stored copy), else the document's Markdown as
  // <title>.md. Nothing is read until the send runs (file.read), and the record is never changed.
  // A web article's TEXT (2026-12-02, task share-article-text; Eugene on 1.0.154: 'it only send the
  // article link. Where is the text?' - a paywalled page read from an archive copy, so the link alone
  // is useless to the receiver): body is its text as a chat shows it (app/src/chat-article.mjs
  // articleChatText), and textFile the same text as a .txt for a chat whose cap the message passes (the
  // app then sends the title, the link and a line saying the text is attached). A link with no text yet
  // (still being fetched, or failed) goes as its link alone, as before.
  async function shareSource(id) {
    await load();
    const record = visible(id);
    const title = single(record.title) || 'Untitled';
    if (record.source === 'link' && typeof record.url === 'string') {
      const url = record.url;
      const markdown = record.status === 'converting' ? '' : await readText(record.id);
      const body = articleChatText(markdown, { title });
      if (!body) return { title, url, body: '' };
      const bytes = Buffer.from(articleTextFile({ title, url, markdown }), 'utf8');
      return { title, url, body, textFile: { name: exportFileName(title, 'txt'), mimeType: 'text/plain', size: bytes.length, read: async () => bytes } };
    }
    if (record.kind === 'pdf') {
      const path = record.source === 'folder' ? folderFile(record) : record.source === 'library' ? library.filePath(record) : pdfPath(record);
      const size = path ? await stat(path).then(info => info.isFile() ? info.size : 0, () => 0) : 0;
      if (size > 0) return { title, file: { name: exportFileName(title, 'pdf'), mimeType: 'application/pdf', size, read: () => sharePdf(record) } };
    }
    if (record.status === 'converting') throw new ReaderError('converting', 409);
    const text = await readText(record.id);
    if (!text.trim()) throw new ReaderError('nothing to share', 409);
    const bytes = Buffer.from(text, 'utf8');
    return { title, file: { name: exportFileName(title, 'md'), mimeType: 'text/markdown', size: bytes.length, read: async () => bytes } };
  }
  // A PDF's bytes for a chat: a folder file through the intake's checks (inside the folder, not through
  // a link, unchanged while read) but without recording its size and time (the scan compares those to
  // see a changed file), else the stored copy. 'file not available' when it is gone.
  async function sharePdf(record) {
    let bytes;
    try {
      if (record.source === 'folder') {
        if (!record.folderPath) throw Object.assign(new Error('folder not available'), { code: 'EOUTSIDE' });
        bytes = (await readFolderFile(record.folderPath, folderFile(record), readFileFn)).bytes;
      } else if (record.source === 'library') bytes = await library.readBytes(record);
      else bytes = await readFile(pdfPath(record));
    } catch (error) {
      log(`share: pdf not readable (${error?.code ?? 'error'})`);
      throw new ReaderError('file not available', 409);
    }
    if (!bytes?.length) throw new ReaderError('file not available', 409);
    if (bytes.length > MAX_FILE_BYTES) throw new ReaderError('file over 50 MB', 413);
    return bytes;
  }

  // ---- Links ---------------------------------------------------------------------------------------

  async function article(html, url) {
    return runInWorker('article', { html, url }, { timeoutMs: 60_000 }).catch(() => null);
  }

  // The timestamp of the Wayback Machine's snapshot closest to `near` (YYYYMMDDhhmmss; default: the
  // API's own choice), from its availability API; null when it has none that answered 200.
  // archive.today is not used: it answers automated requests with CAPTCHAs.
  async function closestSnapshot(url, near) {
    const answer = await fetchFn(WAYBACK + encodeURIComponent(url) + (near ? `&timestamp=${near}` : ''), {
      accept: type => /json|javascript|text\/plain/i.test(type), maxBytes: 256 * 1024, timeout: 15_000, deadline: 30_000,
      headers: { accept: 'application/json' },
    });
    const closest = JSON.parse(answer.bytes.toString('utf8'))?.archived_snapshots?.closest;
    if (!closest?.available || !/^\d{14}$/.test(String(closest.timestamp)) || (closest.status && String(closest.status) !== '200')) return null;
    return String(closest.timestamp);
  }

  // One snapshot, fetched raw ('id_': the page as captured, without the Wayback's own bar), read as
  // an article. The article may be short (a teaser or a block page): the caller decides.
  async function readSnapshot(url, timestamp) {
    const snapshot = await fetchFn(`https://web.archive.org/web/${timestamp}id_/${url}`, {
      accept: type => /html/i.test(type), maxBytes: MAX_HTML_BYTES, timeout: 20_000, deadline: 90_000,
      headers: { accept: 'text/html,application/xhtml+xml' },
    });
    return article(decodeHtml(snapshot.bytes, snapshot.contentType), url);
  }

  // The closest snapshot of a page as an article (possibly a teaser: fullCopy decides), or null.
  async function fromArchive(url) {
    const timestamp = await closestSnapshot(url);
    return timestamp ? readSnapshot(url, timestamp) : null;
  }

  // Is an archive copy the article (2026-12-04, wording 2026-12-07)? Not when archiveTeaserWhy finds it short, under
  // its declared word count, missing the paywalled part, or holding paywall wording ('Subscribe to unlock this
  // article' on an FT Wayback capture). A copy carries the site's own isAccessibleForFree, so a bare 'not free'
  // alone still says nothing about it. When the site gave a teaser, the copy must also hold at least ARCHIVE_GAIN
  // times the teaser's text ('a longer copy wins').
  const fullCopy = (copy, teaser) => !!copy?.markdown && !archiveTeaserWhy(copy) &&
    (!teaser || copy.length >= teaser.length * ARCHIVE_GAIN);

  // A link to a page, a PDF or a text file. A PDF is stored and converted like a folder PDF.
  async function fetchLink(record, browserTeaser = null) {
    let page = null, failure = null;
    try {
      page = await fetchFn(record.url, {
        accept: type => !type || LINK_TYPES.test(type), maxBytes: MAX_FILE_BYTES, timeout: 20_000, deadline: 120_000,
        headers: { accept: 'text/html,application/xhtml+xml,application/pdf;q=0.9,application/epub+zip;q=0.9,text/plain;q=0.8,*/*;q=0.5' },
      });
    } catch (error) {
      // Not public https: never handed to the archive either (that would publish a private address).
      if (error?.message === 'remote-refused') throw new ReaderError('address refused: public https sites only');
      failure = error;
    }
    let teaser = null;
    if (page) {
      const type = page.contentType.toLowerCase();
      if (isPdf(type, page.bytes)) return { pdf: page.bytes };
      if (type.startsWith('application/epub+zip') ||
          (new URL(page.url || record.url).pathname.toLowerCase().endsWith('.epub') && page.bytes.length >= 4 &&
           page.bytes[0] === 80 && page.bytes[1] === 75 && page.bytes[2] === 3 && page.bytes[3] === 4)) {
        return { ...await convertEpub(page.bytes), engine: 'plain', kind: 'epub', landed: page.url };
      }
      if (/^text\/(?:plain|markdown|x-markdown)/.test(type)) {
        const text = decodeText(page.bytes);
        if (!text.trim()) throw new ReaderError('empty text');
        return { markdown: text, engine: 'plain', title: titleFromText(text, urlTitle(record.url)), kind: /markdown/.test(type) ? 'markdown' : 'text' };
      }
      if (page.bytes.length > MAX_HTML_BYTES) failure = { status: 413 };
      else {
        const html = decodeHtml(page.bytes, page.contentType);
        const found = await article(html, page.url);
        // A teaser (2026-12-04): under 500 characters, or a page whose structured data says the article is not
        // free or longer than what came (teaserOf). Hosts and reasons only in the log.
        const why = teaserOf(found);
        const meter = parseMeter(html);
        if (found && !why) {
          if (declaredFull(found)) log(`link id=${record.id} paywall=declared-full (${found.words} words)`);
          return { markdown: found.markdown, engine: 'readability', title: found.title, kind: 'article', landed: page.url,
            accessibleForFree: found.access?.free === true, ...(meter && { meter }) };
        }
        if (found) {
          teaser = { ...found, engine: 'readability', landed: page.url, ...(meter && { meter }) };
          log(`link id=${record.id} teaser (${why}, ${found.length} chars)`);
        }
      }
    }
    const archived = await fromArchive(stripHash(record.url)).catch(() => null);
    if (archived?.markdown) {
      const archiveWhy = archiveTeaserWhy(archived);
      if (!archiveWhy && (!teaser || archived.length >= teaser.length * ARCHIVE_GAIN)) {
        log(`link id=${record.id} archive=full`);
        return { markdown: archived.markdown, engine: 'archive', title: archived.title, kind: 'article', landed: page?.url,
          accessibleForFree: archived.access?.free === true, ...(teaser?.meter && { meter: teaser.meter }) };
      }
      if (archiveWhy) log(`link id=${record.id} archive=teaser`);
    }
    // No full text: the longest start there is, kept as a partial document. The site's teaser, or an archive copy
    // of at least 500 characters that is itself a teaser (a capture of the paywalled page).
    const copy = archived?.markdown && archived.length >= TINY_ARTICLE ? { ...archived, engine: 'archive', landed: page?.url } : null;
    const partial = [teaser, copy, browserTeaser].filter(found => found?.markdown)
      .reduce((best, found) => (!best || found.length > best.length ? found : best), null);
    if (archived && !copy && !teaser) log(`link id=${record.id} archive copy too short`);
    const status = failure?.status;
    const reason = partial ? PAYWALLED
      : status === 404 || status === 410 ? 'page not found, no archive copy'
        : [401, 402, 403, 429, 451].includes(status) ? 'site refused the fetch, no archive copy'
          : 'fetch failed, no archive copy';
    throw Object.assign(new ReaderError(reason), partial ? { partial } : {});
  }

  // Wayback Save Page Now for a link the site refuses (Eugene, 2026-11-30: NYT gift links failed with
  // 'site refused the fetch, no archive copy'). Only on the user's request (POST /api/reader/archive,
  // behind a confirmation in the app): the capture publishes the link, gift codes and tokens included.
  // 1. The address must be public (assertPublicUrl): a private name or address is never published.
  // 2. GET web.archive.org/save/<url> under fetchPublic's rules. An HTTP error answer (520, 429, ...)
  //    ends it at once; a redirect to a capture gives the capture's timestamp; a 'saving' page or no
  //    answer in time (a capture can take minutes) goes on to step 3.
  // 3. The availability API, after each wait in archivePolls (about three minutes in all), for the
  //    snapshot closest to the save; each new snapshot is read like the fallback of an ordinary fetch.
  async function saveToWayback(record) {
    const url = stripHash(record.url);
    try { await checkPublic(url); } catch { throw new ReaderError('address refused: public https sites only'); }
    const asked = now();
    let captured = null;
    try {
      const answer = await fetchFn(WAYBACK_SAVE + url, {
        accept: () => true, maxBytes: 2 * 1024 * 1024, timeout: 60_000, deadline: 150_000, redirects: 5,
        follow: next => !CAPTURE.test(next), headers: { accept: 'text/html,application/xhtml+xml' },
      });
      captured = CAPTURE.exec(answer.location ?? answer.url ?? '')?.[1] ?? null;
      log(`archive id=${record.id} save answered ${answer.status}${captured ? ' with a capture' : ''}`);
    } catch (error) {
      const status = error?.status;
      if (Number.isInteger(status) && status >= 400) {
        log(`archive id=${record.id} save refused HTTP ${status}`);
        throw new ReaderError(`Wayback could not save it (HTTP ${status})`);
      }
      log(`archive id=${record.id} save gave no answer in time; looking for the capture`);
    }
    const tried = new Set();
    let short = false;
    const read = async timestamp => {
      if (!timestamp || tried.has(timestamp)) return null;
      tried.add(timestamp);
      const found = await readSnapshot(url, timestamp).catch(() => null);
      // A capture of the paywalled page (2026-12-04: fullCopy) counts as a page with no article text; the
      // document keeps the start it already has.
      if (fullCopy(found, null)) return found;
      if (found) short = true;
      return null;
    };
    let found = await read(captured);
    for (const wait of archivePolls) {
      if (found || record.removed === 'user' || closed) break;
      await sleep(wait);
      if (record.removed === 'user' || closed) break;
      found = await read(await closestSnapshot(url, waybackStamp(asked)).catch(() => null));
    }
    if (found) return { markdown: found.markdown, engine: 'archive', title: found.title, kind: 'article' };
    // A capture of a block or sign-in page has no article; with none at all, a later 'Fetch again'
    // still finds the capture if the Wayback Machine finishes it.
    throw new ReaderError(short ? 'Wayback saved a page with no article text' : 'no Wayback copy yet, try Fetch again later');
  }

  // A link job: the site (fetchLink) or the Wayback save, on its lane. A link that answers with a PDF
  // is stored and converted like a folder PDF. before: the status a failure goes back to ('ready'
  // keeps the old text, 'failed' keeps a failed document failed, 'converting' = a new document).
  // away (2026-12-05), for a fetch (not the Wayback save): () => whether it ran while no Chrome profile took the link
  // (awayNow, or a Chrome job nobody claimed); the outcome then sets or clears the mark (markForChrome).
  function scheduleLink(record, { before = 'converting', label = 'link', lane = light, work = () => fetchLink(record), away } = {}) {
    record.status = 'converting';
    if (before !== 'converting') record.prior = before;
    const visit = chromeVisit;
    return schedule(record, lane, async () => {
      let pdf = null;
      await convert(record, before, async () => {
        const result = await work();
        if (!result.pdf) return result;
        pdf = result.pdf;
        return { deferred: true };
      }, label);
      if (!pdf && away && !record.removed) markForChrome(record, away(), visit);
      if (!pdf || record.removed === 'user') return;
      // A link to a PDF: the file is kept for a later conversion, then converted like a folder PDF.
      record.kind = 'pdf';
      // Versions may share this record's stored PDF: a new one goes under a name of its own.
      if (record.stored && records.some(other => other !== record && other.stored && pdfIdOf(other) === pdfIdOf(record))) record.pdfId = freePdfId();
      await mkdir(filesDir, { recursive: true });
      await writeFile(pdfPath(record), pdf);
      record.stored = true;
      // Registers the PDF's own job (possibly on this same lane) and returns without waiting for it;
      // or leaves it waiting for the user's choice (the 'PDF conversion' setting).
      await intakePdf(record, pdf, before);
    });
  }

  // A link through the PC's Chrome when a profile is eligible, else the bridge's own fetch (both then as scheduleLink).
  // before and label as for scheduleLink: a new link, a link shared again, or Fetch again (2026-12-05), whose failure
  // keeps the old text as scheduleLink says. tag: the retry=<tag> of the Chrome job's log lines.
  function scheduleIncomingLink(record, { before = 'converting', label = 'link', tag } = {}) {
    if (!allowedBrowserUrl(record.url, prefs.browserSites) || !browser.eligible(record.url)) return scheduleLink(record, { before, label, away: awayNow() });
    const result = browser.enqueue(record, { tag });
    let unclaimed = false;
    // Only the eventual bridge fetch takes the light lane. A tab waiting on Chrome mustn't hold up other links.
    return scheduleLink(record, { before, label, lane: job => job(), away: () => unclaimed, work: async () => {
      const { page, claimed } = await result;
      // chromeTeaser (2026-12-07): the PC's Chrome itself got only a teaser (a page for subscribers, for this login).
      record.chromeTeaser = !!(claimed && page?.teaser);
      if (page && !page.teaser) return page;
      // No profile took it: Chrome closed after its last check-in (within the 180 s freshness), so the bridge's
      // fetch below counts as made while Chrome was away.
      unclaimed = !claimed;
      return light(() => closed ? { deferred: true } : fetchLink(record, page));
    } });
  }

  // ---- Previews completed when Chrome returns (2026-12-05) -----------------------------------------------------------

  // Why browser.eligible(url) is false, for the log.
  function browserWhy(url, sites = prefs.browserSites) {
    if (!allowedBrowserUrl(url, sites)) return 'site not on the Chrome list';
    if (!browser.fresh()) return 'Chrome not connected';
    return 'Chrome queue full';
  }

  // For a bridge fetch scheduled now: was Chrome away (no profile check-in within the freshness)? Fixed at scheduling.
  function awayNow() {
    const away = !browser.fresh();
    return () => away;
  }

  // After a bridge fetch of a link: marks it for Chrome's return when the fetch ran while Chrome was away, the site is
  // listed and the outcome is one Chrome can do better (chromeCanFix); otherwise clears an older mark (the saved copy
  // is now one made with Chrome there, or a full one). visit: Chrome's return count when the fetch was scheduled. A
  // return during the fetch has run its pass already, so a link marked after it gets a pass of its own ('late').
  function markForChrome(record, away, visit) {
    if (away && record.source === 'link' && chromeCanFix(record) && allowedBrowserUrl(record.url, prefs.browserSites)) {
      record.chromeRetry = now();
      log(`chrome retry id=${record.id} marked (${record.error})`);
      if (visit !== chromeVisit) chromeReturned('late', false);
    } else delete record.chromeRetry;
    save();
  }

  // The phone's 'fetched again when the PC's Chrome is open' note: a mark still inside its window, on a listed site.
  const chromeLater = record => Number.isSafeInteger(record.chromeRetry) && now() - record.chromeRetry < CHROME_RETRY_WINDOW_MS &&
    record.source === 'link' && chromeCanFix(record) && allowedBrowserUrl(record.url, prefs.browserSites);

  // A profile checked in after an absence (reader-browser.mjs checkIn: how = 'poll' or 'wake'), or a link was marked
  // after this return's pass began (how = 'late', newVisit false). One pass at a time; a call during a pass runs one
  // more pass after it, which skips the records the first one already asked for in this return.
  function chromeReturned(how, newVisit = true) {
    if (closed) return;
    if (newVisit) chromeVisit++;
    if (chromePass) { chromePassAgain = how; return; }
    chromePass = chromeRetryPass(how)
      .catch(error => log(`chrome retry pass error (${reasonOf(error)})`))
      .finally(() => {
        chromePass = null;
        const again = chromePassAgain;
        chromePassAgain = null;
        if (again) chromeReturned(again, false);
      });
  }

  // One pass: the marked links that still hold a preview or a fixable failure, newest mark first (the share the user is
  // most likely to open next) after any not yet tried in an earlier return, at most CHROME_RETRY_BATCH, each asked of
  // Chrome once, one after another. A mark older than CHROME_RETRY_WINDOW_MS is dropped. The pass stops when Chrome is
  // away again or its queue is full; the rest wait for the next return.
  async function chromeRetryPass(how) {
    await load();
    const visit = chromeVisit;
    const due = [];
    let expired = 0;
    for (const record of records) {
      if (record.chromeRetry === undefined) continue;
      if (record.removed || record.source !== 'link' || (!chromeCanFix(record) && record.status !== 'converting')) {
        // Ready, removed, or failed in a way Chrome cannot help: the mark has nothing left to do.
        delete record.chromeRetry;
        triedOnVisit.delete(record.id);
        save();
      } else if (now() - record.chromeRetry >= CHROME_RETRY_WINDOW_MS) {
        delete record.chromeRetry;
        triedOnVisit.delete(record.id);
        expired++;
        save();
      } else if (triedOnVisit.get(record.id) !== visit && allowedBrowserUrl(record.url, prefs.browserSites)) due.push(record);
    }
    const order = record => (triedOnVisit.has(record.id) ? 1 : 0);
    due.sort((a, b) => order(a) - order(b) || b.chromeRetry - a.chromeRetry);
    const batch = due.slice(0, CHROME_RETRY_BATCH);
    if (batch.length || expired) {
      log(`chrome returned (${how}): ${batch.length} retries queued, ${due.length - batch.length} left, ${expired} expired`);
    }
    for (const record of batch) {
      if (closed) break;
      // Busy now (shared again, Fetch again, a page sent by hand): that fetch decides the mark.
      if (record.removed || jobs.has(record.id) || starting.has(record.id) || record.status === 'converting' || !chromeCanFix(record)) continue;
      if (!browser.eligible(record.url)) {
        if (!allowedBrowserUrl(record.url, prefs.browserSites)) continue;
        log(`chrome retry pass stopped (Chrome away or busy), ${batch.length - batch.indexOf(record)} not asked`);
        break;
      }
      triedOnVisit.set(record.id, visit);
      // The PC's Chrome is sent only to a public address, as for any link it fetches (linkIn's browserAllowed).
      try { await checkPublic(record.url); } catch {
        log(`chrome retry id=${record.id} skipped (address check failed)`);
        continue;
      }
      await retryThroughChrome(record);
    }
  }

  // One automatic retry: a Chrome job only, no bridge fetch (the bridge's own fetch already gave this preview; an archive
  // copy that has appeared since is what Fetch again finds). The document stays as it is, readable, until a full page
  // comes: then it is replaced like any Chrome page, keeping the reader's place (convert's fromStart) and opened state.
  // A teaser from Chrome itself leaves it as it was and drops the mark (Chrome sees the preview too: no loop); no
  // claim, or a failed attempt, leaves it as it was and keeps the mark for the next return within the window.
  function retryThroughChrome(record) {
    const result = browser.enqueue(record, { tag: 'returned' });
    return schedule(record, job => job(), async () => {
      const { page, claimed } = await result;
      if (record.removed) return;
      if (page && !page.teaser) {
        await convert(record, record.status, async () => page, 'link');
        if (record.status !== 'ready') log(`chrome retry id=${record.id} not saved (${record.error}) retry=returned`);
        return;
      }
      if (page) { record.chromeTeaser = true; delete record.chromeRetry; }
      log(`chrome retry id=${record.id} unchanged (${page ? 'teaser' : claimed ? 'no page' : 'not claimed'}) retry=returned`);
      save();
    });
  }

  // engine null = the default order; bytes given = already read; before as for scheduleLink. Resolves
  // once the job is queued (not when it ends), so a job may call it for a follow-up job on its lane.
  // record.running (2026-11-30): the engine of the queued or running job (the list's convertingWith;
  // load() uses it so that an interrupted Claude or Codex run is not sent again by itself).
  async function schedulePdf(record, engine, bytes = null, before = record.status) {
    record.status = 'converting';
    save();
    const lane = engine === null ? await pdfLane() : engine === 'text' ? light : heavy;
    record.running = engine ?? (lane === heavy ? 'marker' : 'text');
    schedule(record, lane, async () => {
      try {
        await convert(record, before, async () => {
          const data = bytes ?? await pdfBytes(record);
          if (engine === null) {
            const result = await defaultPdf(data, record);
            const title = record.source === 'link' ? result.pdfTitle || urlTitle(record.url) : null;
            return { ...result, title };
          }
          if (engine === 'text') return { ...await textLayerPdf(data, record), engine };
          return transcribedPdf(data, engine, record);
        }, engine ? `convert-${engine}` : 'pdf');
      } finally {
        delete record.running;
      }
    });
  }

  // The engine for an AUTOMATIC conversion of a PDF (the 'PDF conversion' setting, 2026-11-30):
  // null = the local default order, 'text', 'claude', 'codex', or 'wait' (none until the user picks).
  // - A document that already has text (before 'ready': a changed folder file, a link fetched again)
  //   is converted again on this PC: the text layer with 'text', else the default order. A cloud
  //   engine never runs by itself on a document that was already converted, and 'ask' asks for new
  //   PDFs only.
  // - A new PDF (or one with no text yet: failed or waiting) follows the setting; 'claude' and 'codex'
  //   only for documents added since the setting was chosen (an older one gets the local default),
  //   and only while that CLI is on the PC (else it waits, with the reason in `error`).
  async function autoEngine(record, before, converted = false) {
    const choice = prefs.pdfEngine;
    if (before === 'ready' || converted) return choice === 'text' ? 'text' : null;
    if (choice === 'text') return 'text';
    if (choice === 'ask') return 'wait';
    if (!CLOUD.has(choice) || record.addedAt < prefs.pdfEngineSince) return null;
    return await engines.ready(choice) ? choice : 'wait';
  }

  // A new or changed PDF, converted as the setting says, or left waiting for the user's choice.
  // version: a folder file's { size, mtimeMs } from the scan, recorded on a waiting document so the
  // scan leaves it alone until the file changes.
  // converted: the PDF is a new version of a document that already has text (its folder file changed):
  // converted on this PC, like any automatic re-conversion of a converted document.
  async function intakePdf(record, bytes = null, before = record.status, version = null, converted = false) {
    const engine = await autoEngine(record, before, converted);
    if (engine !== 'wait') return schedulePdf(record, engine, bytes, before);
    record.status = 'waiting';
    delete record.prior;
    if (CLOUD.has(prefs.pdfEngine) && record.addedAt >= prefs.pdfEngineSince) record.error = UNAVAILABLE[prefs.pdfEngine];
    else delete record.error;
    if (version) { record.fileSize = version.size; record.fileMtimeMs = version.mtimeMs; }
    record.updatedAt = now();
    save();
    log(`pdf id=${record.id} waiting for a choice`);
  }

  // ---- Pages sent from a browser (2026-11-30, 'Send to HUD Desk') ---------------------------------

  // A link record for the page: the same address (also a removed or failed one, which comes back);
  // else a FAILED link with the same site and path (the address in the browser can differ from the
  // pasted one in its query, e.g. a gift link's code); else the same snapshot address.
  function matchPage(url, archiveUrl) {
    const links = records.filter(record => record.source === 'link' && typeof record.url === 'string');
    const path = value => { try { const u = new URL(value); return u.origin + u.pathname; } catch { return null; } };
    // landed (2026-12-04): where a shared short link's fetch ended (t.co, bit.ly), so the article's own page
    // fills the paywalled document the short link made.
    return links.find(record => record.url === url)
      ?? links.find(record => !record.removed && record.status === 'failed' && (path(record.url) === path(url) || (record.landed && path(record.landed) === path(url))))
      ?? (archiveUrl ? links.find(record => record.archiveUrl === archiveUrl) : undefined);
  }

  // A link in (2026-11-30 for POST /api/reader/add; shared on 2026-12-04 with POST /api/reader/link, the Android
  // share target and the desktop extension): https, no user name or password, up to 4096 characters. The same
  // link again answers with its document (existing: true); a removed or failed one comes back at the top and is
  // fetched again. `title` (the share sheet's words, optional) names a NEW document until its fetch names it,
  // and stays when the fetch fails (better than the host alone). `publicOnly`: the address must pass
  // checkPublic (assertPublicUrl: every address the name resolves to is public) before anything is added, so
  // the answer carries the refusal at once; the fetch checks it again at connect time (fetchPublic).
  // -> { ok, id, title, existing? }
  async function linkIn(value, { title = '', publicOnly = false, news = null, refetch = false, redditOwner } = {}) {
    await load();
    let url;
    try { url = new URL(String(value).trim()); } catch { throw bad('not a URL'); }
    if (url.protocol !== 'https:' || url.username || url.password || String(value).length > 4096) throw bad('https links only');
    if (publicOnly) {
      try { await checkPublic(url.href); } catch { throw bad('address refused: public https sites only'); }
    }
    const href = stripHash(url.href);
    let browserAllowed = publicOnly;
    if (!publicOnly && browser.eligible(href)) {
      try { await checkPublic(href); browserAllowed = true; } catch { /* use the usual bridge fetch */ }
    }
    const existing = newestOf(records.filter(record => record.source === 'link' && record.url === href && record.redditOwner === redditOwner));
    if (existing) {
      // A link the user shares (not News itself) that is a News article keeps it: it joins the Reader list (2026-12-07).
      if (existing.news && !news) {
        delete existing.news;
        existing.addedAt = now();
        save();
      }
      const busy = jobs.has(existing.id) || starting.has(existing.id) || existing.status === 'converting';
      if (refetch && !busy && !existing.removed) {
        scheduleRefetch(existing, browserAllowed);
      } else if (!jobs.has(existing.id) && !starting.has(existing.id) && (existing.removed || existing.status === 'failed')) {
        // Added again: back at the top, fetched again (through the PC's Chrome when a profile is eligible). A paywall
        // preview (2026-12-05) keeps its text until the new fetch gives something: a full article replaces it, a new
        // preview replaces it, a plain failure leaves it (before 'failed', as Fetch again). Anything else starts empty.
        const preview = !existing.removed && isPartial(existing);
        Object.assign(existing, { addedAt: now(), opened: false, position: 0 });
        if (!preview) {
          Object.assign(existing, { length: 0, engine: null, kind: 'article' });
          delete existing.error;
          delete existing.partial;
        }
        delete existing.removed;
        starting.add(existing.id);
        try {
          if (!preview) {
            await dropFiles(existing);
            delete existing.stored;
            delete existing.pdfId;
          }
          const before = preview ? 'failed' : 'converting';
          if (browserAllowed) scheduleIncomingLink(existing, { before, tag: 'shared-again' });
          else scheduleLink(existing, { before, away: awayNow() });
          save();
        } finally { starting.delete(existing.id); }
      }
      return { ok: true, id: existing.id, title: existing.title, existing: true };
    }
    const named = single(String(title ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ')).slice(0, 200);
    const record = newRecord({ source: 'link', kind: 'article', url: href, title: named || hostOf(href) || 'Link', status: 'converting',
      ...(news && { news }), ...(redditOwner && { redditOwner }) });
    if (browserAllowed) scheduleIncomingLink(record); else scheduleLink(record, { away: awayNow() });
    save();
    log(`add link id=${record.id}`);
    return { ok: true, id: record.id, title: record.title };
  }

  function scheduleRefetch(record, chrome) {
    log(`refetch id=${record.id}`);
    if (chrome) scheduleIncomingLink(record, { before: record.status, label: 'refetch', tag: 'refetch' });
    else scheduleLink(record, { before: record.status, label: 'refetch', away: awayNow() });
    save();
  }

  // What a link document came to, for its sender (2026-12-04): 'ready' (the article, or a PDF stored and waiting
  // for the user's choice of engine: nothing more for the sender to do), 'partial' (only the start: a paywall
  // teaser kept), 'failed' (no text), 'pending' (still fetching or converting). reason: the bridge's short reason.
  function linkState(record) {
    if (!record || record.removed) return { status: 'failed', reason: 'not found' };
    if (browser.pending(record.id)) return { status: 'pending', reason: BROWSER_PENDING };
    if (jobs.has(record.id) || starting.has(record.id) || record.status === 'converting') return { status: 'pending' };
    if (isPartial(record)) return { status: 'partial', reason: record.error || PAYWALLED };
    if (record.status === 'failed') return { status: 'failed', reason: record.error || 'conversion failed' };
    return { status: 'ready' };
  }

  // Waits until the document's jobs are done (a link to a PDF hands on to the PDF's own job) or `ms` passed.
  async function settle(id, ms) {
    let timer;
    const limit = new Promise(resolve => { timer = setTimeout(resolve, ms, 'late'); timer.unref?.(); });
    try {
      for (let job = jobs.get(id); job; job = jobs.get(id)) {
        if (await Promise.race([job.then(() => 'done', () => 'done'), limit]) === 'late') return;
      }
    } finally { clearTimeout(timer); }
  }

  // POST /api/reader/link (2026-12-04; bridge/server.mjs, behind the add-only key): { url, title?, wait? }.
  // -> { ok, id, title, existing?, status, reason? }: about this one document only (no text; the add-only key
  // cannot read the library). A browser job reports pending immediately. For other links, wait: true holds
  // the answer until the fetch ends or LINK_WAIT_MS passes, so the sender sees a failure or teaser while the
  // share is still on screen.
  // { check: true } without a url is the extension's key check: it adds nothing and answers { ok, check } (an
  // empty body still answers 400 'url', as older extension copies expect).
  async function addLink(input) {
    if (!input || typeof input !== 'object' || Array.isArray(input)) throw bad('bad request');
    if (input.check === true && input.url === undefined) return { ok: true, check: true };
    if (typeof input.url !== 'string') throw bad('url');
    if (input.title !== undefined && input.title !== null && typeof input.title !== 'string') throw bad('bad title');
    if (input.wait !== undefined && typeof input.wait !== 'boolean') throw bad('bad wait');
    const added = await linkIn(input.url, { title: input.title ?? '', publicOnly: true });
    if (input.wait === true && !browser.pending(added.id)) await settle(added.id, options.linkWaitMs ?? LINK_WAIT_MS);
    const record = byId.get(added.id);
    return { ...added, title: record?.title ?? added.title, ...linkState(record) };
  }

  // A page from the bookmark: { url, title?, html } -> { ok, id, title }. The HTML is the page as the
  // browser shows it (the bookmark drops scripts first); linkedom parses it and never runs a script.
  // Readability reads it in a worker, as a fetched link. A snapshot (archive.today, Wayback) becomes
  // a link to the ORIGINAL article (refetch then tries the site and the Wayback), the snapshot's
  // address kept as archiveUrl; an original that is not https keeps the snapshot as the link. The
  // text replaces a matching document's (a failed gift link gets its article), else a new document.
  async function readPage(input) {
    if (!input || typeof input !== 'object') throw bad('bad request');
    let page;
    try { page = new URL(String(input.url ?? '').trim()); } catch { throw bad('not a URL'); }
    if (page.protocol !== 'https:' || page.username || page.password || String(input.url).length > 8192) throw bad('https pages only');
    if (typeof input.html !== 'string' || !input.html.trim()) throw bad('empty page');
    if (Buffer.byteLength(input.html, 'utf8') > MAX_PAGE_HTML_BYTES) throw new ReaderError('page over 5 MB', 413);
    if (input.title !== undefined && input.title !== null && typeof input.title !== 'string') throw bad('bad title');
    const pageUrl = stripHash(page.href);
    const started = now();
    const found = await runInWorker('page', { html: input.html, url: pageUrl }, { timeoutMs: 60_000 }).catch(() => null);
    // A page sent on purpose may be short, but not a menu or a cookie notice alone.
    if (!found?.markdown || !(found.length >= MIN_PAGE_TEXT)) throw new ReaderError('no article text on the page', 422);
    return { pageUrl, found, started };
  }

  // What the log says about a Chrome job's attempt (2026-12-05, extension 1.0.6 / 1.0.8), no URL and no text:
  // 'profile=<6 hex>' (which Chrome profile claimed it, reader-browser.mjs claim); when the extension held the
  // copy for a declared paywall (browser-jobs.js paywallStep), 'paywall=<how the wait ended>' and 'wait=<ms>ms';
  // when it held for a loading placeholder (placeholderStep), 'placeholder=<filled|quiet|cap|budget>' and its wait.
  // A front-page links job (2026-12-07, extension 1.0.10 / 1.0.11): 'links=<n>' (same-site https anchors in the
  // copy), 'scrolled=yes|no' (whether scrolling grew that count), and 'articles=<m>' (unique hrefs in the HTML that
  // pass the feed's link rule — so a live check shows at once whether the lazy list landed). rule/site come from
  // the News enqueue (fetchPage); without them the generic rule is used. A field outside these forms (or an older
  // extension that sends none) adds nothing; the page is accepted either way.
  function articleLinkCount(html, { url, site, rule } = {}) {
    if (typeof html !== 'string' || !html || typeof url !== 'string' || !url) return 0;
    try {
      // Same count the News refresh will use for items= (link rule + title filters).
      return Math.min(parsePage(html, { url, site, rule: rule || 'generic' }).items.length, 100_000);
    } catch {
      return 0;
    }
  }

  function browserNote(job, input = {}) {
    const parts = [`profile=${/^[0-9a-f]{6}$/.test(job.profile ?? '') ? job.profile : '-'}`];
    if (BROWSER_PAYWALL.has(input.paywall)) {
      parts.push(`paywall=${input.paywall}`);
      const ms = input.paywallWaitMs;
      if (Number.isSafeInteger(ms) && ms >= 0 && ms <= 600_000) parts.push(`wait=${ms}ms`);
    }
    if (BROWSER_PLACEHOLDER.has(input.placeholder)) {
      parts.push(`placeholder=${input.placeholder}`);
      const ms = input.placeholderWaitMs;
      if (Number.isSafeInteger(ms) && ms >= 0 && ms <= 600_000) parts.push(`wait=${ms}ms`);
    }
    if (job.links && Number.isSafeInteger(input.linkCount) && input.linkCount >= 0 && input.linkCount <= 100_000) {
      parts.push(`links=${input.linkCount}`);
      parts.push(`scrolled=${input.linksGrew === true ? 'yes' : 'no'}`);
    }
    if (job.reddit === 'listing' && Number.isSafeInteger(input.redditScrolls) && input.redditScrolls >= 0 && input.redditScrolls <= 3) {
      parts.push(`scrolls=${input.redditScrolls}`);
    }
    if (job.links && typeof input.html === 'string' && input.html) {
      const pageUrl = typeof input.url === 'string' ? input.url : job.url;
      let articles = 0;
      if (job.reddit === 'listing') {
        let listing;
        try { listing = parseRedditListing(input.html); } catch { /* failed parse is counted as zero */ }
        articles = listing?.items.length ?? 0;
        parts.push(`listing=${listing?.verification ? 'verification' : listing?.denied ? 'denied'
          : listing?.canonicalPath ? 'canonical-redirect' : listing?.format ?? 'unreadable'}`);
      } else if (!job.reddit) articles = articleLinkCount(input.html, { url: pageUrl, site: job.site, rule: job.rule });
      if (Number.isSafeInteger(articles) && articles >= 0) parts.push(`articles=${articles}`);
    }
    // 2026-12-05: why the Reader asked Chrome again (browser.enqueue's tag): returned, refetch or shared-again.
    if (job.tag) parts.push(`retry=${job.tag}`);
    return parts.join(' ');
  }

  function claimedBrowserJob(input) {
    const job = browser.claimed(input?.jobId, input?.claim);
    if (!job) throw new ReaderError('browser job unavailable', 409);
    return job;
  }

  const browserDiagnostics = [];
  function browserVerdict(job, outcome, code, input = {}, failure) {
    const at = now();
    const verdict = {
      outcome, code,
      queueMs: Math.max(0, job.claimedAt - job.queuedAt),
      ...(job.pageAt !== undefined && { receiveMs: Math.max(0, job.pageAt - job.claimedAt),
        parseMs: Math.max(0, at - job.pageAt) }),
    };
    browserDiagnostics.unshift({ at, profile: job.profile, ...verdict, wake: job.wake ?? 'unknown',
      ...(failure && { failure }), detail: browserNote(job, input) });
    if (browserDiagnostics.length > 200) browserDiagnostics.pop();
    return verdict;
  }

  async function browserRequest(input) {
    await load();
    switch (input?.action) {
      case 'sites': return { ok: true, sites: jobSites() };
      // Pre-1.0.3 copies claim before checking grants. Leave their toolbar and options working.
      case 'poll': return { ok: true, sites: jobSites(), pending: [] };
      case 'poll-profile': {
        if (!isBrowserProfileId(input.profileId)) throw bad('bad browser profile');
        return { ok: true, sites: jobSites(), pending: browser.poll(input.profileId), acceptsGrants: true };
      }
      case 'grants': {
        const granted = browserSites(input.sites);
        if (!isBrowserProfileId(input.profileId) || !granted) throw bad('invalid browser domains');
        browser.reportGrants(input.profileId, granted.filter(site => jobSites().includes(site)));
        return { ok: true };
      }
      case 'claim': {
        const job = typeof input.jobId === 'string' && isBrowserProfileId(input.profileId)
          ? browser.claim(input.jobId, input.profileId, input.wake) : null;
        if (!job) throw new ReaderError('browser job unavailable', 409);
        return { ok: true, job, sites: jobSites() };
      }
      case 'fail': {
        const job = claimedBrowserJob(input);
        const legacy = input.status === undefined && ['no access', 'refused', 'timeout', 'capture failed', 'login or challenge'].includes(input.reason);
        const failure = legacy ? input.reason : browserFailure(input.reason, input.status);
        if (!failure) throw bad('bad browser failure');
        job.failure = failure;
        const retry = !!job.teaser || (job.reddit ? ['no access', 'no-host-access'] : ['no access', 'login or challenge', 'no-host-access', 'login-or-challenge']).includes(input.reason);
        const verdict = browserVerdict(job, 'failed', retry ? 'try-another-profile' : 'capture-rejected', {}, failure);
        if (retry) browser.retry(job);
        else browser.finish(job);
        log(`browser job id=${job.recordId} (${failure}) ${browserNote(job)}`);
        return { ok: true, ...(input.diagnostics === true && { verdict }) };
      }
      default: throw bad('bad browser action');
    }
  }

  async function addBrowserPage(input) {
    const job = claimedBrowserJob(input);
    job.pageAt ??= now();
    try {
      if (job.reddit === 'media') {
        if (redditMediaUrl(input.url) !== job.url || !redditAssetType(input.type) ||
            typeof input.data !== 'string' || input.data.length > MAX_PAGE_HTML_BYTES || !/^[A-Za-z0-9+/]+={0,2}$/.test(input.data)) {
          throw bad('bad Reddit picture');
        }
        browser.finish(job, { bytes: Buffer.from(input.data, 'base64') });
        const verdict = browserVerdict(job, 'full', 'feed-captured', input);
        return { ok: true, ...(input.diagnostics === true && { verdict }) };
      }
      const sites = job.reddit ? ['reddit.com'] : prefs.browserSites;
      if (!allowedBrowserUrl(input.url, sites)) throw bad('browser page not allowed');
      // A News front-page job (2026-12-07): take the HTML for links, make no Reader document. Home pages often have
      // no article text, so Readability is not run. Extension 1.0.10 scrolls lazy lists and copies without waiting
      // for readyState 'complete'; older extensions still wait for complete with body text.
      if (job.links) {
        let page;
        try { page = new URL(String(input.url ?? '').trim()); } catch { throw bad('not a URL'); }
        if (page.protocol !== 'https:' || page.username || page.password || String(input.url).length > 8192) throw bad('https pages only');
        if (typeof input.html !== 'string' || !input.html.trim()) throw bad('empty page');
        if (Buffer.byteLength(input.html, 'utf8') > MAX_PAGE_HTML_BYTES) throw new ReaderError('page over 5 MB', 413);
        const pageUrl = stripHash(page.href);
        claimedBrowserJob(input);
        if (!allowedBrowserUrl(pageUrl, sites)) throw bad('browser page not allowed');
        if (job.reddit === 'thread' && redditPostUrl(pageUrl) !== redditPostUrl(job.url)) throw bad('wrong Reddit post');
        browser.finish(job, { html: input.html, url: pageUrl, links: true });
        log(`browser job id=${job.recordId} links ${browserNote(job, input)}`);
        const verdict = browserVerdict(job, 'full', 'feed-captured', input);
        return { ok: true, ...(input.diagnostics === true && { verdict }) };
      }
      const { pageUrl, found } = await readPage(input);
      claimedBrowserJob(input); // Parsing ran in a worker. Expiry or a settings edit may have won the race.
      if (!allowedBrowserUrl(pageUrl, prefs.browserSites)) throw bad('browser page not allowed');
      // note: appended to the 'engine=browser ready' line by convert().
      const note = `${browserNote(job, input)}${found.modal ? ` modal=${found.modal}` : ''}`;
      const meter = parseMeter(input.html);
      const page = { markdown: found.markdown, engine: 'browser', title: found.title, kind: 'article', landed: pageUrl, note,
        accessibleForFree: found.access?.free === true, ...(meter && { meter }) };
      const teaser = teaserOf(found);
      if (!teaser && declaredFull(found)) log(`browser job id=${job.recordId} paywall=declared-full (${found.words} words)`);
      if (teaser) {
        const code = { short: 'extraction-short', 'word count': 'declared-word-count',
          'part missing': 'paywall-part-missing', 'not free': 'paywall-declared' }[teaser];
        const verdict = browserVerdict(job, ['part missing', 'not free'].includes(teaser) || found.access?.notFree
          ? 'paywall' : 'partial', code, input);
        browser.retry(job, { ...page, teaser, length: found.length });
        log(`browser job id=${job.recordId} teaser (${teaser}, ${found.length} chars) ${note}`);
        return { ok: true, teaser: true, ...(input.diagnostics === true && { verdict }) };
      }
      browser.finish(job, page);
      const verdict = browserVerdict(job, 'full', 'article-extracted', input);
      return { ok: true, ...(input.diagnostics === true && { verdict }) };
    } catch (error) {
      // A duplicate report can finish parsing after another profile has taken the released job.
      if (browser.claimed(input.jobId, input.claim)) {
        if (job.teaser) browser.retry(job);
        else browser.finish(job);
        // A refused page can consume the claim before Chrome has a chance to report the HTTP failure.
        const status = error instanceof ReaderError ? error.status ?? 500 : 500;
        const failure = status === 413 ? 'page-too-large' : browserFailure('post-failed', status);
        browserVerdict(job, 'failed', status === 413 ? 'page-too-large' : 'capture-rejected', input, failure);
        log(`browser job id=${job.recordId} (${failure ?? 'post-failed'}) ${browserNote(job)}`);
      }
      throw error;
    }
  }

  async function addPage(input) {
    await load();
    if (Object.hasOwn(input ?? {}, 'jobId')) return addBrowserPage(input);
    const { pageUrl, found, started } = await readPage(input);
    const original = found.original && /^https:/i.test(found.original) ? stripHash(found.original) : null;
    const url = original ?? pageUrl;
    const archiveUrl = found.archive ? pageUrl : null;
    const title = single(found.title || input.title || '') || hostOf(url) || 'Link';
    let record = matchPage(url, archiveUrl);
    if (record && (jobs.has(record.id) || starting.has(record.id) || record.status === 'converting')) throw new ReaderError('converting', 409);
    let before = 'converting';
    if (record) {
      before = record.removed || record.status === 'failed' ? 'converting' : record.status;
      if (record.removed) {
        // Removed earlier and sent again: back as a new document.
        Object.assign(record, { opened: false, position: 0, length: 0 });
        delete record.removed;
      }
      record.addedAt = now();
    } else {
      record = newRecord({ source: 'link', kind: 'article', url, title, status: 'converting' });
    }
    if (archiveUrl) record.archiveUrl = archiveUrl;
    record.status = 'converting';
    const run = convert(record, before, async () => ({ markdown: found.markdown, engine: 'browser', title, kind: 'article' }), 'page');
    jobs.set(record.id, run);
    try { await run; } finally { if (jobs.get(record.id) === run) jobs.delete(record.id); }
    if (record.status !== 'ready' || record.engine !== 'browser') throw new ReaderError(record.error || 'not saved', 500);
    // Hosts only: a gift code or a token lives in the query, which is never logged.
    log(`page id=${record.id} host=${hostOf(pageUrl) || '-'}${original ? ` original=${hostOf(original) || '-'}` : ''} ${record.length} chars${found.modal ? ` modal=${found.modal}` : ''} ${now() - started}ms`);
    return { ok: true, id: record.id, title: record.title };
  }

  // ---- Copies saved on the phone with no PC (2026-12-19, worker reader-paste) -----------------------
  // Eugene, 2026-12-19: "when the bridge is reachable again, upload phone-only saves into the PC library (dedupe by
  // URL/content hash, keep reading position/bookmarks, no double copies; the phone copy stays)". The phone pasted a page
  // from its Chrome ('Save to HUD Desk') and cleaned it itself (app/src/reader-paste.ts, the same converter as here),
  // so this takes the finished text: { phoneId, kind: 'article' | 'text', title, text, url? (article), addedAt,
  // position, opened, bookmarks: [{ offset }] } with the bridge token (POST /api/reader/phone-copy).
  // Which document it becomes, in this order:
  //  1. the one made from the same phoneId (a retry after a lost answer: idempotent);
  //  2. a link with the same address (or the address a short link landed on);
  //  3. one made from a phone copy with the same text (SHA-256 of the normalised text).
  // Found: its text stays, unless it has none (a failed or paywall-teaser fetch), which the phone's text then fills. The
  // phone's place is taken when the PC's copy was never opened, and its bookmarks are added (same offsets skipped; offsets
  // moved in proportion when the two texts differ in length). Not found: a new ready document, engine 'browser' for a
  // page (the phone's Chrome sent it: '[Web|Chrome]') and 'plain' for text.
  // Answer: { ok, id, title, existing, position, bookmarks, length }. Logs: id, host and size; never the address or text.
  const PHONE_ID = /^phone-[0-9a-f]{16}$/;
  async function addPhoneCopy(input) {
    await load();
    if (!input || typeof input !== 'object') throw bad('bad request');
    if (typeof input.phoneId !== 'string' || !PHONE_ID.test(input.phoneId)) throw bad('bad phone copy');
    if (input.kind !== 'article' && input.kind !== 'text') throw bad('bad kind');
    if (typeof input.text !== 'string') throw bad('bad text');
    if (Buffer.byteLength(input.text, 'utf8') > MAX_TEXT_BYTES) throw bad('text over 2 MB');
    const text = normalizeText(input.text);
    if (!text.trim()) throw bad('empty text');
    let url = null;
    if (input.kind === 'article') {
      let page;
      try { page = new URL(String(input.url ?? '')); } catch { throw bad('not a URL'); }
      if (page.protocol !== 'https:' || page.username || page.password || String(input.url).length > 4096) throw bad('https pages only');
      url = stripHash(page.href);
    } else if (input.url !== undefined) throw bad('bad request');
    if (input.title !== undefined && typeof input.title !== 'string') throw bad('bad title');
    const title = single(input.title ?? '').slice(0, 200) || (url ? hostOf(url) : '') || titleFromText(text);
    const position = Number.isSafeInteger(input.position) && input.position >= 0 ? Math.min(input.position, text.length) : 0;
    const opened = input.opened === true;
    if (input.bookmarks !== undefined && !Array.isArray(input.bookmarks)) throw bad('bad bookmark');
    const marks = (input.bookmarks ?? []).slice(0, 100).map(mark => mark?.offset)
      .filter(offset => Number.isSafeInteger(offset) && offset >= 0 && offset <= text.length);
    const hash = createHash('sha256').update(text).digest('hex').slice(0, 32);
    const live = records.filter(record => !record.removed);
    let record = live.find(record => record.phoneCopy === input.phoneId)
      ?? (url ? live.find(record => record.source === 'link' && (record.url === url || record.landed === url)) : undefined)
      ?? live.find(record => record.phoneHash === hash);
    const existing = !!record;
    if (record && (jobs.has(record.id) || starting.has(record.id) || record.status === 'converting')) throw new ReaderError('converting', 409);
    if (record) {
      // A document with no text of its own (a failed fetch, a paywall teaser) takes the phone's full copy.
      if (record.status === 'failed' || record.partial || !record.length) {
        await writeText(record.id, text);
        Object.assign(record, { status: 'ready', engine: url ? 'browser' : 'plain', length: text.length, title: record.title && record.title !== 'Link' ? record.title : title, updatedAt: now() });
        delete record.error;
        delete record.partial;
        delete record.chromeTeaser;
        delete record.chromeRetry;
      }
    } else {
      const addedAt = Number.isSafeInteger(input.addedAt) && input.addedAt > 0 && input.addedAt <= now() ? input.addedAt : now();
      record = newRecord({ source: url ? 'link' : 'text', kind: input.kind, ...(url && { url }), title, status: 'ready',
        engine: url ? 'browser' : 'plain', length: text.length, addedAt });
      await writeText(record.id, text);
    }
    record.phoneCopy = input.phoneId;
    record.phoneHash ??= hash;
    // The phone's place and bookmarks, moved in proportion when the PC's text is a different length.
    const scale = offset => record.length && record.length !== text.length ? Math.min(record.length, Math.round(offset * record.length / text.length)) : offset;
    if (opened && (!record.opened || !record.position)) {
      record.position = scale(position);
      record.opened = true;
    }
    if (marks.length) {
      const saved = await readText(record.id);
      const bookmarks = record.bookmarks ?? [];
      for (const offset of marks.map(scale)) {
        if (bookmarks.length >= 100) break;
        if (bookmarks.some(item => item.offset === offset)) continue;
        bookmarks.push({ id: randomBytes(8).toString('hex'), offset, label: bookmarkLabel(saved, offset), anchor: saved.slice(offset, offset + 72) });
      }
      record.bookmarks = bookmarks.sort((a, b) => a.offset - b.offset);
    }
    save();
    if (!await flush()) throw new ReaderError('not saved', 500);
    log(`phone copy id=${record.id} ${existing ? 'existing' : 'new'} host=${url ? hostOf(url) || '-' : '-'} ${text.length} chars`);
    return { ok: true, id: record.id, title: record.title, existing, position: record.position, bookmarks: bookmarksOf(record), length: record.length };
  }

  // ---- Files from Chat, Email and the phone (2026-11-30) -------------------------------------------
  // Eugene: 'if I have a pdf from WhatsApp, can that be shared to the even hud desk some how?' A PDF
  // attachment of a Chat message or an Email, or a file uploaded from the phone's Reader card, is kept
  // in the library like a link's PDF (files/<id>.pdf) and converted like a folder PDF (Marker or the
  // text layer; Claude or Codex on request). Text and Markdown uploads are stored as they are.
  // `key` names the attachment (source and its ids); the same attachment again answers with the
  // existing document. An upload has no key: the same bytes again are the same document. Delete takes
  // only the library's copy: nothing in Beeper or the mailbox is touched.
  // Logs: the source, the id, the extension; never a file name or text.
  const fileName = value => String(value ?? '').split(/[\\/]/).at(-1).replace(/[\x00-\x1f\x7f]/g, '').replace(/\s+/g, ' ').trim().slice(0, 200);
  // fetch: () => { name, bytes } for an attachment, called only when the key is not in the library yet.
  async function addFile({ source, name, bytes, key, fetch }) {
    await load();
    if (!FILE_SOURCES.has(source)) throw bad('bad source');
    const keyed = key ? createHash('sha256').update(`${source}\n${key}`).digest('hex').slice(0, 32) : null;
    // Already in the Reader: its newest version (2026-11-30: a conversion adds versions).
    const known = keyed && newestOf(records.filter(record => record.attachment === keyed && !record.removed));
    if (known) return { ok: true, id: known.id, status: known.status, title: known.title, existing: true };
    if (fetch) ({ name, bytes } = await fetch());
    if (!Buffer.isBuffer(bytes) || !bytes.length) throw bad('empty file');
    if (bytes.length > MAX_FILE_BYTES) throw new ReaderError('file over 50 MB', 413);
    const clean = fileName(name);
    const pdf = isPdf('', bytes);
    const kind = pdf ? 'pdf' : kindOf(clean);
    if (!kind) throw bad('PDF, text, Markdown or EPUB files only');
    if (kind === 'pdf' && !pdf) throw bad('not a PDF');
    const attachment = keyed ?? createHash('sha256').update(bytes).digest('hex').slice(0, 32);
    const existing = newestOf(records.filter(record => record.attachment === attachment && !record.removed));
    if (existing) return { ok: true, id: existing.id, status: existing.status, title: existing.title, existing: true };
    const title = clean.replace(/\.(pdf|txt|md|markdown|epub)$/i, '').trim() || (kind === 'pdf' ? 'PDF' : 'Untitled');
    const ext = (/\.([a-z0-9]{1,8})$/i.exec(clean)?.[1] ?? kind).toLowerCase();
    if (kind === 'pdf') {
      const record = newRecord({ source, kind, title, status: 'converting', attachment });
      await mkdir(filesDir, { recursive: true });
      await writeFile(join(filesDir, `${record.id}.pdf`), bytes);
      record.stored = true;
      await intakePdf(record, bytes, 'converting');
      log(`add ${source} file id=${record.id} ext=${ext}`);
      return { ok: true, id: record.id, status: record.status, title: record.title };
    }
    let epub;
    if (kind === 'epub') {
      try { epub = await convertEpub(bytes); } catch (error) { throw bad(reasonOf(error)); }
      const duplicate = newestOf(records.filter(record => record.attachment === attachment && !record.removed));
      if (duplicate) return { ok: true, id: duplicate.id, status: duplicate.status, title: duplicate.title, existing: true };
    }
    const text = epub?.markdown ?? normalizeText(decodeText(bytes));
    if (!text.trim()) throw bad('empty file');
    const record = newRecord({ source, kind, title: epub?.title || title, status: 'ready', engine: 'plain', length: text.length, attachment });
    await writeText(record.id, text, epub?.structure);
    save();
    log(`add ${source} file id=${record.id} ext=${ext}`);
    return { ok: true, id: record.id, status: record.status, title: record.title };
  }

  // ---- Folder --------------------------------------------------------------------------------------

  const fileTitle = rel => rel.split('/').at(-1).replace(/\.(pdf|txt|md|markdown|epub)$/i, '') || 'Untitled';

  // versionOf (2026-11-30): the file of this converted document changed; its new content becomes a new
  // version and the document keeps its text (never overwrite a transcription).
  async function intakeFile(rel, entry, record, { versionOf = null } = {}) {
    if (entry.size > MAX_FILE_BYTES) {
      record ??= versionOf ? newVersion(versionOf) : newRecord({ source: 'folder', folderPath: folderRoot, file: rel, kind: entry.kind, title: fileTitle(rel), status: 'failed' });
      delete record.removed;
      await dropFiles(record);
      Object.assign(record, { status: 'failed', error: 'file over 50 MB', length: 0, position: 0, engine: null,
        fileSize: entry.size, fileMtimeMs: entry.mtimeMs, updatedAt: now() });
      save();
      return;
    }
    let read;
    try {
      read = await readFolderFile(folderRoot, entry.path, readFileFn);
    } catch (error) {
      // Not readable yet (an online-only cloud file, a copy in progress, a lock): try again later,
      // waiting longer each time, up to 10 minutes. No record until the file can be read.
      const attempts = (retries.get(rel)?.attempts ?? 0) + 1;
      retries.set(rel, { attempts, at: now() + Math.min(600_000, 15_000 * 2 ** (attempts - 1)) });
      log(`folder file not readable yet (${error?.code ?? 'error'}), retry ${attempts}`);
      return;
    }
    retries.delete(rel);
    record ??= versionOf ? newVersion(versionOf) : newRecord({ source: 'folder', folderPath: folderRoot, file: rel, kind: entry.kind, title: fileTitle(rel), status: 'converting' });
    const before = record.removed === 'deleted' || !record.length ? 'converting' : record.status;
    delete record.removed;
    record.kind = entry.kind;
    const stamp = () => { record.fileSize = read.size; record.fileMtimeMs = read.mtimeMs; };
    if (entry.kind === 'pdf') {
      // The PDF is read again by its job (which records the version it converted), so that queued
      // PDFs do not all sit in memory.
      read = null;
      if (before === 'converting') record.status = 'converting';
      await intakePdf(record, null, before, { size: entry.size, mtimeMs: entry.mtimeMs }, !!versionOf);
      return;
    }
    record.status = 'converting';
    save();
    schedule(record, light, () => convert(record, before, async () => {
      stamp();
      if (entry.kind === 'epub') return { ...await convertEpub(read.bytes), engine: 'plain' };
      const text = decodeText(read.bytes);
      if (!text.trim()) throw new ReaderError('empty file');
      return { markdown: text, engine: 'plain' };
    }, 'folder'));
  }

  async function markDeleted(record) {
    // Hidden, with its reading position kept in case the file comes back (a sync tool can remove and
    // restore a file); its text is deleted from the library now.
    record.removed = 'deleted';
    record.status = 'failed';
    record.error = 'file deleted';
    record.updatedAt = now();
    await dropFiles(record);
    log(`folder file gone id=${record.id}`);
    save();
  }

  // One scan at a time, and a scan asked for is a scan that starts after the asking (2026-12-04, task flaky-tests).
  // Before, a request made while a scan ran got that running scan, which may have listed the folder before the
  // change behind the request: a file changed during a scan then waited for the next watcher event or the backstop
  // scan (scanSeconds, 60 s by default), and tests/reader-folder.test.mjs read the old text under load (its own
  // scan joined the watcher's debounced one). Now such a request marks one more pass, and the promise every caller
  // gets settles only after it; requests during one pass share the next pass, so passes never pile up.
  function scan() {
    if (closed || switchingFolder) return;
    if (scanning) {
      scanAgain = true;
      return scanning;
    }
    scanning = (async () => {
      // Cleared in the same step as the last check of scanAgain (not in a later .finally callback), so a request
      // can never join a scan that has already decided to stop.
      try {
        do {
          scanAgain = false;
          await doScan().catch(error => log(`scan error (${error?.code ?? 'error'})`));
        } while (scanAgain && !closed && !switchingFolder);
      } finally {
        scanning = null;
      }
    })();
    return scanning;
  }

  async function doScan() {
    await load();
    if (!await availableReaderRoot(folderRoot)) {
      watcher?.close();
      watcher = null;
      folderCount = 0;
      return;
    }
    const { files, incomplete } = await scanFolder(folderRoot);
    folderCount = files.size;
    if (!watcher && !closed && !switchingFolder && !incomplete.includes('')) watchFolder();
    // Each file's documents: one, or its versions (2026-11-30). The newest shown one stands for the file.
    const known = new Map();
    for (const record of records) {
      const path = record.source === 'folder' && folderFile(record);
      if (!path || !inside(folderRoot, path)) continue;
      const key = fileKey(relative(folderRoot, path).split(sep).join('/'));
      if (!known.has(key)) known.set(key, []);
      known.get(key).push(record);
    }
    for (const [rel, entry] of files) {
      const versions = known.get(fileKey(rel)) ?? [];
      if (versions.some(record => jobs.has(record.id))) continue;
      const live = versions.filter(record => !record.removed);
      // Hidden by Remove (an older app) and nothing else shown: left hidden.
      if (!live.length && versions.some(record => record.removed === 'user')) continue;
      const newest = newestOf(live);
      if (newest && newest.fileSize === entry.size && newest.fileMtimeMs === entry.mtimeMs) continue;
      const retry = retries.get(rel);
      if (retry && now() < retry.at) continue;
      if (newest && entry.kind === 'pdf' && newest.length > 0) {
        // A converted PDF whose file changed: a new version; every older one keeps its text.
        await intakeFile(rel, entry, null, { versionOf: newest });
      } else if (newest) {
        // No text yet (waiting, failed, interrupted), or a text file: converted again in place.
        await intakeFile(rel, entry, newest);
      } else {
        // A new file, or one that came back after it was deleted: its newest document comes back; the
        // older versions (their text deleted with the file) leave the library.
        const back = newestOf(versions.filter(record => record.removed === 'deleted'));
        for (const old of versions) {
          if (old === back || old.removed !== 'deleted') continue;
          records.splice(records.indexOf(old), 1);
          byId.delete(old.id);
          save();
        }
        await intakeFile(rel, entry, back ?? undefined);
      }
    }
    // A file that is gone hides its documents, unless its folder could not be listed this time.
    if (incomplete.includes('') || files.size >= 5000) return;
    const found = new Set([...files.keys()].map(fileKey));
    for (const [key, versions] of known) {
      if (found.has(key) || incomplete.some(path => key === fileKey(path) || key.startsWith(`${fileKey(path)}/`))) continue;
      // An overlapping parent may omit an old source because of the scan depth or skipped paths.
      for (const record of versions) {
        if (record.folderPath === folderRoot && !record.removed && !jobs.has(record.id)) await markDeleted(record);
      }
    }
  }

  function scanSoon() {
    clearTimeout(soonTimer);
    soonTimer = setTimeout(scan, 1500);
    soonTimer.unref?.();
  }

  function watchFolder() {
    try {
      // Recursive watching works on Windows and macOS; the periodic scan covers missed events.
      const active = (options.watch ?? watch)(folderRoot, { recursive: true, persistent: false }, () => {
        if (watcher === active) scanSoon();
      });
      watcher = active;
      active.on('error', () => { if (watcher === active) { active.close(); watcher = null; } });
    } catch {
      watcher = null;
    }
  }

  function stopFolder() {
    clearInterval(scanTimer);
    clearTimeout(soonTimer);
    scanTimer = soonTimer = null;
    watcher?.close();
    watcher = null;
  }

  async function startFolder() {
    if (!folderRoot || closed) return;
    const exists = await availableReaderRoot(folderRoot);
    if (closed) return;
    if (exists) watchFolder();
    scanTimer = setInterval(scan, settings.scanSeconds * 1000);
    scanTimer.unref?.();
  }

  // ---- Settings -------------------------------------------------------------------------------------

  // The settings this bridge takes now: the three local ones always, Claude and Codex while their CLI
  // is on the PC (GET /api/capabilities readerPdfEngines, GET /api/reader/settings options).
  function pdfOptions() {
    const available = engines.available();
    return PDF_SETTINGS.filter(option => !CLOUD.has(option) || available[option] === true);
  }
  // cloudProxy (2026-11-30): the proxy Claude and Codex runs go through ('host:port'), or null for direct.
  async function settingsAnswer() {
    const path = folderRoot;
    const source = prefs.folder ? 'phone' : configuredSource;
    const [proxy, exists, paths] = await Promise.all([
      cloudProxy(), availableReaderRoot(path), suggestions ??= readerFolderSuggestions(options.folderContext),
    ]);
    if (path !== folderRoot || source !== (prefs.folder ? 'phone' : configuredSource)) return settingsAnswer();
    return { ok: true, pdfEngine: prefs.pdfEngine, options: pdfOptions(), cloudProxy: proxy, accepted: ACCEPTED, browserSites: prefs.browserSites,
      folder: { path, exists, watching: exists && !!watcher, fileCount: exists ? folderCount : 0, source, suggestions: paths } };
  }

  async function saveSettings(body) {
    await load();
    const changingFolder = Object.hasOwn(body ?? {}, 'folder');
    const changingPdf = Object.hasOwn(body ?? {}, 'pdfEngine');
    const addingBrowser = Object.hasOwn(body ?? {}, 'addBrowserSite');
    const replacingBrowser = Object.hasOwn(body ?? {}, 'browserSites');
    const changingBrowser = addingBrowser || replacingBrowser;
    if (!changingFolder && !changingPdf && !changingBrowser) throw bad('unknown setting');
    const next = { ...prefs };
    if (addingBrowser) {
      const sites = browserSites([body.addBrowserSite]);
      if (replacingBrowser || !sites) throw bad('invalid browser domains');
      next.browserSites = allowedBrowserUrl(`https://${sites[0]}/`, prefs.browserSites)
        ? prefs.browserSites : browserSites([...prefs.browserSites, ...sites]);
      if (!next.browserSites) throw bad('invalid browser domains');
    } else if (replacingBrowser) {
      next.browserSites = browserSites(body.browserSites);
      if (!next.browserSites) throw bad('invalid browser domains');
    }
    if (changingPdf) {
      const choice = body.pdfEngine;
      if (!PDF_SETTINGS.includes(choice)) throw bad('unknown setting');
      if (CLOUD.has(choice) && !await engines.ready(choice)) throw new ReaderError('engine not available', 409);
      if (choice !== prefs.pdfEngine) Object.assign(next, { pdfEngine: choice, pdfEngineSince: now() });
    }
    if (changingFolder) {
      if (body.create !== undefined && typeof body.create !== 'boolean') throw bad('create must be a boolean');
      try { next.folder = await validateFolder(body.folder, body.create); }
      catch (error) {
        if (error instanceof FolderError) throw Object.assign(bad(error.message), { folderIssue: error.key });
        throw error;
      }
    }
    if (next.folder === prefs.folder && next.pdfEngine === prefs.pdfEngine &&
        JSON.stringify(next.browserSites) === JSON.stringify(prefs.browserSites)) return settingsAnswer();
    const switchFolder = changingFolder && next.folder !== folderRoot;
    // Save legacy source bindings before persisting the first phone override.
    try {
      if (changingFolder && !await flush()) throw new Error('index write failed');
      await savePrefs(next);
    } catch (error) {
      log(`setting not saved (${error?.code ?? 'error'})`);
      throw new ReaderError('setting not saved', 500);
    }
    if (switchFolder) {
      switchingFolder = true;
      stopFolder();
      await scanning;
      folderRoot = next.folder;
      folderCount = 0;
      retries.clear();
      switchingFolder = false;
    }
    if (next.pdfEngine !== prefs.pdfEngine) log(`setting pdfEngine=${next.pdfEngine}`);
    prefs = next;
    if (changingBrowser) { browser.prune(); void news.chromeListChanged(); }
    if (changingFolder) log('setting folder changed from phone');
    if (switchFolder || (changingFolder && !scanTimer)) {
      await startFolder();
      void scan();
    }
    return settingsAnswer();
  }

  // ---- Search (2026-12-02; bridge/search.mjs) -------------------------------------------------------
  // Enter on a Ctrl+F query in the Reader list: the documents whose title or stored text holds every word,
  // in the list's order (newest added first), each with the line around its first match. Reads each stored
  // .md once per search (kept 60 s for the next pages); a converting or failed document is matched on its
  // title only. Bounded: at most MAX_RESULTS results and SEARCH_BUDGET_MS of reading, then `partial` says how
  // many documents were read. Reads only: nothing is opened, moved or marked.
  const SEARCH_BUDGET_MS = 5_000;
  const searches = resultCache();
  async function searchDocuments(words) {
    const shown = records.filter(record => !record.removed && !record.news)
      .sort((a, b) => b.addedAt - a.addedAt || (a.id < b.id ? -1 : 1));
    const versions = new Map();
    for (const record of shown) versions.set(sourceKey(record), (versions.get(sourceKey(record)) ?? 0) + 1);
    const deadline = Date.now() + SEARCH_BUDGET_MS;
    const hits = [];
    let searched = 0;
    for (const record of shown) {
      if (hits.length >= MAX_RESULTS || Date.now() > deadline) break;
      searched++;
      const title = String(record.title ?? '');
      const text = record.status === 'ready' ? await readText(record.id) : '';
      if (!matchesWords(`${title}\n${text}`, words)) continue;
      hits.push({ ...toItem(record, versions.get(sourceKey(record)), chromeLater(record)), snippet: snippetOf([text, title], words) });
    }
    return { hits, searched, of: shown.length };
  }

  // ---- News feeds (2026-12-07; bridge/reader-news.mjs) ---------------------------------------------------------
  // The articles are link records flagged `news: <feed id>`, fetched by linkIn (the PC's Chrome for a listed site, the
  // bridge's own fetch, the Wayback copy, the paywall rules). They stay out of the main list, search and unread count.
  const newFeedId = () => randomBytes(8).toString('hex');
  const redditAssetType = type => typeof type === 'string' && /^(?:image\/(?:png|jpeg|gif|webp|avif)|video\/mp4)(?:\s*;|$)/i.test(type);

  async function redditAsset(url) {
    try {
      const answer = await fetchFn(url, { accept: redditAssetType, maxBytes: MAX_IMAGE_BYTES,
        follow: candidate => !!redditMediaUrl(candidate), headers: { 'user-agent': REDDIT_AGENT, accept: 'image/*, video/mp4' } });
      if (!answer.bytes?.length) throw new ImageError('image-unavailable', 404);
      return answer.bytes;
    } catch (error) {
      if (![401, 403, 415, 429].includes(error?.status) || !browser.eligible(url)) throw new ImageError('image-failed', 502);
      await checkPublic(url).catch(() => { throw new ImageError('image-failed', 502); });
      const { page } = await browser.enqueue({ id: `n${randomBytes(8).toString('hex')}`, url }, { reddit: 'media', tag: 'reddit-media' });
      if (!page?.bytes?.length) throw new ImageError('image-failed', 502);
      return page.bytes;
    }
  }

  async function redditPicture(input) {
    await load();
    const record = visible(input?.id);
    const index = input?.index;
    if (!Number.isSafeInteger(index) || index < 1) throw bad('bad picture index');
    const url = redditMediaUrl(record.redditMedia?.[index - 1]?.url);
    if (!url) throw new ImageError('image-unavailable', 404);
    if (!options.imaging) throw new ImageError('images-unavailable', 503);
    const view = readView(key => input[key]);
    if (view.view !== 'fit' && view.view !== 'zoom') throw bad('bad picture view');
    return options.imaging.render(`reddit:${record.id}:${url}`, () => redditAsset(url), { ...view, prefetchPicture: false });
  }
  async function fetchNewsPage(url, { rule, site, reddit } = {}) {
    if (!browser.eligible(url)) return { reason: browserWhy(url, reddit ? jobSites() : prefs.browserSites) };
    try { await checkPublic(url); } catch { return { reason: 'address not public' }; }
    const { page, claimed, failure } = await browser.enqueue({ id: `n${randomBytes(8).toString('hex')}`, url },
      { links: true, tag: reddit ? `reddit-${reddit}` : 'news-page', rule, site, reddit });
    return page?.html ? { html: page.html, url: page.url } :
      { reason: failure ?? (claimed ? 'Chrome returned no page' : 'no Chrome profile took the job') };
  }

  async function fetchRedditThread(link) {
    const thread = redditPostUrl(link);
    if (!thread) return null;
    const url = `${thread.slice(0, -1)}.json?sort=top&limit=100&raw_json=1`;
    try {
      const page = await fetchFn(url, { redirects: 0, headers: { 'user-agent': REDDIT_AGENT, accept: 'application/json' }, maxBytes: MAX_PAGE_HTML_BYTES });
      const details = parseRedditThread(page.bytes);
      if (details) return details;
    } catch { /* Reddit may refuse the bridge; use the signed-in Chrome profile. */ }
    if (!browser.eligible(url)) return null;
    const json = await fetchNewsPage(url, { reddit: 'thread' });
    if (!json.html && ['no Chrome profile took the job', 'Chrome not connected', 'Chrome queue full'].includes(json.reason)) return null;
    if (json.html) {
      try {
        const details = parseRedditThread(json.html);
        if (details) return details;
      } catch { /* The rendered thread is the fallback when Chrome did not get JSON. */ }
    }
    const page = await fetchNewsPage(`${thread}?sort=top`, { reddit: 'thread' });
    return page.html ? parseRedditThread(page.html) : null;
  }

  async function dropNewsRecord(id) {
    const record = byId.get(id);
    if (!record?.news) return false;
    record.removed = 'user';
    const at = records.indexOf(record);
    if (at >= 0) records.splice(at, 1);
    byId.delete(id);
    if (byId.get(record.redditSource)?.redditOwner === id) await dropNewsRecord(record.redditSource);
    await dropFiles(record);
    save();
    return true;
  }

  function openRedditDoc({ item, feed, refreshedAt, refetch, labels }) {
    const existing = byId.get(item.recordId);
    const record = existing && !existing.removed && existing.source === 'text' && existing.news === feed
      ? existing : newRecord({ source: 'text', kind: 'text',
      title: item.title, status: 'converting', engine: 'plain', news: feed });
    const before = record.status;
    record.status = 'converting';
    if (before === 'ready') record.prior = before;
    const post = { title: item.title, image: item.reddit.image, media: item.reddit.media, external: item.reddit.external, body: item.desc, author: item.author };
    // Keep the post's place and comments in its own document. The linked article uses the usual Reader fetch, with
    // its own News record so opening the same article in another feed cannot attach this post's comments to it.
    const articleText = async () => {
      if (!post.external) return '';
      const { id } = await linkIn(post.external, { title: item.title, news: feed, publicOnly: true, refetch, redditOwner: record.id });
      if (record.removed) { await dropNewsRecord(id); return ''; }
      record.redditSource = id;
      save();
      await settle(id, 240_000);
      return readText(id);
    };
    void schedule(record, work => work(), () => convert(record, before, async () => {
      const [article, details] = await Promise.all([articleText().catch(() => ''), fetchRedditThread(item.link).catch(() => null)]);
      if (!details && Number.isSafeInteger(record.redditThreadAt)) throw new ReaderError('Reddit discussion unavailable', 502);
      // The full post can carry gallery members that were omitted from its listing card.
      const media = redditMedia([...(details?.media ?? []), ...(post.media ?? [])]);
      return { engine: 'plain', markdown: redditDocument({ ...post, media }, details, article, labels), redditMedia: media,
        ...(details && { redditThreadAt: refreshedAt }) };
    }, 'reddit post'));
    save();
    return record.id;
  }

  const news = createNews({
    dir, now, log, sleep, fetch: (url, fetchOptions) => fetchFn(url, fetchOptions), checkPublic: url => checkPublic(url),
    feedsOf: () => prefs.news ?? { feeds: [], preload: DEFAULT_PRELOAD }, newId: newFeedId,
    fail: (code, status) => new ReaderError(code, status),
    paceMs: options.news?.paceMs, refreshEveryMs: options.news?.refreshEveryMs, staleMs: options.news?.staleMs,
    keepMs: options.news?.keepMs, capPerDay: options.news?.capPerDay, busyMs: options.news?.busyMs,
    saveNews: next => updateSettings(async () => {
      const merged = { ...prefs, news: next };
      try { await savePrefs(merged); } catch (error) {
        log(`setting not saved (${error?.code ?? 'error'})`);
        throw new ReaderError('setting not saved', 500);
      }
      prefs = merged;
    }),
    hooks: {
      fetchArticle: async ({ url, title, feed, refetch }) => (await linkIn(url, { title, publicOnly: true, news: feed, refetch })).id,
      redditChromeReady: url => browser.eligible(url),
      redditChromeListed: url => allowedBrowserUrl(url, jobSites()),
      redditDoc: openRedditDoc,
      settle: (id, ms) => settle(id, ms),
      recheck: async () => { await load(); return recheckPartials(); },
      info: id => {
        const record = typeof id === 'string' ? byId.get(id) : null;
        if (!record || record.removed) return null;
        const busy = jobs.has(id) || starting.has(id) || browser.pending(id);
        return { status: busy || record.status === 'converting' ? 'converting' : record.status === 'failed' ? 'failed' : 'ready',
          partial: isPartial(record), chromeTeaser: record.chromeTeaser === true, paywalled: record.error === PAYWALLED,
          error: record.error ?? '', length: record.length,
          opened: !!record.opened, free: record.accessibleForFree === true,
          redditPost: Array.isArray(record.redditMedia), redditThreadAt: record.redditThreadFull ? record.redditThreadAt : undefined,
          ...(record.meter && { meter: record.meter }) };
      },
      // Only a News record is ever removed here; the user's own documents and folder files are never touched.
      drop: dropNewsRecord,
      // A link job is running that a person asked for (or a News article opened by hand): the preload waits.
      busy: () => [...jobs.keys()].some(id => byId.get(id)?.source === 'link'),
      previewDoc: async ({ title, text, feed }) => {
        await load();
        const record = newRecord({ source: 'text', kind: 'text', title, status: 'ready', engine: 'plain', length: text.length, news: feed });
        await writeText(record.id, text);
        save();
        return record.id;
      },
      chromeListed: url => allowedBrowserUrl(url, prefs.browserSites),
      chromeGranted: url => browser.granted(url),
      chromeCanFix: id => {
        const record = typeof id === 'string' ? byId.get(id) : null;
        return !!record && !record.removed && chromeCanFix(record);
      },
      // A listed front page: one Chrome job that is not a Reader document. The extension still posts HTML to
      // /api/reader/page; addBrowserPage keeps that HTML and makes no record. Chrome away or unlisted: null.
      // rule / site (optional): the feed's link rule for the articles= count on the links job log line.
      fetchPage: fetchNewsPage,
    },
  });

  // ---- Routes --------------------------------------------------------------------------------------

  const newsPage = q => {
    const raw = q.get('page') ?? '0';
    const page = Number(raw);
    if (!/^\d{1,6}$/.test(raw) || !Number.isSafeInteger(page)) throw bad('bad page');
    const size = Number(q.get('size') ?? PAGE_SIZE);
    if (!Number.isSafeInteger(size) || size < 1 || size > 40) throw bad('bad size');
    return { page, size };
  };
  const routes = {
    'GET /api/reader/browser-diagnostics': async () => ({ ok: true, entries: browserDiagnostics.slice() }),
    // News feeds (2026-12-07): GET /api/reader/news (feeds, status, presets), POST /api/reader/news/settings
    // ({ add: { preset } | { url, name?, kind? } } | { addFreePapers: true } | { retry: feedId } | other News settings),
    // GET /api/reader/news/list?feed=&page=&size=, POST /api/reader/news/open { feed, item }, POST /api/reader/news/preview.
    'GET /api/reader/news': async () => { await load(); return news.overview(); },
    'POST /api/reader/news/settings': async (_q, body) => { await load(); return news.change(body); },
    'GET /api/reader/news/list': async q => {
      await load();
      const { page, size } = newsPage(q);
      const sort = q.get('sort') ?? 'source';
      const filter = q.get('filter') ?? 'all';
      if (!['source', 'unread', 'newest'].includes(sort) || !['all', 'unread', 'ready'].includes(filter)) throw bad('bad news view');
      return news.list(q.get('feed'), page, size, { sort, filter });
    },
    'POST /api/reader/news/open': async (_q, body) => { await load(); return news.open(body?.feed, body?.item, false, body?.labels); },
    'POST /api/reader/news/refetch': async (_q, body) => { await load(); return news.open(body?.feed, body?.item, true, body?.labels); },
    'POST /api/reader/news/image': (_q, body) => redditPicture(body),
    'POST /api/reader/news/dismiss': async (_q, body) => { await load(); return news.dismiss(body?.feed, body?.item); },
    'POST /api/reader/news/preview': async (_q, body) => { await load(); return news.preview(body?.feed, body?.item, body?.label); },
    'GET /api/reader/search': async q => {
      await load();
      const { words, page, size } = readSearch(q, () => bad('bad request'));
      const { hits, searched, of } = await searches.get(JSON.stringify(words), () => searchDocuments(words), page === 0);
      return { ok: true, ...pageOf(hits, page, size, { searched, of, ...(searched < of && hits.length < MAX_RESULTS && { partial: true }) }) };
    },
    // GET: { ok, pdfEngine, options }. A saved 'claude' or 'codex' whose CLI is gone stays the setting
    // (new PDFs then wait, with the reason); options says what can be chosen now.
    'GET /api/reader/settings': async () => {
      await load();
      return settingsAnswer();
    },
    // POST { pdfEngine }: one of PDF_SETTINGS; 400 'unknown setting'; 409 'engine not available' for
    // Claude or Codex without its CLI; 500 'setting not saved' (the old value stays). It applies to PDFs
    // added from now on: nothing already in the Reader is converted again, and waiting documents keep
    // waiting for their own choice.
    'POST /api/reader/settings': (_q, body) => updateSettings(() => saveSettings(body)),
    'GET /api/reader/list': async q => {
      await load();
      const raw = q.get('page') ?? '0';
      const page = Number(raw);
      if (!/^\d{1,6}$/.test(raw) || !Number.isSafeInteger(page)) throw bad('bad page');
      const rawSize = q.get('size');
      const size = Number(rawSize ?? PAGE_SIZE);
      if (!Number.isSafeInteger(size) || size < 1 || size > 40) throw bad('bad size');
      // News articles (2026-12-07) are not in the main list.
      const shown = records.filter(record => !record.removed && !record.news)
        .sort((a, b) => b.addedAt - a.addedAt || (a.id < b.id ? -1 : 1));
      const versions = new Map();
      for (const record of shown) versions.set(sourceKey(record), (versions.get(sourceKey(record)) ?? 0) + 1);
      return {
        ok: true, ...(rawSize !== null && { size }),
        items: shown.slice(page * size, (page + 1) * size).map(record => toItem(record, versions.get(sourceKey(record)), chromeLater(record))),
        hasMore: (page + 1) * size < shown.length, total: shown.length,
        unread: shown.filter(record => !record.opened).length,
      };
    },
    // One document's list fields (2026-11-30): the app waits on it while a PDF from Chat, Email or an
    // upload converts, then opens it.
    'GET /api/reader/item': async q => {
      await load();
      const record = visible(q.get('id'));
      return { ok: true, item: toItem(record, versionsOf(record).length, chromeLater(record)) };
    },
    // A file from the phone's Reader card (2026-11-30): the bytes as the body (application/octet-stream,
    // up to 50 MB; bridge/server.mjs reads it), the file's name in ?name=. PDF, text or Markdown.
    'POST /api/reader/upload': async (q, body) => {
      if (!Buffer.isBuffer(body)) throw bad('bad request');
      return addFile({ source: 'upload', name: q.get('name'), bytes: body });
    },
    // Send to a chat (2026-12-02): what a document's message carries, without the file's bytes: the
    // link of a web article, else the file that goes with it (name, MIME type, size), so the review page
    // can show it before anything is sent.
    // A web article (2026-12-02) also gives its text as a chat shows it (body) and the .txt that goes
    // instead when the message would be too long for the chat (textFile: name, type, size).
    'GET /api/reader/share': async q => {
      const source = await shareSource(q.get('id'));
      const meta = file => ({ name: file.name, type: file.mimeType, size: file.size });
      return { ok: true, id: q.get('id'), title: source.title, ...(source.url && { url: source.url }),
        ...(typeof source.body === 'string' && { body: source.body }),
        ...(source.textFile && { textFile: meta(source.textFile) }),
        ...(source.file && { file: meta(source.file) }) };
    },
    'GET /api/reader/doc': async q => {
      await load();
      const record = visible(q.get('id'));
      if (record.status === 'converting') throw new ReaderError('converting', 409);
      // url (2026-12-01): a web article's address, for the source line of a shared copy.
      const text = await readText(record.id);
      return { ok: true, id: record.id, title: record.title, text, ...(text && { structure: await readStructure(record, text) }), engine: record.engine ?? null,
        position: record.position, kind: record.kind, ...(Array.isArray(record.redditMedia) && { redditThread: true }),
        ...(record.redditMedia?.length && { redditImages: record.redditMedia.length }),
        ...(record.source === 'link' && typeof record.url === 'string' && { url: record.url }) };
    },
    'GET /api/reader/find': async q => {
      await load();
      const record = visible(q.get('id'));
      if (record.status === 'converting') throw new ReaderError('converting', 409);
      const { query, words, page, size } = readSearch(q, () => bad('bad search'));
      const text = await readText(record.id);
      const digest = textDigest(text);
      const matches = await findCache.get(JSON.stringify([record.id, digest, query]), async () => {
        const structure = await readStructure(record, text, digest);
        return text.length < 64_000 ? findInDocument(text, structure, words)
          : runInWorker('findInDocument', { text, structure, words }, { timeoutMs: 15_000, memoryMb: 512 });
      });
      return { ok: true, ...pageOf(matches, page, size) };
    },
    'GET /api/reader/bookmarks': async q => {
      await load();
      return { ok: true, items: bookmarksOf(visible(q.get('id'))) };
    },
    'POST /api/reader/bookmarks': async (_q, body) => {
      await load();
      const record = visible(body?.id);
      if (record.status === 'converting' || !record.length) throw new ReaderError('document not ready', 409);
      if (body.action === 'delete' && typeof body.bookmark === 'string' && ID.test(body.bookmark)) {
        record.bookmarks = (record.bookmarks ?? []).filter(item => item.id !== body.bookmark);
      } else if (body.action === 'add' && Number.isSafeInteger(body.offset) && body.offset >= 0 && body.offset <= record.length) {
        const text = await readText(record.id);
        if (record.removed || record.status === 'converting' || text.length !== record.length) throw new ReaderError('document not ready', 409);
        const bookmarks = record.bookmarks ?? [];
        if (!bookmarks.some(item => item.offset === body.offset)) {
          if (bookmarks.length >= 100) throw bad('bookmark limit reached');
          record.bookmarks = [...bookmarks, { id: randomBytes(8).toString('hex'), offset: body.offset,
            label: bookmarkLabel(text, body.offset), anchor: text.slice(body.offset, body.offset + 72) }];
        }
      } else throw bad('bad bookmark');
      save();
      if (!await flush()) throw new ReaderError('bookmark not saved', 500);
      return { ok: true, items: bookmarksOf(record) };
    },
    'POST /api/reader/phone-copy': (_q, body) => addPhoneCopy(body),
    'POST /api/reader/add': async (_q, body) => {
      await load();
      if (!body || typeof body !== 'object') throw bad('bad request');
      if (typeof body.url === 'string' && body.text === undefined) {
        // The phone page's answer stays { ok, id } (the app reads nothing else).
        const { id } = await linkIn(body.url);
        return { ok: true, id };
      }
      if (typeof body.text === 'string' && body.url === undefined) {
        if (Buffer.byteLength(body.text, 'utf8') > MAX_TEXT_BYTES) throw bad('text over 2 MB');
        const text = normalizeText(body.text);
        if (!text.trim()) throw bad('empty text');
        if (body.title !== undefined && typeof body.title !== 'string') throw bad('bad title');
        const title = body.title?.replace(/\s+/g, ' ').trim().slice(0, 200) || titleFromText(text);
        const record = newRecord({ source: 'text', kind: 'text', title, status: 'ready', engine: 'plain', length: text.length });
        await writeText(record.id, text);
        save();
        log(`add text id=${record.id}`);
        return { ok: true, id: record.id };
      }
      throw bad('url or text');
    },
    // length (2026-12-05, optional): the length of the text the app read the position in. A library PDF's text can
    // be replaced while it is read (the text layer, then Marker in the background): a position in an older text is
    // moved in proportion, as convert() moved the saved one. openedAt: the Recent view's order.
    'POST /api/reader/position': async (_q, body) => {
      await load();
      const record = visible(body?.id);
      if (!Number.isSafeInteger(body?.position) || body.position < 0) throw bad('bad position');
      if (body.length !== undefined && (!Number.isSafeInteger(body.length) || body.length < 0)) throw bad('bad length');
      const position = body.length > 0 && body.length !== record.length ? Math.round(body.position * record.length / body.length) : body.position;
      record.position = Math.min(position, record.length);
      record.opened = true;
      if (record.source === 'library') record.openedAt = now();
      save();
      return { ok: true };
    },
    // A PDF that has text is converted into a NEW version (2026-11-30, Eugene: "the new transcription
    // should not overwrite the old one it should just add to the list of transcriptions"): the same title
    // and source, added now, converting; the answer's id is the new version's. A PDF with no text yet
    // (waiting for a choice, failed) is converted in place: there is nothing to overwrite.
    'POST /api/reader/convert': async (_q, body) => {
      await load();
      const source = visible(body?.id);
      if (!CONVERT_ENGINES.has(body?.engine)) throw bad('unknown engine');
      if (source.kind !== 'pdf') throw bad('PDFs only');
      if (jobs.has(source.id) || starting.has(source.id) || source.status === 'converting') throw new ReaderError('converting', 409);
      starting.add(source.id);
      try {
        if (!await engines.ready(body.engine)) throw new ReaderError('engine not available', 409);
        const record = source.length > 0 ? newVersion(source) : source;
        log(`convert id=${source.id} engine=${body.engine}${record === source ? '' : ` new version id=${record.id}`}`);
        await schedulePdf(record, body.engine, null, record === source ? source.status : 'converting');
        return { ok: true, status: 'converting', id: record.id };
      } finally {
        starting.delete(source.id);
      }
    },
    // Fetch again (2026-11-30): the site, then an existing Wayback snapshot, as on add. A failure keeps
    // the old text (a ready document stays ready, with the new reason in `error`).
    // Through the PC's Chrome first (2026-12-05, Eugene) when the link's site is on the Chrome list, a profile is
    // eligible and the address is public: a Chrome job, then the bridge's own fetch at the job's deadline, as a new
    // shared link. Otherwise the bridge's fetch as before; a listed site's preview is then marked for Chrome's return.
    'POST /api/reader/refetch': async (_q, body) => {
      await load();
      const record = linkRecord(body?.id);
      // Held while the address is checked, so a second tap answers 'converting' (linkRecord).
      starting.add(record.id);
      try {
        const chrome = browser.eligible(record.url) && await checkPublic(record.url).then(() => true, () => false);
        scheduleRefetch(record, chrome);
      } finally { starting.delete(record.id); }
      return { ok: true, status: 'converting' };
    },
    // Save to Wayback (2026-11-30): publishes the link on the Wayback Machine, then reads the capture.
    // The app asks the user first; the bridge never does this by itself.
    'POST /api/reader/archive': async (_q, body) => {
      await load();
      const record = linkRecord(body?.id);
      log(`archive id=${record.id}`);
      scheduleLink(record, { before: record.status, label: 'archive', lane: archiving, work: () => saveToWayback(record) });
      save();
      return { ok: true, status: 'converting' };
    },
    // 'Send to HUD Desk' (2026-11-30): the bookmark's code for the bridge origin the app reaches (it must
    // pass the private-host gate), with the add-only key (made on first use) and messages in the app's
    // language. POST makes a new key: every older bookmark stops working.
    'GET /api/reader/bookmarklet': async q => {
      const origin = bookmarkletOrigin(q.get('origin'), allowedHost);
      if (!origin) throw bad('bad origin');
      const key = await pageKey.get();
      // setup (2026-12-04): the Android share target's setup address, also the desktop extension's setup code.
      return { ok: true, origin, code: bookmarkletCode({ origin, key, lang: q.get('lang') }), setup: setupAddress(origin, key) };
    },
    'POST /api/reader/bookmarklet': async (q, body) => {
      const origin = bookmarkletOrigin(body?.origin, allowedHost);
      if (!origin) throw bad('bad origin');
      const key = await pageKey.replace();
      browserWake.revoke();
      browser.reset();
      log('page key replaced');
      return { ok: true, origin, code: bookmarkletCode({ origin, key, lang: q.get('lang') }), setup: setupAddress(origin, key) };
    },
    // Delete (Eugene, 2026-11-30: 'deletion should be synced if it's on computer or phone'): the document
    // leaves the library (record, text and stored PDF). A folder document's FILE goes to the Recycle
    // Bin first (moveToTrash: only a real file inside the folder); if that fails the document stays and
    // the error says why. A job still running for it sees removed and writes nothing more. The folder
    // scan cannot bring it back: the file is no longer in the folder (restored from the Recycle Bin, it
    // comes back as a new document).
    // Versions (2026-11-30): only this version leaves; a folder file goes to the Recycle Bin only with the
    // last document made from it, and a stored PDF is deleted only with the last version that uses it.
    'POST /api/reader/delete': async (_q, body) => {
      await load();
      const record = visible(body?.id);
      const others = versionsOf(record).filter(other => other !== record);
      if (record.source === 'folder' && !others.length) {
        if (!await availableReaderRoot(record.folderPath)) throw new ReaderError('the Reader folder is not available', 409);
        try {
          await trash(record.folderPath, record.file);
        } catch (error) {
          const reason = error instanceof TrashError ? error.code : 'could not move the file to the Recycle Bin';
          log(`delete id=${record.id} refused (${reason})`);
          throw new ReaderError(reason, error instanceof TrashError ? error.status : 500);
        }
        if (record.folderPath === folderRoot) retries.delete(record.file);
      }
      record.removed = 'user';
      const at = records.indexOf(record);
      if (at >= 0) records.splice(at, 1);
      byId.delete(record.id);
      await dropFiles(record);
      save();
      log(`delete id=${record.id} kind=${record.kind} source=${record.source}${others.length ? ` (${others.length} other versions kept)` : ''}`);
      return { ok: true };
    },
    // Remove (before 2026-11-30 Delete): hides the document; kept for an older app.
    'POST /api/reader/remove': async (_q, body) => {
      await load();
      const record = visible(body?.id);
      record.removed = 'user';
      record.updatedAt = now();
      // Only the library's own copy is deleted; a file in the folder is never touched.
      await dropFiles(record);
      save();
      log(`remove id=${record.id}`);
      return { ok: true };
    },
    // Library folders (2026-12-05): GET/POST /api/reader/library, GET /api/reader/browse, POST /api/reader/open,
    // GET /api/reader/recent (bridge/reader-library.mjs).
    ...library.routes,
    // Save on the PC (2026-12-01): the export folder, a document's text, the glasses picture.
    ...Object.fromEntries(Object.entries(exporter.routes).map(([key, route]) => [key, async (q, body) => { await load(); return route(q, body); }])),
  };

  return {
    routes,
    // AI Chat can reuse a long-document snapshot without reopening its Markdown.
    // Visibility and conversion still apply, just as they do when reading /doc.
    async documentRevision(id) {
      await load();
      const record = visible(id);
      if (record.status === 'converting') throw new ReaderError('converting', 409);
      const file = await stat(join(docsDir, `${id}.md`), { bigint: true }).catch(() => null);
      return file ? `${file.mtimeNs}:${file.size}` : '';
    },
    // The page routes (bridge/server.mjs): the add-only key's check, and the page itself.
    pageKey: { check: candidate => pageKey.check(candidate) },
    attachBrowserWake: browserWake.attach,
    addPage,
    addPhoneCopy,
    // POST /api/reader/link (2026-12-04): a link from the Android share target or the desktop extension.
    addLink,
    browserRequest,
    // PDFs from Chat and Email attachments (bridge/server.mjs wires the two routes).
    addFile,
    // Send to a chat (2026-12-02): a document's link or file (bridge/server.mjs POST /api/chat/share).
    shareSource,
    engines: () => engines.available(),
    // The 'PDF conversion' settings this bridge takes now (2026-11-30; capabilities.readerPdfEngines).
    pdfOptions,
    // The cloud runs' proxy (2026-11-30; capabilities.readerCloudProxy).
    cloudProxy,
    load,
    scan,
    // Starts folder intake: resolve the folder, create it if missing, watch it, scan it now and
    // every scanSeconds. Without start() the Reader still serves links and pasted text.
    async start() {
      if (started || closed) return;
      started = true;
      engines.probeMarker?.();
      return updateSettings(async () => {
        await load();
        // News feeds (2026-12-07): read at start when any is set (no feed, no request).
        news.start();
        if (settings.folderInvalid && !prefs.folder) log('reader.folder must be an absolute path; folder intake is off');
        if (!folderRoot || scanTimer || closed) return;
        // Only the trusted PC default keeps the original first-run auto-create behavior.
        if (!prefs.folder) {
          await mkdir(folderRoot, { recursive: true }).catch(() => {});
          folderRoot = await realpath(folderRoot).catch(() => folderRoot);
        }
        // Even an unavailable drive can return without a bridge restart.
        await startFolder();
        await scan();
      });
    },
    // Every queued and running conversion settled (tests).
    async idle() {
      while (jobs.size || scanning) await Promise.allSettled([...jobs.values(), scanning]);
      await flush();
    },
    // News feeds (2026-12-07): how many feeds are set (capabilities.readerNews; 0 = the News row is not offered), and
    // the service itself for tests.
    async newsFeeds() {
      await load();
      return prefs.news?.feeds.length ?? 0;
    },
    news,
    folder: () => folderRoot,
    async close() {
      closed = true;
      await news.close();
      browser.reset();
      stopFolder();
      await scanning;
      await flush();
    },
    flush,
  };
}
