// Read-only adapter for Orca's recorded pane -> provider transcript association.
// Never infer identity from a working directory or choose the newest transcript.
import { DatabaseSync } from 'node:sqlite';
import { existsSync } from 'node:fs';
import { open, readdir, realpath, stat } from 'node:fs/promises';
import { basename, join, relative, resolve } from 'node:path';
import { formatMessages, modelLabel, modelName } from './reader-text.mjs';
import { unwrapUserText } from './unwrap-text.mjs';
import { cursorChatsDir, opencodeDatabase, orcaProfileDir, orcaUserDataDir, piSessionRoots, transcriptRoots } from './platform.mjs';

const profile = orcaProfileDir();
const cache = new Map();
const reads = new Map();
const MAX_TEXT = 1_000_000;

// The most bytes one read takes from a saved transcript. A longer file is read from its last LIMIT
// bytes, starting at the first whole record there (2026-12-01: a coordinator session's Claude transcript
// reached 83 MB, mostly pasted pictures, and the reader refused every file over 64 MiB, so the glasses
// fell back to the ~1,100 characters of the terminal screen). The text the glasses show is capped at
// MAX_TEXT characters from the end anyway; the identity checks read the file's first records. Byte
// offsets stay absolute, so an [Image N] row re-reads its record from the right place.
export const TRANSCRIPT_READ_LIMIT = 64 * 1024 * 1024;
let readLimit = TRANSCRIPT_READ_LIMIT;
// For tests: a small limit, so a synthetic file of a few KB stands for one over 64 MiB. Returns the
// limit that was set before; no argument restores the default.
export function setTranscriptReadLimit(bytes = TRANSCRIPT_READ_LIMIT) {
  if (!Number.isSafeInteger(bytes) || bytes < 1) throw new Error('read limit must be a positive whole number of bytes');
  const before = readLimit;
  readLimit = bytes;
  return before;
}

// Bytes [from, to) of an open file (fewer at the end of the file).
async function readRange(fd, from, to) {
  const data = Buffer.alloc(Math.max(0, to - from));
  let total = 0;
  while (total < data.length) {
    const { bytesRead } = await fd.read(data, total, data.length - total, from + total);
    if (!bytesRead) break;
    total += bytesRead;
  }
  return data.subarray(0, total);
}

// The first record (one JSON line) within the file's first `limit` bytes that `accept` takes, or null.
// Read a megabyte at a time; a long line (a picture in the first message) is joined only once whole.
async function firstRecord(fd, size, limit, accept) {
  const CHUNK = 1024 * 1024, stop = Math.min(size, limit);
  let parts = [], at = 0;
  while (at < stop) {
    const chunk = await readRange(fd, at, Math.min(stop, at + CHUNK));
    if (!chunk.length) break;
    at += chunk.length;
    let from = 0, nl;
    while ((nl = chunk.indexOf(10, from)) >= 0) {
      const line = Buffer.concat([...parts, chunk.subarray(from, nl)]).toString('utf8');
      parts = [];
      from = nl + 1;
      if (!line.trim()) continue;
      let record;
      try { record = JSON.parse(line); } catch { continue; }
      if (record && typeof record === 'object' && accept(record)) return record;
    }
    parts.push(chunk.subarray(from));
  }
  return null;
}

// Where a read that starts at `position` (inside a file over the limit) finds its first whole record:
// at `position` itself when the byte before it ends a record, else after the next newline. cut: the
// read starts inside a record, whose rest is skipped rather than parsed in half.
async function recordBoundary(fd, position) {
  if (position <= 0) return { cut: false };
  const [before] = await readRange(fd, position - 1, position);
  return { cut: before !== 10 };
}
// OpenClaude is a Claude Code fork: same transcript format, its own storage folder.
const CLAUDE_LIKE = new Set(['claude', 'openclaude']);
const normalize = value => String(value || '').replace(/^\\\\\?\\/, '').replaceAll('\\', '/').replace(/\/$/, '').toLowerCase();
const formatTranscript = messages => formatMessages(messages, { preserveIndent: true });

// Orca's saved record of a pane's agent session carries an origin: 'live' (a periodic capture while the
// agent works), 'quit' (captured as Orca quit) or 'worktree-sleep' (an agent to resume when a sleeping
// workspace wakes). Orca 1.4.288's capture code does not let a periodic capture replace a 'quit' record
// that it judges the same, so a pane that outlives an Orca restart keeps 'quit'. Until 2026-12-11 only
// 'live' bound a transcript, and such panes fell back to their terminal screen (that day: both panes of
// the main checkout; one was 10 columns wide in Orca's chat view and gave the glasses no text at all).
// A 'quit' record binds only under the same checks: the pane's current PTY incarnation, agent, workspace,
// pane key and folder must all match, and the transcript's own first record must name the same session.
const BOUND_ORIGINS = new Set(['live', 'quit']);

export function transcriptBinding(session, terminal) {
  const key = `${terminal.tabId}:${terminal.leafId}`;
  const record = session.sleepingAgentSessionsByPaneKey?.[key];
  if (!['codex', 'claude', 'openclaude'].includes(terminal.agentIdentity) || !terminal.connected || terminal.orphaned ||
      (terminal.executionHostId && terminal.executionHostId !== 'local') ||
      session.terminalPtyIncarnationsByPaneKey?.[key] !== terminal.incarnationId ||
      record?.agent !== terminal.agentIdentity || !BOUND_ORIGINS.has(record.origin) || record.worktreeId !== terminal.worktreeId ||
      record.paneKey !== key || normalize(record.providerSession?.cwd) !== normalize(terminal.worktreePath)) return null;
  const provider = record.providerSession;
  if (!/^[a-f0-9-]{36}$/i.test(provider?.id || '') || !provider.transcriptPath) return null;
  return { id: provider.id, path: provider.transcriptPath, cwd: provider.cwd, provider: terminal.agentIdentity };
}

// Match provider IDs only for rows this Orca instance already lists. Terminal
// bindings retain the pane/incarnation checks used by the history reader.
export function orcaProviderSessions(terminals, chats, {
  profileDb = join(profile, 'profile-state.db'),
  agentDb = join(orcaUserDataDir(), 'agent-session-domain.db'),
} = {}) {
  const bindings = [];
  if (terminals.length && existsSync(profileDb)) {
    const db = new DatabaseSync(profileDb, { readOnly: true });
    try {
      const row = db.prepare("SELECT payload FROM profile_state_documents WHERE domain = 'workspaceSession'").get();
      const session = row && JSON.parse(row.payload);
      if (session) for (const terminal of terminals) {
        const binding = transcriptBinding(session, terminal);
        if (binding) bindings.push(binding);
      }
    } finally { db.close(); }
  }
  const localChats = chats.filter(chat => !chat.hostId || chat.hostId === 'local');
  if (localChats.length && existsSync(agentDb)) {
    const db = new DatabaseSync(agentDb, { readOnly: true });
    try {
      const find = db.prepare('SELECT adopted_native_id AS id FROM agent_session_records WHERE session_id = ?');
      for (const chat of localChats) {
        const id = find.get(chat.orcaSessionId)?.id;
        if (typeof id === 'string') bindings.push({ provider: chat.agent, id });
      }
    } finally { db.close(); }
  }
  return bindings;
}

// Cursor's agent CLI: Orca records only the chat ID for the pane (no path or
// cwd). The same exact pane/incarnation/live-record checks apply; the chat is
// then the one store whose own metadata names that ID.
const ID_ONLY = { cursor: /^[a-f0-9-]{36}$/i, opencode: /^ses_[A-Za-z0-9]{20,40}$/, opencode2: /^ses_[A-Za-z0-9]{20,40}$/,
  pi: /^[a-f0-9-]{36}$/i };
export function cursorBinding(session, terminal) {
  const key = `${terminal.tabId}:${terminal.leafId}`;
  const record = session.sleepingAgentSessionsByPaneKey?.[key];
  const shape = ID_ONLY[terminal.agentIdentity];
  if (!shape || !terminal.connected || terminal.orphaned ||
      (terminal.executionHostId && terminal.executionHostId !== 'local') ||
      session.terminalPtyIncarnationsByPaneKey?.[key] !== terminal.incarnationId ||
      record?.agent !== terminal.agentIdentity || !BOUND_ORIGINS.has(record.origin) || record.worktreeId !== terminal.worktreeId ||
      record.paneKey !== key || !shape.test(record.providerSession?.id || '')) return null;
  const provider = { cursor: 'cursor', pi: 'pi' }[terminal.agentIdentity] || 'opencode';
  const path = typeof record.providerSession.transcriptPath === 'string' ? record.providerSession.transcriptPath : undefined;
  return { id: record.providerSession.id, provider, ...(path ? { path } : {}) };
}

// OpenCode 2 (opencode / opencode2 commands): one SQLite database. A session's
// conversation is session_message rows in seq order: user { text }, assistant
// { content: [{ type: 'text' | 'reasoning' | ..., text }], model: { id } }.
// Shown: user text and assistant text parts; reasoning, tools, compaction
// summaries, idle and system rows are excluded.
export function opencodeMessages(rows) {
  const messages = [];
  let model;
  for (const row of rows) {
    let data;
    try { data = JSON.parse(row.data); } catch { continue; }
    if (row.type === 'user' && typeof data?.text === 'string' && data.text.trim()) messages.push({ role: 'user', text: unwrapUserText(data.text) });
    else if (row.type === 'assistant') {
      if (typeof data?.model?.id === 'string') model = data.model.id;
      const text = (Array.isArray(data?.content) ? data.content : []).filter(part => part?.type === 'text' && typeof part.text === 'string')
        .map(part => part.text).join('\n').trim();
      if (text) messages.push({ role: 'assistant', text });
    }
  }
  return { messages, model };
}

// Pi (pi-coding-agent): one JSONL file per session, '<timestamp>_<session id>.jsonl'
// under <agent dir>/sessions/<encoded cwd>/. Orca's Pi status extension reports the
// session ID (and file). The file is the one the record names, else the single file
// with exactly that ID in the known agent folders; its 'session' header must carry
// the same ID. Entries form a tree through parentId (Pi can branch a conversation):
// the current branch is the path from the last entry back to the root. Shown: user
// text and assistant text parts; thinking, tool calls/results and system text hidden.
export function piMessages(entries) {
  const byId = new Map(entries.filter(e => typeof e?.id === 'string').map(e => [e.id, e]));
  const branch = [];
  for (let e = entries.at(-1), guard = 0; e && guard < entries.length; e = byId.get(e.parentId), guard++) branch.push(e);
  branch.reverse();
  const messages = [];
  let model;
  for (const entry of branch) {
    if (entry.type === 'model_change' && typeof entry.modelId === 'string') model = entry.modelId;
    if (entry.type !== 'message') continue;
    const message = entry.message || {};
    const parts = typeof message.content === 'string' ? [{ type: 'text', text: message.content }] : Array.isArray(message.content) ? message.content : [];
    const text = parts.filter(part => part?.type === 'text' && typeof part.text === 'string').map(part => part.text).join('\n');
    if (message.role === 'user' && text.trim()) messages.push({ role: 'user', text: unwrapUserText(text) });
    else if (message.role === 'assistant') {
      if (typeof message.model === 'string') model = message.model;
      if (text.trim()) messages.push({ role: 'assistant', text: text.trim() });
    }
  }
  return { messages, model };
}

export async function readPiSession(binding) {
  const roots = piSessionRoots();
  const suffix = `_${binding.id}.jsonl`;
  let file = binding.path && basename(binding.path).endsWith(suffix) && await stat(binding.path).then(s => s.isFile(), () => false) ? binding.path : null;
  if (!file) {
    const matches = [];
    for (const root of roots) for (const dir of await readdir(root).catch(() => [])) {
      for (const name of await readdir(join(root, dir)).catch(() => [])) if (name.endsWith(suffix)) matches.push(join(root, dir, name));
    }
    if (matches.length !== 1) return null; // missing or ambiguous: fall back to the screen
    file = matches[0];
  }
  const info = await stat(file);
  // Over the read limit: the session header (the file's first record, which names the session) and the
  // last TRANSCRIPT_READ_LIMIT bytes from their first whole record. The branch is then followed back
  // only as far as that window reaches.
  const limit = readLimit, over = info.size > limit;
  const fd = await open(file, 'r');
  let header, data, cut = false;
  try {
    header = await firstRecord(fd, info.size, limit, () => true);
    const from = over ? info.size - limit : 0;
    data = await readRange(fd, from, info.size);
    cut = over && (await recordBoundary(fd, from)).cut;
  } finally { await fd.close(); }
  if (header?.type !== 'session' || header.id !== binding.id) throw new Error('Pi session identity does not match the selected terminal');
  const entries = [];
  // A record cut by the window's start is skipped, never parsed in half.
  const begin = cut ? (data.indexOf(10) + 1 || data.length) : 0;
  for (const line of data.subarray(begin).toString('utf8').split('\n')) {
    if (!line.trim()) continue;
    try { entries.push(JSON.parse(line)); } catch { /* a partly written last line */ }
  }
  const { messages, model } = piMessages(entries);
  let kept = messages, size = 0;
  for (let i = messages.length - 1; i >= 0; i--) { size += messages[i].text.length; if (size > MAX_TEXT) { kept = messages.slice(i + 1); break; } }
  return { text: formatTranscript(kept), model: modelName(model) || undefined, source: 'pi-transcript', limited: over || kept.length !== messages.length, messageCount: kept.length };
}

async function readOpencodeStore(binding) {
  const file = opencodeDatabase();
  if (!await stat(file).then(s => s.isFile(), () => false)) return null;
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    if (!db.prepare('SELECT 1 FROM session_v2 WHERE id = ?').get(binding.id)) return null; // unknown or older-format session: use the screen
    const { messages, model } = opencodeMessages(db.prepare('SELECT type, data FROM session_message WHERE session_id = ? ORDER BY seq').all(binding.id));
    const sessionModel = () => { try { return JSON.parse(db.prepare('SELECT model FROM session_v2 WHERE id = ?').get(binding.id)?.model || 'null')?.id; } catch { return undefined; } };
    let kept = messages, size = 0;
    for (let i = messages.length - 1; i >= 0; i--) { size += messages[i].text.length; if (size > MAX_TEXT) { kept = messages.slice(i + 1); break; } }
    return { text: formatTranscript(kept), model: modelName(model ?? sessionModel()) || undefined, source: 'opencode-transcript', limited: kept.length !== messages.length, messageCount: kept.length };
  } finally { db.close(); }
}

// Cursor's store.db: a meta row (hex JSON: agentId, latestRootBlobId,
// lastUsedModel, ...) and content-addressed blobs. The root blob is protobuf;
// its repeated field 1 lists the conversation's message blob IDs in order, and
// each message blob is JSON { role, content }. Shown: the user's own query (the
// <user_query> part; context Cursor injects has none) and the assistant's text
// parts. Reasoning, tool calls, tool results and system text are excluded.
function rootMessageIds(root) {
  const ids = [];
  let at = 0;
  const varint = () => { let value = 0, shift = 0, byte; do { byte = root[at++]; value += (byte & 0x7f) * 2 ** shift; shift += 7; } while (byte & 0x80 && at < root.length); return value; };
  while (at < root.length) {
    const tag = varint(), field = Math.floor(tag / 8), wire = tag & 7;
    if (wire === 2) {
      const length = varint();
      if (field === 1 && length === 32) ids.push(root.subarray(at, at + 32).toString('hex'));
      at += length;
    } else if (wire === 0) varint();
    else if (wire === 1) at += 8;
    else if (wire === 5) at += 4;
    else break; // unknown wire type: stop rather than misread
  }
  return ids;
}

export function cursorMessages(meta, blob) {
  const messages = [];
  for (const id of rootMessageIds(blob(meta.latestRootBlobId) || Buffer.alloc(0))) {
    let record;
    try { record = JSON.parse(blob(id)?.toString('utf8') || ''); } catch { continue; } // binary blobs are not messages
    if (record?.role === 'user') {
      // Content is a string or a list of { type: 'text', text } parts.
      const content = typeof record.content === 'string' ? record.content : Array.isArray(record.content)
        ? record.content.filter(part => part?.type === 'text' && typeof part.text === 'string').map(part => part.text).join('\n') : '';
      const query = /<user_query>([\s\S]*?)<\/user_query>/.exec(content)?.[1];
      if (query?.trim()) messages.push({ role: 'user', text: unwrapUserText(query) });
    } else if (record?.role === 'assistant' && Array.isArray(record.content)) {
      const text = record.content.filter(part => part?.type === 'text' && typeof part.text === 'string').map(part => part.text).join('\n').trim();
      if (text) messages.push({ role: 'assistant', text });
    }
  }
  return messages;
}

async function readCursorStore(binding) {
  const chats = cursorChatsDir();
  const matches = [];
  for (const dir of await readdir(chats).catch(() => [])) {
    if (!/^[a-f0-9]{32}$/i.test(dir)) continue;
    const file = join(chats, dir, binding.id, 'store.db');
    if (await stat(file).then(s => s.isFile(), () => false)) matches.push(file);
  }
  if (matches.length !== 1) return null; // missing or ambiguous: fall back to the screen
  const db = new DatabaseSync(matches[0], { readOnly: true });
  try {
    const meta = JSON.parse(Buffer.from(db.prepare('SELECT value FROM meta WHERE key = ?').get('0')?.value || '', 'hex').toString('utf8'));
    if (meta.agentId !== binding.id) throw new Error('Cursor chat identity does not match the selected terminal');
    const query = db.prepare('SELECT data FROM blobs WHERE id = ?');
    const messages = cursorMessages(meta, id => { const row = query.get(id); return row ? Buffer.from(row.data) : null; });
    let kept = messages, size = 0;
    for (let i = messages.length - 1; i >= 0; i--) { size += messages[i].text.length; if (size > MAX_TEXT) { kept = messages.slice(i + 1); break; } }
    const model = modelName(meta.lastUsedModel) || undefined;
    return { text: formatTranscript(kept), model, source: 'cursor-transcript', limited: kept.length !== messages.length, messageCount: kept.length };
  } finally { db.close(); }
}

const codexImage = c => c?.type === 'input_image' && typeof c.image_url === 'string' && /^data:image\/[\w.+-]+;base64,/.test(c.image_url);
const claudeImage = b => b?.type === 'image' && b.source?.type === 'base64' && typeof b.source.data === 'string';
// The image bytes of block `block` of a transcript record.
function recordImage(record, claude, block) {
  if (claude) {
    const item = (Array.isArray(record.message?.content) ? record.message.content : []).filter(claudeImage)[block];
    return item ? Buffer.from(item.source.data, 'base64') : null;
  }
  const item = (record.payload?.content || []).filter(codexImage)[block];
  return item ? Buffer.from(item.image_url.slice(item.image_url.indexOf(',') + 1), 'base64') : null;
}

export function visibleMessage(record) {
  const p = record.payload;
  if (record.type !== 'response_item' || p?.type !== 'message' || !['user', 'assistant'].includes(p.role)) return null;
  if (p.role === 'assistant' && p.phase && !['final_answer', 'commentary'].includes(p.phase)) return null;
  const body = (p.content || []).filter(c => ['input_text', 'output_text', 'text'].includes(c.type) && typeof c.text === 'string').map(c => c.text).join('\n');
  const text = body.trim();
  // Images pasted into the session (2026-11-27): shown as [Image N] rows the glasses can open.
  const images = (p.content || []).filter(codexImage).length;
  if ((!text && !images) || (text && p.role === 'user' && /^(?:# AGENTS\.md instructions|<environment_context>|<permissions instructions>|<turn_aborted>)/.test(text))) return null;
  return { role: p.role, text: text && p.role === 'user' ? unwrapUserText(body) : text, id: p.id || null, images };
}

// Claude JSONL contains tools and reasoning alongside visible chat. Only text
// blocks from the main conversation are eligible; never render tool_result.
export function visibleClaudeMessage(record) {
  if (!['user', 'assistant'].includes(record.type) || record.isSidechain || record.isMeta || record.isCompactSummary) return null;
  const message = record.message;
  if (message?.role !== record.type) return null;
  const content = message.content;
  const body = typeof content === 'string' ? content : Array.isArray(content)
    ? content.filter(b => b.type === 'text' && typeof b.text === 'string').map(b => b.text).join('\n') : '';
  const text = body.trim();
  // Top-level image blocks only (pasted by the user); images inside tool results stay hidden.
  const images = Array.isArray(content) ? content.filter(claudeImage).length : 0;
  if ((!text && !images) || (text && record.type === 'user' && /^(?:<local-command|<command-name>|<system-reminder>|<task-notification>|This session is being continued from a previous conversation)/.test(text))) return null;
  return { role: record.type, text: text && record.type === 'user' ? unwrapUserText(body) : text, id: record.uuid || null, images };
}

export function readTranscript(file, binding) {
  const key = `${file}:${binding.id}:${binding.provider || 'codex'}`;
  const previous = reads.get(key) || Promise.resolve();
  const task = previous.catch(() => {}).then(() => parseTranscript(file, binding));
  reads.set(key, task);
  task.finally(() => { if (reads.get(key) === task) reads.delete(key); }).catch(() => {});
  return task;
}

// The record that names a transcript's session: Claude's first main-conversation user or assistant
// record (it carries sessionId and the starting cwd; later records carry the cwd of the moment), Codex's
// session_meta (its first line).
const namesSession = claude => record => claude ? ['user', 'assistant'].includes(record.type) && !record.isSidechain
  : record.type === 'session_meta';
function sessionMeta(record, claude, binding) {
  if (!claude) return record.payload ?? null;
  if (record.sessionId !== binding.id) throw new Error('Transcript identity does not match the selected terminal');
  return { id: record.sessionId, cwd: record.cwd };
}

async function parseTranscript(file, binding) {
  const info = await stat(file);
  const key = `${file}:${binding.id}:${binding.provider || 'codex'}`;
  const claude = CLAUDE_LIKE.has(binding.provider);
  let state = cache.get(key);
  if (!state || info.dev !== state.dev || info.ino !== state.ino || info.size < state.size ||
      (info.size === state.size && (info.mtimeMs !== state.mtime || info.ctimeMs !== state.ctime))) {
    // skipping: the read offset lies inside a record (after a jump to the tail); its rest is skipped.
    state = { offset: 0, size: 0, dev: info.dev, ino: info.ino, mtime: 0, ctime: 0, messages: [], chars: 0,
      limited: false, meta: null, ids: new Set(), model: '', images: [], skipping: false };
    cache.set(key, state);
    if (cache.size > 32) cache.delete(cache.keys().next().value);
  }
  if (info.size > state.offset) {
    const limit = readLimit;
    const fd = await open(file, 'r');
    let data, from = state.offset;
    try {
      if (info.size - state.offset > limit) {
        // More than the limit to read (a long transcript opened for the first time, or one that grew by
        // that much since the last read): the session's identity from the file's first records, then the
        // last `limit` bytes from their first whole record. Text read before no longer joins up with
        // that window, so the messages and their [Image N] numbers start again from the window.
        if (!state.meta) {
          const first = await firstRecord(fd, info.size, limit, namesSession(claude));
          if (first) state.meta = sessionMeta(first, claude, binding);
        }
        from = info.size - limit;
        state.skipping = (await recordBoundary(fd, from)).cut;
        Object.assign(state, { messages: [], chars: 0, ids: new Set(), images: [], limited: true });
      }
      data = await readRange(fd, from, info.size);
    } finally { await fd.close(); }
    // A record cut by the window's start (and anything after it up to its newline) is skipped, never
    // parsed in half; with no newline yet, the whole read belongs to it.
    let begin = 0;
    if (state.skipping) {
      const nl = data.indexOf(10);
      begin = nl < 0 ? data.length : nl + 1;
      state.skipping = nl < 0;
    }
    // Leave an incomplete final record for the next read; do not lose live text.
    const end = state.skipping ? data.length : Math.max(begin, data.lastIndexOf(10) + 1);
    // Walk lines by byte offset: an [Image N] row keeps where its record starts in the file.
    for (let start = begin; start < end;) {
      const stop = data.indexOf(10, start);
      const lineStart = from + start, lineLength = stop - start;
      const line = data.subarray(start, stop).toString('utf8');
      start = stop + 1;
      if (!line.trim()) continue;
      let record;
      try { record = JSON.parse(line); } catch { continue; }
      if (CLAUDE_LIKE.has(binding.provider) && ['user', 'assistant'].includes(record.type) && !record.isSidechain) {
        // Claude records the current shell directory per message; cd during a
        // session must not invalidate its original workspace association.
        if (record.sessionId !== binding.id) throw new Error('Transcript identity does not match the selected terminal');
        state.meta ??= { id: record.sessionId, cwd: record.cwd };
      } else if (record.type === 'session_meta') state.meta = record.payload;
      // The latest model wins: Claude stamps each assistant message; Codex records
      // model and reasoning effort per turn. Synthetic/unknown names are skipped.
      if (CLAUDE_LIKE.has(binding.provider) && record.type === 'assistant' && !record.isSidechain) state.model = modelLabel(record.message?.model) || state.model;
      else if (record.type === 'turn_context') state.model = modelLabel(record.payload?.model, record.payload?.effort) || state.model;
      const message = CLAUDE_LIKE.has(binding.provider) ? visibleClaudeMessage(record) : visibleMessage(record);
      if (!message || (message.id && state.ids.has(message.id))) continue;
      if (message.id) state.ids.add(message.id);
      for (let block = 0; block < (message.images || 0); block++) {
        state.images.push({ offset: lineStart, length: lineLength, block });
        message.text = `${message.text}${message.text ? '\n' : ''}[Image ${state.images.length}]`;
      }
      state.messages.push(message);
      state.chars += message.text.length;
      while (state.chars > MAX_TEXT && state.messages.length > 1) {
        state.chars -= state.messages.shift().text.length;
        state.limited = true;
      }
    }
    state.offset = from + end;
  }
  state.size = info.size;
  state.mtime = info.mtimeMs;
  state.ctime = info.ctimeMs;
  if ((state.meta?.id || state.meta?.session_id) !== binding.id || normalize(state.meta?.cwd) !== normalize(binding.cwd)) throw new Error('Transcript identity does not match the selected terminal');
  return { text: formatTranscript(state.messages), model: state.model || undefined,
    source: CLAUDE_LIKE.has(binding.provider) ? 'claude-transcript' : 'codex-transcript', limited: state.limited, messageCount: state.messages.length };
}

// Image N (from 1) of the session's Claude or Codex transcript: the record is read again from its
// byte offset, so no image is kept in memory. Same identity checks as the history.
export async function readTranscriptImage(terminal, index) {
  const found = await transcriptFile(terminal);
  if (!found || ['cursor', 'opencode', 'pi'].includes(found.binding.provider)) throw new Error('No saved transcript with images for this terminal');
  const { file, binding } = found;
  return readTranscriptImageFile(file, binding, index);
}

export async function readTranscriptImageFile(file, binding, index) {
  await readTranscript(file, binding);
  const ref = cache.get(`${file}:${binding.id}:${binding.provider || 'codex'}`)?.images?.[index - 1];
  if (!ref) throw new Error('Image not found');
  const fd = await open(file, 'r');
  try {
    const data = Buffer.alloc(ref.length);
    const { bytesRead } = await fd.read(data, 0, ref.length, ref.offset);
    const bytes = recordImage(JSON.parse(data.subarray(0, bytesRead).toString('utf8')), CLAUDE_LIKE.has(binding.provider), ref.block);
    if (!bytes?.length) throw new Error('Image not found');
    return bytes;
  } finally { await fd.close(); }
}

async function transcriptFile(terminal) {
  const db = new DatabaseSync(join(profile, 'profile-state.db'), { readOnly: true });
  let binding;
  try {
    const row = db.prepare("SELECT payload FROM profile_state_documents WHERE domain = 'workspaceSession'").get();
    const session = row && JSON.parse(row.payload);
    binding = session && (ID_ONLY[terminal.agentIdentity] ? cursorBinding(session, terminal) : transcriptBinding(session, terminal));
  } finally { db.close(); }
  if (!binding || ['cursor', 'opencode', 'pi'].includes(binding.provider)) return binding ? { binding } : null;
  const file = await realpath(binding.path);
  const roots = transcriptRoots(binding.provider);
  const allowed = await Promise.all(roots.map(async root => {
    const actual = await realpath(root).catch(() => null);
    if (!actual) return false;
    const rel = relative(resolve(actual), resolve(file));
    return rel && !rel.startsWith('..') && !/^[A-Za-z]:/.test(rel);
  }));
  if (!allowed.some(Boolean) || !basename(file).endsWith(`${binding.id}.jsonl`)) throw new Error('Transcript path is outside the configured provider storage');
  return { file, binding };
}

export async function readConversation(terminal) {
  const resolved = await transcriptFile(terminal);
  if (!resolved) return null;
  const { file, binding } = resolved;
  if (binding.provider === 'cursor') return readCursorStore(binding);
  if (binding.provider === 'opencode') return readOpencodeStore(binding);
  if (binding.provider === 'pi') return readPiSession(binding);
  return readTranscript(file, binding);
}

export async function conversationRevision(terminal) {
  const resolved = await transcriptFile(terminal);
  if (!resolved) return ''; // No saved transcript. Screen/scrollback freshness is checked by Orca.
  const { file, binding } = resolved;
  if (!file) return null; // These providers use stores without a verified per-session file revision.
  return [file, binding.id, await transcriptFileRevision(file)];
}

export async function transcriptFileRevision(file) {
  const info = await stat(file, { bigint: true });
  return [info.dev, info.ino, info.size, info.mtimeNs, info.ctimeNs].join(':');
}
