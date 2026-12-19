// Even Hub アプリ(グラス)と orca CLI をつなぐ中継サーバ。
// アプリの静的ファイルも同じオリジンで配るので、CORS は不要。
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { existsSync, readFileSync, unwatchFile, watchFile } from 'node:fs';
import { timingSafeEqual } from 'node:crypto';
import { extname, join, normalize } from 'node:path';
import { Readable } from 'node:stream';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { executable } from './platform.mjs';
import * as o from './orca.mjs';
import { BoardError, createOrcaBoard } from './orca-board.mjs';
import * as secrets from './secrets.mjs';
import { transcribe, transcribeWithEngine, voiceAvailable, startWhisper, warmWhisper, WHISPER_SERVER } from './whisper.mjs';
import { FUNASR_ENGINE } from './chat-voice.mjs';
import { MailError } from './gmail.mjs';
import { allowPrivateHost, before, createMail, readMailConfig } from './mail.mjs';
import { BeeperError, createBeeper, MAX_SHARE_BODY_BYTES, readBeeperConfig } from './beeper.mjs';
import { createImaging, ImageError, readView } from './image.mjs';
import { relayIdentity, relayOrigin } from './relay-config.mjs';
import { CLAUDE_PANEL_OPEN, createLocalAgents, isLocalAgent, localAgentKey } from './local-agents.mjs';
import { patientConnections } from './network.mjs';
import { leaveOnStop } from './lifecycle.mjs';
import { createWakeWord, customClassifier, MAX_WAKE_WORD_BYTES, WakeWordError } from './wake-word.mjs';
import { createVoiceIntent } from './voice-intent.mjs';
import { createJevIntent } from './jev-intent.mjs';
import { createMishearingLog } from './voice-mishearings.mjs';
import { createReader, MAX_BODY_BYTES, ReaderError } from './reader.mjs';
import { createAi, createItemContext } from './ai-chat.mjs';
import { createMailContext } from './ai-mail.mjs';
import { createMailMcp } from './ai-mail-mcp.mjs';
import { runInWorker } from './reader-worker.mjs';
import { createCalendar } from './calendar.mjs';
import { createHud } from './hud.mjs';
import { createHudChanges } from './hud-changes.mjs';
import { AiError } from './ai-engines.mjs';
import { MAX_FILE_BYTES as MAX_UPLOAD_BYTES } from './reader-folder.mjs';
import { MAX_EXPORT_IMAGE_BYTES } from './reader-export.mjs';
import { MAX_LINK_BODY_BYTES, MAX_PAGE_BODY_BYTES, MAX_PAGE_FORM_BYTES, RESULT_PAGE_CSP, resultPage } from './reader-page.mjs';
import { serveShare } from './share-app.mjs';
import { matchesWords, pageOf, readSearch, resultCache, SearchError, snippetOf } from './search.mjs';
import { SLASH_AGENTS, slashCommandCache, terminalFolder } from './slash-commands.mjs';
import { createWidget, readWidgetConfig } from './widget.mjs';
import { createLocalCloudAi, LocalCloudError } from './local-cloud-ai.mjs';
import { createLocalCloudDispatch, localCloudAgents } from './local-cloud-dispatch.mjs';
import { BRIDGE_VERSION } from './version.mjs';
import { createWatch, handleWatch } from './watch.mjs';
import { decodeWatchAudio, watchFfmpeg } from './watch-audio.mjs';
import { WATCH_KEY_FILE, watchKey } from './watch-key.mjs';
import { createEvenAgent, EVEN_AGENT_KEY_FILE, isEvenAgentPath } from './even-agent.mjs';
import { createWatchPhotos } from './watch-photo.mjs';
import { createPublicImageListener, readPublicImagesConfig } from './watch-public-img.mjs';
import { createMarkets, MarketsError } from './markets.mjs';
import { analysisShareRoutes, ANALYSIS_INPUT_LIMIT } from './analysis-share.mjs';

const here = fileURLToPath(new URL('.', import.meta.url));
const DIST = join(here, '../app/dist');
const PORT = Number(process.env.PORT || 8787);
const HOST = process.env.HOST || '127.0.0.1';
// config.json(共有の既定値)に config.local.json(各自の環境・git 管理外)を上書きする
const config = JSON.parse(readFileSync(join(here, 'config.json'), 'utf8'));
const localFile = join(here, 'config.local.json');
const local = existsSync(localFile) ? JSON.parse(readFileSync(localFile, 'utf8')) : {};
// Local or cloud AI (2026-12-05): filled in createBridge; imaging reads the image row through this.
const localCloudGate = { choice: async () => 'local', read: null, model: null };
// Images on the glasses (2026-11-27): ffmpeg from PATH, `ffmpegPath`, or the Chat voice set-up's path.
// visionModel overrides capability-based Ollama discovery for local picture reading.
const imaging = createImaging({ ffmpeg: local.ffmpegPath ?? local.beeper?.ffmpegPath,
  model: local.visionModel,
  imageChoice: () => localCloudGate.choice(),
  imageModel: engine => localCloudGate.model?.(engine),
  cloudRead: (engine, png, model) => localCloudGate.read ? localCloudGate.read(engine, png, model)
    : Promise.reject(Object.assign(new Error('engine unavailable'), { code: 'engine unavailable', status: 503 })) });
Object.assign(config, local);

function authorized(req, token) {
  const got = Buffer.from(req.headers.authorization?.replace(/^Bearer /, '') || '');
  const want = Buffer.from(token);
  return got.length === want.length && timingSafeEqual(got, want);
}

async function installed(cmd) {
  return !!executable(cmd);
}

// This Windows fork always serves English, including legacy ?lang=ja URLs.
const L = {
  en: {
    unknownUsage: 'usage unknown', unavailable: 'unavailable', weekLimit: 'weekly limit ({0})', sessionLimit: '5h limit ({0})',
    week: 'week', notInstalled: 'not installed', noMenu: 'No choice menu on screen',
    dialog: 'a confirmation dialog is open', notReady: 'the agent did not become ready',
  },
};
const langOf = (q) => (q?.get('lang') === 'ja' ? 'ja' : 'en');
const msg = (lang, key, ...a) => L[lang][key].replace(/\{(\d)\}/g, (_, i) => a[i]);
// Accept English strings and legacy localized objects containing an en value.
const pick = (v, lang) => (typeof v === 'string' ? v : v.en ?? '');

function limitSummary(rl, lang) {
  if (!rl) return { ok: true, note: msg(lang, 'unknownUsage') };
  if (rl.status === 'unavailable') return { ok: false, note: msg(lang, 'unavailable') };
  const s = rl.session?.usedPercent;
  const w = rl.weekly?.usedPercent;
  if (w >= 100) return { ok: false, note: msg(lang, 'weekLimit', rl.weekly.resetDescription) };
  if (s >= 100) return { ok: false, note: msg(lang, 'sessionLimit', rl.session.resetDescription) };
  const parts = [s != null && `5h ${s}%`, w != null && `${msg(lang, 'week')} ${w}%`].filter(Boolean);
  return { ok: true, note: parts.join(' ') || msg(lang, 'unknownUsage') };
}

async function providers(q, orca) {
  const lang = langOf(q);
  const limits = await orca.usage().catch(() => ({}));
  return Promise.all(
    config.agents.filter(a => a.id === 'codex').map(async (a) => {
      const has = await installed(a.command);
      const lim = limitSummary(limits[a.id], lang);
      return { id: a.id, models: a.models, ok: has && lim.ok, note: has ? lim.note : msg(lang, 'notInstalled') };
    }),
  );
}

const MAX_AUDIO = 16000 * 2 * 90; // 90秒分

// Reads a request body of at most `max` bytes. Past the limit it stops reading, pauses the request and rejects,
// but leaves the connection open (2026-12-04, task flaky-tests): the caller's answer (413) then still reaches the
// client, and respond() below throws the rest of the body away before the connection closes. The earlier
// `for await` loop destroyed the socket on the way out of the loop, so a body past the limit always ended in a
// reset instead of the answer.
function raw(req, max) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let n = 0;
    const settle = (error, value) => {
      req.off('data', onData);
      req.off('end', onEnd);
      req.off('error', onError);
      req.off('close', onClose);
      if (error) reject(error);
      else resolve(value);
    };
    function onData(chunk) {
      n += chunk.length;
      if (n > max) {
        req.pause();
        settle(new Error('too large'));
        return;
      }
      chunks.push(chunk);
    }
    function onEnd() { settle(null, Buffer.concat(chunks)); }
    function onError(error) { settle(error); }
    // 'close' before 'end': the client went away mid-body (after a normal 'end', settle has already run).
    function onClose() { settle(new Error('aborted')); }
    req.on('data', onData);
    req.on('end', onEnd);
    req.on('error', onError);
    req.on('close', onClose);
  });
}

async function body(req) {
  if (req.headers['content-type'] === 'application/octet-stream') return raw(req, MAX_AUDIO);
  const s = (await raw(req, 64 * 1024)).toString('utf8');
  return s ? JSON.parse(s) : {};
}

// keptValue (2026-12-04, capabilities after a pause): stale-while-revalidate for a probe whose last answer is good
// enough for now. The first get() waits for a load; later ones answer the kept value at once and, when it is older
// than maxAgeMs, start one background load (shared while in flight). A failed load keeps the last value and is
// tried again on the next get(); a failed first load rejects that get(). The value is right again within one load.
function keptValue(load, maxAgeMs) {
  let value, loaded = false, loadedAt = -Infinity, pending;
  function refresh() {
    pending ??= Promise.resolve().then(load).then(next => {
      value = next;
      loaded = true;
      loadedAt = Date.now();
      return next;
    }).finally(() => { pending = undefined; });
    return pending;
  }
  return () => {
    if (!loaded) return refresh();
    if (Date.now() - loadedAt >= maxAgeMs) void refresh().catch(() => { /* Keep the last value. */ });
    return Promise.resolve(value);
  };
}

// orcaSnapshotMs: how long one Orca listing serves GET /api/threads and the other Coding routes (tests pass less).
function codingRoutes(agents, orca, orcaSnapshotMs = 3_000) {
  let listing, listedAt = -Infinity, pending;
  const slashCommands = slashCommandCache();
  async function loadOrca() {
    const excluded = new Set();
    let worktrees = [];
    const threads = await orca.listThreads({ timeoutMs: 2_500, onBindings: bindings => {
      for (const { provider, id } of bindings) excluded.add(localAgentKey(provider, id));
    }, onWorktrees: list => { worktrees = list; } }).catch(() => null);
    listing = { available: !!threads, threads: threads || [], excluded, worktrees: threads ? worktrees : [] };
    listedAt = Date.now();
    return listing;
  }
  function orcaSnapshot(fresh = false) {
    if (!fresh && Date.now() - listedAt < orcaSnapshotMs) return listing;
    return pending ??= loadOrca().finally(() => { pending = null; });
  }
  // Coding list freshness (2026-12-04): rows carry agent state (working / waiting / needsYouAt /
  // finishedAt) that the glasses show and the notices use. Acceptable: answer from a listing at most
  // orcaSnapshotMs old (a few seconds; the app's Coding list polls every 3 s) while one refresh runs —
  // the next read gets the new listing. Not acceptable: a state that stays wrong until another user
  // action, or waiting for two sequential slow halves after a pause. First call after start still waits.
  function orcaListing() {
    if (listing && Date.now() - listedAt >= orcaSnapshotMs) {
      void orcaSnapshot();
      return Promise.resolve(listing);
    }
    return Promise.resolve(orcaSnapshot());
  }
  // Capabilities' Orca flag (2026-12-04): the last listing's answer at once; a listing older than the snapshot
  // starts one in the background (shared with GET /api/threads), so the flag is right again after that listing.
  // Before, capabilities after a 12-30 s pause waited for the listing (~1 s; capabilities 1.27-1.46 s). Only the
  // first call, before any listing, waits. loadOrca never rejects (a failed listing reads as unavailable).
  function orcaKnown() {
    if (!listing) return Promise.resolve(orcaSnapshot()).then(snapshot => snapshot.available);
    void orcaSnapshot();
    return Promise.resolve(listing.available);
  }
  const board = createOrcaBoard(orca, orcaListing, orcaSnapshotMs);
  const readThread = handle => isLocalAgent(handle)
    ? agents.read(handle).then(history => ({ ...history, menu: null, progress: '' }))
    : orca.readThread(handle);
  const readHistory = handle => isLocalAgent(handle) ? agents.read(handle) : orca.readHistory(handle);
  const sendToThread = (handle, text, enter) => isLocalAgent(handle)
    ? agents.send(handle, text, async () => (await orcaSnapshot(true)).excluded)
    : orca.sendToThread(handle, text, enter);
  // Start the process scan beside the Orca listing (it does not need excluded). Filter local rows with
  // this listing's excluded set so an Orca session never also appears as a local-agent row, even when
  // the process half is older than the Orca half (or the reverse while a refresh runs).
  const listThreads = async ({ fresh = false, waitForSnapshot = false } = {}) => {
    const processReady = agents.prepareProcesses();
    const snapshot = fresh || waitForSnapshot ? orcaSnapshot(fresh) : orcaListing();
    const [{ threads, excluded, worktrees, available }] = await Promise.all([snapshot, processReady]);
    if (fresh && !available) throw Object.assign(new Error('Orca unavailable'), { code: 'orca-unavailable' });
    return [...threads, ...await agents.list(excluded, worktrees)].sort((a, b) => (b.lastOutputAt || 0) - (a.lastOutputAt || 0));
  };
  async function requireNoMenu(handle) {
    // A Claude Code question dialog too narrow to read (dialog: true) refuses typed text as well: its free-text
    // row takes a reply only through POST /api/choice with the reviewed text (worker coding-ask-dialog).
    const snapshot = isLocalAgent(handle) ? null : await readThread(handle);
    if (snapshot && ((snapshot.menu && snapshot.menu.kind !== 'text') || snapshot.dialog)) {
      throw Object.assign(new Error('Use the current question choices, not a text reply'), { code: 'menu-open' });
    }
  }
  // Search (2026-12-02; bridge/search.mjs): Enter on a Ctrl+F query in the Coding list. The app sends the
  // handles of the sessions its list shows (its agent, workspace and Sessions filters applied), newest output
  // first, at most CODING_SEARCH_SESSIONS; the bridge reads each one's saved conversation the way the reader
  // does (GET /api/history: the transcript, or Orca's bounded scrollback), three at a time, and stops at
  // CODING_SEARCH_MS: `searched` and `of` then say how many were read. A handle the bridge does not list now
  // is skipped. Results keep the app's order. Reads only: no terminal input, no transcript write.
  const CODING_SEARCH_SESSIONS = 30, CODING_SEARCH_MS = 8_000, CODING_SEARCH_PARALLEL = 3;
  const searches = resultCache();
  async function searchSessions(words, handles) {
    const listed = new Map((await listThreads()).map(t => [t.handle, t]));
    const wanted = handles.filter(handle => listed.has(handle));
    const deadline = Date.now() + CODING_SEARCH_MS;
    const found = new Array(wanted.length);
    let next = 0, searched = 0;
    const worker = async () => {
      while (next < wanted.length && Date.now() < deadline) {
        const at = next++;
        const handle = wanted[at];
        const title = String(listed.get(handle).title ?? '');
        let text = '';
        try {
          const history = await before(readHistory(handle), deadline);
          if (!history) continue; // the budget ran out while this one was read: not counted as searched
          text = String(history.text ?? '');
        } catch { /* An unreadable session is searched by its title only. */ }
        searched++;
        if (matchesWords(`${title}\n${text}`, words)) found[at] = { handle, snippet: snippetOf([text, title], words) };
      }
    };
    await Promise.all(Array.from({ length: CODING_SEARCH_PARALLEL }, worker));
    return { hits: found.filter(Boolean), searched, of: wanted.length };
  }
  const routes = {
    'GET /api/threads': () => listThreads(),
    'GET /api/threads/search': async q => {
      const { words, page, size } = readSearch(q, () => new SearchError('bad request'));
      const raw = q.get('handles') ?? '';
      if (raw.length > CODING_SEARCH_SESSIONS * 400) throw new SearchError('bad request');
      const handles = [...new Set(raw.split(',').filter(Boolean))];
      if (!handles.length || handles.length > CODING_SEARCH_SESSIONS ||
          handles.some(handle => handle.length > 300 || /[\u0000-\u001f\u007f]/u.test(handle))) throw new SearchError('bad request');
      const { hits, searched, of } = await searches.get(JSON.stringify([words, handles]), () => searchSessions(words, handles), page === 0);
      return pageOf(hits, page, size, { searched, of, ...(searched < of && { partial: true }) });
    },
    // The '/' picker (2026-12-03; bridge/slash-commands.mjs): the slash commands of one Coding session, read only
    // (names and front-matter descriptions; nothing is sent to the session). Only an Orca terminal running Claude
    // Code or Codex has them: its reply is typed into the agent's own input box (orca.sendToThread), where '/name'
    // runs the command. Every other handle answers no commands: a resumed CLI session ('local:', `claude -p` /
    // `codex exec` with the text on stdin), Hermes ('hermes:', the gateway's prompt.submit) and an Orca chat
    // ('chat:', read-only) would take '/name' as plain text (app/src/slash.ts has the same rule).
    'GET /api/commands': async (q) => {
      const handle = q.get('handle') ?? '';
      if (!handle || handle.length > 300 || /[\u0000-\u001f\u007f]/u.test(handle)) throw new SearchError('bad request');
      if (/^(?:local|hermes|chat|ai):/.test(handle)) return { commands: [] };
      const terminal = await orca.requireLiveTerminal(handle);
      const agent = terminal.agentIdentity;
      if (!SLASH_AGENTS.includes(agent)) return { commands: [] };
      return slashCommands(agent, terminalFolder(terminal));
    },
    'GET /api/activity': (q) => {
      const handle = q.get('handle');
      return isLocalAgent(handle) ? agents.activity(handle) : orca.activity(handle);
    },
    'GET /api/thread': (q) => readThread(q.get('handle')),
    'GET /api/history': q => readHistory(q.get('handle')),
    // An image pasted into a Claude or Codex session, by its [Image N] number in the history.
    // Not cached: a /clear restarts the numbering on the same terminal.
    // The app left the picture viewer (2026-11-28): stop the model's background readings
    // (prefetched AI Readout and AI Labels of the chart that was open).
    // A page the glasses rejected (worker page-limits, 2026-12-08): the app's one-line description, sizes only.
    // Behind the pairing token like every /api/ route; characters outside a plain set are replaced and the line is
    // capped, so a stray text can never reach the log.
    'POST /api/diag/page': (_q, b) => {
      const raw = String(b?.line ?? '').slice(0, 600);
      const line = raw.startsWith('Stock decision ') || raw.startsWith('Stock lookup ')
        ? raw.replace(/[^\p{L}\p{M}\p{N} :=,;|()#/_.>\[\]·'’&-]/gu, '?')
        : raw.replace(/[^A-Za-z0-9 :=,;|()#/_.>\[\]·-]/g, '?');
      console.log(`[app] ${line}`);
      return { ok: true };
    },
    'POST /api/image/idle': () => { imaging.idle(); return { ok: true }; },
    'GET /api/history/image': (q) => {
      const index = Number(q.get('index'));
      if (!Number.isSafeInteger(index) || index < 1) throw new ImageError('bad request', 400);
      const handle = q.get('handle');
      return imaging.render(null, () => isLocalAgent(handle) ? agents.image(handle, index) : orca.readHistoryImage(handle, index),
        readView(key => q.get(key)));
    },
    'POST /api/choice': (_q, b) => {
      if (isLocalAgent(b.handle)) throw new Error('Local CLI sessions do not expose terminal choices.');
      // text: only for the 'Type something' row of Claude Code's question dialog, the reviewed answer to type.
      if (b.text !== undefined && typeof b.text !== 'string') throw new Error('bad text');
      return orca.choose(b.handle, b.menuId, b.value, b.text);
    },
    'GET /api/replies': (q) => config.replies.filter(r => r.enter).map((r) => pick(r.label, langOf(q))),
    'POST /api/reply': async (q, b) => {
      const lang = langOf(q);
      const r = config.replies.filter(r => r.enter)[b.index];
      if (!r) throw new Error('unknown reply');
      const text = pick(r.text, lang);
      await requireNoMenu(b.handle);
      await sendToThread(b.handle, text, r.enter);
      return { sent: pick(r.label, lang) };
    },
    // 音声入力: 文字起こしと、確認後の自由文送信
    // Local or cloud AI fills the real handler in createBridge (defaults stay local CPU Whisper).
    'POST /api/transcribe': async (q, pcm) => ({ text: pcm.length ? await transcribe(pcm, langOf(q)) : '' }),
    'POST /api/say': async (_q, b) => {
      await requireNoMenu(b.handle);
      const text = String(b.text || '').trim();
      if (!text || text.length > 2000) throw new Error('bad text');
      await sendToThread(b.handle, text, true);
      return { sent: text };
    },
    'GET /api/usage': () => orca.usage(),
    'GET /api/coding/board': () => board.read(),
    'POST /api/coding/board/move': (_q, input) => board.move(input),
    'GET /api/providers': async (q) => (await orcaSnapshot()).available ? providers(q, orca) : [],
    // Orca のフォルダ(非git)は CLI で名前を引けないため config で明示する
    'GET /api/workspaces': async () => [...(config.workspaces || []), ...((await orcaSnapshot()).available
      ? await orca.listWorkspaces().catch(() => []) : [])],
    'GET /api/prompts': (q) => config.prompts.map((p) => pick(p.label, langOf(q))),
    'POST /api/session': async (q, b) => {
      const lang = langOf(q);
      const agent = config.agents.find((a) => a.id === b.agent);
      const prompt = config.prompts[b.prompt];
      if (!agent || agent.id !== 'codex' || !prompt || !agent.models.includes(b.model)) throw new Error('Only Codex sessions are enabled');
      if (!(await orcaSnapshot()).available) throw new Error('Starting a new session requires Orca.');
      const command = b.model === 'default' ? agent.command : `${agent.command} --model ${b.model}`;
      const r = await orca.startSession({ workspaceId: b.workspaceId, command, prompt: pick(prompt.text, lang) });
      return r.reason ? { ...r, reason: msg(lang, r.reason) } : r;
    },
  };
  // orcaRows (2026-12-04, the Dashboard Widget): Orca's session rows from the same 3 s snapshot, or null when Orca
  // did not answer (the Widget then shows '-' and keeps its notices; an empty list would read as 'all closed').
  const orcaRows = async () => { const snapshot = await orcaSnapshot(); return snapshot.available ? snapshot.threads : null; };
  return { routes, listThreads, readHistory, orcaAvailable: async () => (await orcaSnapshot()).available, orcaKnown, orcaRows,
    peekOrcaRow: handle => listing?.threads.find(row => row.handle === handle),
    summaryThreads: () => listThreads({ fresh: true }) };
}

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
const activityTrace = new Map();

export function createBridge({
  token = process.env.EHO_TOKEN || secrets.token(),
  mailConfig = local.mail, beeperConfig = local.beeper, privateHosts = local.privateHosts, mailOptions, beeperOptions, analysisShareOptions,
  relayConfig = null, identity,
  localAgentsConfig = config.localAgents, localAgentsOptions,
  // The Reader (2026-11-30) is on unless config.local.json has reader.enabled false. Folder intake
  // starts only with startReader (the bridge's own start below), so tests never watch a real folder.
  readerConfig = local.reader, readerOptions, startReader = false, aiOptions,
  // HUD Desk Personal (2026-12-04, bridge/widget.mjs, docs/personal-build.md): off unless config.local.json has
  // widget.enabled true. Tests pass widgetConfig and widgetOptions (key file, state folder, fake sources).
  widgetConfig = config.widget, widgetOptions = {},
  // warmCaches (2026-12-04): at listen, in the background, load each mail account's lists and the capabilities
  // probes (the bridge's own start below). Off by default so tests count only the Gmail and Ollama calls their
  // requests make.
  warmCaches = false,
  // Tests only: a fake Orca client (bridge/orca.mjs's listThreads and friends) and a shorter Orca snapshot.
  orcaClient = o, orcaSnapshotMs,
  // Local or cloud AI (2026-12-05): settings file, GPU probes and cloud dispatch. Tests pass localCloudOptions.
  localCloudOptions = {},
  // Tests can provide a temporary key file, a fixture clock and a fake speech engine.
  watchOptions = {},
  // Only the bridge entry point supplies the real key path. Tests pass a temporary file.
  evenAgentOptions,
  // HUD Watch public image listener (2026-12-09): off unless watch.publicImages is set. Tests pass the block
  // through watchOptions.publicImages. Only the bridge's own start (below) passes config.local.json /
  // config.json watch: as a default, every test bridge and script read the live block once it was set and
  // tried to bind its port (8789, busy under the running bridge), logging a bind failure into their logs.
  watchConfig = null,
  // Markets (2026-12-10, bridge/markets.mjs, docs/markets.md): off unless given a config. Only the bridge's own start
  // (below) passes config.local.json `markets` (default {}): a test bridge must not look for Python or blpapi. Tests
  // pass marketsOptions.providers (fake providers) and marketsOptions.dir (a temporary settings folder).
  marketsConfig = null, marketsOptions = null,
  wakeWordFactory = createWakeWord, voiceIntent = createVoiceIntent(), jevIntent = createJevIntent(),
  mishearingLog = createMishearingLog(),
} = {}) {
  const agents = createLocalAgents(localAgentsConfig, localAgentsOptions);
  const { routes, listThreads, readHistory, orcaAvailable, orcaKnown, orcaRows, peekOrcaRow, summaryThreads } =
    codingRoutes(agents, orcaClient, orcaSnapshotMs);
  const settings = readMailConfig(mailConfig);
  const mail = settings && createMail(settings, { imaging, ...mailOptions });
  const beeperSettings = readBeeperConfig(beeperConfig);
  const chat = beeperSettings && createBeeper(beeperSettings, { imaging, ...beeperOptions });
  const analysisShare = analysisShareRoutes({ chat, mail, ...analysisShareOptions });
  const privateHostAllowed = allowPrivateHost(privateHosts);
  const evenAgent = evenAgentOptions && createEvenAgent({
    ...evenAgentOptions, privateHostAllowed, raw, send,
    listChats: chat?.routes['GET /api/chat/list'],
    readChat: chat?.routes['GET /api/chat/messages'],
    searchMail: mail?.routes['GET /api/mail/search'],
    gmailAccounts: settings?.accounts.filter(account => account.provider === 'gmail-api').map(account => account.id),
  });
  const markets = marketsConfig || marketsOptions ? createMarkets({ config: marketsConfig ?? {}, ...(marketsOptions ?? {}) }) : null;
  // allowedHost: a 'Send to HUD Desk' bookmark may point only at a host the private-host gate allows.
  const reader = createReader(readerConfig, { imaging, localAgents: localAgentsConfig, allowedHost: host => privateHostAllowed({ host }), ...readerOptions });
  // Google Calendar for AI Chat (2026-12-02, bridge/calendar.mjs): the calendars of the Gmail API accounts after
  // npm run calendar:connect. Tests pass aiOptions.calendar (a module with stubbed Google, or null for none).
  const calendar = aiOptions && ('calendar' in aiOptions ? aiOptions.calendar : createCalendar({ accounts: settings?.accounts ?? [] }));
  const hud = createHud({ calendar, coding: { listThreads, readHistory } });
  hud.routes['GET /api/hud/changes'] = createHudChanges({
    ...(chat && { messages: chat.hudRevision }),
    ...(mail && { mail: mail.hudRevision }),
    coding: async () => {
      const since = Date.now() - 2 * 3600_000;
      return (await listThreads({ waitForSnapshot: true })).map(row => [row.handle, row.lastOutputAt, row.needsYouAt,
        row.finishedAt > since ? row.finishedAt : null, row.title, row.worktreeName, row.workspaceLabel, row.workspaceName]);
    },
  });
  // Mail and messages in AI Chat (2026-12-15, bridge/ai-mail.mjs): search and Gmail drafts in the Email module's mailboxes
  // and Beeper, with a localhost MCP server for the CLI engines. PDF text through the Reader's worker conversion.
  // Tests pass aiOptions.mailContext (or null for none).
  const mailContext = aiOptions && ('mailContext' in aiOptions ? aiOptions.mailContext : (mail || chat) ? createMailContext({
    mail, chat, mcp: createMailMcp({ version: BRIDGE_VERSION }),
    pdfText: bytes => runInWorker('pdfText', { bytes }, { timeoutMs: 60_000 }),
  }) : null);
  const ai = aiOptions && createAi({ readerConfig, localAgents: localAgentsConfig,
    queue: imaging.modelQueue, context: createItemContext({ reader, mail, chat }), ...aiOptions, calendar, mailContext });
  const aiCloudModel = async (engine, modality) => {
    if (!ai?.modelForModality) {
      return { model: null, supports: false, why: 'AI Chat is not available.' };
    }
    return ai.modelForModality(engine, modality);
  };
  // One builder for both consumers (2026-12-06): { claude, codex } booleans for the phone rows and
  // { claudeCommand, codexCommand } as { file, prefix } for spawning. 1.0.200 handed cli()'s bare path string to
  // the dispatch, so Claude/Codex picture reading never started (bridge/local-cloud-dispatch.mjs localCloudAgents).
  const cloudAgents = () => localCloudAgents(localAgentsConfig);
  const localCloudCredentials = async () => {
    if (!ai?.credential) return {};
    const gemini = await ai.credential('gemini');
    const openrouter = await ai.credential('openrouter');
    return { gemini: gemini.key || '', openrouter: openrouter.key || '' };
  };
  const localCloud = createLocalCloudAi({
    pdf: reader && {
      get: () => reader.routes['GET /api/reader/settings'](new URLSearchParams()),
      set: pdfEngine => reader.routes['POST /api/reader/settings'](new URLSearchParams(), { pdfEngine }),
    },
    credentials: localCloudCredentials,
    cloudModel: aiCloudModel,
    openRouterCatalog: () => ai?.openRouterCatalog ? ai.openRouterCatalog() : Promise.resolve(null),
    agents: cloudAgents,
    ollamaVision: () => imaging.localVision().catch(error => ({ code: error.code })),
    markerBusy: () => false,
    ollamaLoaded: async () => {
      try {
        const res = await fetch('http://127.0.0.1:11434/api/ps', { signal: AbortSignal.timeout(1500) });
        if (!res.ok) return [];
        const body = await res.json();
        return (body.models ?? []).map(row => row.name).filter(Boolean);
      } catch { return []; }
    },
    log: line => console.log(line),
    ...localCloudOptions,
  });
  const localCloudDispatch = createLocalCloudDispatch({
    cloudProxy: readerConfig?.cloudProxy,
    credentials: localCloudCredentials,
    cloudModel: async (engine, modality) => {
      if (engine === 'openrouter' && modality === 'audio') return localCloud.openRouterVoiceModel();
      return aiCloudModel(engine, modality);
    },
    agents: cloudAgents,
    proxyOptions: { routeFile: localCloudOptions.routeFile },
    log: line => console.log(line),
    ...localCloudOptions.dispatch,
  });
  localCloudGate.choice = () => localCloud.choice('image');
  localCloudGate.read = localCloudDispatch.readImageCloud;
  localCloudGate.model = localCloudDispatch.imageModel;
  Object.assign(routes, localCloud.routes);
  const whisperTranscribe = localCloudOptions.whisperTranscribe ?? transcribeWithEngine;
  async function voiceTranscribe(q, pcm, timing) {
    if (!pcm.length) return { text: '' };
    const lang = langOf(q);
    const prompt = q?.get('prompt')?.replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ').trim().slice(0, 768);
    const choice = await localCloud.choice('voice');
    const started = Date.now();
    try {
      if (choice === 'gemini' || choice === 'openrouter') {
        const engine = choice === 'gemini' ? 'Gemini (cloud)' : 'OpenRouter (cloud)';
        if (timing) timing.engine = engine;
        try {
          const text = await localCloudDispatch.transcribeCloud(choice, pcm, lang, { quiet: Boolean(timing), ...(prompt && { prompt }) });
          if (!timing) console.log(`local-cloud task=voice choice=${choice} duration=${Date.now() - started}ms`);
          return { text, engine };
        } finally {
          if (timing) timing.inference = Date.now() - started;
        }
      }
      if (timing) timing.engine = 'Whisper';
      const result = await whisperTranscribe(pcm, lang, {
        mode: choice === 'local-gpu' ? 'local-gpu' : 'local-cpu', waitMs: timing ? 5000 : 0, timing, ...(prompt && { prompt }),
      });
      if (!timing) console.log(`local-cloud task=voice choice=${choice} duration=${Date.now() - started}ms`);
      return result;
    } catch (error) {
      if (!timing) console.log(`local-cloud task=voice choice=${choice} failed duration=${Date.now() - started}ms`);
      throw error;
    }
  }
  routes['POST /api/transcribe'] = async (q, pcm) => {
    const { text } = await voiceTranscribe(q, pcm);
    return { text };
  };
  const keyPath = watchOptions.keyFile ?? WATCH_KEY_FILE;
  const keyFile = watchKey(keyPath);
  const ffmpeg = watchOptions.ffmpeg ?? (() => watchFfmpeg(local.ffmpegPath) || watchFfmpeg(beeperSettings?.speech.ffmpeg));
  const englishAvailable = watchOptions.englishAvailable ?? (async () => {
    const choice = await localCloud.choice('voice');
    if (choice === 'local-cpu') return voiceAvailable();
    if (choice === 'local-gpu' && !existsSync(WHISPER_SERVER)) return false;
    return localCloud.voiceReady();
  });
  const englishTranscribe = watchOptions.englishTranscribe ??
    ((pcm, timing) => voiceTranscribe(new URLSearchParams({ lang: 'en' }), pcm, timing));
  const watchSpeech = chat?.watchSpeech;
  const funAsrAvailable = () => Boolean(watchSpeech?.transcribePcm && watchSpeech.available?.());
  const watchLog = watchOptions.log ?? console.log;
  const warmFailed = () => watchLog('[watch] speech warm-up failed');
  const warmWatchSpeech = () => {
    if (!watchSpeech?.warmForWatch) return;
    // Give the request its turn before checking executables and starting the process.
    setImmediate(async () => {
      try { await watchSpeech.warmForWatch(); }
      catch { warmFailed(); }
    });
  };
  // HUD Watch chat photos (2026-12-08, bridge/watch-photo.mjs): the same ffmpeg as the watch's dictation. Tests can
  // replace the conversion (watchOptions.photoConvert) and use the fixture clock for the link lifetime.
  const watchPhotos = createWatchPhotos({ ffmpeg, now: watchOptions.now,
    ...(watchOptions.photoConvert && { convert: watchOptions.photoConvert }) });
  const watchRoutes = createWatch({
    coding: routes, chat, codingAvailable: orcaKnown, summaryThreads, now: watchOptions.now, photos: watchPhotos,
    threadRevision: orcaClient.watchThreadRevision, peekThreadRow: peekOrcaRow,
    decode: (bytes, fmt) => decodeWatchAudio(ffmpeg(), bytes, fmt),
    async availableLanguages() {
      if (!ffmpeg()) return [];
      const english = await before(Promise.resolve().then(englishAvailable).catch(() => false), Date.now() + 2500);
      return [...(english ? ['en'] : []), ...(funAsrAvailable() ? ['yue', 'auto'] : [])];
    },
    async transcribe(pcm, lang, timing) {
      if (lang === 'en') return englishTranscribe(pcm, timing);
      if (!funAsrAvailable()) throw new Error('Chat speech setup required');
      timing.engine = FUNASR_ENGINE;
      const result = await watchSpeech.transcribePcm(pcm, lang, timing);
      if (typeof result?.text !== 'string' || !result.language) throw new Error('Chat speech inference failed');
      return { ...result, engine: FUNASR_ENGINE };
    },
  });
  const watch = (req, res, url, key) => handleWatch(req, res, url, watchRoutes[key], {
    authorized: req => authorized(req, token) || keyFile.check(req.headers.authorization?.match(/^Bearer (\S+)$/i)?.[1] ?? ''),
    privateHostAllowed, raw, send, log: watchOptions.log, image: token => watchPhotos.take(token),
    imagePeek: token => watchPhotos.peek(token),
    onAuthorized: warmWatchSpeech,
  });
  // Second listener for Funnel (image route only). Off by default; bind failure leaves the main bridge running.
  const publicImages = readPublicImagesConfig(watchOptions.publicImages ?? watchConfig?.publicImages);
  const publicImagesLog = watchOptions.log ?? console.log;
  const publicImageListener = createPublicImageListener(watchPhotos, publicImages, {
    log: publicImagesLog, now: watchOptions.now ?? Date.now,
  });
  // The Dashboard Widget and glasses notifications (2026-12-04). Its counts are the phone lists' own row-0 counts,
  // read in-process through the module routes (read only: nothing is marked read); the calendar is AI Chat's
  // (the calendars switched on in phone Settings > Calendars). Off: null, and nothing is created.
  const widgetSettings = readWidgetConfig(widgetConfig);
  const widget = widgetSettings && createWidget(widgetSettings, { ...widgetOptions, sources: {
    threads: orcaRows,
    chatUnread: chat ? async () => (await chat.routes['GET /api/chat/list'](new URLSearchParams({ page: '0', size: '1' }))).unread : undefined,
    mailUnread: mail ? async () => (await mail.routes['GET /api/mail/threads'](new URLSearchParams({ page: '0', size: '1' }))).unread : undefined,
    calendar: calendar ?? undefined,
    ...widgetOptions.sources,
  } });
  // PDF attachments to the Reader (2026-11-30): the Chat or Email module downloads the attachment
  // (read only: nothing in Beeper or the mailbox changes), the Reader stores and converts it. The
  // routes sit with their module (same token and private-host gate); a Reader error answers in that
  // module's error shape.
  if (reader && chat?.pdf) {
    chat.routes['POST /api/chat/pdf'] = async (_query, body) => {
      const key = chat.pdfKey(body);
      try { return await reader.addFile({ source: 'chat', key, fetch: () => chat.pdf(body) }); }
      catch (error) { throw error instanceof ReaderError ? new BeeperError(error.code, error.status ?? 500) : error; }
    };
  }
  // Send a Reader document to a chat (2026-12-02): { chatId, readerId, text, sendId }. The text is the
  // message the glasses or the phone showed for review; the bridge adds the document's file itself
  // (reader.shareSource: none for a web article, whose text carries its link; else the PDF or the
  // Markdown), read from the library when the send runs. The phone never uploads a document.
  // attach: true (2026-12-02, task share-article-text): a web article too long for the chat goes with its
  // text as a .txt (reader.shareSource textFile); the review named that file. Only a web article with
  // text has one ('nothing to share' otherwise). Without attach a web article sends its text alone.
  if (reader && chat?.share) {
    chat.routes['POST /api/chat/share'] = async (_query, body) => {
      const keys = body && typeof body === 'object' && !Array.isArray(body) ? Object.keys(body).sort().join() : '';
      if ((keys !== 'chatId,readerId,sendId,text' && !(keys === 'attach,chatId,readerId,sendId,text' && body.attach === true)) ||
          typeof body.readerId !== 'string') {
        throw new BeeperError('bad request', 400);
      }
      const asBeeper = error => error instanceof ReaderError ? new BeeperError(error.code, error.status ?? 500) : error;
      return chat.share({ chatId: body.chatId, sendId: body.sendId, text: body.text, file: async () => {
        try {
          const source = await reader.shareSource(body.readerId);
          const file = body.attach ? source.textFile : source.file;
          if (body.attach && !file) throw new BeeperError('nothing to share', 409);
          return file ? { name: file.name, mimeType: file.mimeType, bytes: await file.read() } : null;
        } catch (error) { throw asBeeper(error); }
      } });
    };
  }
  if (reader && mail?.pdf) {
    mail.routes['POST /api/mail/pdf'] = async (_query, body) => {
      const key = mail.pdfKey(body);
      try { return await reader.addFile({ source: 'mail', key, fetch: () => mail.pdf(body) }); }
      catch (error) { throw error instanceof ReaderError ? new MailError(error.code, error.status ?? 500) : error; }
    };
  }
  // These advertise view support. A local dependency failing at run time is shown in the view,
  // so the user can see the cause and retry without reconnecting the glasses.
  // Independent awaits run together (2026-12-04): a cold serial path stacked imaging + AI engines + Orca +
  // chat features + reader proxy into multi-second capabilities; Promise.all keeps wall time near the slowest.
  // Kept values (2026-12-04, after beta 1.0.174): after a pause, capabilities still waited 1.27-1.46 s for the Orca
  // listing (3 s snapshot, ~1 s `orca` call), and past a minute for Chat translation's Ollama check
  // and past 30 s for the proxy route files. Each now answers its
  // last value and reloads in the background (keptValue, orcaKnown); only the first call after a start waits.
  const keptChatFeatures = chat?.features ? keptValue(() => chat.features(), 60_000) : null;
  const keptCloudProxy = reader ? keptValue(() => reader.cloudProxy(), 30_000) : null;
  const capabilities = async () => {
    const [aiEngines, orcaOn, chatFeatures, readerCloudProxy, marketsInfo, readerNews, evenAgentOn] = await Promise.all([
      ai ? ai.available().catch(() => []) : Promise.resolve([]),
      orcaKnown(),
      keptChatFeatures ? keptChatFeatures() : Promise.resolve(undefined),
      keptCloudProxy ? keptCloudProxy() : Promise.resolve(undefined),
      markets ? markets.capabilities().catch(() => null) : Promise.resolve(null),
      reader?.newsFeeds().catch(() => 0),
      evenAgent ? evenAgent.configured() : Promise.resolve(false),
    ]);
    const images = imaging.available();
    return { voice: voiceAvailable(), images, imageRead: images, imageLabels: images,
      // localCloudAi (2026-12-05): GET/POST /api/local-cloud-ai (Local or cloud AI in phone Settings).
      localCloudAi: true,
      bridgeVersion: BRIDGE_VERSION,
      modules: ['coding', ...(mail ? ['email'] : []), ...(chat ? ['chat'] : []), ...(reader ? ['reader'] : []), ...(aiEngines.length ? ['ai'] : []),
        ...(marketsInfo ? ['markets'] : [])],
      // markets (2026-12-10; bridge/markets.mjs): { providers: [{ id, name, source, delayNote, where }] } and the
      // /api/markets/* routes. Absent when no provider is usable on this PC (no Python with blpapi) or markets.enabled
      // is false; bridges before it omit it, and the app offers no Markets module.
      ...(marketsInfo && { markets: marketsInfo }),
      ...(ai && { ai: aiEngines, aiChatEngine: true,
      // aiPage and aiTools (2026-12-18): Ask AI from a page (item kind 'page' with its text) and the Claude/Codex tool
      // switches (POST /api/ai/chats/<id>/tools, settings.tools).
      aiPage: true, aiTools: true }),
      // aiCalendar (2026-12-02): GET/POST /api/ai/calendar, a chat's Calendar switch and the event review routes.
      // Bridges before it omit the field, and the app offers no Calendars section or Calendar switch.
      ...(ai?.calendar && { aiCalendar: true }),
      // aiMail (2026-12-15): a chat's Mail and messages switch (POST /api/ai/chats/<id>/mail) and its Settings default.
      ...(ai?.mail && { aiMail: true }),
      // hudAgenda (2026-12-11): GET /api/hud/agenda (the HUD home's agenda list, bridge/hud.mjs). Bridges before it omit
      // the field, and the HUD dims its agenda list.
      ...(hud.routes['GET /api/hud/agenda'] && { hudAgenda: true }),
      hudCodingMessages: true,
      hudChanges: true,
      // evenAgent (2026-12-15; bridge/even-agent.mjs): the private Hey Even pilot has a key. Absent otherwise and on
      // bridges before it; the glasses' '?' voice page then leaves out the Hey Even section.
      ...(evenAgentOn && { evenAgent: true }),
      orca: orcaOn, codingBoard: !!(orcaOn && orcaClient.readBoardWorkspaces), localAgents: agents.capabilities(),
      // search (2026-12-02; bridge/search.mjs): the modules whose content Enter on a list's Ctrl+F query can
      // search (GET /api/<module>/search). Bridges before it omit the field; the app then says to update the
      // bridge and keeps the list's own find.
      search: ['coding', ...(mail ? ['email'] : []), ...(chat?.search ? ['chat'] : []), ...(reader ? ['reader'] : []), ...(ai ? ['ai'] : [])],
      // codingSort (2026-12-02): the Coding orders this bridge's GET /api/threads rows support; 'activity'
      // = Orca rows carry needsYouAt / finishedAt (bridge/activity.mjs agentAttention). Bridges before it omit
      // the field, and the app does not offer Agent activity.
      codingSort: ['recent', 'activity'],
      // slashCommands (2026-12-03): GET /api/commands lists the slash commands of an Orca terminal running one of
      // these agents (the glasses' '/' picker). Bridges before it omit the field, and the app offers no picker.
      slashCommands: [...SLASH_AGENTS],
      // widget (2026-12-04): GET /api/widget/key exists; the phone page stores the key for the Dashboard Widget of
      // HUD Desk Personal. Absent while widget.enabled is off (the default), and the app then makes no widget call.
      ...(widget && { widget: true }),
      ...(chatFeatures && { chatFeatures }),
      // chatTranslateTargets (2026-12-11): the target language tags POST /api/chat/translate takes in `target`.
      // Bridges before it omit the field, and the app offers English only (and omits `target`).
      ...(chat?.translateTargets && { chatTranslateTargets: [...chat.translateTargets] }),
      // chatShare (2026-12-02): POST /api/chat/share-image, and POST /api/chat/share with the Reader:
      // a document or the glasses picture sent to a chat (one message, once per sendId).
      ...(chat?.share && { chatShare: true }),
      // chatSort (2026-12-02): the orders GET /api/chat/list takes as ?sort= ('recent', 'unread'); it sorts
      // before paging. Bridges before it omit the field, and the app does not offer Unread first.
      ...(chat?.sorts && { chatSort: [...chat.sorts] }),
      // readerArchive (2026-11-30): this bridge has POST /api/reader/refetch and /api/reader/archive.
      // readerPage (2026-11-30): this bridge takes pages from the 'Send to HUD Desk' bookmark.
      // readerLink (2026-12-04): POST /api/reader/link, the share target under /share/ and the `setup` field of
      // GET/POST /api/reader/bookmarklet (the Android share sheet and the desktop extension).
      // readerDelete (2026-11-30): POST /api/reader/delete (the library and a folder file's Recycle Bin).
      // readerFiles (2026-11-30): PDFs from Chat and Email attachments, uploads, GET /api/reader/item.
      // readerPdfEngines (2026-11-30): the 'PDF conversion' settings this bridge takes now (local, text,
      // ask, and claude/codex while their CLI is on the PC); its presence means GET/POST
      // /api/reader/settings and the 'waiting' status exist.
      // readerCloudProxy (2026-11-30): { proxy: 'host:port' | null, from: 'config'|'claude-settings'|'none',
      // invalid? }: the proxy Claude and Codex conversions go through (never its credentials).
      // readerExport (2026-12-01): 'Save on the PC': GET/POST /api/reader/exports, POST /api/reader/export
      // and /api/reader/export-image (bridge/reader-export.mjs).
      // readerLibrary (2026-12-05): library folders: GET/POST /api/reader/library, GET /api/reader/browse,
      // POST /api/reader/open, GET /api/reader/recent, and `length` in POST /api/reader/position (bridge/reader-library.mjs).
      ...(reader && { readerEngines: reader.engines(), readerArchive: true, readerPage: true, readerLink: true, readerDelete: true, readerFiles: true,
        readerPdfEngines: reader.pdfOptions(), readerCloudProxy, readerExport: true, readerLibrary: true,
        // readerPhoneCopy (2026-12-19): POST /api/reader/phone-copy takes a copy saved on the phone with no PC
        // (app/src/reader-paste.ts); the app's sync uploads its phone-only copies only to a bridge that says so.
        readerPhoneCopy: true,
        // readerNews (2026-12-07): News feeds: the number of feeds set (0: no News row); GET /api/reader/news and the rest
        // of bridge/reader-news.mjs. Bridges before it omit the field.
        readerNews }) };
  };
  // Warm the Orca snapshot, the local-agents process table and AI engine list at listen (2026-12-04):
  // cheap for Orca (one listThreads); the process SWR then serves GET /api/threads without a cold
  // PowerShell scan after a pause; the engine SWR serves capabilities without a cold probe.
  // warmCaches (the bridge's own start; 2026-12-04): the capabilities probes (kept values above), so the first phone
  // connect does not wait for Ollama, and each mail account's lists (mail.warm).
  const warmStartup = () => {
    void orcaAvailable();
    ai?.warm?.();
    if (!warmCaches) return;
    // The process table (a PowerShell scan on Windows): only the bridge's own start, so test bridges do not each
    // spawn one; GET /api/threads starts it beside the Orca listing anyway.
    void agents.prepareProcesses();
    if (imaging.available()) void imaging.localVision().catch(() => {});
    void keptChatFeatures?.().catch(() => {});
    void keptCloudProxy?.().catch(() => {});
    markets?.warm();
    mail?.warm();
  };
  const wakeWord = wakeWordFactory({ async warmVoice() {
    const choice = await localCloud.choice('voice');
    if (choice === 'local-cpu' || choice === 'local-gpu') await warmWhisper(choice);
  } });
  routes['POST /api/wake-intent'] = (_q, input) => voiceIntent(input);
  routes['POST /api/wake-intent/jev'] = (_q, input) => jevIntent.decide(input);
  // The speech-error funnel's learning log (docs/voice-commands.md, "Speech errors"): transcript text only, local file.
  routes['POST /api/voice-mishearing'] = (_q, input) => mishearingLog.record(input);
  routes['GET /api/wake-intent/jev/key'] = () => jevIntent.settings();
  routes['POST /api/wake-intent/jev/key'] = (_q, input) => jevIntent.save(input);
  const direct = (req, res) => {
    // Native Even AI uses the private listener only. The relay and public image handlers never get this route.
    if (isEvenAgentPath(req.url)) {
      return evenAgent ? evenAgent(req, res) : send(res, 404, { error: 'not found' });
    }
    return handle(req, res, token, routes, async () => ({
      ...await capabilities(),
      ...(privateHostAllowed(req.headers) && wakeWord.available() &&
        { wakeWord: true, wakeFollowUp: true, wakeWait: true, wakeIntent: true, wakeJev: true, wakeModel: true }),
    }), mail, chat, privateHostAllowed, reader, ai, widget, watch, markets, hud, wakeWord, analysisShare);
  };
  const server = createServer(direct);
  server.once('close', wakeWord.close);
  const origin = relayOrigin(relayConfig);
  if (origin) {
    const pairing = identity ?? relayIdentity();
    // Only traffic authenticated and replay-checked by connectRelay enters this
    // adapter. Internet callers cannot claim a trusted host with an HTTP header.
    const trusted = (req, res) => handle(req, res, token, routes, capabilities, mail, chat, () => true, reader, ai, widget, watch, markets, hud, undefined, analysisShare);
    let stopRelay;
    server.once('listening', async () => {
      try {
        const { connectRelay } = await import('./relay-client.mjs');
        if (server.listening) {
          stopRelay = connectRelay({ origin, identity: pairing,
            dispatch: (meta, bytes) => relayRequest(trusted, token, meta, bytes) });
        }
      } catch {
        console.error('Could not start the outbound relay client. Check the relay setup in docs/relay.md.');
      }
    });
    server.once('close', () => stopRelay?.());
  }
  if (mail) server.once('close', mail.close);
  if (markets) server.once('close', () => markets.close());
  if (chat) server.once('close', chat.close);
  if (reader) {
    reader.attachBrowserWake(server, privateHostAllowed);
    server.once('close', () => reader.close());
    if (startReader) server.once('listening', () => reader.start().catch(() => console.error('[reader] folder intake did not start')));
  }
  server.once('listening', warmStartup);
  if (watchSpeech?.warmForWatch) {
    const keepResident = watchConfig?.speechResident !== false && typeof watchSpeech.setWatchResident === 'function';
    let keyCheck = 0;
    const refreshWatchSpeech = async () => {
      const check = ++keyCheck;
      try {
        const configured = await keyFile.status();
        if (!server.listening || check !== keyCheck) return;
        if (keepResident) watchSpeech.setWatchResident(configured, warmFailed);
        else if (configured) warmWatchSpeech();
      } catch { watchLog('[watch] speech warm-up could not check the watch key'); }
    };
    server.once('listening', () => {
      // The key CLI can create, replace or revoke the file while the bridge is running.
      if (keepResident) watchFile(keyPath, { persistent: false, interval: 1000 }, refreshWatchSpeech);
      void refreshWatchSpeech();
    });
    if (keepResident) server.once('close', () => unwatchFile(keyPath, refreshWatchSpeech));
  }
  if (publicImageListener) {
    // Starts with the main server; tests await watchPublicImagesReady so photo URLs see the origin.
    server.watchPublicImagesReady = new Promise(resolve => {
      server.once('listening', () => {
        void publicImageListener.listen().then(started => {
          server.watchPublicImages = started ? publicImageListener : null;
          resolve(server.watchPublicImages);
        });
      });
    });
    server.once('close', () => { void publicImageListener.close(); });
  } else {
    server.watchPublicImagesReady = Promise.resolve(null);
  }
  server.reader = reader;
  server.watchPublicImages = publicImageListener;
  return server;
}

async function relayRequest(handler, token, { method, path, contentType }, bytes) {
  const bad = { status: 400, contentType: 'application/json', bytes: Buffer.from('{"error":"Invalid relay request"}') };
  if ((method !== 'GET' && method !== 'POST') || typeof path !== 'string' || !path.startsWith('/') ||
      path.startsWith('//') || path.includes('\\') || /[\r\n\t#]/.test(path)) return bad;
  const url = new URL(path, 'http://bridge.invalid');
  if (url.origin !== 'http://bridge.invalid' || (url.pathname !== '/healthz' && !url.pathname.startsWith('/api/'))) return bad;
  if (method === 'POST' && contentType !== 'application/json' && contentType !== 'application/octet-stream') return bad;
  if (method === 'GET' && bytes.length) return bad;
  const req = Object.assign(Readable.from(bytes.length ? [bytes] : []), {
    method, url: url.pathname + url.search,
    headers: { authorization: `Bearer ${token}`, 'content-type': contentType },
  });
  const headers = new Map();
  let result;
  const res = {
    statusCode: 200,
    setHeader(name, value) { headers.set(name.toLowerCase(), value); },
    writeHead(status, values) {
      this.statusCode = status;
      for (const [name, value] of Object.entries(values)) this.setHeader(name, value);
    },
    end(data = '') {
      result = { status: this.statusCode, contentType: headers.get('content-type') ?? 'application/octet-stream',
        bytes: Buffer.from(data) };
    },
  };
  await handler(req, res);
  return result;
}

async function handle(req, res, token, routes, capabilities, mail, chat, privateHostAllowed, reader, ai, widget, watch, markets, hud, wakeWord, analysisShare) {
  const url = new URL(req.url, 'http://x');
  // アプリを別オリジン(固定の置き場所)から開いても呼べるようにする。認証は Bearer なので Cookie は使わない
  res.setHeader('access-control-allow-origin', '*');
  const key = `${req.method} ${url.pathname}`;
  if (url.pathname.startsWith('/api/watch/')) return watch(req, res, url, key);
  // HUD Desk Personal (2026-12-04, bridge/widget.mjs). The Even app's native requests carry no Authorization:
  // GET /api/widget is opened by the widget key in its query, POST /api/notify by a bound glasses SN. The key
  // route takes the pairing token; its browser preflight (OPTIONS) goes to the shared answer below. Off: 404.
  if (url.pathname === '/api/widget' || url.pathname === '/api/notify') {
    return widget ? widget.handle(req, res, url, privateHostAllowed) : send(res, 404, { error: 'not found' });
  }
  if (url.pathname === '/api/widget/key' && req.method !== 'OPTIONS') {
    if (!authorized(req, token)) return send(res, 401, { error: 'unauthorized' });
    return widget ? widget.handle(req, res, url, privateHostAllowed) : send(res, 404, { error: 'not found' });
  }
  if (mail && url.pathname.startsWith('/api/mail/')) {
    return handlePrivate(req, res, url, 'mail', mail.routes[key], token, privateHostAllowed);
  }
  if (url.pathname.startsWith('/api/chat/')) {
    return handlePrivate(req, res, url, 'chat', chat?.routes[key], token, privateHostAllowed);
  }
  if (url.pathname.startsWith('/api/ai/')) {
    return handlePrivate(req, res, url, 'ai', ai?.routeFor(req.method, url.pathname), token, privateHostAllowed);
  }
  // Markets (2026-12-10): the watchlist and Bloomberg data stay on the private network like mail (the Desktop API
  // licence is for the Terminal's own user): same token and private-host gate.
  // The HUD home (2026-12-11, bridge/hud.mjs): the agenda is calendar data, private like mail.
  if (url.pathname.startsWith('/api/hud/')) {
    return handlePrivate(req, res, url, 'hud', hud?.routes[key], token, privateHostAllowed);
  }
  if (url.pathname.startsWith('/api/markets/')) {
    return handlePrivate(req, res, url, 'markets', analysisShare[key] ?? markets?.routes[key], token, privateHostAllowed);
  }
  // 'Send to HUD Desk' (2026-11-30): pages from the phone's Chrome, authorised by the add-only key only.
  // /api/reader/link (2026-12-04): a link from the Android share target or the desktop extension, same key.
  if (reader && (url.pathname === '/api/reader/page' || url.pathname === '/api/reader/page-form' ||
      url.pathname === '/api/reader/link' || url.pathname === '/api/reader/browser-jobs')) {
    return handlePage(req, res, url, reader, privateHostAllowed);
  }
  // The Android share target's pages (2026-12-04, bridge/share-app.mjs): static, behind the private-host gate.
  if (url.pathname === '/share' || url.pathname.startsWith('/share/')) {
    return reader ? serveShare(req, res, url, privateHostAllowed) : send(res, 404, { error: 'not found' });
  }
  // The Reader's documents are private like mail and chats: same token and private-host gate.
  if (url.pathname.startsWith('/api/reader/')) {
    return handlePrivate(req, res, url, 'reader', reader?.routes[key], token, privateHostAllowed);
  }
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'access-control-allow-methods': 'GET, POST',
      'access-control-allow-headers': 'authorization, content-type',
      'access-control-max-age': '600',
    });
    return res.end();
  }
  try {
    // トンネル死活監視用。情報は何も返さない
    if (url.pathname === '/healthz') return send(res, 200, { ok: true });
    if (url.pathname.startsWith('/api/')) {
      if (!authorized(req, token)) return send(res, 401, { error: 'unauthorized' });
      if (url.pathname === '/api/wake-intent' || url.pathname.startsWith('/api/wake-intent/')) {
        if (!wakeWord || !privateHostAllowed(req.headers)) return send(res, 403, { error: 'private-route' });
        res.setHeader('cache-control', 'no-store');
        const route = routes[key];
        if (!route) return send(res, 404, { error: 'not found' });
        if (req.method === 'POST' && req.headers['content-type']?.split(';')[0] !== 'application/json') {
          return send(res, 415, { error: 'Expected JSON' });
        }
        let input;
        try { if (req.method === 'POST') input = await body(req); }
        catch { return send(res, 400, { error: 'Invalid JSON' }); }
        try { return send(res, 200, await route(url.searchParams, input)); }
        catch { return send(res, 500, { error: 'Understanding unavailable' }); }
      }
      if (key === 'POST /api/wake-word' && wakeWord) {
        if (!privateHostAllowed(req.headers)) return send(res, 403, { error: 'private-route' });
        if (req.headers['content-type'] !== 'application/octet-stream') return send(res, 415, { error: 'Expected PCM' });
        if (Number(req.headers['content-length']) > MAX_WAKE_WORD_BYTES) return send(res, 413, { error: 'Audio packet too large' });
        const packet = await raw(req, MAX_WAKE_WORD_BYTES).catch(() => null);
        if (!packet) return send(res, 413, { error: 'Audio packet too large' });
        res.setHeader('cache-control', 'no-store');
        // wait (after 1.0.394): the app's no-onset deadline for a wake capture, bridge/wake-word.mjs WAKE_FRAMES.
        const waitText = url.searchParams.get('wait');
        const wait = waitText === null ? undefined : /^\d{1,9}$/.test(waitText) ? Number(waitText) : Number.NaN;
        // model and threshold (capabilities.wakeModel): a custom wake-word model on this PC, with 'start' only (Settings, advanced).
        const modelPath = url.searchParams.get('model');
        const model = modelPath === null ? undefined : customClassifier(modelPath, url.searchParams.get('threshold'));
        return send(res, 200, await wakeWord.request(url.searchParams.get('id'), url.searchParams.get('action'), packet, { wait, model }));
      }
      const route = key === 'GET /api/capabilities' ? capabilities : routes[key];
      if (!route) return send(res, 404, { error: 'not found' });
      if (url.pathname.startsWith('/api/coding/board')) res.setHeader('cache-control', 'no-store');
      const input = req.method !== 'POST' ? {} : key === 'POST /api/coding/board/move'
        ? await body(req).catch(() => { throw new BoardError('bad-board-move', 400); })
        : await body(req);
      const result = await route(url.searchParams, input);
      if (url.pathname === '/api/activity') {
        // Local diagnostics contain no bearer token, transcript, or full URL.
        const handle = url.searchParams.get('handle')?.slice(-6);
        const origin = req.headers.origin || 'no-origin';
        const key = `${handle}:${origin}`;
        const previous = activityTrace.get(key);
        if (!previous || previous.state !== result.state || Date.now() - previous.time > 15000) {
          console.log('[activity]', JSON.stringify({ time: new Date().toISOString(), handle, origin, state: result.state }));
          activityTrace.set(key, { time: Date.now(), state: result.state });
          if (activityTrace.size > 200) activityTrace.delete(activityTrace.keys().next().value);
        }
      }
      return send(res, 200, result);
    }
    const file = join(DIST, normalize(url.pathname === '/' ? '/index.html' : url.pathname));
    if (!file.startsWith(DIST)) return send(res, 403, { error: 'forbidden' });
    const data = await readFile(file).catch(() => null);
    if (!data) return send(res, 404, { error: 'not found' });
    res.writeHead(200, { 'content-type': MIME[extname(file)] || 'application/octet-stream' });
    res.end(data);
  } catch (e) {
    if (e.code === CLAUDE_PANEL_OPEN) return send(res, 409, { error: e.message, code: e.code });
    if (e instanceof BoardError) return send(res, e.status, { error: e.code });
    if (e instanceof WakeWordError) return send(res, e.status, { error: e.message });
    if (e instanceof ImageError || e instanceof SearchError || e instanceof LocalCloudError) {
      return send(res, e.status, { error: e.code });
    }
    console.error(e);
    send(res, 500, { error: String(e.message || e) });
  }
}

async function handlePrivate(req, res, url, module, route, token, privateHostAllowed) {
  const started = Date.now();
  let count = 0;
  let pictureView, pictureTarget, pictureOutcome;
  const errorShape = error => module === 'ai' || module === 'reader' || module === 'markets' || module === 'hud' ? { ok: false, error } : { error };
  // Browsers send preflight without bearer credentials. Apply the host gate to preflight as well.
  try {
    if (req.method !== 'OPTIONS' && !authorized(req, token)) return send(res, 401, errorShape('unauthorized'));
    res.setHeader('cache-control', 'no-store');
    if (!privateHostAllowed(req.headers)) return send(res, 403, errorShape('private-route'));
    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        'access-control-allow-methods': 'GET, POST',
        'access-control-allow-headers': 'authorization, content-type',
        'access-control-max-age': '600',
      });
      return res.end();
    }
    if (!route) return send(res, 404, errorShape('not found'));
    let input;
    if (module === 'reader' && (url.pathname === '/api/reader/upload' || url.pathname === '/api/reader/export-image')) {
      // A file from the phone (2026-11-30): the raw bytes, up to 50 MB; announced larger is refused unread.
      // The glasses picture to save on the PC (2026-12-01): a PNG, up to 8 MB.
      const [limit, tooBig] = url.pathname === '/api/reader/upload' ? [MAX_UPLOAD_BYTES, 'file over 50 MB'] : [MAX_EXPORT_IMAGE_BYTES, 'image over 8 MB'];
      if (!/^application\/octet-stream\b/i.test(String(req.headers['content-type'] ?? ''))) throw new ReaderError('bad request', 415);
      if (Number(req.headers['content-length']) > limit) throw new ReaderError(tooBig, 413);
      try { input = await raw(req, limit); } catch { throw new ReaderError(tooBig, 413); }
    } else if (module === 'markets' && url.pathname === '/api/markets/share' && req.method === 'POST') {
      if (!/^application\/json\b/i.test(String(req.headers['content-type'] ?? ''))) throw new MarketsError('bad request', 415);
      if (Number(req.headers['content-length']) > ANALYSIS_INPUT_LIMIT) throw new MarketsError('analysis-size', 413);
      let bytes;
      try { bytes = await raw(req, ANALYSIS_INPUT_LIMIT); } catch { throw new MarketsError('analysis-size', 413); }
      try { input = JSON.parse(bytes.toString('utf8')); } catch { throw new MarketsError('bad request', 400); }
    } else if (module === 'chat' && url.pathname === '/api/chat/share-image') {
      // The glasses picture to a chat (2026-12-02): a PNG, up to 8 MB, as Save on the PC takes it.
      if (!/^application\/octet-stream\b/i.test(String(req.headers['content-type'] ?? ''))) throw new BeeperError('bad request', 415);
      if (Number(req.headers['content-length']) > MAX_EXPORT_IMAGE_BYTES) throw new BeeperError('image over 8 MB', 413);
      try { input = await raw(req, MAX_EXPORT_IMAGE_BYTES); } catch { throw new BeeperError('image over 8 MB', 413); }
    } else if (module === 'chat' && url.pathname === '/api/chat/share' && req.method === 'POST') {
      // Send to a chat (2026-12-02): a web article's text, up to MAX_SHARE_TEXT_BYTES (65,536 UTF-8 bytes)
      // as JSON, read up to MAX_SHARE_BODY_BYTES (beeper.mjs: the JSON of the longest text share() accepts,
      // with its worst escaping). Larger, announced or read: refused as a text over the cap, unread.
      if (Number(req.headers['content-length']) > MAX_SHARE_BODY_BYTES) throw new BeeperError('too long for this chat', 413);
      let bytes;
      try { bytes = await raw(req, MAX_SHARE_BODY_BYTES); } catch { throw new BeeperError('too long for this chat', 413); }
      try { input = JSON.parse(bytes.toString('utf8')); } catch { throw new BeeperError('bad request', 400); }
    } else if (req.method === 'POST') {
      try {
        // Pasted Reader text may be up to 2 MB (MAX_BODY_BYTES allows for JSON escaping).
        input = JSON.parse((await raw(req, module === 'reader' ? MAX_BODY_BYTES : 64 * 1024)).toString('utf8'));
      } catch {
        if (module === 'reader') throw new ReaderError('bad request', 400);
        if (module === 'ai') throw new AiError('bad request');
        if (module === 'markets') throw new MarketsError('bad request', 400);
        throw new MailError('bad request', 400);
      }
    }
    if (url.pathname === '/api/chat/image' && (input?.view === 'read' || input?.view === 'labels')) {
      pictureView = input.view;
    }
    if (url.pathname === '/api/hud/changes') {
      // The wait is held only on the direct private connection. The relay uses ordinary reads.
      if (!res.once) return send(res, 404, errorShape('not found'));
      const controller = new AbortController();
      res.once('close', () => controller.abort());
      const result = await route(url.searchParams, input, { signal: controller.signal });
      if (!controller.signal.aborted) return send(res, result.ok ? 200 : 503, result);
      return;
    }
    const result = pictureView
      ? await route(url.searchParams, input, { onImageTarget: target => { pictureTarget = target; } })
      : await route(url.searchParams, input);
    if (pictureView) pictureOutcome = result.engineChanged ? 'ok reason=target-changed' : 'ok';
    const transcribed = module === 'chat' && url.pathname === '/api/chat/transcribe' && Boolean(result.text);
    count = Array.isArray(result) ? result.length : result.items?.length ?? result.messages?.length ?? Number(transcribed);
    return send(res, 200, result);
  } catch (error) {
    if (pictureView) {
      const code = (error instanceof BeeperError || error instanceof ImageError) ? error.code : 'internal';
      pictureOutcome = `error reason=${JSON.stringify(code)}`;
    }
    if (module === 'ai') return error instanceof AiError
      ? send(res, error.status, errorShape(error.code)) : send(res, 500, errorShape('internal'));
    if (module === 'markets') return error instanceof MarketsError
      ? send(res, error.status, { ...errorShape(error.code), ...(error.shareProgress && { shareProgress: error.shareProgress }) })
      : send(res, 500, errorShape('internal'));
    // Reader answers carry ok: false with the reason (the contract in docs/reader.md).
    if (module === 'reader') {
      return (error instanceof ReaderError || error instanceof ImageError) && error.status
        ? send(res, error.status, { ok: false, error: error.code, ...(error.folderIssue && { folderIssue: error.folderIssue }) })
        : send(res, 500, { ok: false, error: 'internal' });
    }
    return error instanceof MailError || error instanceof BeeperError || error instanceof ImageError
      ? send(res, error.status, { error: error.code })
      : send(res, 500, { error: 'internal' });
  } finally {
    const path = route ? url.pathname : `/api/${module}/*`;
    const elapsed = Date.now() - started;
    if (pictureView) {
      const engine = pictureTarget?.engine === 'local' ? 'ollama'
        : ['claude', 'codex', 'openrouter', 'gemini'].includes(pictureTarget?.engine) ? pictureTarget.engine : '-';
      const model = /^[a-z0-9][a-z0-9./:_-]{0,199}$/i.test(pictureTarget?.model ?? '') ? pictureTarget.model : '-';
      console.log(`[chat] ${path} ${res.statusCode} view=${pictureView} engine=${engine} model=${model} ${elapsed}ms ${pictureOutcome}`);
    } else console.log(`[${module}] ${path} ${res.statusCode} count=${count} ${elapsed}ms`);
  }
}

// 'Send to HUD Desk' (2026-11-30; bridge/reader-page.mjs). A page from the bookmark in the phone's
// Chrome, sent from the page's own origin (any site):
// - POST /api/reader/page: JSON { url, title, html }, the add-only key as 'Authorization: Bearer'.
//   CORS: the answer allows the request's Origin (or *); a preflight (OPTIONS) allows POST with the
//   authorization and content-type headers, and Chrome's Private Network Access preflight (the bridge
//   is on the tailnet's 100.x address) gets Access-Control-Allow-Private-Network: true.
// - POST /api/reader/page-form: the same as a form (key, url, title, html, lang), for a site whose
//   Content-Security-Policy blocks the fetch; the answer is a small page for the new tab.
// - POST /api/reader/link (2026-12-04): JSON { url, title?, wait? } from the Android share target (same origin)
//   and the desktop extension's service worker, the same key and CORS; the bridge fetches the link
//   (reader.addLink: public https addresses only) and answers { ok, id, title, existing?, status, reason? }: at
//   once ('pending'), or with wait: true when that link's fetch ends, at most LINK_WAIT_MS later ('ready',
//   'partial' = a paywall teaser kept, 'failed', or still 'pending'). { check: true } is the extension's key check.
// Only the add-only key works here, and it works nowhere else: the bridge token is refused (401), so
// a bookmark never holds a credential that reads anything. The private-host gate applies as for every
// Reader route. Logs: the status, the page's host and the time; never the query, the key or the text.
async function handlePage(req, res, url, reader, privateHostAllowed) {
  const started = Date.now();
  const form = url.pathname === '/api/reader/page-form';
  const link = url.pathname === '/api/reader/link';
  const browserJobs = url.pathname === '/api/reader/browser-jobs';
  const limit = form ? MAX_PAGE_FORM_BYTES : link || browserJobs ? MAX_LINK_BODY_BYTES : MAX_PAGE_BODY_BYTES;
  const tooBig = link || browserJobs ? 'request too large' : 'page over 5 MB';
  let host = '-', lang = null, outcome = '', backgroundPoll = false;
  const origin = typeof req.headers.origin === 'string' && /^https?:\/\/[^\s/]+$/i.test(req.headers.origin) ? req.headers.origin : '*';
  res.setHeader('access-control-allow-origin', origin);
  res.setHeader('vary', 'Origin');
  res.setHeader('cache-control', 'no-store');
  const answer = (status, result) => {
    if (!form) return send(res, status, result);
    // respond(): a form refused before its body is read still reaches the browser (see respond below).
    return respond(res, status, { 'content-type': 'text/html; charset=utf-8', 'content-security-policy': RESULT_PAGE_CSP,
      'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer' },
    resultPage({ ok: !!result.ok, title: result.title, reason: result.error, lang }));
  };
  try {
    if (!privateHostAllowed(req.headers)) return answer(403, { ok: false, error: 'private-route' });
    if (req.method === 'OPTIONS') {
      const allow = { 'access-control-allow-methods': 'POST, OPTIONS', 'access-control-allow-headers': 'authorization, content-type',
        'access-control-max-age': '600' };
      if (String(req.headers['access-control-request-private-network'] ?? '').toLowerCase() === 'true') allow['access-control-allow-private-network'] = 'true';
      res.writeHead(204, allow);
      return res.end();
    }
    if (req.method !== 'POST') return answer(405, { ok: false, error: 'POST only' });
    // A body announced as too large is refused unread: respond() sends the answer first, then discards the body
    // (bounded) before the connection closes, so the browser gets the answer instead of a reset connection.
    const announced = Number(req.headers['content-length']);
    if (Number.isFinite(announced) && announced > limit) return answer(413, { ok: false, error: tooBig });
    let key, input;
    if (form) {
      if (!/^application\/x-www-form-urlencoded\b/i.test(String(req.headers['content-type'] ?? ''))) return answer(415, { ok: false, error: 'bad request' });
      let fields;
      try { fields = new URLSearchParams((await raw(req, MAX_PAGE_FORM_BYTES)).toString('utf8')); }
      catch { return answer(413, { ok: false, error: 'page over 5 MB' }); }
      lang = fields.get('lang');
      key = fields.get('key');
      if (!await reader.pageKey.check(key)) return answer(401, { ok: false, error: 'unauthorized' });
      input = { url: fields.get('url'), title: fields.get('title') ?? undefined, html: fields.get('html') };
    } else {
      // The key before the body: an unauthorised caller never gets 8 MB read.
      key = String(req.headers.authorization ?? '').replace(/^Bearer /, '');
      if (!await reader.pageKey.check(key)) return answer(401, { ok: false, error: 'unauthorized' });
      let bytes;
      try { bytes = await raw(req, limit); } catch { return answer(413, { ok: false, error: tooBig }); }
      try { input = JSON.parse(bytes.toString('utf8')); } catch { return answer(400, { ok: false, error: 'bad request' }); }
    }
    try { host = new URL(input?.url).hostname || '-'; } catch {}
    const result = await (browserJobs ? reader.browserRequest(input) : link ? reader.addLink(input) : reader.addPage(input));
    backgroundPoll = browserJobs && input.action === 'poll';
    // The link's outcome (2026-12-04): ready, partial, failed, pending, or the extension's key check.
    if (link) outcome = result.check ? ' check' : typeof result.status === 'string' ? ` ${result.status}` : '';
    return answer(200, result);
  } catch (error) {
    return error instanceof ReaderError && error.status
      ? answer(error.status, { ok: false, error: error.code })
      : answer(500, { ok: false, error: 'internal' });
  } finally {
    if (!backgroundPoll) console.log(`[reader] ${url.pathname} ${res.statusCode} host=${host}${outcome} ${Date.now() - started}ms`);
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  // Before any outbound call: a slow IPv4 route must not lose to a dead IPv6 one (bridge/network.mjs).
  patientConnections();
  // Stop requests (the supervisor's IPC message or lost channel, Ctrl+C, kill) leave through process.exit so
  // whisper-server and the chat speech worker are stopped with the server, not orphaned (bridge/lifecycle.mjs).
  leaveOnStop();
  const marketsConfig = { ...(local.markets ?? config.markets), capitalIqMock: local.markets?.capitalIqMock };
  createBridge({
    relayConfig: config.relay, startReader: true, warmCaches: true, aiOptions: {}, watchConfig: local.watch ?? config.watch,
    marketsConfig,
    evenAgentOptions: { keyFile: EVEN_AGENT_KEY_FILE },
  }).listen(PORT, HOST, () => {
    console.log(`evenhub-orca bridge: http://${HOST}:${PORT}/ (pair with npm run pair)`);
    startWhisper();
  });
}

function send(res, status, data) {
  respond(res, status, { 'content-type': 'application/json; charset=utf-8' }, JSON.stringify(data));
}

// Answering while the client is still sending a body (2026-12-04, task flaky-tests). A request answered before its
// body is in (413 for a body announced over the limit or cut at a read limit, 401 before an upload is read)
// leaves bytes on the way. Node closes a `Connection: close` request's socket as soon as the answer is written;
// the bytes that still arrive then meet a closed socket, the PC answers them with a TCP reset, and the reset can
// erase the answer before the client has read it: the client sees "connection reset" instead of the 413
// (tests/chat-share.test.mjs in loaded full runs). RFC 9112 section 9.6 asks for a close in stages. So: the whole
// answer is written first (with Connection: close), then the rest of the body is read and thrown away, and only
// then does the connection close. The discard is bounded: past DISCARD_BYTES or DISCARD_MS the connection is cut
// (the answer has gone out first). The client closing its side ends the wait at once.
// res.req: the request this answer belongs to (Node's ServerResponse; the relay's stand-in has none and its
// body is always complete). req.complete: the parser has seen the end of the body.
const DISCARD_BYTES = 64 * 1024 * 1024;
const DISCARD_MS = 10_000;
function respond(res, status, headers, body) {
  const req = res.req;
  if (!req || req.complete) {
    res.writeHead(status, headers);
    res.end(body);
    return;
  }
  const bytes = Buffer.from(body);
  res.writeHead(status, { ...headers, 'content-length': bytes.length, connection: 'close' });
  res.write(bytes);
  let discarded = 0;
  // Ending the answer lets Node close the connection (Connection: close). After a normal end of the body nothing
  // more is on the way, so the close is clean; after a cap, reading stops and whatever still arrives is cut.
  const finish = () => {
    clearTimeout(timer);
    req.off('data', onData);
    req.off('end', finish);
    req.off('error', finish);
    req.off('close', finish);
    if (!res.writableEnded) res.end();
  };
  function onData(chunk) {
    discarded += chunk.length;
    if (discarded > DISCARD_BYTES) {
      req.pause();
      finish();
    }
  }
  const timer = setTimeout(() => { req.pause(); finish(); }, DISCARD_MS);
  timer.unref?.();
  req.on('data', onData);
  req.on('end', finish);
  req.on('error', finish);
  req.on('close', finish);
  // A body that raw() paused at its limit, or one never read: flowing again, into onData.
  req.resume();
}
