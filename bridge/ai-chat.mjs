import { createHash, randomUUID } from 'node:crypto';
import { lstat, mkdir, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { AiError, CATALOG_ENGINES, createAiEngines, ENGINE_IDS, estimateTokens, safeAiFailure, sourceCost, tooLarge } from './ai-engines.mjs';
import { answerFromDocument, cacheableDocument, documentSize, indexDocument, wholeDocumentRequest } from './ai-long-document.mjs';
import { quotaLog, safeQuota } from './ai-quota.mjs';
import { boundedHistory, cloudSynced, codexHome, codexTranscript, CODEX_WORKSPACE_ENGINE, effectiveTools, engineScratch,
  findLibreOffice, folderState, LEGACY_ENGINE, LOCKED_TOOLS, PLAIN_RUNNER, removeCodexWorkspaceScratch, removeWorkspaceScratch,
  snapshotFolder, sweepNewCode, toolPatch, transcriptFolder, validWorkspaceFolder, workingFolder, workspaceProjects,
  workspaceSettings, workspaceTranscript, WORKSPACE_ENGINE, WORKSPACE_ENGINES, WORKSPACE_RECORD } from './ai-workspace.mjs';
import { pcZone, validZone } from './calendar.mjs';
import { MAX_RESULTS, matchesWords, pageOf, readSearch, snippetOf } from './search.mjs';

const DEFAULT_DIR = fileURLToPath(new URL('../.local/ai-chats/', import.meta.url));
const validId = id => typeof id === 'string' && id.length > 0 && id.length <= 512 && !/[\x00-\x1f]/.test(id);
const chatId = /^[0-9a-f-]{36}$/;
const KEY_FIELDS = { openrouter: 'openRouterKey', gemini: 'geminiKey', local: 'ollamaKey' };
const KEY_ENGINES = Object.keys(KEY_FIELDS);
const validKey = value => typeof value === 'string' && /^[\x21-\x7e]{1,512}$/.test(value);
const singleLine = value => String(value ?? '').replace(/\s+/g, ' ').trim();
const query = input => new URLSearchParams(input);
const bad = () => new AiError('bad request');
const effortGroup = (engine, model) => engine.groups?.find(group => group.id === model || Object.values(group.variants).includes(model));
const supportsEffort = (engine, model, effort) =>
  typeof effort === 'string' && ((Object.hasOwn(engine.efforts ?? {}, model) && engine.efforts[model].includes(effort)) ||
    Object.hasOwn(effortGroup(engine, model)?.variants ?? {}, effort));

// Ask AI from a page (2026-12-18): a module list (Messaging, Email, Reader, Coding), the HUD home or a Markets company
// page. The app sends what the page shows as text with the new chat (POST /api/ai/chats `source`); the bridge keeps that
// snapshot in the chat record (pageText) and uses it as the source on every turn. Ids: 'messaging', 'email', 'reader',
// 'coding', 'hud' or 'markets:<symbol>'.
const PAGE_ID = /^(?:messaging|email|reader|coding|hud|markets:[A-Za-z0-9.^=:_-]{1,32})$/;
// The largest page snapshot kept (the app caps it lower, app/src/ask-ai.ts PAGE_CONTEXT_MAX).
export const PAGE_TEXT_MAX = 24_000;
function itemRef(item) {
  if (item === null || item === undefined) return null;
  if (!validId(item?.id)) throw bad();
  if (item.kind === 'email' && validId(item.account)) return { kind: 'email', account: item.account, id: item.id };
  if (item.kind === 'reader' || item.kind === 'chat') return { kind: item.kind, id: item.id };
  if (item.kind === 'page' && PAGE_ID.test(item.id)) return { kind: 'page', id: item.id };
  throw bad();
}
// A chat is listed once the user sent a question (2026-12-18, Eugene: his AI Chat list showed several empty 'New chat'
// rows from Ask AI opened and left). A chat with no question, no finished turn and no turn running stays on disk (no
// data is deleted) but is left out of the list, its count and search.
const hasQuestion = record => Array.isArray(record.history) && record.history.some(message => message.role === 'user');

export function emailContext({ subject, messages }) {
  let imageNumber = 0;
  return [...messages].sort((a, b) => a.date - b.date).map(message => {
    const images = message.images ?? [];
    const used = new Set();
    function tag(i) {
      if (used.has(i) || !images[i]) return '';
      used.add(i);
      const name = singleLine(images[i].name);
      return '[Image ' + ++imageNumber + (name ? ': ' + name : '') + ']';
    }
    return [`From: ${singleLine(message.from)}`, `Date: ${new Date(message.date).toISOString()}`,
      `Subject: ${singleLine(subject)}`, '', message.text.replace(/\[\[img:(\d+)\]\]/g, (_, n) => tag(Number(n))),
      ...images.map((_, i) => tag(i)).filter(Boolean),
      ...(message.pdfs ?? []).filter(file => file.part).map(file => '[PDF: ' + singleLine(file.name) + ']'),
    ].join('\n');
  }).join('\n\n');
}

export function messagingContext({ messages }) {
  return [...messages].sort((a, b) => a.date - b.date).map(message => [
    `${singleLine(message.from) || (message.own ? 'Me' : 'Unknown sender')} (${new Date(message.date).toISOString()})`, message.text,
    message.voice?.transcript ? '[Voice] ' + message.voice.transcript : message.voice ? '[Voice note]' :
      message.media ? '[' + message.media + ']' : '',
    ...(message.pdfs ?? []).map(file => '[PDF: ' + singleLine(file.name) + ']'),
  ].filter(Boolean).join('\n')).join('\n\n');
}

export function createItemContext({ reader, mail, chat }) {
  async function get(module, path, input) {
    const route = module?.routes['GET /api/' + path];
    if (!route) throw new AiError('source unavailable', 404);
    try { return await route(query(input)); }
    catch { throw new AiError('source unavailable', 404); }
  }
  const read = async ({ kind, id, account }, fallbackTitle) => {
    if (kind === 'reader') {
      const doc = await get(reader, 'reader/doc', { id });
      return { title: doc.title, text: doc.text };
    }
    if (kind === 'email') {
      const thread = await get(mail, 'mail/thread', { account, id });
      return { title: thread.subject, text: emailContext(thread) };
    }
    const conversation = await get(chat, 'chat/messages', { id });
    return { title: chat.cachedChat?.(id)?.title || fallbackTitle, text: messagingContext(conversation) };
  };
  if (reader?.documentRevision) {
    read.readerRevision = async id => {
      try { return await reader.documentRevision(id); }
      catch { throw new AiError('source unavailable', 404); }
    };
  }
  return read;
}

async function atomic(file, text) {
  const temp = file + '.' + randomUUID() + '.tmp';
  try {
    await writeFile(temp, text, { mode: 0o600, flag: 'wx' });
    await rename(temp, file);
  } finally { await rm(temp, { force: true }); }
}

// calendar (2026-12-02, bridge/calendar.mjs): the Google Calendar module, or null. A chat carries the calendar only
// while its own Calendar switch is on (record.calendar); only standalone chats use the 'New chats' default.
// mailContext (2026-12-15, bridge/ai-mail.mjs createMailContext): mail and Beeper search for AI Chat, or null. A chat
// carries it only while its own Mail and messages switch is on (record.mail); new standalone chats start with the
// Settings default (settings.mailNewChats, off unless the user turns it on).
// Engines that get the mail tools (MCP for the CLIs, function calling for OpenRouter); the others use the pre-step only.
const MAIL_TOOL_ENGINES = new Set(['claude', WORKSPACE_ENGINE, 'codex', CODEX_WORKSPACE_ENGINE, 'openrouter']);
// The chat's working folder: fixed by its first workspace turn, whichever workspace engine ran it (2026-12-15).
const chatFolder = record => record.claudeWorkspace?.folder ?? record.codexWorkspace?.folder;
export function createAi({ dir = DEFAULT_DIR, keyDir = dirname(dir), now = Date.now, context, provider, calendar = null,
  mailContext = null, workspaceEnv = process.env,
  // Tests pass a short engineCacheMs so SWR age can be exercised without a 10 s sleep.
  engineCacheMs = 10_000, firstEnginesMs = 8_000, ...engineOptions }) {
  const engines = provider ?? createAiEngines({ ...engineOptions, workspaceEnv });
  const projects = workspaceProjects(workspaceEnv);
  const codexFiles = codexHome(workspaceEnv);
  const configuredWorkspace = () => workspaceSettings(settings.claudeWorkspace, workspaceEnv);
  const folder = join(dir, 'chats');
  const settingsFile = join(dir, 'settings.json');
  // When each chat was last opened on the glasses (2026-12-02, read marks below): chat id -> PC-clock time. Its own
  // file, so a read never rewrites a chat record (a reply being saved or a delete cannot race with it).
  const readsFile = join(dir, 'reads.json');
  const readMarks = new Map();
  let readWrites = Promise.resolve();
  const keyName = id => id === 'local' ? 'ollama' : id;
  const keyFile = id => join(dir, keyName(id) + '-key');
  const records = new Map();
  const pending = new Map();
  let settings = {};
  const phoneKeys = {};
  let ollamaWebCredits;
  let setup;
  let updating = Promise.resolve();
  // Tool switches (2026-12-18). Settings > AI Chat > Claude and Codex each hold the defaults (settings.tools[id] for
  // files and code, settings.webSearch[id] for web; code falls back to the older shared Run code and skills switch).
  // A chat that has its own switches (record.tools: a migrated chat, or set from the glasses' long-press menu) keeps
  // them; any other workspace chat follows Settings on its next turn, as web search always did.
  const toolDefaults = id => ({ files: settings.tools?.[id]?.files !== false,
    code: settings.tools?.[id]?.code ?? configuredWorkspace().code, web: settings.webSearch?.[id] !== false });
  const chatTools = record => WORKSPACE_ENGINES.has(record.engine)
    ? effectiveTools({ ...toolDefaults(record.engine), ...record.tools }) : null;
  // The plain-engine switch an old chat or old app came with: its web search as it was, files and code off, so a move
  // to the workspace engine never widens what the chat could do.
  const legacyTools = old => ({ ...LOCKED_TOOLS, web: settings.webSearch?.[old] !== false });
  // An old chat on the plain Claude or Codex engine (2026-12-18) moves to the workspace engine with its own switches
  // off. In memory now; the next write of the chat stores it. Its answers keep their engine id ('claude'); the app
  // labels both ids 'Claude'.
  function migrateLegacy(record) {
    if (!Object.hasOwn(LEGACY_ENGINE, record.engine ?? '')) return;
    const old = record.engine;
    Object.assign(record, { engine: LEGACY_ENGINE[old], tools: { ...legacyTools(old), ...record.tools }, migratedFrom: old });
  }
  const load = () => setup ??= (async () => {
    await mkdir(folder, { recursive: true, mode: 0o700 });
    const optional = (file, fallback) => readFile(file, 'utf8').catch(error => {
      if (error.code === 'ENOENT') return fallback;
      throw error;
    });
    settings = JSON.parse(await optional(settingsFile, '{}'));
    for (const id of KEY_ENGINES) phoneKeys[id] = (await optional(keyFile(id), '')).trim();
    for (const file of await readdir(folder)) {
      const id = file.slice(0, -5);
      if (!file.endsWith('.json') || !chatId.test(id)) continue;
      const record = JSON.parse(await readFile(join(folder, file), 'utf8'));
      if (record.id !== id) continue;
      // Older chats had one engine and model for all their answers. Label them on read and
      // persist the metadata on the next normal chat write. An old auto choice stays auto.
      if (!record.engineChanges && Array.isArray(record.history)) {
        for (const message of record.history) {
          if (message.role !== 'assistant' || message.engine) continue;
          Object.assign(message, { engine: record.engine, model: record.model,
            ...(record.model === 'auto' && message.documentMode && { autoModel: true }) });
        }
      }
      // After the labels above, so an old chat's answers keep the plain engine that wrote them.
      migrateLegacy(record);
      records.set(id, record);
    }
    // A damaged reads.json counts every chat read (the safe side: no false unread marks).
    let reads = {};
    try { reads = JSON.parse(await optional(readsFile, '{}')); } catch { reads = {}; }
    for (const [id, at] of Object.entries(reads && typeof reads === 'object' && !Array.isArray(reads) ? reads : {})) {
      if (records.has(id) && Number.isSafeInteger(at) && at >= 0) readMarks.set(id, at);
    }
  })().catch(error => { setup = undefined; throw error; });
  async function credential(id) {
    if (!KEY_ENGINES.includes(id)) return { key: '', source: null };
    if (validKey(phoneKeys[id])) return { key: phoneKeys[id], source: 'phone' };
    const file = join(keyDir, keyName(id) + '-key.txt');
    try {
      const info = await lstat(file);
      if (!info.isFile() || info.size > 1024) return { key: '', source: null };
      const key = (await readFile(file, 'utf8')).trim();
      if (validKey(key)) return { key, source: 'file' };
    } catch { /* Missing or unreadable local key. */ }
    return { key: '', source: null };
  }
  function ollamaCreditState(key) {
    const fingerprint = key ? createHash('sha256').update(key).digest('hex') : '';
    // A turn can finish after a key is replaced. Its callback retains the old state object.
    if (ollamaWebCredits?.fingerprint !== fingerprint) ollamaWebCredits = { fingerprint, needed: false };
    return ollamaWebCredits;
  }
  // Engine list for capabilities / phone settings (2026-12-04): stale-while-revalidate. Cold probes take
  // several seconds (CLI lookups, Ollama tags, Antigravity models); a short age still lets the next start
  // after a pause answer at once with the last list while one refresh runs. Generation uses a fresh probe
  // (safeModels({ fresh: true })), so a stale "available" in capabilities can only cost an error message.
  // Default age 10 s (same order as the Ollama catalog cache). First-wait bound 8 s: longer than the
  // measured cold probe (~3.5 s) with headroom; used only when no list exists yet. An empty first answer would
  // drop the AI module for the session (app applyAiEngines), so on that timeout we keep waiting for the probe.
  const ENGINE_CACHE_MS = engineCacheMs, FIRST_ENGINES_MS = firstEnginesMs;
  let engineCache = null; // { at, value }
  let engineGeneration = 0;
  let engineRefresh = null; // { generation, promise }
  async function computeEngineSettings() {
    const entries = await Promise.all(KEY_ENGINES.map(credential));
    const keys = Object.fromEntries(KEY_ENGINES.map((id, i) => [id, entries[i].key]));
    const keySources = Object.fromEntries(KEY_ENGINES.map((id, i) => [id, entries[i].source]));
    const credits = ollamaCreditState(keys.local);
    const choices = await engines.engines(settings, keys);
    return {
      engines: choices.map(engine => {
        const effort = settings.efforts?.[engine.id];
        return { ...engine, ...(supportsEffort(engine, engine.model, effort) && { effort }),
          ...(settings.webSearch?.[engine.id] === false && { webEnabled: false }),
          // The new-chat tool switches of Claude and Codex (2026-12-18).
          // As saved: code may read true while files is off (the phone shows it greyed; a turn runs it off).
          ...(WORKSPACE_ENGINES.has(engine.id) && { tools: toolDefaults(engine.id) }) };
      }),
      keySources,
      ...(credits === ollamaWebCredits && credits.needed && { ollamaWebNeedsCredits: true }),
    };
  }
  function refreshEngines() {
    const generation = engineGeneration;
    if (engineRefresh?.generation === generation) return engineRefresh.promise;
    const promise = (async () => {
      await load();
      try {
        const value = await computeEngineSettings();
        if (generation === engineGeneration) engineCache = { at: Date.now(), value };
        return value;
      } catch (error) {
        // A failing probe can keep the last good list for its own settings only.
        if (generation === engineGeneration && engineCache) return engineCache.value;
        throw error;
      }
    })();
    const run = { generation, promise };
    engineRefresh = run;
    // An obsolete probe must leave the current generation's in-flight slot alone.
    const clear = () => { if (engineRefresh === run) engineRefresh = null; };
    void promise.then(clear, clear);
    return promise;
  }
  async function engineSettings({ fresh = false } = {}) {
    await load();
    if (fresh) {
      for (;;) {
        const generation = engineGeneration;
        try {
          const value = await refreshEngines();
          if (generation === engineGeneration) return value;
        } catch (error) {
          if (generation === engineGeneration) throw error;
        }
        // Settings changed while this caller waited. Read the new generation.
      }
    }
    if (engineCache && Date.now() - engineCache.at < ENGINE_CACHE_MS) return engineCache.value;
    if (engineCache) {
      void refreshEngines();
      return engineCache.value;
    }
    // First result: wait, but race a bound so a stuck probe does not hang forever without feedback.
    // If the bound fires with still no cache, keep awaiting the same refresh (empty would hide AI).
    const pending = refreshEngines();
    const first = await Promise.race([pending, new Promise(resolve => setTimeout(resolve, FIRST_ENGINES_MS, null))]);
    if (first) return first;
    if (engineCache) return engineCache.value;
    return pending;
  }
  const safeModels = async ({ fresh = false } = {}) => (await engineSettings({ fresh })).engines;
  function invalidateEngines() {
    engineGeneration++;
    engineCache = null;
  }
  async function phoneSettings() {
    // Fresh: key files and ollamaWebNeedsCredits can change without a cache invalidate (a turn sets the
    // credit flag; a PC key file can change on disk). Capabilities still uses the SWR path via available().
    // libreOffice (2026-12-15): where the bridge found soffice for Claude (workspace)'s Office conversions, or null.
    const result = { ...await engineSettings({ fresh: true }),
      claudeWorkspace: { ...configuredWorkspace(), libreOffice: findLibreOffice(workspaceEnv) },
      ...(mailContext?.available() && { mail: { available: true, newChats: settings.mailNewChats === true } }) };
    const codex = result.engines.find(engine => engine.id === CODEX_WORKSPACE_ENGINE);
    if (!codex) return result;
    const latest = new Map();
    for (const record of records.values()) {
      if (record.engine !== CODEX_WORKSPACE_ENGINE || (record.error !== 'model unavailable' && (record.error || !record.history.length))) continue;
      if (!latest.has(record.model) || latest.get(record.model).updatedAt < record.updatedAt) latest.set(record.model, record);
    }
    const unavailableModels = [...latest.values()].filter(record => record.error === 'model unavailable').map(record => record.model);
    return { ...result, engines: result.engines.map(engine => engine === codex ? { ...engine, unavailableModels } : engine) };
  }
  const recordOf = id => {
    const record = chatId.test(id) ? records.get(id) : null;
    if (!record) throw new AiError('not found', 404);
    return record;
  };
  const save = async record => {
    await atomic(join(folder, record.id + '.json'), JSON.stringify(record));
    records.set(record.id, record);
  };
  // One change to a chat file at a time (2026-12-02): a finished turn, the Calendar switch and an event's state
  // each read the latest record and write it back, so none of them can undo another.
  const queues = new Map();
  function serial(id, change) {
    const run = (queues.get(id) ?? Promise.resolve()).then(change);
    const tail = run.catch(() => {});
    queues.set(id, tail);
    tail.then(() => { if (queues.get(id) === tail) queues.delete(id); });
    return run;
  }
  // Read marks on AI Chat rows (Eugene, 2026-12-02: "maybe AI chat should have the unread message indicator as
  // well as the / and - and processing indicators just like the coding page?"). Two PC-clock stamps: repliedAt
  // on the record, when the last turn finished (an answer or a failure, both news to the user), and readMarks
  // (reads.json), when the chat was last opened on the glasses (from the glasses or the phone: POST .../read).
  // Unread = not working and a turn finished after the last open. A chat from before these stamps has no
  // repliedAt and counts as read, so an update does not mark every old chat unread.
  const isUnread = record => !pending.has(record.id) && Number.isFinite(record.repliedAt) &&
    !(readMarks.get(record.id) >= record.repliedAt);
  const marks = record => ({ working: pending.has(record.id), unread: isUnread(record) });
  // Listed: a question was sent, a turn finished or is running (hasQuestion above).
  const listed = record => pending.has(record.id) || hasQuestion(record) || Number.isFinite(record.repliedAt);
  // The tool switches the app shows (2026-12-18): what the next turn uses, and whether the chat has its own.
  const toolFields = record => {
    const tools = chatTools(record);
    return tools ? { tools, ...(record.tools && { toolsOwn: true }) } : {};
  };
  function summary(record) {
    const { history, engineChanges, error, quota, size, longDocument, claudeWorkspace, codexWorkspace, pageText,
      tools: _tools, ...fields } = record;
    return { ...fields, ...marks(record), hasFiles: true, ...toolFields(record) };
  }
  function detail(record) {
    const run = pending.get(record.id);
    const { error, quota, size, longDocument, claudeWorkspace, codexWorkspace, draftSaved: lastDraftSaved, pageText,
      tools: _tools, ...fields } = record;
    const safe = error === 'rate limited' || error === 'quota used up' ? safeQuota(quota) : undefined;
    // Both workspace engines (2026-12-15): one folder; each engine's own session file; the files written, the scratch
    // and what the sweep moved, of the engine in use first.
    const sessions = record.engine === CODEX_WORKSPACE_ENGINE ? [codexWorkspace, claudeWorkspace] : [claudeWorkspace, codexWorkspace];
    const merged = field => [...new Set(sessions.flatMap(session => session?.[field] ?? []))];
    const scratch = sessions.find(session => session?.scratch)?.scratch;
    const moved = merged('moved').slice(0, 24);
    const files = { record: resolve(folder, record.id + '.json'),
      ...(claudeWorkspace || codexWorkspace || WORKSPACE_ENGINES.has(record.engine) ? {
        folder: chatFolder(record) ?? configuredWorkspace().folder,
        transcript: transcriptFolder(claudeWorkspace?.transcript), recent: merged('recent').slice(0, 12),
        ...((codexWorkspace || record.engine === CODEX_WORKSPACE_ENGINE) && { codexTranscript: codexWorkspace?.transcript ?? null }),
        // Run code and skills (2026-12-15): the turn's scratch folder and the code files the sweep moved into it.
        ...(scratch && { scratch }),
        ...(moved.length && { moved }),
      } : {}) };
    const draftSaved = run ? Boolean(run.draftReceipts?.length) : lastDraftSaved === true;
    return { ...fields, ...(draftSaved && { draftSaved: true }), ...toolFields(record),
      unread: isUnread(record), working: !!run, elapsedSeconds: run ? Math.max(0, Math.floor((now() - run.startedAt) / 1000)) : null,
      files,
      ...(run ? { pending: run.text, ...(run.calendar && { pendingCalendar: true }), ...(run.mail && { pendingMail: true }),
        ...(run.progress && { progress: run.progress }),
        ...(run.toolStatus && { toolStatus: run.toolStatus }) }
        : error ? { error: safeAiFailure({ code: error }), ...(safe && { quota: safe }),
          ...(error === 'context too large' && size && { size }) } : {}) };
  }
  // Chat detail for the app: calendarAvailable says whether the long-press menu offers the Calendar switch.
  const detailFor = async record => {
    const result = detail(record);
    const session = record.claudeWorkspace;
    if (session && !session.transcript && !result.working) {
      result.files.transcript = transcriptFolder(await workspaceTranscript(projects, session.folder, session.sessionId));
    }
    return { ...result, ...(calendar && { calendarAvailable: await calendar.available() }),
      ...(mailContext && { mailAvailable: mailContext.available() }) };
  };
  // Returns the engine choice; for an old plain id ('claude', 'codex', from an app's saved default or an older app) that
  // the bridge no longer lists, the matching workspace engine and `legacy`, the old id (2026-12-18).
  async function chatEngine(input, usePreset = false) {
    // Fresh probe: capabilities may serve a stale "available"; generation must not pick a wrong engine.
    const rows = await safeModels({ fresh: true });
    let engine = rows.find(row => row.id === input?.engine && row.available);
    let legacy;
    if (!engine && typeof input?.engine === 'string' && Object.hasOwn(LEGACY_ENGINE, input.engine) &&
        !rows.some(row => row.id === input.engine)) {
      legacy = input.engine;
      engine = rows.find(row => row.id === LEGACY_ENGINE[legacy] && row.available);
    }
    if (!engine) throw new AiError('engine unavailable', 503);
    // An old id's preset: its own saved model and effort when set, else the workspace engine's.
    if (legacy && input.model === undefined && settings[legacy] && (settings[legacy] === engine.model || engine.models?.includes(settings[legacy]))) {
      input = { ...input, model: settings[legacy], ...(input.effort === undefined && settings.efforts?.[legacy] !== undefined
        && supportsEffort(engine, settings[legacy], settings.efforts[legacy]) && { effort: settings.efforts[legacy] }) };
    }
    if (input.model !== undefined && (!input.model || (input.model !== engine.model && !engine.models?.includes(input.model)))) {
      throw new AiError('model unavailable', 400);
    }
    const model = input.model ?? engine.model;
    const group = effortGroup(engine, model);
    const effort = input.effort === undefined && usePreset && model === engine.model ? engine.effort : input.effort;
    if (effort != null && !supportsEffort(engine, model, effort)) throw new AiError('effort unavailable', 400);
    const hasEfforts = !!group || (Object.hasOwn(engine.efforts ?? {}, model) && engine.efforts[model].length > 0);
    return { engine: engine.id, model: (effort && group?.variants[effort]) || model,
      ...(group && { modelLabel: group.label }), ...(hasEfforts && { effort: effort ?? null }),
      ...(legacy && { legacy }) };
  }
  async function create(input) {
    if (!input || typeof input !== 'object' || Array.isArray(input)) throw bad();
    const { legacy, ...choice } = await chatEngine(input, true);
    if (input.calendar !== undefined && typeof input.calendar !== 'boolean') throw bad();
    if (input.mail !== undefined && typeof input.mail !== 'boolean') throw bad();
    // tools (2026-12-18): the chat's own switches from the start (Claude and Codex only).
    const ownTools = input.tools === undefined ? null : toolPatch(input.tools);
    if (input.tools !== undefined && (!ownTools || !WORKSPACE_ENGINES.has(choice.engine))) throw bad();
    const item = itemRef(input.item);
    // A page snapshot comes with the request; every other source is read from its module.
    let pageText;
    if (item?.kind === 'page') {
      pageText = typeof input.source === 'string' ? input.source.replace(/\0/g, '').trim() : '';
      if (!pageText || pageText.length > PAGE_TEXT_MAX) throw bad();
    } else if (input.source !== undefined) throw bad();
    const title = item?.kind === 'page' ? singleLine(input.title).slice(0, 200)
      : item ? (await context(item, singleLine(input.title))).title : '';
    const withCalendar = Boolean(calendar && !item &&
      (input.calendar === undefined ? await calendar.startsOn() : input.calendar && await calendar.available()));
    // Mail and messages (2026-12-15): like Calendar, only standalone chats take the Settings default.
    const withMail = Boolean(mailContext?.available() && !item &&
      (input.mail === undefined ? settings.mailNewChats === true : input.mail));
    const tools = legacy ? { ...legacyTools(legacy), ...ownTools } : ownTools ? { ...toolDefaults(choice.engine), ...ownTools } : null;
    const record = { id: randomUUID(), item, title: singleLine(title), ...choice,
      updatedAt: now(), history: [], ...(withCalendar && { calendar: true }), ...(withMail && { mail: true }),
      ...(tools && { tools }), ...(pageText && { pageText }) };
    await save(record);
    return detailFor(record);
  }
  // What the engine reads of an earlier answer that proposed an event: the answer and one line naming the event
  // and what became of it, so 'make it 4 pm instead' can propose a corrected one.
  function engineContent(message) {
    if (message.role !== 'assistant' || (!message.event && !message.eventError)) return message.content;
    const event = message.event;
    const note = event
      ? `[Event proposed: ${event.title}, ${event.allDay ? (event.start === event.end ? event.start + ' all day' : `${event.start} to ${event.end} all day`)
        : `${event.start} to ${event.end} (${event.timeZone})`}, calendar ${event.calendarName}; ${
        event.status === 'added' ? 'the user added it' : event.status === 'cancelled' ? 'the user cancelled it' : 'not added yet'}]`
      : `[The event block was refused: ${message.eventError}]`;
    return [message.content, note].filter(Boolean).join('\n\n');
  }
  async function send(id, input) {
    let record = recordOf(id);
    const text = typeof input?.text === 'string' ? input.text.trim() : '';
    if (!text || text.includes('\0')) throw bad();
    if (input.timeZone !== undefined && !validZone(input.timeZone)) throw bad();
    if (pending.has(id)) throw new AiError('already thinking', 409);
    if (pending.size >= 12) throw new AiError('bridge busy', 503);
    // The user's time zone: the phone's, which the app sends with each question; the PC's for older apps.
    const zone = validZone(input.timeZone) ?? pcZone();
    const withCalendar = Boolean(record.calendar && calendar);
    const withMail = Boolean(record.mail && mailContext?.available());
    const run = { text, startedAt: now(), calendar: withCalendar, mail: withMail };
    // Claude and Codex (2026-12-18): the chat's tool switches pick the run. Files on: the workspace run in the working
    // folder (code and web by their switches). Files off: the plain runner, as the old Claude or Codex engine ran.
    const tools = chatTools(record);
    const webEnabled = tools ? tools.web : settings.webSearch?.[record.engine] !== false;
    const runner = tools && !tools.files ? PLAIN_RUNNER[record.engine] : record.engine;
    const workspaceConfig = configuredWorkspace();
    pending.set(id, run);
    // The send acknowledgement is immediate. Polling works on both private HTTP and the relay,
    // even when an engine or the local GPU queue takes longer than the request timeout.
    void (async () => {
      let size, turn, mailTurn, question, moved = [], sessionKey;
      // Summary work is isolated until the turn saves against the latest record.
      let document = record.longDocument && { ...record.longDocument };
      try {
        // A chat whose model left the engine's catalog continues on the engine's current model (2026-12-07).
        // The reply's model label names the new model; `replacedModel` names the gone one.
        let replacedModel;
        const row = (await safeModels()).find(candidate => candidate.id === record.engine);
        const listed = (row?.models ?? []).filter(name => name !== 'auto');
        if (row?.available && CATALOG_ENGINES.has(row.id) && listed.length && row.model &&
            !row.models.includes(record.model)) {
          replacedModel = record.model;
          record = { ...record, model: row.model, modelLabel: undefined, effort: undefined };
          console.log(`[ai] ${record.engine} chat model missing, using ${row.model}`);
        }
        const { key: keyForTurn } = await credential(record.engine);
        if (record.engine !== 'local' && KEY_ENGINES.includes(record.engine) && !keyForTurn) throw new AiError('engine unavailable', 503);
        const credits = record.engine === 'local' ? ollamaCreditState(keyForTurn) : undefined;
        const revision = record.item?.kind === 'reader' ? await context.readerRevision?.(record.item.id) : undefined;
        if (document && document.revision !== revision) document = undefined;
        const source = record.item?.kind === 'page' ? record.pageText ?? ''
          : record.item ? document?.text ?? (await context(record.item, record.title)).text : null;
        // Read fresh for every turn (cached a minute in bridge/calendar.mjs): never stored in the chat file.
        const calendarText = withCalendar ? await calendar.context({ zone, at: now() }) : null;
        question = { role: 'user', content: text, ...(withCalendar && { calendar: true }), ...(withMail && { mail: true }) };
        const history = [...record.history, question];
        let workspace, seen = 0;
        sessionKey = runner === record.engine ? WORKSPACE_RECORD[record.engine] : undefined;
        const codexTurn = record.engine === CODEX_WORKSPACE_ENGINE;
        if (sessionKey) {
          const stored = record[sessionKey];
          // One working folder per chat, shared by Claude (workspace) and Codex (workspace): the folder of its first
          // workspace turn; Settings applies only to a chat that has none yet.
          const fixed = chatFolder(record);
          const cwd = await workingFolder(fixed ?? workspaceConfig.folder);
          if (!cwd || (fixed && cwd !== fixed)) throw new AiError('workspace folder unavailable', 503);
          if (!stored) {
            // Claude: reserve the session UUID before Claude can write a transcript, so a bridge restart finds that
            // same session. Codex: reserve the scratch key; the thread id arrives with the first turn.
            await serial(id, async () => {
              const latest = recordOf(id);
              await save(record = { ...latest, [sessionKey]: codexTurn
                ? { folder: cwd, scratchKey: randomUUID(), threadId: null, historyCount: 0 }
                : { folder: cwd, sessionId: randomUUID(), historyCount: 0 } });
            });
          }
          const session = record[sessionKey];
          let transcript;
          if (codexTurn) {
            // Codex resumes by thread id; the session file is only shown in Chat files.
            transcript = session.threadId ? await codexTranscript(codexFiles, session.threadId) : null;
          } else {
            transcript = await workspaceTranscript(projects, cwd, session.sessionId);
            if (session.historyCount > 0 && !transcript) throw new AiError('workspace transcript unavailable', 502);
          }
          // Mail turns run with only the built-in document tools, web tools and the bridge MCP.
          // A third-party connector or command runner could bypass the draft-only interface.
          const connectors = !codexTurn && workspaceConfig.connectors && !withMail;
          workspace = { folder: cwd, transcript, connectors,
            ...(codexTurn ? { threadId: session.threadId } : { sessionId: session.sessionId }) };
          // Turns this engine's session has already seen (it resumes); 0 for a new session.
          seen = (codexTurn ? session.threadId : transcript) ? session.historyCount : 0;
          // Run code and skills (2026-12-15): the engine's own scratch (bridge/ai-workspace.mjs engineScratch). A
          // cloud-synced working folder also gets the after-turn sweep (and, for Claude, the refusal hook). No usable
          // scratch: the turn runs document-only. Codex always gets a scratch when the folder syncs, because its
          // shell can write a script there even with code off; the sweep moves it out.
          const scratchKey = codexTurn ? session.scratchKey : session.sessionId;
          const synced = cloudSynced(cwd, workspaceEnv);
          const wantsCode = tools.code && !withMail;
          const scratch = wantsCode || (codexTurn && synced)
            ? await engineScratch(record.engine, { sessionId: scratchKey, cwd, stored: session.scratch, env: workspaceEnv }) : null;
          if (wantsCode && scratch) workspace.code = { scratch, synced, libreOffice: findLibreOffice(workspaceEnv) };
          else if (wantsCode) console.log(`[ai] ${record.engine}: no scratch folder outside the working folder and cloud sync; running without code`);
          if (scratch && synced && (workspace.code || codexTurn)) workspace.sweep = { scratch };
        }
        // Mail search runs fresh. Draft receipts come from Gmail, independently of the model's answer.
        if (withMail) {
          mailTurn = await mailContext.turn({ engine: runner, question: text,
            folder: workspace?.folder ?? null, toolEngine: MAIL_TOOL_ENGINES.has(runner),
            previousDraft: record.history.at(-1)?.draftId, canWrite: () => records.get(id)?.mail === true });
          run.draftReceipts = mailTurn.draftReceipts;
        }
        // The turns the engine gets: all of them for a stateless engine; for a workspace engine the ones its session
        // has not seen. More than the new question means another engine answered in between (a switch): bound them
        // and add the folder's documents (handoff, 2026-12-15).
        let unseen = history.slice(seen);
        if (workspace && unseen.length > 1) {
          const bounded = boundedHistory(unseen.map(message => ({ role: message.role, content: engineContent(message) })));
          unseen = unseen.slice(bounded.omitted);
          workspace.handoff = { state: await folderState(workspace.folder), omitted: bounded.omitted };
        }
        turn = { id: runner, model: record.model, key: keyForTurn, source, webEnabled,
          ...(record.effort && { effort: record.effort }),
          ...(record.item?.kind === 'reader' && { quietDiagnostics: true }),
          ...(calendarText && { calendar: { text: calendarText.text, rules: calendarText.rules } }),
          ...(mailTurn && { mail: mailTurn }),
          ...(credits && { setOllamaWebNeedsCredits: needed => { credits.needed = needed; } }),
          history: unseen.map(message => ({ role: message.role, content: engineContent(message) })),
          ...(workspace && { workspace, onStatus: status => { run.toolStatus = status; } }) };
        let answer, documentMode;
        if (engines.inputBudget) {
          const budget = await engines.inputBudget(turn);
          size = documentSize(source, budget);
          const report = mode => console.log(`[ai] ${record.engine} sourceTokens=${size.sourceTokens} limit=${size.limit} ${size.unit} mode=${mode}`);
          if (sourceCost(source ?? '', budget.unit) <= budget.limit) {
            report('fits');
          } else if (!workspace && record.item?.kind === 'reader' && source && budget.limit > 0) {
            if (!document?.text) document = { ...indexDocument(source, document), revision };
            documentMode = wholeDocumentRequest(text) ? 'map-reduce' : 'relevant';
            answer = await answerFromDocument({ engines, turn, document, mode: documentMode, size,
              report, progress: progress => { run.progress = progress; } });
          } else {
            report('refused');
            throw tooLarge(size);
          }
        }
        // The sweep's before listing is taken just before the engine starts and compared after it ends, whether the
        // turn succeeded or failed. Real clock: file times come from the file system, not from the injected now().
        const guard = workspace?.sweep ? { startedAt: Date.now(), before: await snapshotFolder(workspace.folder) } : null;
        if (guard?.before.truncated) console.log(`[ai] ${record.engine}: working folder too large to list; sweep off for this turn`);
        try { answer ??= await engines.answer(turn); }
        finally {
          mailTurn?.summary();
          if (guard) {
            moved = await sweepNewCode({ folder: workspace.folder, scratch: workspace.sweep.scratch, ...guard })
              .catch(error => { console.log(`[ai] ${record.engine}: sweep failed (${error?.code || 'error'})`); return []; });
            // Names only, never contents.
            if (moved.length) console.log(`[ai] ${record.engine}: moved ${moved.length} code item(s) to scratch: ${moved.join(', ').slice(0, 400)}`);
          }
        }
        let sessionUpdate;
        if (workspace) {
          const session = record[sessionKey];
          let transcript;
          if (codexTurn) transcript = await codexTranscript(codexFiles, answer.threadId);
          else {
            transcript = await workspaceTranscript(projects, workspace.folder, workspace.sessionId);
            if (!transcript) throw new AiError('workspace transcript unavailable', 502);
          }
          const scratch = workspace.code?.scratch ?? workspace.sweep?.scratch;
          sessionUpdate = { [sessionKey]: { ...session, ...(codexTurn && { threadId: answer.threadId }), transcript,
            historyCount: history.length + 1,
            recent: [...new Set([...(answer.workspaceFiles ?? []), ...(session.recent ?? [])])].slice(0, 12),
            ...(scratch && { scratch }),
            ...((moved.length || session.moved) && { moved: [...new Set([...moved, ...(session.moved ?? [])])].slice(0, 24) }) } };
        }
        const raw = typeof answer === 'string' ? answer : answer.content;
        // A proposed event leaves the answer's text and is kept, checked, beside it (status 'proposed'); the
        // glasses and the phone review it, and only POST .../event adds it.
        const checked = calendarText ? calendar.proposal(raw, calendarText) : { content: raw };
        const receipts = mailTurn?.draftReceipts ?? [];
        const content = [...receipts.map(receipt => receipt.description), checked.content].filter(Boolean).join('\n\n');
        const reply = { role: 'assistant', content, engine: record.engine, model: answer?.model ?? record.model,
          ...(receipts.length && { draftId: receipts.at(-1).id }),
          ...(replacedModel && { replacedModel }),
          ...(record.modelLabel && { modelLabel: record.modelLabel }), ...(record.effort !== undefined && { effort: record.effort }),
          ...(documentMode && { documentMode, ...(record.model === 'auto' && { autoModel: true }) }),
          ...(checked.event && { event: checked.event }), ...(checked.eventError && { eventError: checked.eventError }) };
        if (answer?.notice === 'web quota fallback') {
          reply.notice = answer.notice;
          if (record.engine === 'local' && answer.webFallbackReason === 'out of credits') reply.webFallbackReason = answer.webFallbackReason;
        }
        // The latest record, not the one this turn started from: the Calendar switch, an event's state or a read
        // mark may have changed while the engine worked. repliedAt: the turn finished (read marks, 2026-12-02).
        const finished = now();
        await serial(id, async () => {
          const latest = records.get(id) ?? record;
          await save({ ...latest, ...(replacedModel && { model: record.model, modelLabel: undefined, effort: undefined }),
            ...sessionUpdate,
            error: undefined, quota: undefined, size: undefined, longDocument: cacheableDocument(document),
            updatedAt: finished, repliedAt: finished, draftSaved: receipts.length > 0,
            title: latest.title || (latest.item ? '' : singleLine(text)),
            history: [...latest.history, question, reply] });
        });
      } catch (error) {
        const reason = safeAiFailure(error);
        const quota = reason === 'rate limited' || reason === 'quota used up' ? safeQuota(error?.quota) : undefined;
        const note = quotaLog(quota, record.engine);
        const provider = record.item?.kind !== 'reader' && typeof error?.logDetail === 'string' && error.logDetail
          ? ` [${error.logDetail}]` : '';
        console.log(`[ai] ${record.engine} failed: ${reason}${note ? ': ' + note : ''}${provider}`);
        const failureSize = reason === 'context too large' ? error?.size ?? size : undefined;
        if (failureSize && engines.fittingModel) {
          const [gemini, openrouter] = await Promise.all([credential('gemini'), credential('openrouter')]);
          const alternative = engines.fittingModel({ id: record.engine, model: record.model,
            keys: { gemini: gemini.key, openrouter: openrouter.key }, sourceTokens: failureSize.sourceTokens,
            historyTokens: estimateTokens(JSON.stringify([turn?.history, turn?.calendar])) });
          if (alternative) failureSize.alternative = alternative;
        }
        const finished = now();
        const receipts = mailTurn?.draftReceipts ?? [];
        const failure = { error: reason, quota, size: failureSize, longDocument: cacheableDocument(document),
          updatedAt: finished, repliedAt: finished, draftSaved: receipts.length > 0 };
        const withMoved = latest => moved.length && sessionKey && latest[sessionKey] ? { [sessionKey]: { ...latest[sessionKey],
          moved: [...new Set([...moved, ...(latest[sessionKey].moved ?? [])])].slice(0, 24) } } : {};
        let failed = { ...record, ...failure, ...withMoved(record) };
        try {
          await serial(id, () => {
            const latest = records.get(id) ?? record;
            return save(failed = { ...latest, ...failure, ...withMoved(latest), ...(receipts.length && {
              history: [...latest.history, question, { role: 'assistant', content: receipts.map(receipt => receipt.description).join('\n\n'),
                engine: record.engine, model: record.model, draftId: receipts.at(-1).id }],
            }) });
          });
        }
        catch {
          records.set(id, failed);
          console.log(`[ai] ${record.engine} failed: could not save reason`);
        }
      } finally { pending.delete(id); }
    })();
    return { sent: text };
  }
  async function setChatEngine(id, input) {
    recordOf(id);
    if (pending.has(id)) throw new AiError('already thinking', 409);
    if (typeof input?.engine !== 'string' || typeof input?.model !== 'string' ||
        Object.keys(input).some(key => !['engine', 'model', 'effort'].includes(key))) throw bad();
    const { legacy, ...choice } = await chatEngine(input);
    const next = await serial(id, async () => {
      const record = recordOf(id);
      if (pending.has(id)) throw new AiError('already thinking', 409);
      // An older app that picks plain Claude or Codex gets the workspace engine with its tools as the plain one had.
      const tools = legacy ? { tools: { ...legacyTools(legacy) } } : {};
      if (record.engine === choice.engine && record.model === choice.model &&
          (record.effort ?? null) === (choice.effort ?? null) && !legacy) return record;
      const change = { after: record.history.length, ...choice };
      const changed = { ...record, modelLabel: undefined, effort: undefined, ...choice, ...tools, engineChanges: [...(record.engineChanges ?? []), change],
        updatedAt: now(), error: undefined, quota: undefined, size: undefined,
        // Keep the indexed source, but make future summaries with the newly selected model.
        longDocument: record.longDocument && { ...record.longDocument, summaries: [] } };
      await save(changed);
      const selection = ({ engine, model, effort }) => JSON.stringify([engine, model, ...(effort ? [effort] : [])]);
      console.log(`[ai] chat=${id} engine=${selection(record)} -> ${selection(choice)}`);
      return changed;
    });
    return detailFor(next);
  }
  // POST /api/ai/chats/<id>/calendar { on }: the chat's Calendar switch (the glasses' long-press menu). It applies
  // to the next question; earlier questions keep the mark they were sent with.
  async function setChatCalendar(id, input) {
    const record = recordOf(id);
    if (!input || typeof input !== 'object' || typeof input.on !== 'boolean' || Object.keys(input).length !== 1) throw bad();
    if (!calendar) throw new AiError('calendar not connected', 409);
    if (input.on && !await calendar.available()) throw new AiError('calendar not connected', 409);
    const next = await serial(id, async () => {
      const { calendar: _old, ...rest } = recordOf(id);
      const changed = input.on ? { ...rest, calendar: true } : rest;
      await save(changed);
      return changed;
    });
    return detailFor(next);
  }
  // POST /api/ai/chats/<id>/mail { on } (2026-12-15): the chat's Mail and messages switch (the glasses' long-press
  // menu). It applies to the next question.
  async function setChatMail(id, input) {
    recordOf(id);
    if (!input || typeof input !== 'object' || typeof input.on !== 'boolean' || Object.keys(input).length !== 1) throw bad();
    if (input.on && !mailContext?.available()) throw new AiError('mail unavailable', 409);
    const next = await serial(id, async () => {
      const { mail: _old, ...rest } = recordOf(id);
      const changed = input.on ? { ...rest, mail: true } : rest;
      await save(changed);
      return changed;
    });
    return detailFor(next);
  }
  // POST /api/ai/chats/<id>/tools { files?, code?, web? } (2026-12-18): the chat's own tool switches (the glasses'
  // long-press menu, the phone's chat sheet). Claude and Codex chats only. From then on Settings no longer changes
  // this chat's tools. Applies to the next question.
  async function setChatTools(id, input) {
    const patch = toolPatch(input);
    if (!patch) throw bad();
    if (!WORKSPACE_ENGINES.has(recordOf(id).engine)) throw new AiError('tools unavailable', 409);
    if (pending.has(id)) throw new AiError('already thinking', 409);
    const next = await serial(id, async () => {
      const latest = recordOf(id);
      const changed = { ...latest, tools: { ...toolDefaults(latest.engine), ...latest.tools, ...patch } };
      await save(changed);
      return changed;
    });
    return detailFor(next);
  }
  const eventOf = (id, eventId) => recordOf(id).history.find(message => message.role === 'assistant' && message.event?.id === eventId)?.event;
  const saveEvent = (id, eventId, patch) => serial(id, async () => {
    const latest = recordOf(id);
    let updated;
    const history = latest.history.map(message => {
      if (message.role !== 'assistant' || message.event?.id !== eventId) return message;
      updated = { ...message.event, ...patch };
      return { ...message, event: updated };
    });
    await save({ ...latest, history });
    return updated;
  });
  // POST /api/ai/chats/<id>/event { event, action: 'add', sendId } | { event, action: 'cancel' }: the review's click
  // (glasses) or Add / Cancel (phone). Add runs once per send ID and once per event: a second add of an added
  // event answers 'already added'; nothing changes an event after it.
  async function eventAction(id, input) {
    recordOf(id);
    if (!input || typeof input !== 'object' || typeof input.event !== 'string' || !['add', 'cancel'].includes(input.action)) throw bad();
    if (!calendar) throw new AiError('calendar not connected', 409);
    const event = eventOf(id, input.event);
    if (!event) throw new AiError('not found', 404);
    if (input.action === 'cancel') {
      if (event.status === 'added') throw new AiError('already added', 409);
      if (calendar.adding(input.event)) throw new AiError('adding', 409);
      return { ok: true, event: event.status === 'cancelled' ? event : await saveEvent(id, input.event, { status: 'cancelled' }) };
    }
    return calendar.once(input.sendId, input.event, async () => {
      const latest = eventOf(id, input.event);
      if (!latest) throw new AiError('not found', 404);
      if (latest.status === 'added') {
        if (latest.sendId === input.sendId) return { ok: true, event: latest };
        throw new AiError('already added', 409);
      }
      if (latest.status === 'cancelled') throw new AiError('event cancelled', 409);
      const { addedAt } = await calendar.insert(latest);
      return { ok: true, event: await saveEvent(id, input.event, { status: 'added', addedAt, sendId: input.sendId }) };
    });
  }
  function updateSettings(input) {
    const work = updating.then(async () => {
      if (!input || typeof input !== 'object' || Array.isArray(input)) throw bad();
      // An older app still keys plain Claude or Codex (2026-12-18): its value goes to the workspace engine unless the
      // same patch names that engine too.
      const aliased = map => {
        if (!map || typeof map !== 'object' || Array.isArray(map)) return map;
        const out = {};
        for (const [id, value] of Object.entries(map)) {
          if (Object.hasOwn(LEGACY_ENGINE, id)) { if (!Object.hasOwn(map, LEGACY_ENGINE[id])) out[LEGACY_ENGINE[id]] = value; }
          else out[id] = value;
        }
        return out;
      };
      const models = aliased(input.models);
      const efforts = aliased(input.efforts);
      const webSearch = aliased(input.webSearch);
      const workspace = input.claudeWorkspace;
      // mailNewChats (2026-12-15): Settings > AI Chat > Mail and messages in new chats.
      const mailNewChats = input.mailNewChats;
      if (mailNewChats !== undefined && typeof mailNewChats !== 'boolean') throw bad();
      if (workspace !== undefined && (!workspace || typeof workspace !== 'object' || Array.isArray(workspace) ||
          Object.keys(workspace).some(key => !['folder', 'connectors', 'code'].includes(key)) ||
          (workspace.folder !== undefined && workspace.folder !== null && !validWorkspaceFolder(workspace.folder)) ||
          (workspace.connectors !== undefined && typeof workspace.connectors !== 'boolean') ||
          (workspace.code !== undefined && typeof workspace.code !== 'boolean'))) throw bad();
      if (workspace?.folder && !await workingFolder(workspace.folder)) throw new AiError('workspace folder unavailable', 400);
      if (models !== undefined && (!models || typeof models !== 'object' || Array.isArray(models))) throw bad();
      for (const [id, model] of Object.entries(models ?? {})) {
        if (!ENGINE_IDS.includes(id) || typeof model !== 'string' || model.length > 200 ||
          (model !== '' && !/^[a-z0-9][a-z0-9./:_\-\[\],=]*$/i.test(model))) throw bad();
      }
      if (efforts !== undefined && (!efforts || typeof efforts !== 'object' || Array.isArray(efforts))) throw bad();
      const selections = Object.entries(efforts ?? {});
      if (selections.some(([id, effort]) => !ENGINE_IDS.includes(id) || (effort !== null && typeof effort !== 'string'))) throw bad();
      if (selections.some(([, effort]) => effort !== null)) {
        const choices = await safeModels({ fresh: true });
        for (const [id, effort] of selections) {
          if (effort === null) continue;
          const engine = choices.find(row => row.id === id);
          if (!engine || !supportsEffort(engine, models?.[id] ?? engine.model, effort)) throw new AiError('effort unavailable', 400);
        }
      }
      if (webSearch !== undefined && (!webSearch || typeof webSearch !== 'object' || Array.isArray(webSearch))) throw bad();
      for (const [id, enabled] of Object.entries(webSearch ?? {})) {
        if (!ENGINE_IDS.includes(id) || typeof enabled !== 'boolean') throw bad();
      }
      // tools (2026-12-18): { claude-workspace?: { files?, code? }, codex-workspace?: {...} }, the new-chat defaults of
      // Claude and Codex. Web search keeps its own field (webSearch) so older apps and settings files still agree.
      const tools = input.tools;
      if (tools !== undefined && (!tools || typeof tools !== 'object' || Array.isArray(tools) ||
          Object.entries(tools).some(([id, patch]) => !WORKSPACE_ENGINES.has(id) || !toolPatch(patch) || 'web' in patch))) throw bad();
      for (const id of KEY_ENGINES) {
        const nextKey = input[KEY_FIELDS[id]];
        if (nextKey !== undefined && nextKey !== null && !validKey(nextKey)) throw bad();
      }
      if (models || webSearch || efforts || workspace || tools || mailNewChats !== undefined) {
        const next = { ...settings, ...models, ...(webSearch && { webSearch: { ...settings.webSearch, ...webSearch } }),
          ...(mailNewChats !== undefined && { mailNewChats }) };
        if (tools) {
          next.tools = { ...settings.tools };
          for (const [id, patch] of Object.entries(tools)) next.tools[id] = { ...settings.tools?.[id], ...patch };
        }
        if (workspace) next.claudeWorkspace = { ...settings.claudeWorkspace, ...workspace };
        if (efforts || settings.efforts) {
          next.efforts = { ...settings.efforts, ...efforts };
          for (const id of Object.keys(models ?? {})) {
            if (efforts?.[id] === undefined && models[id] !== settings[id]) delete next.efforts[id];
          }
          for (const [id, effort] of selections) if (effort === null) delete next.efforts[id];
        }
        await atomic(settingsFile, JSON.stringify(next));
        settings = next;
      }
      for (const id of KEY_ENGINES) {
        const nextKey = input[KEY_FIELDS[id]];
        if (nextKey === null) { await rm(keyFile(id), { force: true }); phoneKeys[id] = ''; }
        else if (nextKey !== undefined) { await atomic(keyFile(id), nextKey); phoneKeys[id] = nextKey; }
      }
      // Keys or models changed: drop the SWR list so the next read probes again.
      invalidateEngines();
      return phoneSettings();
    });
    updating = work.catch(() => {});
    return work;
  }
  const routes = {
    'GET /api/ai/engines': async () => ({ engines: await safeModels() }),
    'GET /api/ai/settings': phoneSettings,
    'POST /api/ai/settings': (_q, input) => updateSettings(input),
    'GET /api/ai/engines/openrouter/models': async () => {
      if (!engines.listOpenRouterModels) throw new AiError('engine unavailable', 503);
      return engines.listOpenRouterModels();
    },
    'POST /api/ai/engines/cursor/models': async () => {
      if (!engines.refreshCursorModels) throw new AiError('engine unavailable', 503);
      await engines.refreshCursorModels();
      invalidateEngines();
      return phoneSettings();
    },
    'POST /api/ai/engines/gemini/models': async () => {
      if (!engines.refreshGeminiModels) throw new AiError('engine unavailable', 503);
      const { key } = await credential('gemini');
      await engines.refreshGeminiModels(key);
      invalidateEngines();
      return phoneSettings();
    },
    'GET /api/ai/chats': q => {
      const page = Number(q.get('page') ?? 0);
      const rawSize = q.get('size');
      const size = Number(rawSize ?? 8);
      if (!Number.isSafeInteger(page) || page < 0 || !Number.isSafeInteger(size) || size < 1 || size > 40) throw bad();
      let item = null;
      try { if (q.has('item')) item = JSON.stringify(itemRef(JSON.parse(q.get('item')))); }
      catch { throw bad(); }
      const rows = [...records.values()]
        .filter(record => listed(record) && (item === null || item === JSON.stringify(record.item)))
        .sort((a, b) => b.updatedAt - a.updatedAt || b.id.localeCompare(a.id));
      const start = page * size;
      const end = start + size;
      // unread: the chats of this list (every page) with a finished turn not yet opened: row 0's '[AI Chat {N}]'.
      return { items: rows.slice(start, end).map(summary), total: rows.length, unread: rows.filter(isUnread).length,
        hasMore: end < rows.length, ...(rawSize !== null && { size }) };
    },
    'POST /api/ai/chats': (_q, input) => create(input),
    // Search (2026-12-02; bridge/search.mjs): Enter on a Ctrl+F query in the AI Chat list. The stored chats
    // (already in memory) whose title, questions and answers hold every word, in the list's order (newest
    // first); the snippet is the first message (oldest first, as the chat's pages run) with a query word,
    // else the title. A question still being answered is not part of the record yet. Reads only.
    'GET /api/ai/search': q => {
      const { words, page, size } = readSearch(q, bad);
      const hits = [];
      for (const record of [...records.values()].sort((a, b) => b.updatedAt - a.updatedAt || b.id.localeCompare(a.id))) {
        if (hits.length >= MAX_RESULTS) break;
        if (!listed(record)) continue;
        const messages = (record.history ?? []).map(message => String(message.content ?? ''));
        if (!matchesWords([record.title ?? '', ...messages].join('\n'), words)) continue;
        hits.push({ ...summary(record), snippet: snippetOf([...messages, record.title ?? ''], words) });
      }
      return pageOf(hits, page, size);
    },
    // Settings > Calendars on the phone (2026-12-02): every Google account, its state and calendars, the switches.
    // GET /api/ai/calendar/context (2026-12-12): read-only event text + rules for phone OpenRouter chats when the
    // PC bridge is reachable; no write targets or event insertion here.
    ...(calendar && {
      'GET /api/ai/calendar': () => calendar.status(),
      'POST /api/ai/calendar': (_q, input) => calendar.update(input),
      'GET /api/ai/calendar/context': async q => {
        const zone = q.has('zone') ? validZone(q.get('zone')) : pcZone();
        if (!zone) throw bad();
        const ctx = await calendar.context({ zone, at: now(), readOnly: true });
        return { text: ctx.text, rules: ctx.rules, zone: ctx.zone, at: ctx.at, count: ctx.count };
      },
    }),
  };
  const wrap = route => async (...args) => { await load(); return route(...args); };
  function routeFor(method, path) {
    const fixed = routes[method + ' ' + path];
    if (fixed) return wrap(fixed);
    const match = /^\/api\/ai\/chats\/([0-9a-f-]{36})(?:\/(messages|delete|read|calendar|mail|engine|event|tools))?$/.exec(path);
    if (!match) return undefined;
    const [, id, action] = match;
    if (method === 'GET' && !action) return wrap(() => detailFor(recordOf(id)));
    // Admit a turn after any in-flight chat write so it sees the committed engine choice.
    if (method === 'POST' && action === 'messages') return wrap((_q, input) => serial(id, () => send(id, input)));
    if (method === 'POST' && action === 'engine') return wrap((_q, input) => setChatEngine(id, input));
    if (method === 'POST' && action === 'calendar') return wrap((_q, input) => setChatCalendar(id, input));
    if (method === 'POST' && action === 'mail') return wrap((_q, input) => setChatMail(id, input));
    if (method === 'POST' && action === 'tools') return wrap((_q, input) => setChatTools(id, input));
    if (method === 'POST' && action === 'event') return wrap((_q, input) => eventAction(id, input));
    // Opened on the glasses (2026-12-02): { upTo? } = the repliedAt the app was shown, so a turn that finishes
    // between the app's read of the chat and this call stays unread. Without upTo: read up to now. Never moves
    // the mark back; answers the chat's marks.
    if (method === 'POST' && action === 'read') return wrap(async (_q, input) => {
      const record = recordOf(id);
      const keys = input && typeof input === 'object' && !Array.isArray(input) ? Object.keys(input) : null;
      if (!keys || keys.some(key => key !== 'upTo')) throw bad();
      const upTo = input.upTo;
      if (upTo !== undefined && (!Number.isSafeInteger(upTo) || upTo < 0)) throw bad();
      const at = Math.min(upTo ?? now(), now());
      if (!(readMarks.get(id) >= at)) {
        readMarks.set(id, at);
        // One write at a time, each the whole map as it is then, for chats that still exist.
        const write = readWrites.then(() => atomic(readsFile, JSON.stringify(Object.fromEntries(
          [...readMarks].filter(([chat]) => records.has(chat))))));
        readWrites = write.catch(() => {});
        await write;
      }
      // listUnread: the whole list's unread count after this read, for row 0's '[AI Chat {N}]'.
      return { ok: true, ...marks(record), listUnread: [...records.values()].filter(row => listed(row) && isUnread(row)).length };
    });
    if (method === 'POST' && action === 'delete') return wrap(() => serial(id, async () => {
      const current = recordOf(id);
      if (pending.has(id)) throw new AiError('already thinking', 409);
      // An event being added keeps its chat until Google answers.
      if (calendar && current.history.some(message => message.event && calendar.adding(message.event.id))) throw new AiError('adding', 409);
      // Reserve the id before rm yields so a new send cannot recreate the file.
      const record = records.get(id);
      records.delete(id);
      try { await rm(join(folder, id + '.json')); }
      catch (error) { records.set(id, record); throw error; }
      readMarks.delete(id);
      // Run code and skills: the fallback scratch the bridge made for this chat's session goes with the chat.
      if (record.claudeWorkspace?.sessionId) {
        await removeWorkspaceScratch(record.claudeWorkspace.sessionId, workspaceEnv)
          .catch(error => console.log(`[ai] claude-workspace: scratch not removed (${error?.code || 'error'})`));
      }
      if (record.codexWorkspace?.scratchKey) {
        await removeCodexWorkspaceScratch(record.codexWorkspace.scratchKey, workspaceEnv)
          .catch(error => console.log(`[ai] codex-workspace: scratch not removed (${error?.code || 'error'})`));
      }
      return { ok: true };
    }));
  }
  // Local or cloud AI (2026-12-05): the same model the new-chat picker would use for that engine.
  // OpenRouter modalities come from the catalog's architecture.input_modalities. Gemini chat models
  // accept audio/image via generateContent (ListModels has no input_modalities field). Claude/Codex
  // picture rows use the CLI paths already proven for Reader PDF pages. No model ID is guessed.
  async function modelForModality(engineId, modality) {
    const choices = await safeModels();
    // Pictures still names the plain engines; their model is the workspace engine's (2026-12-18).
    const row = choices.find(engine => engine.id === engineId) ??
      (Object.hasOwn(LEGACY_ENGINE, engineId) ? choices.find(engine => engine.id === LEGACY_ENGINE[engineId]) : undefined);
    if (!row?.model) {
      return { model: null, supports: false, why: `Choose a ${engineId} model in Settings → AI Chat.` };
    }
    const model = row.model;
    if (engineId === 'openrouter') {
      let catalog = null;
      try { catalog = await engines.listOpenRouterModels(true); }
      catch { /* Catalog may be unreachable; refuse rather than guess. */ }
      const entry = catalog?.models?.find(candidate => candidate.id === model);
      const need = modality === 'audio' || modality === 'image' ? modality : null;
      if (!need) {
        return { model, supports: false, why: `AI Chat's OpenRouter model does not accept ${modality}.` };
      }
      if (!entry?.inputs?.length) {
        return { model, supports: false,
          why: `OpenRouter catalog has no input modalities for ${model}.` };
      }
      if (!entry.inputs.includes(need)) {
        return { model, supports: false,
          why: `AI Chat's OpenRouter model (${model}) does not accept ${need}.` };
      }
      return { model, supports: true, why: null };
    }
    if (engineId === 'gemini' && (modality === 'audio' || modality === 'image')) {
      return { model, supports: true, why: null };
    }
    if ((engineId === 'claude' || engineId === 'codex') && modality === 'image') {
      return { model, supports: true, why: null };
    }
    return { model, supports: false, why: `AI Chat's ${engineId} model does not accept ${modality}.` };
  }
  return { routeFor, calendar: Boolean(calendar), mail: Boolean(mailContext?.available()),
    // Warm the SWR list at bridge start (and after settings) so the first capabilities call is not cold.
    warm: () => { void refreshEngines(); },
    available: wrap(async () => (await safeModels()).filter(row => row.available).map(({ id }) => id)),
    // Local or cloud AI (2026-12-05): whether Gemini / OpenRouter keys exist for cloud rows.
    credential: wrap(id => credential(id)),
    modelForModality: wrap((engineId, modality) => modelForModality(engineId, modality)),
    // Cached public OpenRouter catalog for Voice to text's independent audio model picker (2026-12-16).
    openRouterCatalog: wrap(() => engines.listOpenRouterModels ? engines.listOpenRouterModels(true) : Promise.resolve(null)) };
}
