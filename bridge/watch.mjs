import { createHash } from 'node:crypto';
import { stripVTControlCharacters } from 'node:util';
import { articlePlainText } from '../app/src/chat-article.mjs';
import { BeeperError, WATCH_REACTION_KEYS } from './beeper.mjs';
import { BRIDGE_VERSION } from './version.mjs';
import { WatchError, WATCH_AUDIO_BYTES } from './watch-audio.mjs';
import { CLAUDE_PANEL_OPEN } from './local-agents.mjs';
import { INLINE_PNG_BYTES, parseCrop, PHOTO_PATH } from './watch-photo.mjs';

const JSON_BYTES = 8 * 1024;
// Base64 plus room for the JSON fields (dimensions and optional clamped crop).
const INLINE_PNG_JSON_BYTES = Math.ceil(INLINE_PNG_BYTES / 3) * 4 + 256;
const CHAT_PHOTO_PATH = '/api/watch/chat/photo';
const SUMMARY_BYTES = 160;
const SUMMARY_AGE = 30_000;
const SUMMARY_WAIT = 2700;
const MAX_ID_BYTES = 4096;
const LANGS = ['en', 'yue', 'auto'];
const LINE_CHARS = 80;
const DEFAULT_LINES = 12;
const MAX_LINES = 40;
const THREAD_CACHE_AGE = 60_000;
const THREAD_CACHE_SIZE = 4;
const AUDIO_PART_BYTES = 65_536;
const AUDIO_PARTS = 64;
const AUDIO_UPLOAD_AGE = 120_000;
const AUDIO_UPLOADS = 4;
const TRANSCRIBE_PATH = '/api/watch/transcribe';
const AUDIO_PART_PATH = `${TRANSCRIBE_PATH}/part`;
// Messages whose image the decoder refused (an animated sticker on an older ffmpeg, a format it lacks): their chat
// rows stop offering a photo. Keys are [chat id, message id]; the oldest go first.
const FAILED_PHOTOS = 256;
const LOG_REASON_CHARS = 200;
const ERROR_STATUS = {
  'menu-changed': 409,
  'menu-open': 409,
  'terminal-closed': 409,
  'read-only': 409,
  [CLAUDE_PANEL_OPEN]: 409,
  'unknown-choice': 400,
  // The watch has no free-text flow: its click on Claude Code's 'Type something' row is refused.
  'text-required': 400,
  'send-uncertain': 502,
  'orca-unavailable': 503,
};

// Same character allowlist as POST /api/diag/page (bridge/server.mjs), capped to 200 chars, so a >= 500
// reason line explains why a watch request failed without risking control bytes or stray payloads.
function safeReason(value) {
  return String(value ?? '').replace(/[^A-Za-z0-9 :=,;|()#/_.>\[\]·-]/g, '?').slice(0, LOG_REASON_CHARS);
}

// Content-Length when it is a whole byte count. Anything else (missing, chunked, not a decimal integer) is unknown.
function declaredLength(header) {
  if (typeof header !== 'string' || !/^\d{1,15}$/.test(header)) return;
  const value = Number(header);
  return Number.isSafeInteger(value) ? value : undefined;
}

function uploadId(params) {
  const [id, extra] = params.getAll('upload');
  if (!id || extra !== undefined || id.length < 8 || id.length > 32 || /[^A-Za-z0-9_-]/.test(id)) {
    throw new WatchError('bad-request', 400);
  }
  return id;
}

function uploadNumber(params, name, min, max) {
  const [value, extra] = params.getAll(name);
  const number = Number(value);
  if (!value || extra !== undefined || /\D/.test(value) || number < min || number > max) {
    throw new WatchError('bad-request', 400);
  }
  return number;
}

const hasUploadFields = params => ['upload', 'parts', 'total'].some(key => params.has(key));

function plain(value) {
  // Strip terminal control strings before processing visible text. Preserve line boundaries for Markdown.
  const text = stripVTControlCharacters(String(value ?? '').replace(
    /(?:\x1b[PX^_]|[\x90\x98\x9e\x9f])[^]*?(?:\x1b\\|\x9c)/g, '',
  ));
  return articlePlainText(text.replace(/^\s{0,3}(?:>\s*)+/gm, '')
    .replace(/^([ \t]*)[-*+]\s+/gm, '$1• ')
    .replace(/\r\n?/g, '\n'));
}

function clip(value, max) {
  const chars = Array.from(value);
  return chars.length <= max ? value : chars.slice(0, max - 1).join('').trimEnd() + '…';
}

const cleanLine = value => value.replace(/\s+/gu, ' ').replace(/\p{Cc}/gu, '').trim();
const display = (value, max) => clip(cleanLine(plain(value)), max);
const sizeOf = payload => Buffer.byteLength(JSON.stringify(payload));
const epoch = ms => Number.isFinite(ms) ? Math.max(0, Math.floor(ms / 1000)) : 0;
const state = row => row?.needsYouAt ? 'ask' : row?.state === 'busy' ? 'work' : 'idle';
const recent = row => row.activityAt || row.lastOutputAt || 0;
const isId = value => typeof value === 'string' && value.length > 0 &&
  Buffer.byteLength(value) <= MAX_ID_BYTES && !/[\p{Cc}\s]/u.test(value);
const badRequest = () => new WatchError('bad-request', 400);
const cursorExpired = () => new WatchError('cursor-expired', 409);
const codingThreadPath = '/api/watch/coding/thread';

async function timed(timing, key, read) {
  const start = performance.now();
  try { return await read(); }
  finally { timing[key] = (timing[key] ?? 0) + Math.round(performance.now() - start); }
}

// Split one cleaned line into display rows of at most LINE_CHARS at word boundaries.
// join is how this row attaches to the previous row of the same source line: '-' for the
// first row, '+' when the break was a space (the watch inserts one), '=' when a word was cut.
function wrapLine(line, max = LINE_CHARS) {
  const chars = Array.from(line);
  if (chars.length <= max) return [{ text: line, join: '-' }];
  const parts = [];
  let i = 0;
  let join = '-';
  while (i < chars.length) {
    if (chars.length - i <= max) {
      parts.push({ text: chars.slice(i).join(''), join });
      break;
    }
    let space = -1;
    for (let j = max; j >= 1; j--) {
      if (chars[i + j - 1] === ' ') {
        space = j - 1;
        break;
      }
    }
    if (space > 0) {
      parts.push({ text: chars.slice(i, i + space).join(''), join });
      i += space + 1;
      join = '+';
    } else {
      parts.push({ text: chars.slice(i, i + max).join(''), join });
      i += max;
      join = '=';
    }
  }
  return parts;
}

function lineFingerprint(line) {
  return createHash('sha256').update(line).digest('hex').slice(0, 8);
}

// formatMessages (bridge/reader-text.mjs) marks turns before any cleaning: "/ " starts a user
// message, "> " starts an agent message, and two spaces continue the current message. Screen
// text from GET /api/thread uses that same form when the terminal reader built it. Anything
// else, including lines before the first prefixed line, has no role. A blank row stays in the
// current message: formatMessages writes one as two spaces, and a trim upstream can turn that
// into an empty line. Opening a '?' message there would pull every later continuation with it.
function splitMessages(raw) {
  const messages = [];
  let current = null;
  for (const line of String(raw ?? '').split('\n')) {
    if (!line.trim()) {
      if (current) current.lines.push(line);
      continue;
    }
    if (line.startsWith('/ ')) {
      current = { role: 'U', lines: [line.slice(2)] };
      messages.push(current);
    } else if (line.startsWith('> ')) {
      current = { role: 'A', lines: [line.slice(2)] };
      messages.push(current);
    } else if (line.startsWith('  ') && current) {
      current.lines.push(line.slice(2));
    } else if (current?.role === '?') {
      current.lines.push(line);
    } else {
      current = { role: '?', lines: [line] };
      messages.push(current);
    }
  }
  return messages;
}

// Roles are read off the raw prefixes, then each message is cleaned on its own (so a Markdown
// quote or fence cannot run into the next message) and wrapped. Offsets are into that cleaned
// text and stay put for the same source. A cursor from before this cleaning can miss once.
function roleEntries(raw) {
  const pieces = [];
  for (const message of splitMessages(raw)) {
    const text = plain(message.lines.join('\n'));
    if (text) pieces.push({ role: message.role, text });
  }
  const entries = [];
  let offset = 0;
  for (let p = 0; p < pieces.length; p++) {
    const { role, text } = pieces[p];
    const parts = text.split('\n');
    let seen = false;
    for (let i = 0; i < parts.length; i++) {
      const rawLine = parts[i];
      const cleaned = cleanLine(rawLine);
      if (cleaned) {
        wrapLine(cleaned).forEach((part, seg) => {
          entries.push({
            text: part.text, offset, seg,
            who: seen ? role.toLowerCase() : role,
            join: seg === 0 ? '-' : part.join,
          });
          seen = true;
        });
      }
      offset += rawLine.length;
      if (i < parts.length - 1 || p < pieces.length - 1) offset += 1;
    }
  }
  return entries;
}

function encodeCursor(entry) {
  return Buffer.from(JSON.stringify({
    v: 1, o: entry.offset, s: entry.seg, f: lineFingerprint(entry.text),
  })).toString('base64url');
}

function decodeCursor(value) {
  if (typeof value !== 'string' || !value) throw badRequest();
  let data;
  try {
    data = JSON.parse(Buffer.from(value, 'base64url').toString('utf8'));
  } catch {
    throw badRequest();
  }
  if (!data || data.v !== 1 || !Number.isSafeInteger(data.o) || data.o < 0 ||
      !Number.isSafeInteger(data.s) || data.s < 0 ||
      typeof data.f !== 'string' || !/^[0-9a-f]{8}$/.test(data.f)) {
    throw badRequest();
  }
  return data;
}

function parseLineCount(params) {
  const raw = params.get('n');
  if (raw === null) return DEFAULT_LINES;
  if (!/^[0-9]+$/.test(raw)) throw badRequest();
  const n = Number(raw);
  if (n < 1 || n > MAX_LINES) throw badRequest();
  return n;
}

// Prefer saved history when it ends with the screen text so paging can continue into older history.
// The comparison uses cleaned text, the same way it did before roles were kept. The caller then
// reads roles from the matching raw string, whose prefixes cleaning would have removed.
function mergeConversation(screen, historyText) {
  if (!screen) return historyText || '';
  if (!historyText) return screen;
  if (historyText === screen || historyText.endsWith('\n' + screen) || historyText.endsWith(screen)) {
    return historyText;
  }
  return screen;
}

function chooseSource(screenRaw, historyRaw) {
  const history = plain(historyRaw);
  const chosen = mergeConversation(plain(screenRaw), history);
  if (historyRaw && chosen === history) return historyRaw;
  return screenRaw;
}

function findAnchor(entries, before) {
  return entries.findIndex(entry =>
    entry.offset === before.o && entry.seg === before.s && lineFingerprint(entry.text) === before.f);
}

function id(value) {
  if (!isId(value)) throw badRequest();
  return value;
}

function messageText(value) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > 2000) throw badRequest();
  return value.trim();
}

// The per-field limits are in characters. Also bound the encoded JSON, including escaping and
// multi-byte text. Trim display strings first and keep opaque identifiers and reply indices intact.
function fit(payload, fields, rows, oldestFirst = false) {
  let limit = 2000;
  while (sizeOf(payload) > JSON_BYTES && limit > 1) {
    limit = Math.max(1, Math.floor(limit / 2));
    for (const [object, key] of fields) {
      if (typeof object[key] === 'string') object[key] = clip(object[key], limit);
    }
  }
  while (sizeOf(payload) > JSON_BYTES && rows?.length) {
    if (oldestFirst) rows.shift();
    else rows.pop();
  }
  return payload;
}

function summaryRoute(threads, unreadChats, now, summaryWaitMs) {
  let snapshot, pending;
  return async () => {
    const started = now();
    if (snapshot && started - snapshot.started < SUMMARY_AGE) return snapshot.data;
    // One refresh for concurrent callers. A stuck refresh stays shared until it settles.
    pending ??= Promise.all([Promise.resolve().then(threads), Promise.resolve().then(unreadChats)])
      .then(([rows, unread]) => {
        if (now() - started >= SUMMARY_AGE) return null;
        const data = { v: 1, ask: 0, work: 0, unread, at: epoch(started) };
        for (const row of rows) {
          const s = state(row);
          if (s !== 'idle') data[s]++;
        }
        snapshot = { started, data };
        return data;
      }).catch(() => null).finally(() => { pending = undefined; });
    let timer;
    try {
      const result = await Promise.race([pending, new Promise(resolve => { timer = setTimeout(resolve, summaryWaitMs, null); })]);
      return result ?? { v: 1, ask: 0, work: 0, unread: 0, at: 0, stale: true };
    } finally {
      clearTimeout(timer);
    }
  };
}

export function createWatch({
  coding, chat, codingAvailable, summaryThreads, decode, availableLanguages, transcribe, photos, threadRevision, peekThreadRow,
  now = Date.now, summaryWaitMs = SUMMARY_WAIT,
}) {
  const uploads = new Map();
  const dropUpload = id => {
    clearTimeout(uploads.get(id)?.expiry);
    uploads.delete(id);
  };
  const openUpload = id => {
    const cutoff = now() - AUDIO_UPLOAD_AGE;
    for (const [key, upload] of uploads) {
      if (upload.lastPart <= cutoff) dropUpload(key);
    }
    return uploads.get(id);
  };
  const listThreads = () => coding['GET /api/threads']();
  const readThread = h => coding['GET /api/thread'](new URLSearchParams({ handle: h }));
  const codingRow = async h => {
    const row = (await listThreads()).find(row => row.handle === h);
    if (!row) throw new WatchError('session-not-found', 404);
    return row;
  };
  const threadPages = new Map();
  const revisionOf = (h, timing) => threadRevision
    ? timed(timing, 'revision', async () => {
      try { return await threadRevision(h); } catch { return null; }
    })
    : Promise.resolve(null);
  async function loadThreadPage(h, before, timing) {
    const started = now();
    for (const [handle, page] of threadPages) {
      if (started - page.usedAt >= THREAD_CACHE_AGE) threadPages.delete(handle);
    }
    const saved = before && threadPages.get(h);
    const anchor = saved ? findAnchor(saved.entries, before) : -1;
    const startRevision = revisionOf(h, timing);
    if (anchor >= 0 && await startRevision === saved.revision && threadPages.get(h) === saved &&
        now() - saved.usedAt < THREAD_CACHE_AGE) {
      saved.usedAt = now();
      threadPages.delete(h);
      threadPages.set(h, saved);
      timing.cache = 1;
      return { ...saved, row: peekThreadRow?.(h) ?? saved.row, end: anchor };
    }

    const rowRead = timed(timing, 'list', () => codingRow(h));
    const threadRead = timed(timing, 'thread', () => readThread(h));
    const historyRead = timed(timing, 'history', () =>
      coding['GET /api/history'](new URLSearchParams({ handle: h }))).catch(() => null);
    // The listing decides whether this handle can be served. Keep that error
    // ahead of a failed speculative screen read, as in the sequential route.
    void threadRead.catch(() => {});
    const row = await rowRead;
    const [thread, history, revision] = await Promise.all([threadRead, historyRead, startRevision]);
    const buildStart = performance.now();
    const entries = roleEntries(chooseSource(thread.text || '', history?.text || ''));
    const end = before ? findAnchor(entries, before) : entries.length;
    timing.build = Math.round(performance.now() - buildStart);
    if (revision != null && history != null) {
      const checked = await revisionOf(h, timing);
      if (revision === checked) {
        threadPages.delete(h);
        threadPages.set(h, { row, menu: thread.menu, entries, revision, usedAt: now() });
        if (threadPages.size > THREAD_CACHE_SIZE) threadPages.delete(threadPages.keys().next().value);
      }
    }
    return { row, menu: thread.menu, entries, end };
  }
  const chatCall = (key, params, body, options) => {
    if (!chat) throw new WatchError('chat-unavailable', 503);
    return chat.routes[key](params, body, options);
  };
  const chatReply = Boolean(chat?.watchReply), chatReact = Boolean(chat?.watchReact);
  const summary = summaryRoute(summaryThreads, () => chat ? chat.watchUnread() : 0, now, summaryWaitMs);
  const failedPhotos = new Map();
  const photoDownloads = new Map();
  const photoKey = (chatId, messageId) => JSON.stringify([chatId, messageId]);
  return {
    'GET /api/watch/hello': async () => {
      const [coding, chatOn, langs] = await Promise.all([codingAvailable(), chat?.watchAvailable() ?? false, availableLanguages()]);
      const inlinePhotos = Boolean(chatOn && chat?.watchPhoto && photos?.available());
      const publicPhotos = inlinePhotos && Boolean(photos.publicOrigin);
      const voiceNotes = Boolean(chatOn && chat?.watchSpeech?.transcribe && chat.watchSpeech.available?.());
      return { ok: true, v: 1, bridge: BRIDGE_VERSION, coding, chat: chatOn,
        chatReply, chatReact, publicPhotos, inlinePhotos, voiceNotes, transcribe: langs.length > 0, langs };
    },
    'GET /api/watch/summary': summary,
    'GET /api/watch/coding': async () => {
      const time = now();
      const items = (await listThreads()).filter(row => isId(row.handle))
        .sort((a, b) => Number(state(b) === 'ask') - Number(state(a) === 'ask') || recent(b) - recent(a))
        .slice(0, 12).map(row => ({
          h: row.handle, t: display(row.title, 40), s: state(row),
          a: ['claude', 'codex', 'cursor'].includes(row.agent) ? row.agent : 'other', age: recent(row) ? epoch(time - recent(row)) : 0,
        }));
      return fit({ items }, items.map(row => [row, 't']), items);
    },
    ['GET ' + codingThreadPath]: async (params, _input, timing = {}) => {
      const h = id(params.get('h'));
      const n = parseLineCount(params);
      const beforeRaw = params.get('before');
      const before = beforeRaw === null ? null : decodeCursor(beforeRaw);
      const { row, menu: liveMenu, entries, end } = await loadThreadPage(h, before, timing);
      if (end < 0) throw cursorExpired();
      const buildStart = performance.now();
      const start = Math.max(0, end - n);
      const selected = entries.slice(start, end);
      const lines = selected.map(entry => entry.text);
      const menu = liveMenu ? {
        id: liveMenu.id, q: display(liveMenu.question, 200),
        opts: liveMenu.options.slice(0, 9).map(option => ({ v: option.value, label: display(option.label, 60) })),
      } : null;
      const replies = coding['GET /api/replies']().map(label => display(label, 60));
      let older = start > 0 ? encodeCursor(entries[start]) : null;
      const result = {
        h, t: display(row.title, 40), s: menu ? 'ask' : state(row), lines,
        who: selected.map(entry => entry.who).join(''), join: selected.map(entry => entry.join).join(''),
        older, menu, replies,
      };
      // Drop whole conversation lines from the old end first, so a long page keeps the menu and
      // replies at their character limits. who and join lose the same characters from the front
      // and both count toward the budget. The cursor is updated inside the drop so its bytes
      // cannot push the answer over. Field clipping runs only when one remaining line still does not fit.
      const fields = [[result, 't'], ...replies.map((_, i) => [replies, i])];
      if (menu) fields.push([menu, 'q'], ...menu.opts.map(option => [option, 'label']));
      let dropped = 0;
      const shrink = () => {
        while (sizeOf(result) > JSON_BYTES && lines.length) {
          lines.shift();
          result.who = result.who.slice(1);
          result.join = result.join.slice(1);
          dropped++;
          const next = start + dropped;
          result.older = next > 0 && next < entries.length ? encodeCursor(entries[next]) : null;
        }
      };
      shrink();
      if (sizeOf(result) > JSON_BYTES) fit(result, fields);
      shrink();
      timing.build = (timing.build ?? 0) + Math.round(performance.now() - buildStart);
      return result;
    },
    'POST /api/watch/coding/choice': async (_params, input) => {
      const h = id(input.h), menuId = id(input.menuId), value = id(input.v);
      await codingRow(h);
      const { menu } = await readThread(h);
      if (menu?.id !== menuId) throw new WatchError('menu-changed', 409);
      if (!menu.options.some(option => option.value === value)) throw new WatchError('unknown-choice', 400);
      const { sent } = await coding['POST /api/choice'](null, { handle: h, menuId, value });
      return { ok: true, sent: display(sent, 60) };
    },
    'POST /api/watch/coding/reply': async (_params, input) => {
      const h = id(input.h);
      if (!Number.isSafeInteger(input.i) || input.i < 0 || input.i >= coding['GET /api/replies']().length) throw badRequest();
      await codingRow(h);
      const { sent } = await coding['POST /api/reply'](null, { handle: h, index: input.i });
      return { ok: true, sent: display(sent, 60) };
    },
    'POST /api/watch/coding/say': async (_params, input) => {
      const h = id(input.h), text = messageText(input.text);
      await codingRow(h);
      await coding['POST /api/say'](null, { handle: h, text });
      return { ok: true };
    },
    'GET /api/watch/chats': async params => {
      const query = new URLSearchParams({ size: '20', sort: 'unread' });
      const net = params.get('net')?.trim().toLowerCase();
      if (net && (net.includes(',') || net.length > 128)) throw badRequest();
      if (net) query.set('networks', net);
      const { items: rows } = await chatCall('GET /api/chat/list', query, { watch: true });
      const items = rows.map(row => ({
        id: row.id, name: display(row.title, 32), net: display(row.network, 32).toLowerCase(),
        unread: Math.max(Number(row.unread), row.unreadCount), last: display(row.last, 80), at: epoch(row.date),
        ...(row.pinned && { pinned: true }),
      }));
      return fit({ items }, items.flatMap(row => [[row, 'name'], [row, 'last']]), items);
    },
    'GET /api/watch/chat': async params => {
      const chatId = id(params.get('id'));
      const { messages, title } = await chatCall('GET /api/chat/messages', new URLSearchParams({ id: chatId }), { watch: true });
      const msgs = messages.filter(row => row.id).slice(-12).map(row => ({
        id: row.id, me: row.own, from: display(row.from, 24),
        text: row.voice ? (row.voice.transcript ? display(row.voice.transcript, 400) : null)
          : display(row.text || `[${(row.media || 'file').toLowerCase()}]`, 400),
        voice: Boolean(row.voice),
        // A photo the watch can open (POST /api/watch/chat/photo). Absent, not false, on every other message.
        ...(row.image && !failedPhotos.has(photoKey(chatId, row.id)) && { photo: true }),
        at: epoch(row.date),
      }));
      const result = { id: chatId, name: display(title, 32), msgs, ...(chatReply && { chatReply }), ...(chatReact && { chatReact }) };
      return fit(result, [[result, 'name'], ...msgs.flatMap(row => [[row, 'text'], [row, 'from']])], msgs, true);
    },
    'POST /api/watch/chat/transcribe': async (_params, input) => {
      const { text, engine } = await chatCall('POST /api/chat/transcribe', null,
        { chatId: id(input.id), messageId: id(input.msg) }, { watch: true });
      return { text: display(text, 1000), ...(engine && { engine: display(engine, 24) }) };
    },
    // Prepare a PNG for inline decoding or a JPEG behind a one-time link.
    // Optional crop (2026-12-10, zoom and pan): { x, y, w, h } in source pixels after EXIF rotation, the space of
    // the answer's src. The answer then also carries the clamped rectangle actually used.
    [`POST ${CHAT_PHOTO_PATH}`]: async (_params, input, timing = {}) => {
      const chatId = id(input.id), messageId = id(input.msg);
      const inline = Object.hasOwn(input, 'png');
      const side = input.png;
      if (Object.hasOwn(input, 'jpeg') || (inline && side !== 454 && side !== 320)) throw badRequest();
      // A malformed crop is 400 before any Beeper read; an empty one after clamping is 400 from the conversion.
      const crop = Object.hasOwn(input, 'crop') ? parseCrop(input.crop) : null;
      if (!chat) throw new WatchError('chat-unavailable', 503);
      // Checked before the download: no Beeper read when the picture could not be converted anyway.
      if (!photos?.available()) throw new WatchError('images-unavailable', 503);
      const key = photoKey(chatId, messageId);
      const source = await timed(timing, 'source', async () => {
        const kept = photos.sources.get(key);
        if (kept) return kept;
        // Requests for a cold source must share the entry too, so they can reuse its conversion.
        let pending = photoDownloads.get(key);
        if (!pending) {
          pending = (async () => {
            const bytes = await chat.watchPhoto(chatId, messageId);
            if (!bytes) throw new WatchError('photo-unavailable', 404);
            return photos.sources.set(key, bytes);
          })().finally(() => photoDownloads.delete(key));
          photoDownloads.set(key, pending);
        }
        return pending;
      });
      let photo;
      const options = inline ? { format: 'png', side, maxBytes: INLINE_PNG_BYTES } : undefined;
      try { photo = await photos.prepare(source, crop, options, timing); }
      catch (error) {
        if (error?.code === 'image-failed') {
          failedPhotos.delete(key);
          failedPhotos.set(key, true);
          if (failedPhotos.size > FAILED_PHOTOS) failedPhotos.delete(failedPhotos.keys().next().value);
          // Its chat row no longer offers the photo, so the picture is not kept either.
          photos.sources.delete(key, source);
        }
        throw error;
      }
      failedPhotos.delete(key);
      const dimensions = {
        w: photo.w, h: photo.h, src: { w: photo.src.w, h: photo.src.h },
        ...(crop && { crop: { x: photo.crop.x, y: photo.crop.y, w: photo.crop.w, h: photo.crop.h } }),
      };
      if (inline) {
        if (timing) {
          timing.pngSide = side;
          timing.pngBytes = photo.png.length;
          timing.pngColours = photo.colours;
        }
        return { png: photo.png.toString('base64'), ...dimensions };
      }
      // Absolute URL when the public image listener is up (Garmin's servers fetch makeImageRequest); else a path.
      const token = photos.issue(photo.jpeg);
      const base = photos.publicOrigin || '';
      return { url: base + PHOTO_PATH + token, ...dimensions };
    },
    'POST /api/watch/chat/send': (_params, input) =>
      chatCall('POST /api/chat/send', null, { chatId: id(input.id), text: messageText(input.text) }),
    'POST /api/watch/chat/reply': (_params, input) => {
      const chatId = id(input.id), messageId = id(input.msg), text = messageText(input.text);
      if (Object.keys(input).length !== 3) throw badRequest();
      if (!chat?.watchReply) throw new WatchError('chat-unavailable', 503);
      return chat.watchReply(chatId, messageId, text);
    },
    'POST /api/watch/chat/react': (_params, input) => {
      const chatId = id(input.id), messageId = id(input.msg);
      if (Object.keys(input).length !== 3 || !WATCH_REACTION_KEYS.includes(input.key)) throw badRequest();
      if (!chat?.watchReact) throw new WatchError('chat-unavailable', 503);
      return chat.watchReact(chatId, messageId, input.key);
    },
    'POST /api/watch/chat/read': (_params, input) =>
      chatCall('POST /api/chat/read', null, { chatId: id(input.id) }),
    [`POST ${AUDIO_PART_PATH}`]: async (params, audio, timing) => {
      timing.part = uploadNumber(params, 'part', 0, AUDIO_PARTS - 1);
      const id = uploadId(params);
      timing.total = openUpload(id)?.total ?? 0;
      const bytes = await audio.read(AUDIO_PART_BYTES);
      const previous = openUpload(id);
      timing.total = previous?.total ?? 0;
      if (!bytes.length) throw new WatchError('bad-request', 400);
      const parts = new Map(previous?.parts);
      const total = timing.total - (parts.get(timing.part)?.length ?? 0) + bytes.length;
      dropUpload(id);
      if (total > WATCH_AUDIO_BYTES) {
        timing.total = 0;
        throw new WatchError('too-large', 413);
      }
      if (uploads.size === AUDIO_UPLOADS) dropUpload(uploads.keys().next().value);
      parts.set(timing.part, bytes);
      const upload = { parts, total, lastPart: now() };
      const expire = () => {
        const remaining = upload.lastPart + AUDIO_UPLOAD_AGE - now();
        if (remaining <= 0) dropUpload(id);
        else upload.expiry = setTimeout(expire, remaining).unref();
      };
      upload.expiry = setTimeout(expire, AUDIO_UPLOAD_AGE).unref();
      uploads.set(id, upload);
      timing.total = total;
      return { ok: true, bytes: total };
    },
    [`POST ${TRANSCRIBE_PATH}`]: async (params, audio, timing) => {
      if (!hasUploadFields(params)) {
        return dictate(params, await audio.read(WATCH_AUDIO_BYTES), timing);
      }
      const id = uploadId(params);
      const count = uploadNumber(params, 'parts', 2, AUDIO_PARTS);
      const total = uploadNumber(params, 'total', 1, WATCH_AUDIO_BYTES);
      let last;
      let readError;
      try { last = await audio.read(WATCH_AUDIO_BYTES, { checkType: false }); }
      catch (error) { readError = error; }

      const upload = openUpload(id);
      const parts = [];
      for (let index = 0; index < count - 1; index++) {
        const part = upload?.parts.get(index);
        if (part) parts.push(part);
      }
      const storedBytes = parts.reduce((sum, part) => sum + part.length, 0);
      timing.audioBytes = timing.audioBytes === undefined ? undefined : storedBytes + timing.audioBytes;
      if (!upload || parts.length !== count - 1 || (!readError && timing.audioBytes !== total)) {
        timing.audioBytes = upload ? timing.audioBytes ?? storedBytes : 0;
        throw new WatchError('upload-incomplete', 409);
      }
      try {
        if (readError) throw readError;
        timing.parts = count;
        audio.checkType();
        parts.push(last);
        return await dictate(params, Buffer.concat(parts, total), timing);
      } finally {
        // A part received during inference may have replaced this entry. Leave that newer upload intact.
        if (uploads.get(id) === upload) dropUpload(id);
      }
    },
  };

  async function dictate(params, bytes, timing) {
    const lang = params.get('lang') ?? 'en', fmt = params.get('fmt');
    if (!LANGS.includes(lang)) throw new WatchError('lang-unsupported', 400);
    if (fmt !== 'ogg' && fmt !== 'wav') throw new WatchError('bad-audio', 415);
    const started = now();
    let pcm;
    try { pcm = await decode(bytes, fmt); }
    finally { timing.decode = Math.max(0, now() - started); }
    // 16 kHz mono signed 16-bit: one second is 32,000 bytes. Set only after decode returns.
    if (Number.isInteger(pcm?.length) && pcm.length >= 0) timing.pcmBytes = pcm.length;
    let result;
    try { result = await transcribe(pcm, lang, timing); }
    catch { throw new WatchError('voice-unavailable', 503); }
    const payload = { text: display(result.text, 8192), lang: result.language || lang,
      ms: Math.max(0, now() - started), bytes: bytes.length };
    if (result.engine) timing.engine = display(result.engine, 24);
    if (payload.text && result.engine) payload.engine = timing.engine;
    return fit(payload, [[payload, 'text']]);
  }
}

// image(token): the JPEG behind a photo link (counting one fetch), or null (bridge/watch-photo.mjs take()).
// imagePeek(token): the same JPEG without spending a fetch (HEAD), or null (bridge/watch-photo.mjs peek()).
export async function handleWatch(req, res, url, route, {
  authorized, privateHostAllowed, raw, send, log = console.log, image, imagePeek, onAuthorized,
}) {
  const started = Date.now();
  const dictation = Boolean(route && req.method === 'POST' && url.pathname === TRANSCRIBE_PATH);
  const audioPart = Boolean(route && req.method === 'POST' && url.pathname === AUDIO_PART_PATH);
  const chatPhoto = Boolean(route && req.method === 'POST' && url.pathname === CHAT_PHOTO_PATH);
  const announced = dictation || audioPart ? declaredLength(req.headers['content-length']) : undefined;
  const timing = dictation ? { decode: 0, workerStart: 0, inference: 0 } :
    audioPart ? { part: -1, total: 0, audioBytes: announced } : chatPhoto ? {} :
    route && req.method === 'GET' && url.pathname === codingThreadPath
    ? { list: 0, thread: 0, history: 0, build: 0, revision: 0, cache: 0 } : undefined;
  if (dictation && !hasUploadFields(url.searchParams)) timing.audioBytes = announced;
  let errorCode = '', errorReason = '';
  const answer = (status, error, reason) => {
    if (status >= 500) {
      errorCode = error;
      errorReason = reason || error;
    }
    const bytes = dictation ? timing.audioBytes : undefined;
    return send(res, status, { ok: false, error, ...(bytes !== undefined && { bytes }) });
  };
  // The photo link carries its credential in the path: it is logged as '/api/watch/img/*' with the bytes served.
  const photoLink = url.pathname.startsWith(PHOTO_PATH);
  let count = 0, served = 0;
  try {
    res.setHeader('cache-control', 'no-store');
    if (!privateHostAllowed(req.headers)) return answer(403, 'private-route');
    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        'access-control-allow-methods': 'GET, POST, HEAD',
        'access-control-allow-headers': 'authorization, content-type',
        'access-control-max-age': '600',
      });
      return res.end();
    }
    if (photoLink) {
      // Connect IQ's makeImageRequest cannot send Authorization: the one-time token is the credential, and only
      // a request the private-host gate passed (above) can spend it. HEAD peeks without spending a fetch.
      const token = url.pathname.slice(PHOTO_PATH.length);
      if (req.method === 'HEAD') {
        const jpeg = imagePeek?.(token) ?? null;
        if (!jpeg) {
          res.writeHead(404, { 'content-type': 'application/json; charset=utf-8' });
          return res.end();
        }
        served = jpeg.length;
        res.writeHead(200, { 'content-type': 'image/jpeg', 'content-length': jpeg.length, 'x-content-type-options': 'nosniff' });
        return res.end();
      }
      if (req.method !== 'GET') return answer(404, 'not-found');
      const jpeg = image?.(token) ?? null;
      if (!jpeg) return answer(404, 'not-found');
      served = jpeg.length;
      res.writeHead(200, { 'content-type': 'image/jpeg', 'content-length': jpeg.length, 'x-content-type-options': 'nosniff' });
      return res.end(jpeg);
    }
    if (!await authorized(req)) return answer(401, 'unauthorized');
    onAuthorized?.();
    if (!route) return answer(404, 'not-found');
    let input;
    if (dictation || audioPart) {
      const checkType = () => {
        if (!/^application\/octet-stream(?:\s*;|$)/i.test(req.headers['content-type'] ?? '')) {
          throw new WatchError('bad-audio', 415);
        }
      };
      input = {
        checkType,
        async read(limit, { checkType: checkBeforeRead = true } = {}) {
          timing.audioBytes = announced;
          if (Number(req.headers['content-length']) > limit) throw new WatchError('too-large', 413);
          if (checkBeforeRead) checkType();
          let bytes;
          try { bytes = await raw(req, limit); }
          catch { throw new WatchError('too-large', 413); }
          timing.audioBytes = bytes.length;
          return bytes;
        },
      };
    } else if (req.method === 'POST') {
      if (Number(req.headers['content-length']) > JSON_BYTES) return answer(413, 'too-large');
      try { input = await raw(req, JSON_BYTES); } catch { return answer(413, 'too-large'); }
      try { input = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(input)); }
      catch { return answer(400, 'bad-request'); }
      if (input === null || typeof input !== 'object' || Array.isArray(input)) return answer(400, 'bad-request');
    }
    const result = await route(url.searchParams, input, timing);
    const inlinePng = chatPhoto && timing.pngSide;
    const limit = url.pathname === '/api/watch/summary' ? SUMMARY_BYTES : inlinePng ? INLINE_PNG_JSON_BYTES : JSON_BYTES;
    if (sizeOf(result) > limit) {
      return answer(502, 'response-too-large');
    }
    count = result.items?.length ?? result.msgs?.length ?? result.lines?.length ??
      Number(Boolean(result.text || result.sent || result.url || inlinePng));
    return send(res, 200, result);
  } catch (error) {
    const reason = String(error?.message ?? '').trim() || (error instanceof Error ? error.name : error ? String(error) : '');
    if (error instanceof WatchError || error instanceof BeeperError) {
      return answer(error.status, error.code === 'bad request' ? 'bad-request' : error.code, reason);
    }
    if (typeof error?.code === 'string' && Object.hasOwn(ERROR_STATUS, error.code)) {
      return answer(ERROR_STATUS[error.code], error.code, reason);
    }
    return answer(500, 'internal', reason || 'internal');
  } finally {
    const ms = Date.now() - started;
    const path = photoLink ? `${PHOTO_PATH}*` : route ? url.pathname : '/api/watch/*';
    if (photoLink) log(`[watch] ${path} ${res.statusCode} bytes=${served} ${ms}ms`);
    else if (audioPart) {
      log(`[watch] ${path} ${res.statusCode} part=${timing.part} bytes=${timing.audioBytes ?? 0} total=${timing.total} ${ms}ms`);
    }
    else {
      let stages = '';
      if (dictation) {
        const engine = display(timing.engine, 24);
        stages = ` decode=${timing.decode}ms workerStart=${timing.workerStart}ms inference=${timing.inference}ms`;
        if (timing.audioBytes !== undefined) stages += ` bytes=${timing.audioBytes}`;
        if (timing.parts !== undefined) stages += ` parts=${timing.parts}`;
        if (Number.isInteger(timing.pcmBytes) && timing.pcmBytes >= 0) {
          stages += ` seconds=${(timing.pcmBytes / 32_000).toFixed(1)}`;
        }
        if (engine) stages += ` engine=${engine}`;
      } else if (chatPhoto) {
        if (timing.pngSide) stages = ` png=${timing.pngSide} bytes=${timing.pngBytes} colours=${timing.pngColours}`;
        if (timing.cache) stages += ` cache=${timing.cache}`;
        for (const stage of ['source', 'queue', 'convert']) {
          if (timing[stage] !== undefined) stages += ` ${stage}=${timing[stage]}ms`;
        }
      } else if (timing) stages = ` list=${timing.list}ms thread=${timing.thread}ms history=${timing.history}ms build=${timing.build}ms revision=${timing.revision}ms cache=${timing.cache}`;
      log(`[watch] ${path} ${res.statusCode} count=${count} ${ms}ms${stages}`);
    }
    if (res.statusCode >= 500 && !audioPart) {
      // Photo errors can contain asset details or chat and message identifiers.
      const reason = chatPhoto ? '' : ` reason=${safeReason(errorReason || 'internal')}`;
      log(`[watch] ${path} ${res.statusCode} error=${errorCode || 'internal'}${reason}`);
    }
  }
}
