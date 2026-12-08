import { stripVTControlCharacters } from 'node:util';
import { articlePlainText } from '../app/src/chat-article.mjs';
import { BeeperError } from './beeper.mjs';
import { BRIDGE_VERSION } from './version.mjs';
import { WatchError, WATCH_AUDIO_BYTES } from './watch-audio.mjs';

const JSON_BYTES = 8 * 1024;
const SUMMARY_BYTES = 160;
const SUMMARY_AGE = 30_000;
const SUMMARY_WAIT = 2700;
const MAX_ID_BYTES = 4096;
const LANGS = ['en', 'yue', 'auto'];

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

function summaryRoute(threads, unreadChats, now) {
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
      const result = await Promise.race([pending, new Promise(resolve => { timer = setTimeout(resolve, SUMMARY_WAIT, null); })]);
      return result ?? { v: 1, ask: 0, work: 0, unread: 0, at: 0, stale: true };
    } finally {
      clearTimeout(timer);
    }
  };
}

export function createWatch({
  coding, chat, codingAvailable, summaryThreads, decode, availableLanguages, transcribe,
  now = Date.now,
}) {
  const listThreads = () => coding['GET /api/threads']();
  const readThread = h => coding['GET /api/thread'](new URLSearchParams({ handle: h }));
  const codingRow = async h => {
    const row = (await listThreads()).find(row => row.handle === h);
    if (!row) throw new WatchError('session-not-found', 404);
    return row;
  };
  const chatCall = (key, params, body) => {
    if (!chat) throw new WatchError('chat-unavailable', 503);
    return chat.routes[key](params, body);
  };
  const summary = summaryRoute(summaryThreads, () => chat ? chat.watchUnread() : 0, now);
  return {
    'GET /api/watch/hello': async () => {
      const [coding, chatOn, langs] = await Promise.all([codingAvailable(), chat?.watchAvailable() ?? false, availableLanguages()]);
      return { ok: true, v: 1, bridge: BRIDGE_VERSION, coding, chat: chatOn, transcribe: langs.length > 0, langs };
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
    'GET /api/watch/coding/thread': async params => {
      const h = id(params.get('h'));
      const row = await codingRow(h);
      const thread = await readThread(h);
      // Terminal screen reads can suppress conversation text while a menu is open.
      const history = thread.menu && !thread.text
        ? await coding['GET /api/history'](new URLSearchParams({ handle: h })).catch(() => null)
        : null;
      const lines = plain(thread.text || history?.text).split('\n').map(cleanLine).filter(Boolean).slice(-12).map(line => clip(line, 80));
      const menu = thread.menu ? {
        id: thread.menu.id, q: display(thread.menu.question, 200),
        opts: thread.menu.options.slice(0, 9).map(option => ({ v: option.value, label: display(option.label, 60) })),
      } : null;
      const replies = coding['GET /api/replies']().map(label => display(label, 60));
      const result = { h, t: display(row.title, 40), s: menu ? 'ask' : state(row), lines, menu, replies };
      const fields = [[result, 't'], ...lines.map((_, i) => [lines, i]), ...replies.map((_, i) => [replies, i])];
      if (menu) fields.push([menu, 'q'], ...menu.opts.map(option => [option, 'label']));
      return fit(result, fields, lines, true);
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
        voice: Boolean(row.voice), at: epoch(row.date),
      }));
      const result = { id: chatId, name: display(title, 32), msgs };
      return fit(result, [[result, 'name'], ...msgs.flatMap(row => [[row, 'text'], [row, 'from']])], msgs, true);
    },
    'POST /api/watch/chat/transcribe': async (_params, input) => {
      const { text } = await chatCall('POST /api/chat/transcribe', null, { chatId: id(input.id), messageId: id(input.msg) });
      return { text: display(text, 1000) };
    },
    'POST /api/watch/chat/send': (_params, input) =>
      chatCall('POST /api/chat/send', null, { chatId: id(input.id), text: messageText(input.text) }),
    'POST /api/watch/chat/read': (_params, input) =>
      chatCall('POST /api/chat/read', null, { chatId: id(input.id) }),
    'POST /api/watch/transcribe': async (params, bytes) => {
      const lang = params.get('lang') ?? 'en', fmt = params.get('fmt');
      if (!LANGS.includes(lang)) throw new WatchError('lang-unsupported', 400);
      if (fmt !== 'ogg' && fmt !== 'wav') throw new WatchError('bad-audio', 415);
      const started = now();
      const pcm = await decode(bytes, fmt);
      let result;
      try { result = await transcribe(pcm, lang); }
      catch { throw new WatchError('voice-unavailable', 503); }
      const payload = { text: display(result.text, 8192), lang: result.language || lang, ms: Math.max(0, now() - started) };
      return fit(payload, [[payload, 'text']]);
    },
  };
}

export async function handleWatch(req, res, url, route, { authorized, privateHostAllowed, raw, send, log = console.log }) {
  const started = Date.now();
  const answer = (status, error) => send(res, status, { ok: false, error });
  let count = 0;
  try {
    res.setHeader('cache-control', 'no-store');
    if (!privateHostAllowed(req.headers)) return answer(403, 'private-route');
    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        'access-control-allow-methods': 'GET, POST',
        'access-control-allow-headers': 'authorization, content-type',
        'access-control-max-age': '600',
      });
      return res.end();
    }
    if (!await authorized(req)) return answer(401, 'unauthorized');
    if (!route) return answer(404, 'not-found');
    let input;
    if (req.method === 'POST') {
      const audio = url.pathname === '/api/watch/transcribe';
      const limit = audio ? WATCH_AUDIO_BYTES : JSON_BYTES;
      if (Number(req.headers['content-length']) > limit) return answer(413, 'too-large');
      if (audio && !/^application\/octet-stream(?:\s*;|$)/i.test(req.headers['content-type'] ?? '')) {
        return answer(415, 'bad-audio');
      }
      try { input = await raw(req, limit); } catch { return answer(413, 'too-large'); }
      if (!audio) {
        try { input = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(input)); }
        catch { return answer(400, 'bad-request'); }
        if (input === null || typeof input !== 'object' || Array.isArray(input)) return answer(400, 'bad-request');
      }
    }
    const result = await route(url.searchParams, input);
    if (sizeOf(result) > (url.pathname === '/api/watch/summary' ? SUMMARY_BYTES : JSON_BYTES)) {
      return answer(502, 'response-too-large');
    }
    count = result.items?.length ?? result.msgs?.length ?? result.lines?.length ?? Number(Boolean(result.text || result.sent));
    return send(res, 200, result);
  } catch (error) {
    if (error instanceof WatchError || error instanceof BeeperError) return answer(error.status, error.code === 'bad request' ? 'bad-request' : error.code);
    if (error.code === 'menu-changed' || error.code === 'menu-open') return answer(409, error.code);
    if (error.code === 'unknown-choice') return answer(400, error.code);
    return answer(500, 'internal');
  } finally {
    log(`[watch] ${route ? url.pathname : '/api/watch/*'} ${res.statusCode} count=${count} ${Date.now() - started}ms`);
  }
}
