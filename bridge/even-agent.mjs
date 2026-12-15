import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { watchKey } from './watch-key.mjs';

export const EVEN_AGENT_KEY_FILE = fileURLToPath(new URL('../.local/even-agent-key.sha256', import.meta.url));
const PREFIX = '/even-agent';
const MODELS = PREFIX + '/v1/models';
const COMPLETIONS = PREFIX + '/v1/chat/completions';
const MAX_BODY = 4096;
const MAX_UTTERANCE = 320;
const MAX_REPLY = 390;
const SESSION_MS = 120_000;
const RATE_MS = 60_000;
const RATE_LIMIT = 20;
const CHAT_PAGE_SIZE = 40;
const CHAT_PAGES = 3;
const MAIL_PAGE_SIZE = 3;
const DEADLINE = Symbol('even-agent deadline');
const decode = new TextDecoder('utf-8', { fatal: true });

export function isEvenAgentPath(target) {
  return target === PREFIX || target?.startsWith(PREFIX + '/') || target?.startsWith(PREFIX + '?');
}

// Bound names before interpolating them into a quoted Gmail from: filter.
const NAME = /^[\p{L}\p{N}][\p{L}\p{M}\p{N} .’'@_+-]{0,79}$/u;
const WRITE = /\b(?:reply|send|forward|write|draft|compose|delete|archive|trash|mark|star|mute|respond|message|text|email)\b/iu;
// Example questions for an unrecognised utterance (and the hello reply). Each one is a phrasing evenIntent below
// recognises; tests/voice-commands.test.mjs checks that, and that the glasses' '?' voice page (app/src/voice-commands.ts
// EVEN_PHRASES) lists only recognised phrasings.
export const EVEN_EXAMPLES = ['catch me up on messages', 'any new email', 'anything from Sam', 'what did Sam and I last say'];
const HELP = 'Try: ' + EVEN_EXAMPLES.map(example => '"' + example + '"').join(', ') +
  '. Replying and other changes are unavailable in this test.';

export function evenIntent(utterance, source) {
  const text = utterance.normalize('NFC').trim().replace(/[?.!]+$/u, '').replace(/\s+/gu, ' ');
  if (/^(?:are you connected|hello(?: from even ai)?|hi)$/iu.test(text)) return { kind: 'hello' };
  if (/^(?:catch me up on (?:my )?messages|(?:any )?(?:new|unread) (?:messages|chats)|(?:my )?messages)$/iu.test(text)) {
    return { kind: 'unread', source: 'chat' };
  }
  if (/^(?:(?:any )?(?:new|unread) (?:e-?mails?|mail)|catch me up on (?:my )?(?:e-?mail|mail))$/iu.test(text)) {
    return { kind: 'unread', source: 'mail' };
  }
  const last = /^what did (.+) and i last say$/iu.exec(text);
  const mail = /^(?:any )?(?:e-?mails?|mail) from (.+)$/iu.exec(text);
  const chat = /^(?:anything|(?:any )?(?:new |unread )?messages) from (.+)$/iu.exec(text);
  const follow = /^(?:and |what about )?from (.+)$/iu.exec(text);
  const match = last ?? mail ?? chat ?? follow;
  if (match && NAME.test(match[1]) && (!follow || source)) {
    return { kind: last ? 'last' : 'from', source: mail ? 'mail' : follow ? source : 'chat', name: match[1] };
  }
  return { kind: WRITE.test(text) ? 'write' : 'help' };
}

// Keep excerpts on one line. Strip formatting controls and avoid splitting surrogate pairs.
function clip(value, limit) {
  const text = typeof value === 'string' ? value.replace(/[\p{Cc}\p{Cf}\s]+/gu, ' ').trim() : '';
  if (text.length <= limit) return text;
  return text.slice(0, limit - 1).toWellFormed().replace(/\uFFFD$/u, '').trimEnd() + '…';
}

function lines(heading, items) {
  return [heading, ...items].join('\n');
}

function takeReply(text) {
  // Keep intentional newlines, including the separation between summary rows.
  return text.length <= MAX_REPLY ? text : text.slice(0, MAX_REPLY - 1).toWellFormed().replace(/\uFFFD$/u, '') + '…';
}

function chatRow(row) {
  const count = row.unreadCount > 0 ? ' (' + row.unreadCount + ' unread)' : row.unread ? ' (marked unread)' : '';
  const preview = clip(row.last, 55);
  return (clip(row.title, 32) || 'Chat') + count + (preview ? ': ' + preview : '');
}

function nameKey(text) {
  return text.normalize('NFKC').toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu)?.join(' ') ?? '';
}

function namedChats(items, name) {
  const key = nameKey(name);
  const exact = items.filter(row => nameKey(row.title) === key);
  return exact.length ? exact : items.filter(row => (' ' + nameKey(row.title) + ' ').includes(' ' + key + ' '));
}

async function chatReply(intent, listChats, readChat, active) {
  if (!listChats) return { text: 'Messaging is not connected.', count: 0 };
  const unread = intent.kind === 'unread';
  const batch = page => listChats(new URLSearchParams({
    size: String(CHAT_PAGE_SIZE), page: String(page), sort: unread ? 'unread' : 'recent',
  }), { evenAgent: true });
  const first = await batch(0);
  if (unread) {
    const rows = first.items.filter(row => row.unread).slice(0, 3);
    const count = first.unread;
    const heading = count === 0 ? (first.totalExact ? 'No unread chats.' : 'Messaging is still loading. Try again shortly.')
      : (first.totalExact ? '' : 'At least ') + count + (count === 1 ? ' unread chat.' : ' unread chats.');
    return { text: lines(heading, rows.map(chatRow)), count };
  }
  const items = new Map(first.items.map(row => [row.id, row]));
  let page = first;
  for (let i = 1; i < CHAT_PAGES && page.hasMore && active(); i++) {
    page = await batch(i);
    for (const row of page.items) items.set(row.id, row);
  }
  const matches = namedChats([...items.values()], intent.name);
  if (!matches.length) return {
    text: page.totalExact ? 'No chat found with ' + clip(intent.name, 45) + ' in the chats checked.'
      : 'Messaging is still loading. Try again shortly.', count: 0,
  };
  if (intent.kind === 'from') return {
    text: lines(matches.length === 1 ? 'Recent chat:' : 'Matching chats:', matches.slice(0, 3).map(chatRow)),
    count: matches.length,
  };
  if (matches.length > 1) return {
    text: 'Several chats match. Say the full chat name.' + (new Set(matches.map(row => row.title)).size < matches.length
      ? ' Open Messaging if they have the same name.' : ''),
    count: matches.length,
  };
  if (!active()) throw DEADLINE;
  const [row] = matches;
  const { messages } = await readChat(new URLSearchParams({ id: row.id }));
  const latest = [messages.findLast(message => message.own), messages.findLast(message => !message.own)]
    .filter(Boolean).sort((a, b) => a.date - b.date)
    .map(message => {
      const from = message.own ? 'You' : clip(message.from, 32) || 'Sender';
      return from + ': ' + (clip(message.text, 115) || '[non-text message]');
    });
  return { text: lines('In ' + (clip(row.title, 45) || 'this chat') + ':', latest.length ? latest : ['No recent messages.']),
    count: latest.length };
}

async function mailReply(intent, searchMail, accounts) {
  if (!searchMail || !accounts.length) return { text: 'Gmail is not connected on the bridge.', count: 0 };
  const unread = intent.kind === 'unread';
  const q = unread ? 'in:inbox is:unread' : 'from:"' + intent.name + '"';
  const results = await Promise.allSettled(accounts.map(account => searchMail(new URLSearchParams({
    account, q, size: String(MAIL_PAGE_SIZE),
  }))));
  const pages = results.flatMap(result => result.status === 'fulfilled' ? [result.value] : []);
  if (!pages.length) return { text: 'Gmail is unavailable right now. Try again shortly.', count: 0 };
  const count = pages.reduce((sum, page) => sum + page.total, 0);
  const incomplete = pages.length !== accounts.length || pages.some(page => page.totalExact === false);
  const noun = unread ? 'unread Gmail thread' : 'matching Gmail thread';
  const heading = count === 0 ? (incomplete ? 'Some Gmail accounts are unavailable.' : 'No ' + noun + 's.')
    : (incomplete ? 'At least ' : '') + count + ' ' + noun + (count === 1 ? '.' : 's.');
  const rows = pages.flatMap(page => page.items).sort((a, b) => b.date - a.date).slice(0, MAIL_PAGE_SIZE);
  const previews = rows.map(row => {
    const subject = clip(row.subject, unread ? 60 : 92) || '[no subject]';
    return unread ? (clip(row.from, 32) || 'Sender') + ': ' + subject : subject;
  });
  return { text: lines(heading, previews), count };
}

function readUtterance(bytes) {
  const input = JSON.parse(decode.decode(bytes));
  if (!input || typeof input !== 'object' || Array.isArray(input) ||
      Object.keys(input).some(key => !['model', 'messages', 'stream'].includes(key)) ||
      (input.model !== undefined && (typeof input.model !== 'string' || !input.model.length || input.model.length > 80)) ||
      (input.stream !== undefined && input.stream !== false) ||
      !Array.isArray(input.messages) || input.messages.length !== 1) throw new Error('invalid request');
  const [message] = input.messages;
  if (!message || typeof message !== 'object' || Object.keys(message).length !== 2 || message.role !== 'user' ||
      typeof message.content !== 'string' || !message.content.trim() || message.content.length > MAX_UTTERANCE ||
      !message.content.isWellFormed() || /\p{Cc}/u.test(message.content)) throw new Error('invalid message');
  return message.content;
}

function within(promise, remaining) {
  let timer;
  const timeout = new Promise((_, reject) => { timer = setTimeout(() => reject(DEADLINE), remaining); });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

export function createEvenAgent({
  keyFile = EVEN_AGENT_KEY_FILE, privateHostAllowed, raw, send, listChats, readChat, searchMail, gmailAccounts = [],
  log = console.log, now = Date.now, deadlineMs = 4500,
}) {
  const key = watchKey(keyFile);
  // One saved connection. The hash identifies its context, and rotation or revocation takes effect per request.
  let session, busy, windowStart = 0, requests = 0;
  async function handleEvenAgent(req, res) {
    const start = performance.now();
    const remaining = () => Math.max(0, deadlineMs - (performance.now() - start));
    const timed = promise => within(promise, remaining());
    let intent = 'route', count = 0;
    const answer = (status, error) => send(res, status, { error });
    const completion = text => send(res, 200, {
      object: 'chat.completion', model: 'hud-desk',
      choices: [{ index: 0, message: { role: 'assistant', content: takeReply(text) }, finish_reason: 'stop' }],
    });
    res.setHeader('cache-control', 'no-store');
    try {
      if (req.url !== MODELS && req.url !== COMPLETIONS) return answer(404, 'not found');
      if (!privateHostAllowed(req.headers)) return answer(403, 'private route');
      const method = req.url === MODELS ? 'GET' : 'POST';
      if (req.method !== method) {
        res.setHeader('allow', method);
        return answer(405, 'method not allowed');
      }
      if (!(await timed(key.status()))) {
        session = undefined;
        return answer(404, 'not found');
      }
      const bearer = /^Bearer ([A-Za-z0-9_-]{43})$/i.exec(req.headers.authorization ?? '')?.[1];
      if (!bearer || !(await timed(key.check(bearer)))) return answer(401, 'unauthorized');
      const at = now();
      if (at - windowStart >= RATE_MS || at < windowStart) { windowStart = at; requests = 0; }
      if (requests >= RATE_LIMIT) {
        res.setHeader('retry-after', String(Math.ceil((windowStart + RATE_MS - at) / 1000)));
        return answer(429, 'rate limit');
      }
      requests++;
      const { 'content-length': length, 'transfer-encoding': transfer, 'content-type': type } = req.headers;
      if (method === 'GET') {
        intent = 'models';
        if (Number(length) > 0 || transfer) return answer(400, 'unexpected body');
        return send(res, 200, { object: 'list', data: [{ id: 'hud-desk', object: 'model' }] });
      }
      if (!/^application\/json(?:\s*;\s*charset\s*=\s*(?:utf-8|"utf-8"))?$/i.test(type ?? '') ||
          req.headers['content-encoding']) return answer(415, 'expected UTF-8 JSON');
      if (Number(length) > MAX_BODY) return answer(413, 'body too large');
      let bytes;
      try { bytes = await timed(raw(req, MAX_BODY)); } catch (error) {
        if (res.destroyed) return;
        return error === DEADLINE ? answer(408, 'request timeout') : answer(413, 'body too large');
      }
      let utterance;
      try { utterance = readUtterance(bytes); } catch { return answer(400, 'invalid chat request'); }
      const fingerprint = createHash('sha256').update(bearer).digest('hex');
      if (session && (session.hash !== fingerprint || now() >= session.expires)) session = undefined;
      const job = evenIntent(utterance, session?.source);
      intent = job.kind + (job.source ? '-' + job.source : '');
      if (job.kind === 'hello') return completion('HUD Desk is connected. ' + HELP);
      if (job.kind === 'write' || job.kind === 'help') return completion(HELP);
      if (busy) return completion('A read is still in progress. Try again shortly.');

      let active = true;
      const read = job.source === 'chat'
        ? chatReply(job, listChats, readChat, () => active && !res.destroyed)
        : mailReply(job, searchMail, gmailAccounts);
      // Existing provider reads can outlive the response budget. Keep one slot until they settle.
      busy = read.finally(() => { busy = undefined; });
      try {
        const result = await timed(busy);
        count = result.count;
        if (res.destroyed) return;
        if (!(await timed(key.check(bearer)))) return answer(401, 'unauthorized');
        session = { hash: fingerprint, source: job.source, expires: now() + SESSION_MS };
        return completion(result.text);
      } catch {
        if (!res.destroyed) return completion('The inbox is unavailable or still loading. Try again shortly.');
      } finally { active = false; }
    } catch {
      if (!res.destroyed) return answer(503, 'unavailable');
    } finally {
      log('[even-agent] intent=' + intent + ' count=' + count + ' ms=' + Math.round(performance.now() - start));
    }
  }
  // capabilities.evenAgent (2026-12-15): true while a key is configured, so the glasses' '?' voice page lists the
  // Hey Even questions only where the pilot can answer them. Never throws: an unreadable key file reads as off.
  handleEvenAgent.configured = () => key.status().catch(() => false);
  return handleEvenAgent;
}
