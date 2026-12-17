import { isAbsolute, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createGmail, MailError } from './gmail.mjs';
import { createImapAccount } from './mail-imap.mjs';
import { bodyHtml, bodyText, header, htmlImages, parseFrom } from './mail-text.mjs';
import { fetchPublicImage } from './remote-image.mjs';
import { outgoing, readDraft, replyFields, selfAttachmentMail } from './mail-compose.mjs';
import { gmailAiDrafts } from './ai-mail-drafts.mjs';
import { readView } from './image.mjs';
import { MAX_RESULTS, readSearch, resultCache, snippetOf } from './search.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const ID = /^[a-zA-Z0-9_-]+$/;
const string = value => typeof value === 'string' && value.trim().length > 0;
const id = value => string(value) && ID.test(value);
const dayMs = 86_400_000;
const badRequest = () => new MailError('bad request', 400);
const GMAIL_SYSTEM_LABELS = new Map([
  ['INBOX', 'Inbox'],
  ['CATEGORY_PERSONAL', 'Primary'],
  ['CATEGORY_PROMOTIONS', 'Promotions'],
  ['CATEGORY_SOCIAL', 'Social'],
  ['CATEGORY_UPDATES', 'Updates'],
  ['CATEGORY_FORUMS', 'Forums'],
]);
const isCategory = label => label !== 'INBOX' && GMAIL_SYSTEM_LABELS.has(label);
const THREAD_IDS_PER_PAGE = 500;
const CATEGORY_UNREAD_PAGES = 10;
// Keyboard actions on a thread (Eugene, 2026-11-27). Each maps to one allowlisted Gmail call;
// 'unarchive' and 'untrash' are the undo (z) of 'archive' and 'trash'.
const ACTIONS = {
  archive: { removeLabelIds: ['INBOX'] }, unarchive: { addLabelIds: ['INBOX'] },
  unread: { addLabelIds: ['UNREAD'] },
  star: { addLabelIds: ['STARRED'] }, unstar: { removeLabelIds: ['STARRED'] },
  trash: 'trash', untrash: 'untrash',
};
const SEND_MEMORY_MS = 10 * 60_000;
// Image parts of a message the glasses can open (2026-11-27). Parts under 2 KB are left out:
// those are tracking pixels and small logos, not pictures anyone wants to look at.
const PART_ID = /^\d+(?:\.\d+)*$/;
const cleanName = value => String(value ?? '').replace(/[\r\n]+/g, ' ').trim().slice(0, 80);
function imageParts(payload) {
  const found = [];
  (function walk(part) {
    if (!part || found.length >= 20) return;
    if (/^image\//i.test(part.mimeType ?? '') && typeof part.partId === 'string' && PART_ID.test(part.partId) &&
        (part.body?.attachmentId || part.body?.data) && (part.body?.size ?? 0) >= 2048) {
      const contentId = (part.headers ?? []).find(h => h.name?.toLowerCase() === 'content-id')?.value?.replace(/^<|>$/g, '') ?? '';
      found.push({ part: part.partId, name: cleanName(part.filename), contentId });
    }
    for (const child of part.parts ?? []) walk(child);
  })(payload);
  return found;
}

// PDF attachments of a message (2026-11-30: PDFs from mail to the Reader): parts with a PDF type or a
// .pdf name and a body (inline data or an attachment id). Up to 10.
export const isPdfPart = part => (/^application\/(?:x-)?pdf$/i.test(part?.mimeType ?? '') || /\.pdf$/i.test(part?.filename ?? '')) &&
  typeof part?.partId === 'string' && PART_ID.test(part.partId) && !!(part.body?.attachmentId || part.body?.data);
export function pdfParts(payload) {
  const found = [];
  (function walk(part) {
    if (!part || found.length >= 10) return;
    if (isPdfPart(part)) found.push({ part: part.partId, name: cleanName(part.filename).split(/[\\/]/).at(-1) || 'document.pdf' });
    for (const child of part.parts ?? []) walk(child);
  })(payload);
  return found;
}

// The other named attachments of a message (2026-12-15, AI Chat's read_mail tool: bridge/ai-mail.mjs): name and MIME
// type of each part with a file name that is neither a picture nor a PDF (those are listed as images and pdfs). Names only;
// nothing is downloaded.
export function otherAttachments(payload) {
  const found = [];
  (function walk(part) {
    if (!part || found.length >= 20) return;
    if (part.filename && !isPdfPart(part) && !/^image\//i.test(part.mimeType ?? '')) {
      found.push({ name: cleanName(part.filename).split(/[\\/]/).at(-1) || 'attachment',
        type: String(part.mimeType ?? '').replace(/[^\w.+/-]/g, '').slice(0, 80) || 'application/octet-stream' });
    }
    for (const child of part.parts ?? []) walk(child);
  })(payload);
  return found;
}

// A message's pictures and its text with [[img:N]] where they appear (Eugene, 2026-11-27:
// newsletter images did not show). N indexes the returned list: attached and inline (cid:) parts,
// then pictures the HTML links to (remote: K, the K-th <img> tag). Pictures the HTML marks as 48 px
// or smaller in width or height are left out (tracking pixels, icons). Text read from the plain part
// has no markers; the app lists that message's pictures below its text.
// Ad and tracking image servers in newsletters (Bloomberg's sli.bloomberg.com slots came back blank):
// LiveIntent-style "sli." hosts, ad, tracking, pixel and open-beacon hosts or paths.
const AD_IMAGE = /^https:\/\/(?:[^/]*\.)?(?:sli|ads?|adserver|track(?:ing)?|pixel|beacon|open|click)\.|liveintent|doubleclick|adsrvr|googlesyndication|\/(?:track|pixel|beacon|open)(?:[/?.]|$)/i;

// Read a message's text from its HTML when the HTML has pictures to place.
// Also its PDF attachments (pdfs: [{ part, name }]), listed by the app as '[PDF: name]'.
export function messageWithPictures(payload, subject) {
  const placeable = messagePictures(payload, '').images.length > 0 && !!bodyHtml(payload);
  return { ...messagePictures(payload, bodyText(payload, { subject, preferHtml: placeable })), pdfs: pdfParts(payload) };
}

export function messagePictures(payload, text) {
  const parts = imageParts(payload);
  const images = parts.map(({ part, name }) => ({ part, name }));
  const tags = htmlImages(bodyHtml(payload));
  const marker = tags.map((tag, k) => {
    if (tag.src.toLowerCase().startsWith('cid:')) {
      const at = parts.findIndex(p => p.contentId && p.contentId === tag.src.slice(4));
      return at >= 0 ? at : null;
    }
    if (!/^https:\/\//i.test(tag.src) || (tag.width && tag.width <= 48) || (tag.height && tag.height <= 48) || images.length >= 30 ||
        AD_IMAGE.test(tag.src)) return null;
    images.push({ remote: k, name: cleanName(tag.alt) });
    return images.length - 1;
  });
  const placed = text.replace(/\[\[img:(\d+)\]\]/g, (_, k) => marker[Number(k)] === null || marker[Number(k)] === undefined ? '' : `[[img:${marker[Number(k)]}]]`)
    .replace(/\n{3,}/g, '\n\n').trim();
  return { text: placed, images };
}

export function readMailConfig(config, root = ROOT) {
  if (!Array.isArray(config?.accounts) || !config.accounts.length ||
      !Number.isInteger(config.windowDays) || config.windowDays < 1 || config.windowDays > 365 ||
      !Number.isInteger(config.refreshSeconds) || config.refreshSeconds < 1 ||
      config.refreshSeconds * 1000 > 2 ** 31 - 1) return null;
  const accounts = [];
  const local = resolve(root, '.local');
  function privateFile(value) {
    if (!string(value)) return null;
    const file = resolve(root, value);
    const within = relative(local, file);
    return within && within !== '..' && !within.startsWith('..' + sep) && !isAbsolute(within) ? file : null;
  }
  function endpoint(value) {
    if (!/^[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/i.test(value?.host ?? '') || typeof value.host !== 'string' ||
        !Number.isInteger(value.port) || value.port < 1 || value.port > 65535 ||
        (value.username !== undefined && (!string(value.username) || /[\x00-\x1f\x7f]/.test(value.username))) ||
        !['implicit', 'starttls'].includes(value.tls)) return null;
    return { host: value.host, port: value.port, tls: value.tls, username: value.username };
  }
  for (const account of config.accounts) {
    if (!id(account?.id) || !string(account.short) ||
        !string(account.address) || !/^[^\s@]+@[^\s@]+$/.test(account.address) ||
        accounts.some(a => a.id === account.id)) return null;
    const provider = account.provider ?? 'gmail-api';
    const identity = { id: account.id, short: account.short, address: account.address, provider };
    if (provider === 'gmail-api') {
      const tokenFile = privateFile(account.tokenFile);
      const client = account.oauthClientFile ?? config.oauthClientFile;
      if (!tokenFile || (client !== undefined && !string(client))) return null;
      accounts.push({ ...identity, tokenFile, oauthClientFile: client === undefined ? undefined : resolve(root, client) });
    } else if (provider === 'imap') {
      const secretFile = privateFile(account.passwordFile ?? account.secretFile);
      const imap = endpoint(account.imap);
      const smtp = endpoint(account.smtp);
      if (!secretFile || !imap || !smtp || !/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9.-]+$/i.test(account.address) ||
          (account.saveSent !== undefined && typeof account.saveSent !== 'boolean')) return null;
      accounts.push({ ...identity, secretFile, local, imap, smtp, saveSent: account.saveSent });
    } else return null;
  }
  return { accounts, windowDays: config.windowDays, refreshSeconds: config.refreshSeconds };
}

function hostname(value) {
  if (typeof value !== 'string') return '';
  return (/^(\[[0-9a-f:.]+\]|[a-z0-9.-]+)(?::\d+)?$/i.exec(value)?.[1] ?? '').toLowerCase();
}

export function allowPrivateHost(privateHosts) {
  const allowed = new Set(Array.isArray(privateHosts) ? privateHosts.map(hostname).filter(Boolean) : []);
  // cf-ray / cf-connecting-ip: a Cloudflare (or similar) front. tailscale-funnel-request: Tailscale Serve sets
  // this on Funnel traffic (and strips any client copy first); a misconfigured Funnel on the private port must
  // not open mail, chat, coding or the watch routes. A client that sends the header itself only refuses itself.
  return headers => !Object.hasOwn(headers, 'cf-ray') && !Object.hasOwn(headers, 'cf-connecting-ip') &&
    !Object.hasOwn(headers, 'tailscale-funnel-request') && allowed.has(hostname(headers.host));
}

// A cached Gmail (or IMAP) read: refresh() starts a load at most once per refreshMs and shares one in flight;
// read() is the last loaded value (or throws the last error); ready = a value exists.
// stale (2026-12-04, stale-while-revalidate): true while a refresh runs for a value older than staleMs (two refresh
// intervals by default). A value refreshed on the shared timer never gets that old; an idle label selection that
// stopped refreshing does, and listThreads then serves its kept value at once and asks the app to read again.
function snapshot(load, refreshMs, staleMs = refreshMs * 2) {
  let value, error, pending, attemptedAt = -Infinity, loadedAt = -Infinity, generation = 0, revalidating = false;
  return {
    refresh() {
      if (!pending && Date.now() - attemptedAt >= refreshMs) {
        attemptedAt = Date.now();
        revalidating = value !== undefined && attemptedAt - loadedAt >= staleMs;
        const started = generation;
        const attempt = Promise.resolve().then(load).then(next => {
          if (started === generation) {
            value = next;
            error = undefined;
            loadedAt = Date.now();
          }
        }, failure => { if (started === generation) error = failure; }).finally(() => {
          if (pending === attempt) {
            pending = undefined;
            revalidating = false;
          }
        });
        pending = attempt;
      }
      return pending;
    },
    read() {
      if (error) throw error;
      return value;
    },
    get ready() { return value !== undefined; },
    get stale() { return revalidating; },
    invalidate(discard = false) {
      generation++;
      attemptedAt = -Infinity;
      if (discard) {
        value = error = pending = undefined;
        revalidating = false;
      }
    },
  };
}

// The window's thread ids in Gmail's order (newest first), with each thread's historyId (2026-12-04): Gmail's id
// of the last change to the thread, a new message or a label change such as read, unread or star. Only the order
// snapshot asks for it (threads.list returns it at no extra request); a Set otherwise, so every reader of the
// order (has, delete, iteration) is unchanged.
class ThreadIds extends Set {
  history = new Map();
}
// Gmail sends historyId as a decimal string (an unsigned 64-bit number).
const historyIdOf = value => {
  const text = typeof value === 'number' && Number.isSafeInteger(value) ? String(value) : value;
  return typeof text === 'string' && /^\d{1,24}$/.test(text) ? text : undefined;
};

async function* threadPages(gmail, search, labels, fields = 'threads(id),nextPageToken') {
  let pageToken;
  do {
    const query = new URLSearchParams({ maxResults: String(THREAD_IDS_PER_PAGE), fields });
    if (search) query.set('q', search);
    for (const label of labels) query.append('labelIds', label);
    if (pageToken) query.set('pageToken', pageToken);
    const page = await gmail('GET', '/threads', { query });
    yield page;
    pageToken = page.nextPageToken;
  } while (pageToken);
}

async function listIds(gmail, search, labels = [], { history = false } = {}) {
  const ids = history ? new ThreadIds() : new Set();
  const fields = history ? 'threads(id,historyId),nextPageToken' : undefined;
  for await (const page of threadPages(gmail, search, labels, fields)) {
    for (const thread of page.threads ?? []) {
      if (!id(thread.id)) continue;
      ids.add(thread.id);
      const historyId = history ? historyIdOf(thread.historyId) : undefined;
      if (historyId) ids.history.set(thread.id, historyId);
    }
  }
  return ids;
}

async function countCategoryUnread(gmail, label) {
  const ids = new Set();
  let pages = 0;
  for await (const page of threadPages(gmail, '', ['INBOX', label, 'UNREAD'])) {
    for (const thread of page.threads ?? []) if (id(thread.id)) ids.add(thread.id);
    if (++pages === CATEGORY_UNREAD_PAGES && page.nextPageToken) return { ids, exact: false };
  }
  return { ids, exact: true };
}

function pool(limit) {
  let active = 0;
  const waiting = [];
  return async function run(task) {
    if (active < limit) active++;
    else await new Promise(resolve => waiting.push(resolve));
    try {
      return await task();
    } finally {
      const next = waiting.shift();
      if (next) next();
      else active--;
    }
  };
}

export async function before(promise, deadline) {
  let timer;
  try {
    return await Promise.race([promise, new Promise(resolve => {
      timer = setTimeout(resolve, Math.max(0, deadline - Date.now()));
    })]);
  } finally {
    clearTimeout(timer);
  }
}

function threadId(value) {
  if (!id(value)) throw badRequest();
  return value;
}

const dateOf = message => Number(message.internalDate) || Date.parse(header(message, 'date')) || 0;
const messagesOf = thread => [...(thread.messages ?? [])].sort((a, b) => dateOf(a) - dateOf(b));

function publicError(error) {
  return error instanceof MailError ? error.code : 'internal';
}

// Gmail's thread snippet is HTML-escaped plain text ('&#39;', '&amp;'): the characters, on one line.
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
export function gmailSnippet(value) {
  return String(value ?? '').replace(/&(?:#(\d{1,7})|#x([0-9a-f]{1,6})|([a-z]+));/gi, (all, dec, hex, name) => {
    const code = dec ? Number(dec) : hex ? parseInt(hex, 16) : undefined;
    if (code !== undefined) return code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff) ? String.fromCodePoint(code) : all;
    return Object.hasOwn(ENTITIES, name.toLowerCase()) ? ENTITIES[name.toLowerCase()] : all;
  }).replace(/\s+/g, ' ').trim();
}
// How long a search page waits for the metadata of its threads (Gmail: one request each, three at a time).
const SEARCH_WAIT_MS = 15_000;
// Label selections (a label's or a search's thread ids) kept after they go idle (2026-12-04): at most this many per
// account, the most recently used first, besides the ones in use and each account's Inbox. An idle one stops
// refreshing; used again, it answers at once from its kept ids and reloads in the background.
const KEPT_IDLE_SELECTIONS = 12;
// The default view: each account's Inbox selection is never dropped and keeps refreshing while idle.
const DEFAULT_SELECTION = 'INBOX';
// Inbox threads whose summaries load at bridge start (2026-12-04): the first page of a pixel-font list.
const WARM_SUMMARIES = 16;

// Options for tests only: refreshMs replaces config.refreshSeconds (a refresh interval under a second);
// keptSelections replaces KEPT_IDLE_SELECTIONS.
export function createMail(config, { gmailOptions, imapOptions, coldWaitMs = 3000, imaging, fetchRemote = fetchPublicImage,
  refreshMs: refreshOverride, keptSelections = KEPT_IDLE_SELECTIONS } = {}) {
  const refreshMs = refreshOverride ?? config.refreshSeconds * 1000;
  // The snapshots every request or the bridge start has used; the shared timer (start) refreshes them every
  // refreshMs, and pruneSelections takes idle label selections out of it.
  const active = new Set();
  const search = `newer_than:${config.windowDays}d`;
  const accounts = new Map(config.accounts.map(account => {
    if (account.provider === 'imap') return [account.id, createImapAccount(account, {
      snapshot: load => snapshot(load, refreshMs), windowDays: config.windowDays, imaging, fetchRemote, messageWithPictures,
    }, imapOptions)];
    const call = createGmail(account.oauthClientFile, account, gmailOptions);
    const run = pool(3);
    const gmail = (...args) => run(() => call(...args));
    // Retain successful writes that race a snapshot refresh until that refresh has settled.
    const recentlyRead = new Map();
    let revision = 0;
    // The window's ids with their historyIds (ThreadIds): the summary cache below keeps a thread's metadata
    // across order refreshes while its historyId is unchanged.
    const order = snapshot(() => listIds(gmail, search, [], { history: true }), refreshMs);
    const unread = snapshot(async () => {
      const started = revision;
      // An older unread message can belong to a thread with a recent read reply.
      const ids = await listIds(gmail, '', ['UNREAD']);
      for (const [threadId, readAt] of recentlyRead) {
        if (readAt > started) ids.delete(threadId);
        else recentlyRead.delete(threadId);
      }
      return ids;
    }, refreshMs);
    const labelCatalog = snapshot(async () => {
      const { labels = [] } = await gmail('GET', '/labels', { query: { fields: 'labels(id,name,type)' } });
      return labels;
    }, refreshMs);
    const labels = snapshot(async () => {
      await labelCatalog.refresh();
      const catalog = labelCatalog.read() ?? [];
      const ids = new Set(catalog.map(label => label.id));
      const system = [...GMAIL_SYSTEM_LABELS].filter(([id]) => ids.has(id)).map(([id, name]) => ({ id, name }));
      const user = catalog.filter(label => label.type === 'user' && !GMAIL_SYSTEM_LABELS.has(label.id))
        .sort((a, b) => a.name.localeCompare(b.name));
      const visible = [...system, ...user];
      const counts = await Promise.all(visible.map(async label => {
        const category = isCategory(label.id);
        const fields = category ? 'threadsTotal' : 'threadsUnread';
        const detail = await gmail('GET', `/labels/${label.id}`, { query: { fields } });
        // Zero unread can still mean a full category. Hide it only if Gmail confirms zero threads.
        if (category && detail.threadsTotal === 0) return null;
        return { id: label.id, name: label.name, unread: category ? 0 : detail.threadsUnread ?? 0 };
      }));
      return counts.filter(label => label !== null);
    }, refreshMs);
    // A slow category intersection must not hold up the ordinary label catalog. Cache counts
    // separately, and share the same refresh interval and Gmail concurrency limit.
    let removedDuringCategoryScan;
    const categoryCounts = snapshot(async () => {
      const removed = removedDuringCategoryScan = new Set();
      try {
        await labels.refresh();
        const counts = await Promise.all((labels.read() ?? []).filter(label => isCategory(label.id)).map(async label => {
          try { return [label.id, await countCategoryUnread(gmail, label.id)]; }
          catch { return null; }
        }));
        const ready = new Map(counts.filter(count => count !== null));
        for (const count of ready.values()) for (const threadId of removed) count.ids.delete(threadId);
        return ready;
      } finally { removedDuringCategoryScan = undefined; }
    }, refreshMs);

    function removeCategoryUnread(threadId) {
      removedDuringCategoryScan?.add(threadId);
      try {
        for (const count of categoryCounts.read()?.values() ?? []) count.ids.delete(threadId);
      } catch { /* Next snapshot reconciles. */ }
    }
    // Threads with a PDF attachment in the window (2026-11-30, Eugene: 'it's not obvious that the
    // emails ... have pdf attachments'): one read-only threads.list with Gmail's own filename:pdf search,
    // ids only, paged like the other lists and refreshed with them (refreshSeconds). The list rows get
    // hasPdf from it; the thread metadata the rows already read (format=metadata) has no parts.
    const pdfs = snapshot(() => listIds(gmail, `${search} filename:pdf`), refreshMs);
    const verifyAddress = async () => {
      const profile = await gmail('GET', '/profile', { query: { fields: 'emailAddress' } });
      if (profile.emailAddress?.toLowerCase() !== account.address.toLowerCase()) throw new MailError('auth', 502);
      return true;
    };
    const health = snapshot(verifyAddress, refreshMs);

    // Search (2026-12-02; bridge/search.mjs): Enter on a Ctrl+F query in the Email list. Gmail's own search
    // of the whole mailbox (its query grammar; Spam and Trash left out, as Gmail's search box does), not only
    // the list's mail.windowDays window: one request for up to MAX_RESULTS thread ids, newest first, with
    // Gmail's snippet of each thread. Kept 60 s for the next pages. Read only.
    const searches = resultCache();
    const searchThreads = (query, fresh = false) => searches.get(query, async () => {
      const page = await gmail('GET', '/threads', { query: new URLSearchParams({ q: query, maxResults: String(MAX_RESULTS), fields: 'threads(id,snippet)' }) });
      return (page.threads ?? []).filter(thread => id(thread.id)).map(thread => ({ id: thread.id, snippet: gmailSnippet(thread.snippet) }));
    }, fresh);

    const selections = new Map();
    function labelIndex(label, query) {
      const key = query ? `${label}:${query}` : label;
      const required = isCategory(label) ? ['INBOX', label] : [label];
      if (!selections.has(key)) selections.set(key, snapshot(() => listIds(gmail, query ? `${search} (${query})` : search, required), refreshMs));
      const index = selections.get(key);
      index.label = label;
      index.usedAt = Date.now();
      return index;
    }

    const metadata = new Map();
    const dates = new Map();
    let metadataOrder;
    const reads = new Map();
    const unreadLabels = new Map();
    // fetchedUnder: threadId -> the historyId the order showed for the thread when its summary or sort date was
    // requested (undefined when the order had none). Within one order every entry of a thread carries that
    // order's value, because a new order keeps only the entries whose value it still shows.
    const fetchedUnder = new Map();
    function rememberUnreadLabels(threadId, messages, started) {
      if ((recentlyRead.get(threadId) ?? 0) > started) return;
      unreadLabels.set(threadId, new Set(messages.filter(m => m.labelIds?.includes('UNREAD'))
        .flatMap(m => m.labelIds)));
    }
    // A new order snapshot (every refreshSeconds, after a send, an undo) drops the cached metadata of the threads
    // that changed or left the window, and keeps the rest (2026-12-04; before, every refresh dropped all of it, so
    // each open after 2 minutes fetched the page's summaries again, one Gmail request a thread). Changed = the
    // order's historyId differs from the one the entry was fetched under; an unknown historyId on either side
    // counts as changed, so a list without historyIds behaves as before. A new message or a read/unread change
    // updates the thread's historyId, so its snippet and unread mark are fetched again on the next read after the
    // refresh that saw it.
    function resetMetadata() {
      const next = order.read();
      if (next === metadataOrder) return;
      metadataOrder = next;
      const history = next?.history;
      const known = new Set([...metadata.keys(), ...dates.keys(), ...unreadLabels.keys(), ...fetchedUnder.keys()]);
      for (const threadId of known) {
        const seen = fetchedUnder.get(threadId);
        if (seen !== undefined && history?.get(threadId) === seen) continue;
        metadata.delete(threadId);
        dates.delete(threadId);
        unreadLabels.delete(threadId);
        fetchedUnder.delete(threadId);
      }
    }
    const noteFetch = threadId => fetchedUnder.set(threadId, metadataOrder?.history?.get(threadId));

    function sortDate(threadId) {
      resetMetadata();
      const known = metadata.get(threadId)?.value?.date;
      if (known !== undefined) return known;
      if (!dates.has(threadId)) {
        noteFetch(threadId);
        const pending = gmail('GET', `/threads/${threadId}`, { query: {
          format: 'metadata', metadataHeaders: 'Date', fields: 'messages(internalDate,payload(headers))',
        } }).then(thread => dateOf(messagesOf(thread).at(-1) ?? {})).catch(error => {
          if (dates.get(threadId) === pending) dates.delete(threadId);
          if (error instanceof MailError && error.status === 404) return 0;
          throw error;
        });
        dates.set(threadId, pending);
      }
      return dates.get(threadId);
    }

    function summary(threadId) {
      resetMetadata();
      if (!metadata.has(threadId)) {
        noteFetch(threadId);
        const started = revision;
        const query = new URLSearchParams({
          format: 'metadata',
          fields: 'messages(internalDate,labelIds,payload(headers))',
        });
        for (const name of ['From', 'Subject', 'Date']) query.append('metadataHeaders', name);
        const cached = {};
        cached.pending = gmail('GET', `/threads/${threadId}`, { query }).then(thread => {
          const messages = messagesOf(thread);
          if (!messages.length) throw new MailError('not found', 404);
          const newest = messages.at(-1);
          if (metadata.get(threadId) === cached) rememberUnreadLabels(threadId, messages, started);
          cached.value = {
            account: account.id, id: threadId, from: parseFrom(header(newest, 'from')),
            subject: header(messages[0], 'subject'), date: dateOf(newest), count: messages.length,
            unread: messages.some(m => m.labelIds?.includes('UNREAD')),
            starred: messages.some(m => m.labelIds?.includes('STARRED')),
          };
        }).catch(error => {
          if (metadata.get(threadId) === cached) metadata.delete(threadId);
          if (!(error instanceof MailError && error.status === 404)) throw error;
          // A thread may disappear between the ID list and the metadata request.
          cached.removed = true;
        });
        metadata.set(threadId, cached);
      }
      return metadata.get(threadId);
    }

    async function open(threadId) {
      const started = revision;
      const messages = messagesOf(await gmail('GET', `/threads/${threadId}`, { query: {
        format: 'full',
        fields: 'messages(id,internalDate,labelIds,payload)',
      } }));
      rememberUnreadLabels(threadId, messages, started);
      return {
        subject: header(messages[0] ?? {}, 'subject'),
        messages: messages.map(m => {
          const { text, images, pdfs } = messageWithPictures(m.payload, header(m, 'subject'));
          const files = otherAttachments(m.payload);
          return {
            id: m.id, from: parseFrom(header(m, 'from')), to: header(m, 'to'), cc: header(m, 'cc'),
            date: dateOf(m), text, ...(images.length && { images }), ...(pdfs.length && { pdfs }),
            ...(files.length && { attachments: files }),
          };
        }),
      };
    }

    function mark(threadId) {
      if (!reads.has(threadId)) {
        reads.set(threadId, gmail('POST', `/threads/${threadId}/modify`, {
          query: { fields: 'id' },
          body: { removeLabelIds: ['UNREAD'] },
        }).then(() => {
          recentlyRead.set(threadId, ++revision);
          // An earlier background error must not turn a successful Gmail write into an API failure.
          try { unread.read()?.delete(threadId); } catch { /* Next snapshot reconciles. */ }
          try {
            const changed = unreadLabels.get(threadId);
            for (const label of labels.read() ?? []) {
              if (!isCategory(label.id) && changed?.has(label.id)) label.unread = Math.max(0, label.unread - 1);
            }
          } catch { /* Next snapshot reconciles. */ }
          removeCategoryUnread(threadId);
          labels.invalidate();
          unreadLabels.set(threadId, new Set());
          return { ok: true };
        }).finally(() => reads.delete(threadId)));
      }
      return reads.get(threadId);
    }

    // One image part, read only: inline data, or the attachment fetched by its id.
    async function image(messageId, partId, view, remote) {
      if (!imaging) throw new MailError('images-unavailable', 503);
      return imaging.render(`mail:${account.id}:${messageId}:${remote === undefined ? partId : `remote-${remote}`}`, async () => {
        const message = await gmail('GET', `/messages/${messageId}`, { query: { format: 'full', fields: 'id,payload' } });
        if (remote !== undefined) {
          // A picture the HTML links to, fetched from the sender's server only now that it is opened.
          const src = htmlImages(bodyHtml(message.payload))[remote]?.src ?? '';
          if (!/^https:\/\//i.test(src)) throw new MailError('not found', 404);
          try { return await fetchRemote(src); }
          catch (error) { throw new MailError(error?.message === 'remote-refused' ? 'remote-refused' : 'remote-failed', 502); }
        }
        let part;
        (function find(node) {
          if (!node || part) return;
          if (node.partId === partId) part = node;
          for (const child of node.parts ?? []) find(child);
        })(message.payload);
        if (!part || !/^image\//i.test(part.mimeType ?? '')) throw new MailError('not found', 404);
        if (part.body?.data) return Buffer.from(part.body.data, 'base64url');
        const attachment = part.body?.attachmentId;
        if (!id(attachment)) throw new MailError('not found', 404);
        const body = await gmail('GET', `/messages/${messageId}/attachments/${attachment}`, { query: { fields: 'data' } });
        if (typeof body?.data !== 'string') throw new MailError('not found', 404);
        return Buffer.from(body.data, 'base64url');
      }, view);
    }

    // One PDF attachment for the Reader (2026-11-30), read only: inline data or attachments.get (the
    // GET already allowed for pictures). Nothing in the mailbox changes.
    async function pdf(messageId, partId) {
      const message = await gmail('GET', `/messages/${messageId}`, { query: { format: 'full', fields: 'id,payload' } });
      let part;
      (function find(node) {
        if (!node || part) return;
        if (node.partId === partId) part = node;
        for (const child of node.parts ?? []) find(child);
      })(message.payload);
      if (!isPdfPart(part)) throw new MailError('not found', 404);
      const name = pdfParts({ parts: [part] })[0].name;
      if (part.body?.data) return { name, bytes: Buffer.from(part.body.data, 'base64url') };
      const attachment = part.body?.attachmentId;
      if (!id(attachment)) throw new MailError('not found', 404);
      const body = await gmail('GET', `/messages/${messageId}/attachments/${attachment}`, { query: { fields: 'data' } });
      if (typeof body?.data !== 'string') throw new MailError('not found', 404);
      return { name, bytes: Buffer.from(body.data, 'base64url') };
    }

    // Lists drop a thread at once after an archive or trash, then reload in the background; an
    // undo waits (up to 8 s) for the reload so the thread is back when the list is drawn again.
    const indexes = () => [order, ...selections.values()];
    const forget = (threadId, from) => {
      for (const entry of from) {
        try { entry.read()?.delete(threadId); } catch { /* The reload reconciles. */ }
        entry.invalidate();
      }
    };
    const reload = entries => before(Promise.all(entries.map(entry => { entry.invalidate(); return entry.refresh(); })),
      Date.now() + 8000);
    async function act(threadId, action) {
      if (!Object.hasOwn(ACTIONS, action)) throw badRequest();
      const change = ACTIONS[action];
      if (typeof change === 'string') await gmail('POST', `/threads/${threadId}/${change}`, { query: { fields: 'id' } });
      else await gmail('POST', `/threads/${threadId}/modify`, { query: { fields: 'id' }, body: change });
      revision++;
      const cached = metadata.get(threadId)?.value;
      const inbox = [...selections.values()].filter(index => index.label === 'INBOX' || isCategory(index.label));
      if (action === 'archive') forget(threadId, inbox);
      else if (action === 'trash') { forget(threadId, indexes()); try { unread.read()?.delete(threadId); } catch { /* reload */ } }
      else if (action === 'unarchive') await reload(inbox);
      else if (action === 'untrash') await reload(indexes());
      else if (action === 'unread') {
        recentlyRead.delete(threadId);
        try { unread.read()?.add(threadId); } catch { /* reload */ }
        if (cached) cached.unread = true;
      } else if (cached) cached.starred = action === 'star';
      if (action === 'archive' || action === 'trash') removeCategoryUnread(threadId);
      if (action === 'unread' || action === 'unarchive' || action === 'untrash') categoryCounts.invalidate();
      labels.invalidate();
      return { ok: true };
    }

    // The latest message of a thread, with the headers a reply and a forward need.
    async function latest(threadId) {
      const messages = messagesOf(await gmail('GET', `/threads/${threadId}`, { query: {
        format: 'full', fields: 'messages(id,internalDate,labelIds,payload)',
      } }));
      const message = messages.at(-1);
      if (!message) throw new MailError('not found', 404);
      const attachments = (function count(part) {
        return (part?.filename ? 1 : 0) + (part?.parts ?? []).reduce((n, child) => n + count(child), 0);
      })(message.payload);
      return {
        from: header(message, 'from'), replyTo: header(message, 'reply-to'), to: header(message, 'to'),
        cc: header(message, 'cc'), subject: header(messages[0], 'subject') || header(message, 'subject'),
        date: header(message, 'date'), messageId: header(message, 'message-id'), references: header(message, 'references'),
        timestamp: dateOf(message), text: bodyText(message.payload, { subject: header(message, 'subject') }), attachments,
      };
    }

    async function compose(threadId, mode) {
      if (!['reply', 'replyAll', 'forward'].includes(mode)) throw badRequest();
      return replyFields(await latest(threadId), mode, account.address);
    }

    // One send per sendId: a repeated request (a double key press, a retry after a dropped
    // answer) returns the first result and never sends twice.
    const sends = new Map();
    function send(input, attachment) {
      const draft = readDraft(input);
      const remembered = sends.get(draft.sendId);
      if (remembered) return remembered.result;
      const result = (async () => {
        const original = draft.mode === 'new' ? undefined : threadId(input.threadId);
        if (attachment) await verifyAddress();
        const raw = attachment ? (await selfAttachmentMail(account.address, attachment)).toString('base64url') : await outgoing(draft, original, latest);
        const thread = draft.mode === 'forward' ? undefined : original;
        let sent;
        if (attachment) {
          sent = await run(() => call.sendSelfAttachment(raw)).catch(error => {
            if (error instanceof MailError && error.status < 500) throw error;
            throw new MailError('send-uncertain', 502);
          });
          if (typeof sent?.id !== 'string') throw new MailError('send-uncertain', 502);
        } else {
          sent = await gmail('POST', '/messages/send', { query: { fields: 'id,threadId' }, body: thread ? { raw, threadId: thread } : { raw } });
        }
        revision++;
        for (const entry of indexes()) entry.invalidate();
        labels.invalidate();
        return { ok: true, id: typeof sent?.id === 'string' ? sent.id : undefined };
      })();
      sends.set(draft.sendId, { result, at: Date.now() });
      // A failed send may be tried again with the same id.
      result.catch(error => { if (!attachment || error.code !== 'send-uncertain') sends.delete(draft.sendId); });
      for (const [key, entry] of sends) if (Date.now() - entry.at > SEND_MEMORY_MS) sends.delete(key);
      return result;
    }

    const aiDrafts = gmailAiDrafts({
      address: account.address, drafts: call.drafts,
      getThread: async key => messagesOf(await gmail('GET', `/threads/${threadId(key)}`, { query: {
        format: 'full', fields: 'messages(id,internalDate,labelIds,payload)',
      } })).filter(message => !message.labelIds?.includes('DRAFT')),
      getAttachment: async (message, attachment) => (await gmail('GET',
        `/messages/${threadId(message)}/attachments/${threadId(attachment)}`, { query: { fields: 'data' } })).data,
      getHeaders: key => gmail('GET', `/messages/${threadId(key)}`, { query: {
        format: 'metadata', fields: 'payload(headers)',
      } }),
    });
    return [account.id, {
      id: account.id, short: account.short, address: account.address, health, labels, labelCatalog, categoryCounts, labelIndex, order, unread, recentlyRead,
      summary, open, mark, sortDate, selections, act, compose, send, image, pdf, pdfs, search: searchThreads, aiDrafts,
      selfAttachment: (bundle, sendId) => send({ mode: 'new', to: account.address, cc: '', sendId }, bundle),
    }];
  }));

  // Idle selections (2026-12-04, Eugene: 'email module takes 8-10 seconds to load per account'). A label or search
  // selection unused for two refresh intervals stops refreshing but keeps its ids, so the next open answers at
  // once (listThreads marks the page stale and the app reads it again when the reload is done). Before, it was
  // deleted, and the next open after a 4-minute pause waited coldWaitMs (3 s) and answered 'loading'. Bound: the
  // keptSelections most recently used idle ones per account; older ones are dropped. The Inbox selection is the
  // default view of each account: never idle, never dropped.
  function pruneSelections(account) {
    const idle = [];
    for (const [key, index] of account.selections) {
      if (key === DEFAULT_SELECTION || Date.now() - index.usedAt <= refreshMs * 2) continue;
      active.delete(index);
      idle.push([key, index]);
    }
    idle.sort((a, b) => b[1].usedAt - a[1].usedAt);
    for (const [key] of idle.slice(keptSelections)) account.selections.delete(key);
  }

  let timer;
  function start(entries) {
    for (const entry of entries) active.add(entry);
    timer ??= setInterval(() => {
      for (const account of accounts.values()) pruneSelections(account);
      for (const entry of active) entry.refresh();
    }, refreshMs).unref();
  }

  // Warm at bridge start (2026-12-04; createBridge calls it after listen, never before): each account's health,
  // label list (with Gmail's label catalog and category counts, which GET /api/mail/labels waits for), window
  // order, unread ids, PDF ids and Inbox selection load in the background and join the shared refresh timer, as if
  // a request had used them; then the summaries of the Inbox's first WARM_SUMMARIES threads. The first Email open
  // after a restart then finds them loaded instead of waiting coldWaitMs for each (bridge log after the 2026-12-04
  // restart: /api/mail/labels and /api/mail/threads 3002-3014 ms, 'loading'). Read only: list and get calls.
  function warmAll() {
    for (const account of accounts.values()) {
      const inbox = account.labelIndex(DEFAULT_SELECTION, '');
      const entries = [account.health, account.labelCatalog, account.labels, account.categoryCounts,
        account.order, account.unread, account.pdfs, inbox].filter(Boolean);
      start(entries);
      for (const entry of entries) entry.refresh();
      // refresh() returns the load in flight (or nothing when one finished within refreshMs); the summaries wait
      // for both id lists. A failed load leaves the summaries to the first request.
      void Promise.all([account.order.refresh(), inbox.refresh()]).then(() => {
        const order = account.order.read();
        const ids = inbox.read();
        if (!order || !ids) return;
        const first = [];
        for (const key of order) {
          if (!ids.has(key)) continue;
          first.push(key);
          if (first.length >= WARM_SUMMARIES) break;
        }
        for (const key of first) {
          // A summary that fails is dropped from the cache and fetched again by the first request.
          const pending = account.summary(key)?.pending;
          if (pending && typeof pending.catch === 'function') pending.catch(() => {});
        }
      }).catch(() => { /* A failed load: the first request reports it. */ });
    }
  }

  async function warm(entries, deadline) {
    start(entries);
    const waits = [];
    for (const entry of entries) {
      const pending = entry.refresh();
      if (pending && !entry.ready) waits.push(pending);
    }
    if (waits.length) await before(Promise.all(waits), deadline);
  }

  function accountOf(key) {
    const account = accounts.get(key);
    if (!account) throw badRequest();
    return account;
  }

  async function listThreads(query) {
    const deadline = Date.now() + coldWaitMs;
    const page = Number(query.get('page') ?? 0);
    const requestedSize = Number(query.get('size') ?? 8);
    if (!Number.isSafeInteger(page) || page < 0 || !Number.isSafeInteger(requestedSize) || requestedSize < 1) throw badRequest();
    const size = Math.min(requestedSize, 40);
    const pageFields = query.has('size') ? { size } : {};
    const rawFilter = query.get('filter') ?? '';
    if (rawFilter.length > 8192) throw badRequest();
    const pairs = (rawFilter ? rawFilter.split(',') : []).map(item => {
      const [key, label, extra] = item.split(':');
      if (!id(key) || !id(label) || key.length > 256 || label.length > 256 || extra !== undefined) throw badRequest();
      return { item, account: accounts.get(key), label };
    });
    const queryText = query.get('q')?.trim() || '';
    if (queryText.length > 256 || /[\u0000-\u001f\u007f]/.test(queryText)) throw badRequest();
    const catalogs = new Set(pairs.flatMap(({ account, label }) =>
      account && label !== 'INBOX' ? [account.labelCatalog ?? account.labels] : []));
    await warm(catalogs, deadline);
    const filter = new Map();
    const ignored = new Set();
    let validating = false;
    for (const { item, account, label } of pairs) {
      if (!account) { ignored.add(item); continue; }
      if (label !== 'INBOX') {
        const catalog = (account.labelCatalog ?? account.labels).read();
        // A cold catalog can outlast the page's wait budget. Retry before declaring an ID stale.
        if (!catalog) { validating = true; continue; }
        if (!catalog.some(entry => entry.id === label)) { ignored.add(item); continue; }
      }
      if (!filter.has(account)) filter.set(account, new Set());
      filter.get(account).add(label);
    }
    if (!filter.size && !validating) for (const account of accounts.values()) filter.set(account, new Set(['INBOX']));
    const filterFields = ignored.size ? { ignored: [...ignored] } : {};
    const selected = [...filter].map(([account, labels]) => ({
      account, indexes: [...labels].map(label => account.labelIndex(label, queryText)),
    }));
    // The PDF list (Gmail) is read in parallel with the others within the same cold wait; it never
    // makes a page 'loading' (a row without it just has no mark until the next read).
    const entries = selected.flatMap(({ account, indexes }) => [account.order, account.unread, ...indexes, ...(account.pdfs ? [account.pdfs] : [])]);
    await warm(entries, deadline);
    // loading: the cold-start wait ran out before the rows were known (thread order, label index,
    // ranking or a visible summary), so this page is incomplete and the app asks again shortly
    // (G2 2026-11-27: the first Email open showed one thread). The mailbox-wide UNREAD scan is left
    // out: it has no date window, took 20-30 s on a large mailbox after the 2026-11-27 reboot, and
    // only feeds the row-0 count; each row's own mark falls back to its summary's UNREAD label.
    let loading = validating || selected.some(({ account, indexes }) => !account.order.ready || indexes.some(index => !index.ready));
    // stale (2026-12-04): the page came from a kept id list older than two refresh intervals (an idle label or
    // search used again) while that list reloads. The page is complete, so it is not 'loading' (no moving-dot row,
    // an exact total); the app reads it once more through its loading retry and redraws it in place.
    const stale = selected.some(({ account, indexes }) => account.order.stale || indexes.some(index => index.stale));
    // total: the threads the list can page through, i.e. every thread of the filter within the last
    // mail.windowDays days (Eugene, 2026-11-30: row 0 shows '1-8 of 56'; coordinator: the number after
    // 'of' must be reachable by paging, so it is the window's count, not Gmail's whole-label
    // threadsTotal). Exact once the thread order and every label index are loaded; before that it
    // counts the ids loaded so far and totalExact is false (the app shows '1-8 of 120+').
    const totalExact = !loading;

    let unread = 0;
    const feeds = selected.map(({ account, indexes }) => {
      const included = new Set();
      for (const index of indexes) for (const key of index.read() ?? []) included.add(key);
      const unreadIds = account.unread.read();
      const ids = [];
      for (const key of account.order.read() ?? []) {
        if (!included.has(key)) continue;
        if (unreadIds?.has(key) && !account.recentlyRead.has(key)) unread++;
        ids.push(key);
      }
      return { account, ids };
    });
    const offset = page * size;
    const total = feeds.reduce((count, feed) => count + feed.ids.length, 0);
    const staleFields = stale ? { stale: true } : {};
    if (offset >= total) return { ...pageFields, ...filterFields, items: [], hasMore: false, unread, loading, total, totalExact, ...staleFields };
    let visible;
    if (feeds.length <= 1) {
      const [feed] = feeds;
      visible = feed?.ids.slice(offset, offset + size).map(key => ({ account: feed.account, key })) ?? [];
    } else {
      // Gmail's ID-only order is per mailbox. Cross-mailbox comparisons need a date-only projection.
      const candidates = feeds.flatMap(({ account, ids }) => ids.slice(0, offset + size).map(async key => ({
        account, key, date: await account.sortDate(key),
      })));
      const ranked = await before(Promise.all(candidates), deadline);
      if (!ranked) loading = true;
      visible = ranked?.sort((a, b) => b.date - a.date).slice(offset, offset + size) ?? [];
    }
    const results = visible.map(({ account, key }) => account.summary(key));
    await before(Promise.all(results.map(result => result.pending)), deadline);
    const cutoff = Date.now() - config.windowDays * dayMs;
    const items = [];
    for (const [i, result] of results.entries()) {
      if (result.removed) continue;
      if (!result.value) { loading = true; break; }
      const { account, key } = visible[i];
      if (result.value.date >= cutoff) {
        const unreadIds = account.unread.read();
        // hasPdf: Gmail's filename:pdf list, or the IMAP summary's body structures (2026-11-30).
        let pdfIds;
        try { pdfIds = account.pdfs?.read(); } catch { pdfIds = undefined; }
        const { hasPdf, ...summary } = result.value;
        items.push({ ...summary, unread: !account.recentlyRead.has(key) &&
          (unreadIds ? unreadIds.has(key) : result.value.unread), ...((hasPdf || pdfIds?.has(key)) && { hasPdf: true }) });
      }
    }
    items.sort((a, b) => b.date - a.date);
    return { ...pageFields, ...filterFields, items, hasMore: total > offset + size, unread, loading, total, totalExact, ...staleFields };
  }

  const routes = {
    'GET /api/mail/accounts': async () => {
      const list = [...accounts.values()];
      await warm(list.map(a => a.health), Date.now() + coldWaitMs);
      // The address names the mailbox on the glasses and the phone. This route sits behind the
      // bearer token and the private-host gate, like the mail itself.
      // provider (2026-12-01): the phone's Email accounts card names Gmail or IMAP.
      const providerOf = id => config.accounts.find(account => account.id === id)?.provider === 'imap' ? 'imap' : 'gmail';
      return list.map(({ id, short, address, health }) => {
        const provider = providerOf(id);
        try {
          return health.read() ? { id, short, address, ok: true, provider } : { id, short, address, ok: false, error: 'network', provider };
        } catch (error) {
          return { id, short, address, ok: false, error: publicError(error), provider };
        }
      });
    },
    'GET /api/mail/labels': async query => {
      const { labels, categoryCounts } = accountOf(query.get('account'));
      const deadline = Date.now() + coldWaitMs;
      await warm([labels], deadline);
      const catalog = labels.read() ?? [];
      if (!categoryCounts || !catalog.some(label => isCategory(label.id))) return catalog;
      await warm([categoryCounts], deadline);
      let counts;
      try { counts = categoryCounts.read(); } catch { /* Keep labels selectable after a count error. */ }
      return catalog.map(label => {
        if (!isCategory(label.id)) return label;
        const count = counts?.get(label.id);
        return count ? { ...label, unread: count.ids.size, ...(!count.exact && { unreadExact: false }) }
          : { ...label, unreadPending: true };
      });
    },
    'GET /api/mail/threads': listThreads,
    // Search (2026-12-02; bridge/search.mjs): ?account= the mailbox on screen (the app sends it; left out,
    // the first configured one), q, page, size. Each result is the list's thread row plus `snippet`: Gmail's
    // thread snippet when it holds a query word, else the subject or sender around it.
    'GET /api/mail/search': async query => {
      const { query: text, words, page, size } = readSearch(query, badRequest);
      const key = query.get('account');
      const account = key === null ? accounts.values().next().value : accountOf(key);
      if (!account?.search) throw new MailError('not found', 404);
      const hits = await account.search(text, page === 0);
      const start = page * size;
      const visible = hits.slice(start, start + size);
      const results = visible.map(hit => hit.summary ? { value: hit.summary } : account.summary(hit.id));
      await before(Promise.all(results.map(result => result.pending)), Date.now() + SEARCH_WAIT_MS);
      const items = [];
      for (const [i, result] of results.entries()) {
        if (result.removed || !result.value) continue;
        const { hasPdf, ...summary } = result.value;
        items.push({ ...summary, account: account.id, unread: !account.recentlyRead.has(visible[i].id) && !!summary.unread,
          ...(hasPdf && { hasPdf: true }), snippet: snippetOf([visible[i].snippet, summary.subject, summary.from], words) });
      }
      return { items, hasMore: start + size < hits.length, total: hits.length, ...(hits.length >= MAX_RESULTS && { totalExact: false }) };
    },
    'GET /api/mail/thread': query => accountOf(query.get('account')).open(threadId(query.get('id'))),
    'POST /api/mail/read': (_query, body) => accountOf(body?.account).mark(threadId(body?.threadId)),
    // Keyboard actions, compose prefill and send (2026-11-27). All behind the bearer token and
    // the private-host gate like every mail route; nothing here logs mail content.
    'POST /api/mail/modify': (_query, body) => body?.action === 'read'
      ? accountOf(body?.account).mark(threadId(body?.threadId))
      : accountOf(body?.account).act(threadId(body?.threadId), body?.action),
    'GET /api/mail/compose': query => accountOf(query.get('account')).compose(threadId(query.get('id')), query.get('mode')),
    'POST /api/mail/send': (_query, body) => accountOf(body?.account).send(body),
    'GET /api/mail/image': query => {
      const part = query.get('part') ?? '';
      const remote = query.get('remote');
      if (remote !== null ? !/^\d{1,3}$/.test(remote) : !PART_ID.test(part)) throw badRequest();
      return accountOf(query.get('account')).image(threadId(query.get('message')), part, readView(key => query.get(key)),
        remote !== null ? Number(remote) : undefined);
    },
  };
  // A PDF attachment for the Reader (2026-11-30; POST /api/mail/pdf in bridge/server.mjs):
  // { account, messageId, partId } -> { name, bytes, key }. The key names the attachment, so the same
  // PDF opens its existing document.
  // pdfKey: the attachment's name for the Reader (checked before anything is downloaded).
  function pdfKey(body) {
    if (!body || typeof body.partId !== 'string' || !PART_ID.test(body.partId)) throw badRequest();
    accountOf(body.account);
    return JSON.stringify([body.account, threadId(body.messageId), body.partId]);
  }
  async function pdf(body) {
    pdfKey(body);
    const account = accountOf(body.account);
    if (!account.pdf) throw new MailError('not found', 404);
    const file = await account.pdf(body.messageId, body.partId);
    if (!file.bytes.length) throw new MailError('not found', 404);
    return file;
  }
  const selfAccount = async account => {
    if (!account?.selfAttachment) return null;
    try {
      await account.health.refresh();
      return account.health.read() === true ? account : null;
    } catch { return null; }
  };
  return { routes, pdf, pdfKey, aiDrafts: key => accountOf(key).aiDrafts, warm: warmAll, close: () => clearInterval(timer),
    // Reuse the Email snapshots, including local mark-as-read changes, at the configured provider refresh rate.
    hudRevision: () => [...accounts.values()].map(account => {
      try {
        const unread = account.unread.read();
        const order = account.order.read();
        const keys = [...(unread ?? [])].filter(key => order?.has(key) && !account.recentlyRead.has(key)).sort();
        const selections = [...account.selections].filter(([key]) => !key.includes(':'))
          .map(([label, index]) => {
            try { const members = index.read(); return [label, keys.filter(key => members?.has(key))]; }
            catch { return [label, null]; }
          });
        return [keys, selections];
      } catch { return null; }
    }),
    selfMailboxes: async () => (await Promise.all([...accounts.values()].map(selfAccount)))
      .filter(Boolean).map(({ id, address }) => ({ id, address })),
    selfAttachment: async (key, bundle, sendId) => {
      const account = await selfAccount(accounts.get(key));
      if (!account) throw new MailError('no-self-email', 409);
      return account.selfAttachment(bundle, sendId);
    },
  };
}
