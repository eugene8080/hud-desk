import { readFile } from 'node:fs/promises';
import WebSocket from 'ws';
import { isAbsolute, relative, resolve, sep } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { before } from './mail.mjs';
import { MAX_IMAGE_BYTES, readView } from './image.mjs';
import { chatHtmlToText } from './chat-text.mjs';
import { createChatSpeech, FUNASR_ENGINE, MAX_ASSET_BYTES } from './chat-voice.mjs';
import { CHAT_TRANSLATE_TARGETS, DEFAULT_TRANSLATION_MODEL, isTranslateTarget, localModelName, translateEntries, translationAvailable } from './chat-translate.mjs';
import { exportFileName, isPng, MAX_EXPORT_IMAGE_BYTES } from './reader-export.mjs';
import { MAX_SHARE_TEXT_BYTES, shareLimits, utf8Length } from '../app/src/chat-article.mjs';
import { isForeignText, sameLanguage } from '../app/src/chat-lang.mjs';
import { MAX_QUERY_CHARS, MAX_RESULTS, pageOf, readSearch, resultCache, snippetOf } from './search.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const ORIGIN = 'http://127.0.0.1:23373';
const PAGE_SIZE = 8;
const MAX_PAGE_SIZE = 40;
// The chat list's orders (Eugene, 2026-12-02: "an option in the filter menu to sort by unread"):
// 'recent' = newest activity first (the order before the option, and the default when ?sort= is left
// out); 'unread' = the chats with unread messages first, newest first among them, then the read chats
// newest first. GET /api/capabilities lists them (chatSort), so an app knows this bridge sorts before
// paging; an older bridge ignores ?sort= and its capabilities have no chatSort.
export const CHAT_SORTS = Object.freeze(['recent', 'unread']);
// Newest first; 'unread' puts every unread chat before every read one. Array.prototype.sort is stable,
// so two chats with the same time keep Beeper's order (the order of its pages).
const byRecent = (a, b) => b.date - a.date;
// Read marks (2026-12-18, read-state; Eugene: "sometimes it takes 1 or 2 times after I read a message before the
// message goes from unread to read"). The chat list is a snapshot that a load replaces whole. POST /api/chat/read
// patched the old row only, so a load that started before the mark (it pages Beeper for several requests), or Beeper
// answering the next list while it still applies the receipt, brought the chat back as unread. A mark now outlives
// the patch: a chat marked read stays read in every row built from a load that began before the mark, and for
// READ_MARK_GRACE_MS after it, unless the chat has a message newer than the mark (row.date is its last activity).
export const READ_MARK_GRACE_MS = 30_000;
export function applyReadMark(row, mark, startedAt, now = Date.now()) {
  if (!mark || !row.unread) return row;
  if (row.date > mark) return row; // a message arrived after the mark: it is unread for real
  if (startedAt < mark || now - mark < READ_MARK_GRACE_MS) { row.unread = false; row.unreadCount = 0; }
  return row;
}
const byUnread = (a, b) => Number(b.unread) - Number(a.unread) || b.date - a.date;
const text = value => typeof value === 'string' ? value.trim() : '';
const date = value => Date.parse(value) || 0;
// Beeper's count of unread messages, for the row's '{N}' (Eugene, 2026-11-29). Only a whole
// number >= 0 counts; anything else (missing, text, fractions, booleans) is 0.
export const unreadCount = value => typeof value === 'number' && Number.isSafeInteger(value) && value > 0 ? value : 0;
const validId = value => typeof value === 'string' && value.length <= 1024 &&
  !/[\s%/\\?#]/u.test(value) && value !== '.' && value !== '..' && !!value && value.isWellFormed();

export class BeeperError extends Error {
  constructor(code, status) {
    super(code);
    this.code = code;
    this.status = status;
  }
}

export function readBeeperConfig(config) {
  if (!config || typeof config !== 'object' || Array.isArray(config)) return null;
  const { tokenFile = '.local/beeper-token.txt', refreshSeconds = 120, translationModel = DEFAULT_TRANSLATION_MODEL } = config;
  if (!text(tokenFile) || !Number.isInteger(refreshSeconds) || refreshSeconds < 1 ||
      refreshSeconds * 1000 > 2 ** 31 - 1) return null;
  const file = resolve(ROOT, tokenFile);
  const fromLocal = relative(resolve(ROOT, '.local'), file);
  if (!fromLocal || fromLocal === '..' || fromLocal.startsWith('..' + sep) || isAbsolute(fromLocal)) return null;
  // Default to 'auto' so SenseVoiceSmall detects Mandarin, Cantonese, English, Japanese and Korean
  // on received Messaging voice notes unless the user explicitly locks 'yue' or 'zh'.
  const { asrLanguage = 'auto', asrScript = 's2hk' } = config;
  const path = key => text(config[key]) ? resolve(ROOT, config[key]) : undefined;
  const speech = {
    python: path('asrPython'), ffmpeg: path('ffmpegPath'), modelDir: path('asrModelDir'), vadDir: path('asrVadDir'),
    language: ['auto', 'yue', 'zh'].includes(asrLanguage) ? asrLanguage : 'auto',
    script: asrScript === 'none' ? 'none' : 's2hk',
  };
  return { tokenFile: file, refreshSeconds, translationModel, speech };
}

const messagePath = id => `/v1/chats/${encodeURIComponent(id)}/messages`;
const reactionPath = (id, msg) => `${messagePath(id)}/${encodeURIComponent(msg)}/reactions`;
export const WATCH_REACTION_KEYS = Object.freeze(['👍', '🙏', '🙂', '😄', '😂', '😉', '😞', '😢', '👆', '❤️', '✅']);
// Mark a whole chat read (https://developers.beeper.com/desktop-api-reference/resources/chats/methods/mark_read).
const readPath = id => `/v1/chats/${encodeURIComponent(id)}/read`;

const assetPath = '/v1/assets/serve';
const assetURL = value => typeof value === 'string' && value.length <= 4096 &&
  /^(?:local)?mxc:\/\/[^\s?#\\]+$/u.test(value) ? value : '';

// ---- Send to a chat (Eugene, 2026-12-02: 'share the article to the messaging module so you can share
// directly to friends'; and the glasses picture from the phone) ----
// Beeper Desktop API (the local spec, GET /v1/spec, version 5.0.0 on Beeper Desktop 4.3.366, and
// https://developers.beeper.com/desktop-api-reference/resources/assets/methods/upload_base64 and
// .../resources/messages/methods/send; added in Desktop API v4.2.499, 2026-01-23): a file is uploaded
// first, POST /v1/assets/upload/base64 { content, fileName, mimeType } -> { uploadID, ..., error? }, then
// sent with the message, POST /v1/chats/{chatID}/messages { text?, attachment: { uploadID, fileName,
// mimeType, type? } } -> { chatID, pendingMessageID }. Outgoing photos use type 'image'. The bridge uploads
// only the types below. text/plain (2026-12-02,
// task share-article-text): a web article too long for one message goes as a .txt file, which a phone
// opens with its own text viewer (a .md needs a Markdown app on Android).
const uploadPath = '/v1/assets/upload/base64';
export const SHARE_TYPES = new Set(['application/pdf', 'text/markdown', 'text/plain', 'image/png']);
// A Reader file is at most 50 MB (reader-folder.mjs MAX_FILE_BYTES); base64 writes 4 characters per 3 bytes.
export const MAX_SHARE_FILE_BYTES = 50 * 1024 * 1024;
const MAX_UPLOAD_CHARS = Math.ceil(MAX_SHARE_FILE_BYTES / 3) * 4;
const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/;
// A file name as reader-export.mjs exportFileName makes it: one line, no path, at most 85 characters.
const shareFileName = value => typeof value === 'string' && value.length > 0 && value.length <= 85 &&
  !/[\u0000-\u001f\u007f-\u009f<>:"/\\|?*\u2028\u2029]/u.test(value) && value.isWellFormed();
// Beeper's upload id: an opaque string. Only its shape is checked: it goes in a JSON body, never a path.
const uploadId = value => typeof value === 'string' && value.length > 0 && value.length <= 512 &&
  !/[\u0000-\u001f\u007f]/u.test(value) && value.isWellFormed();
// The longest message text a share ever sends, in UTF-8 bytes (app/src/chat-article.mjs: the largest
// network cap). Each chat's own cap (chatLimits below) is checked when the share runs.
export { MAX_SHARE_TEXT_BYTES };
// The largest POST /api/chat/share body the bridge reads (bridge/server.mjs; every other chat route
// reads 64 KB). The app sends JSON.stringify({ chatId, readerId, text, sendId, attach? }) as UTF-8. For
// a text share() accepts (well-formed, at most MAX_SHARE_TEXT_BYTES UTF-8 bytes) JSON.stringify writes
// at most 6 bytes per byte of text: a C0 control other than \b \t \n \f \r becomes \u00XX (1 byte to
// 6; a Reader text file can hold one); \b \t \n \f \r, '"' and '\' become 2 bytes; everything else is
// copied (U+2028/U+2029 are not escaped, and a well-formed string has no lone surrogate to escape).
// So the text's JSON is at most 6 * 65,536 + 2 bytes. The rest gets 16 KB: the keys, a chat id of at
// most 1,024 UTF-16 units (validId; at most 6 bytes each escaped, 6 KB), a send id of at most 64, a
// Reader id (16 characters from the app). A body past this cannot hold a text share() would accept,
// so it answers as one: 'too long for this chat' (413).
export const MAX_SHARE_BODY_BYTES = 6 * MAX_SHARE_TEXT_BYTES + 16 * 1024;
const sameKeys = (value, keys) => !!value && typeof value === 'object' && !Array.isArray(value) &&
  Reflect.ownKeys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
// A send id from the app (compose.ts newSendId), as mail's (mail-compose.mjs).
const SEND_ID = /^[a-zA-Z0-9-]{8,64}$/;
// A send id is remembered this long: a repeat within it returns the first result (mail.mjs SEND_MEMORY_MS).
export const SHARE_MEMORY_MS = 10 * 60_000;

// Message search (2026-12-02, Enter on a Ctrl+F query in the Messaging list; bridge/search.mjs): Beeper
// Desktop API GET /v1/messages/search (local spec 5.0.0: query = literal words in any order, limit at most
// 20, cursor + direction 'before' for older results; answers { items: Message[], chats: { [chatID]: Chat },
// hasMore, oldestCursor }). Read only. The bridge sends only these three parameters.
const searchPath = '/v1/messages/search';
const SEARCH_LIMIT = 20;
const searchCursor = value => value === undefined || (typeof value === 'string' && value.length > 0 && value.length <= 512 &&
  !/[\u0000-\u001f\u007f]/u.test(value));
const searchQuery = value => typeof value === 'string' && value.trim().length > 0 && value.length <= MAX_QUERY_CHARS &&
  !/[\u0000-\u001f\u007f]/u.test(value);

// GET accounts, chats and message assets, GET/POST chat messages, POST reactions:
// https://developers.beeper.com/desktop-api-reference/
function permitted(method, path, body, query) {
  if (method === 'GET' && body === undefined && (path === '/v1/accounts' || path === '/v1/chats')) return undefined;
  if (method === 'GET' && body === undefined && path === searchPath && searchQuery(query?.query) && searchCursor(query?.cursor)) return undefined;
  if (method === 'GET' && path === assetPath && body === undefined && assetURL(query?.url)) return undefined;
  // Mark read: the whole chat, no message ID, empty body (opened on the glasses, 2026-11-27).
  const read = /^\/v1\/chats\/([^/]+)\/read$/.exec(path)?.[1];
  if (read && method === 'POST' && body && Reflect.ownKeys(body).length === 0) {
    const id = decodeSegment(read);
    if (validId(id) && path === readPath(id)) return '{}';
  }
  // An upload for a share (2026-12-02): the base64 content of one of the three types, with its file name.
  if (method === 'POST' && path === uploadPath && sameKeys(body, ['content', 'fileName', 'mimeType']) &&
      typeof body.content === 'string' && body.content.length > 0 && body.content.length <= MAX_UPLOAD_CHARS &&
      BASE64.test(body.content) && shareFileName(body.fileName) && SHARE_TYPES.has(body.mimeType)) {
    return JSON.stringify({ content: body.content, fileName: body.fileName, mimeType: body.mimeType });
  }
  // Beeper Desktop GET /v1/spec (API 5.0.0): add a reaction with one reactionKey and receive success: true.
  const reaction = /^\/v1\/chats\/([^/]+)\/messages\/([^/]+)\/reactions$/.exec(path);
  if (reaction && method === 'POST' && sameKeys(body, ['reactionKey']) && WATCH_REACTION_KEYS.includes(body.reactionKey)) {
    const id = decodeSegment(reaction[1]), msg = decodeSegment(reaction[2]);
    if (validId(id) && validId(msg) && path === reactionPath(id, msg)) return JSON.stringify({ reactionKey: body.reactionKey });
  }
  const segment = /^\/v1\/chats\/([^/]+)\/messages$/.exec(path)?.[1];
  if (segment) {
    const id = decodeSegment(segment);
    if (validId(id) && path === messagePath(id)) {
      if (method === 'GET' && body === undefined) return undefined;
      if (method === 'POST' && sameKeys(body, ['text']) && text(body.text)) {
        return JSON.stringify({ text: body.text });
      }
      // A quoted reply uses the same message endpoint, with the message ID in the JSON body.
      if (method === 'POST' && sameKeys(body, ['text', 'replyToMessageID']) && text(body.text) && validId(body.replyToMessageID)) {
        return JSON.stringify({ text: body.text, replyToMessageID: body.replyToMessageID });
      }
      // A message with one uploaded file (2026-12-02); its text is optional.
      if (method === 'POST' && (sameKeys(body, ['attachment']) ||
          (sameKeys(body, ['text', 'attachment']) && text(body.text) && utf8Length(body.text) <= MAX_SHARE_TEXT_BYTES))) {
        const { attachment } = body;
        const image = sameKeys(attachment, ['uploadID', 'fileName', 'mimeType', 'type']) &&
          attachment.type === 'image' && attachment.mimeType === 'image/png';
        if ((sameKeys(attachment, ['uploadID', 'fileName', 'mimeType']) || image) && uploadId(attachment.uploadID) &&
            shareFileName(attachment.fileName) && SHARE_TYPES.has(attachment.mimeType)) {
          const file = { uploadID: attachment.uploadID, fileName: attachment.fileName, mimeType: attachment.mimeType,
            ...(image && { type: 'image' }) };
          return JSON.stringify(Object.hasOwn(body, 'text') ? { text: body.text, attachment: file } : { attachment: file });
        }
      }
    }
  }
  throw new BeeperError('disallowed', 400);
}

// An upload of up to 50 MB and a message that carries a file take longer than a list read.
const timeoutFor = (path, body) => path === assetPath ? 30000 : path === uploadPath ? 120000 : body?.attachment ? 30000 : 2500;

function decodeSegment(segment) {
  try { return decodeURIComponent(segment); } catch { return ''; }
}

export function createBeeperClient(tokenFile, {
  transport = fetch, readToken = () => readFile(tokenFile, 'utf8'), sleep = delay,
} = {}) {
  // limit: the most bytes an asset may have (default MAX_ASSET_BYTES; a PDF for the Reader: 50 MB).
  return async (method, path, { query, body, limit = MAX_ASSET_BYTES } = {}) => {
    const payload = permitted(method, path, body, query);
    const url = new URL(path, ORIGIN);
    // Writes never carry query parameters. Asset URLs come from a message read.
    if (method === 'GET' && path === '/v1/chats') {
      url.searchParams.set('limit', '200');
      if (query?.cursor) {
        url.searchParams.set('cursor', query.cursor);
        url.searchParams.set('direction', 'before');
      }
    }
    if (path === assetPath) url.searchParams.set('url', query.url);
    if (path === searchPath) {
      url.searchParams.set('query', query.query);
      url.searchParams.set('limit', String(SEARCH_LIMIT));
      if (query.cursor) {
        url.searchParams.set('cursor', query.cursor);
        url.searchParams.set('direction', 'before');
      }
    }
    let token;
    try { token = text(await readToken()); } catch { /* Keep file errors private. */ }
    if (!token || /\s/u.test(token)) throw new BeeperError('beeper-auth', 502);
    for (let attempt = 0; ; attempt++) {
      let response;
      try {
        response = await transport(url, {
          method, headers: { authorization: `Bearer ${token}`, ...(payload && { 'content-type': 'application/json' }) },
          body: payload, redirect: 'error', signal: AbortSignal.timeout(timeoutFor(path, body)),
        });
      } catch { throw new BeeperError('beeper-network', 502); }
      if (response.ok) {
        try { return path === assetPath ? await readAsset(response, limit) : await response.json(); }
        catch { throw new BeeperError('beeper-response', 502); }
      }
      await response.body?.cancel().catch(() => {});
      const transient = response.status === 429 || response.status >= 500;
      if (method === 'GET' && transient && attempt < 2) {
        const retryAfter = response.headers.get('retry-after');
        const wait = retryAfter && /^\d+$/.test(retryAfter) ? Number(retryAfter) * 1000 : 250 * 2 ** attempt;
        await sleep(Math.min(3000, wait));
        continue;
      }
      if (response.status >= 500 && (body?.replyToMessageID || body?.reactionKey || body?.attachment?.type === 'image')) {
        throw new BeeperError('send-uncertain', 502);
      }
      throw new BeeperError(response.status === 401 || response.status === 403 ? 'beeper-auth' : 'beeper-request', 502);
    }
  };
}

async function readAsset(response, limit = MAX_ASSET_BYTES) {
  const chunks = [];
  let size = 0;
  // The limit applies even if Beeper has no Content-Length.
  for await (const chunk of response.body) {
    size += chunk.length;
    if (size > limit) throw new Error('Asset too large');
    chunks.push(chunk);
  }
  if (!size) throw new Error('Empty audio');
  return Buffer.concat(chunks, size);
}

const media = { VOICE: 'Voice', AUDIO: 'Audio', IMAGE: 'Photo', VIDEO: 'Video', STICKER: 'Sticker', FILE: 'File', LOCATION: 'Location' };
const visible = item => item && !item.isHidden && !item.isDeleted && item.type !== 'REACTION';
const isAudio = attachment => attachment?.type === 'audio' || attachment?.isVoiceNote === true ||
  /^audio\//i.test(text(attachment?.mimeType));
// A photo or sticker attachment the glasses can show (Beeper attachment type 'img' or an image MIME).
const isImage = attachment => attachment?.type === 'img' || /^image\//i.test(text(attachment?.mimeType));
// A PDF attachment (2026-11-30: 'if I have a pdf from WhatsApp ...'): the MIME type or a .pdf name.
const isPdfFile = attachment => !!attachment && !isAudio(attachment) && !isImage(attachment) &&
  (/^application\/(?:x-)?pdf$/i.test(text(attachment.mimeType)) || /\.pdf$/i.test(text(attachment.fileName)));
// A file name for a tag and a title: no path, no line break, at most 120 characters.
const pdfName = attachment => text(attachment?.fileName).split(/[\\/]/).at(-1).replace(/[\x00-\x1f\x7f]/g, '').slice(0, 120) || 'document.pdf';
export const MAX_PDF_BYTES = 50 * 1024 * 1024;
// A chat list row's PDF mark (2026-11-30): Beeper's preview of the chat's last message holds a PDF.
export const previewHasPdf = preview => Array.isArray(preview?.attachments) && preview.attachments.some(isPdfFile);
// A list marker or indent before a line's content (kept out of the translation request).
const LINE_PREFIX = /^\s*(?:[•\-*]|\d{1,3}[.)]|>)?\s*/u;
// A line worth translating: into English, non-ASCII letters (Chinese, Japanese, accented, ...) or
// Latin text detected as another language (app/src/chat-lang.mjs); into another language, any line
// with letters that is not a bare URL (the model returns null for lines already in the target).
const FOREIGN = /[^\x00-\x7f]/u;
const HAS_LETTER = /\p{L}/u;
const BARE_URL = /^https?:\/\/\S+$/iu;
const shouldTranslateLine = (content, target) => target === 'en'
  ? FOREIGN.test(content) || isForeignText(content, 'en')
  : HAS_LETTER.test(content) && !BARE_URL.test(content);
export { sameLanguage };

function chatMessage(item, transcript) {
  const attachments = Array.isArray(item.attachments) ? item.attachments : [];
  const audio = item.type === 'VOICE' || item.type === 'AUDIO' || attachments.some(isAudio);
  const attachment = audio ? attachments.find(a => isAudio(a) && a.isVoiceNote) ?? attachments.find(isAudio) : undefined;
  // A message's PDF attachments: '[PDF: name.pdf]' in the app, in place of the generic '[File]' tag.
  const pdfs = audio ? [] : attachments.filter(isPdfFile).filter(a => assetURL(a.srcURL) || assetURL(a.id)).slice(0, 10);
  const tag = audio ? (item.type === 'VOICE' || attachment?.isVoiceNote ? 'Voice' : 'Audio')
    : pdfs.length && item.type === 'FILE' ? undefined : Object.hasOwn(media, item.type) ? media[item.type] : undefined;
  // The translator and the app see real lines. The chat app's formatting arrives as HTML (lists, bold, links): plain text for the glasses.
  const caption = text(chatHtmlToText(text(item.text)));
  if (!tag && !caption && !pdfs.length) return null;
  const url = assetURL(attachment?.srcURL) || assetURL(attachment?.id);
  const picture = audio ? undefined : attachments.find(isImage);
  const imageUrl = assetURL(picture?.srcURL) || assetURL(picture?.id);
  const stored = text(attachment?.transcription?.transcription);
  const spoken = stored ? { text: stored, language: text(attachment.transcription.language) }
    : transcript?.url === url ? transcript : undefined;
  const id = validId(item.id) ? item.id : undefined;
  return {
    url, imageUrl, pdfUrls: pdfs.map(a => assetURL(a.srcURL) || assetURL(a.id)), transcriptEngine: spoken?.engine,
    message: {
      id, from: text(item.senderName), own: item.isSender === true, date: date(item.timestamp), text: caption,
      ...(tag && { media: tag }),
      ...(imageUrl && id && { image: true }),
      ...(pdfs.length && id && { pdfs: pdfs.map(a => ({ name: pdfName(a) })) }),
      ...(audio && { voice: {
        id, ...(Number.isFinite(attachment?.duration) && attachment.duration >= 0 && { duration: attachment.duration }),
        ...(spoken && { transcript: spoken.text, language: spoken.language }),
      } }),
    },
  };
}

function chatPreview(caption, type, hasPdf) {
  return chatHtmlToText(caption) || (hasPdf ? '[file]' :
    Object.hasOwn(media, type) ? `[${media[type].toLowerCase()}]` : '');
}

function retain(map, key, value) {
  map.delete(key);
  map.set(key, value);
  if (map.size > 2048) map.delete(map.keys().next().value);
}

function snapshot(load, refreshMs) {
  let value, error, pending, attemptedAt = -Infinity, loadedAt = -Infinity;
  const progress = new Set();
  return {
    refresh(force = false) {
      if (!pending && (force || Date.now() - attemptedAt >= refreshMs)) {
        attemptedAt = Date.now();
        pending = load(partial => {
          if (value === undefined || value.partial) value = partial;
          for (const notify of progress) notify();
        }).then(next => {
          value = next;
          error = undefined;
          loadedAt = attemptedAt;
        }, failure => { error = failure; }).finally(() => { pending = undefined; });
      }
      return pending;
    },
    async waitFor(enough, deadline) {
      if (!pending || enough(value)) return;
      let notify;
      const available = new Promise(resolve => {
        notify = () => { if (enough(value)) resolve(); };
        progress.add(notify);
      });
      try { await before(Promise.race([pending, available]), deadline); }
      finally { progress.delete(notify); }
    },
    get ready() { return value !== undefined; },
    get available() { return value !== undefined && !error; },
    async fresh(maxAgeMs) {
      await this.refresh(true);
      if (error || Date.now() - loadedAt >= maxAgeMs) throw error ?? new BeeperError('beeper-stale', 503);
      return value;
    },
    read(fallback) {
      if (value === undefined && error) throw error;
      return value ?? fallback;
    },
  };
}

// Beeper's own caps for a chat (Chat.capabilities in the local spec 5.0.0: maxTextLength, and
// attachments['m.file'].maxCaptionLength): only those two numbers are kept, and only when Beeper sends
// them (on 2026-12-02 its accounts carried no capabilities; app/src/chat-article.mjs shareLimits then
// falls back to its network table).
function shareCapabilities(capabilities) {
  const whole = value => Number.isSafeInteger(value) && value > 0 ? value : undefined;
  const maxTextLength = whole(capabilities?.maxTextLength);
  const maxCaptionLength = whole(capabilities?.attachments?.['m.file']?.maxCaptionLength);
  if (!maxTextLength && !maxCaptionLength) return undefined;
  return { ...(maxTextLength && { maxTextLength }), ...(maxCaptionLength && { attachments: { 'm.file': { maxCaptionLength } } }) };
}

// The owner's own chat (Eugene, 2026-12-02: "why does the G2 messaging module show me under my phone number instead
// of my name? ... in my actual WhatsApp it shows <his name> (you)"). What Beeper Desktop's local API returned for
// his chats (read-only GETs; field names and booleans only, no values, 2026-12-02): no chat carries a self-chat
// flag. The WhatsApp 'Message yourself' chat is type 'single' with two participants: one isSelf (id only) and one
// whose phoneNumber is the account owner's (GET /v1/accounts user.phoneNumber); its title is the owner's
// displayText, the phone number. Beeper's own 'Note to self' is a single chat whose one participant isSelf.
// So a self-chat is a single chat whose complete participant list is the owner only: isSelf, or the owner's
// phone number or user id. It takes the owner's name (selfName; the app adds ' (You)' in its language) when
// its title names the owner by an identifier or is empty (the phone number, displayText, username, fullName); a
// self-chat with a name of its own ('Note to self') keeps it. Every network is treated the same way.
const digits = value => typeof value === 'string' ? value.replace(/\D/g, '') : '';
// The account owner's identifiers from GET /v1/accounts (user), kept per account.
export function accountOwner(user) {
  if (!user || typeof user !== 'object') return null;
  const owner = { id: text(user.id), fullName: text(user.fullName), displayText: text(user.displayText),
    username: text(user.username), phone: digits(user.phoneNumber) };
  return owner.id || owner.fullName || owner.displayText || owner.phone ? owner : null;
}
// A chat list item's participants as the rule needs them, only for a single chat whose list is complete.
export function selfFacts(item) {
  const people = item?.participants;
  if (item?.type !== 'single' || !Array.isArray(people?.items) || !people.items.length || people.hasMore === true) return undefined;
  return people.items.map(p => ({ self: p?.isSelf === true, id: text(p?.id), phone: digits(p?.phoneNumber) }));
}
export function selfChatName(row, owner) {
  if (!owner || !row.people?.some(p => p.self)) return undefined;
  const isOwner = p => p.self || (!!owner.phone && p.phone === owner.phone) || (!!owner.id && p.id === owner.id);
  if (!row.people.every(isOwner)) return undefined;
  const title = row.title;
  const ownTitle = !title || title === owner.displayText || title === owner.username || title === owner.fullName ||
    (!!owner.phone && !/\p{L}/u.test(title) && digits(title) === owner.phone);
  return ownTitle ? owner.fullName || owner.displayText || title || undefined : undefined;
}

// These are Beeper's account and participant identities, never the chat's editable title.
function verifiedWhatsAppSelf(item, owner) {
  if (!owner || item.isReadOnly === true || !validId(item.id)) return false;
  const people = selfFacts(item);
  if (item.participants?.hasMore !== false || !people || item.participants.total !== people.length) return false;
  const matchesOwner = p => (!!owner.id && p.id === owner.id) || (!!owner.phone && p.phone === owner.phone);
  // Beeper can show the sender and its network identity as two participants in a single self-chat.
  return people.length <= 2 && people.some(p => p.self) && people.some(matchesOwner) &&
    people.every(p => p.self || matchesOwner(p));
}

export function createBeeper(config, { clientOptions, coldWaitMs = 3000, speech = createChatSpeech(config.speech), ollamaTransport, imaging,
  openHudSocket = options => new WebSocket(ORIGIN.replace('http:', 'ws:') + '/v1/ws', options), hudNow = Date.now } = {}) {
  const request = createBeeperClient(config.tokenFile, clientOptions);
  async function selfWhatsApp() {
    const connected = await request('GET', '/v1/accounts');
    if (!Array.isArray(connected)) return null;
    const owners = new Map(connected.filter(row => row.bridge?.type === 'whatsapp' ||
      (!row.bridge?.type && text(row.network).toLowerCase() === 'whatsapp'))
      .map(row => [row.accountID, accountOwner(row.user)]));
    if (!owners.size) return null;
    const ids = new Map();
    const cursors = new Set();
    let cursor;
    for (let i = 0; i < 16; i++) {
      const page = await request('GET', '/v1/chats', { query: { cursor } });
      if (!Array.isArray(page?.items)) return null;
      for (const item of page.items) {
        if (verifiedWhatsAppSelf(item, owners.get(item.accountID))) ids.set(item.id, {
          id: item.id, limits: shareLimits({ network: 'WhatsApp', capabilities: shareCapabilities(item.capabilities) }),
        });
      }
      if (ids.size > 1) return null;
      if (page.hasMore === false) return ids.values().next().value ?? null;
      cursor = text(page.oldestCursor);
      if (!cursor || cursors.has(cursor)) return null;
      cursors.add(cursor);
    }
    return null;
  }
  const transcripts = new Map(), transcribing = new Map(), translations = new Map(), translating = new Map();
  // Chats whose last message batch, as the bridge last read it (opening the chat), held a PDF.
  const pdfChats = new Map();
  const messageKey = (chatId, id) => JSON.stringify([chatId, id]);
  async function messages(chatId) {
    const page = await request('GET', messagePath(chatId));
    if (!Array.isArray(page?.items)) throw new BeeperError('beeper-response', 502);
    const rows = page.items.filter(visible).map(item => chatMessage(item, transcripts.get(messageKey(chatId, item.id)))).filter(Boolean);
    retain(pdfChats, chatId, rows.some(row => row.message.pdfs?.length > 0));
    return rows;
  }
  const refreshMs = config.refreshSeconds * 1000;
  // The owner of each account (accountOwner), from the same read as the network names.
  let owners = new Map();
  const accounts = snapshot(async () => {
    const rows = await request('GET', '/v1/accounts');
    if (!Array.isArray(rows)) throw new BeeperError('beeper-response', 502);
    owners = new Map(rows.map(row => [row.accountID, accountOwner(row.user)]).filter(([, owner]) => owner));
    return new Map(rows.map(row => [row.accountID, text(row.network) || text(row.bridge?.type) || 'Beeper']));
  }, refreshMs);
  let closed = false;
  const readMarks = new Map();
  const chats = snapshot(async publish => {
    const startedAt = Date.now();
    const rows = new Map();
    const cursors = new Set();
    let cursor;
    do {
      const page = await request('GET', '/v1/chats', { query: { cursor } });
      if (!Array.isArray(page?.items)) throw new BeeperError('beeper-response', 502);
      for (const item of page.items) {
        if (!validId(item.id)) continue;
        const previewPdf = previewHasPdf(item.preview);
        rows.set(item.id, applyReadMark({
          id: item.id, title: text(item.title), date: date(item.lastActivity) || date(item.preview?.timestamp),
          unread: Number(item.unreadCount) > 0 || item.isMarkedUnread === true, unreadCount: unreadCount(item.unreadCount),
          pinned: item.isPinned === true,
          readOnly: item.isReadOnly === true, account: item.accountID, network: text(item.network),
          previewPdf, capabilities: shareCapabilities(item.capabilities),
          previewText: text(item.preview?.text), previewType: text(item.preview?.type),
          people: selfFacts(item),
        }, readMarks.get(item.id), startedAt));
      }
      if (!page.hasMore || closed) break;
      cursor = text(page.oldestCursor);
      if (!cursor || cursors.has(cursor)) throw new BeeperError('beeper-response', 502);
      cursors.add(cursor);
      publish({ items: rows, partial: true });
    } while (!closed);
    return { items: rows, partial: false };
  }, refreshMs);

  let timer;
  let listStarted = false;
  function refresh(includeChats) {
    timer ??= setInterval(() => { accounts.refresh(); if (listStarted) chats.refresh(); }, refreshMs);
    timer.unref();
    const catalog = accounts.refresh();
    if (!includeChats) return accounts.ready ? [] : [catalog];
    listStarted = true;
    const list = chats.refresh();
    return [...(accounts.ready ? [] : [catalog]), ...(chats.ready ? [] : [list])];
  }
  let hudSocket, hudConnecting = false, hudSubscribed = false, hudEvent = 1, hudSeen = 0;
  let hudConnectAt = -Infinity, hudRefreshAt = -Infinity, hudEventDue = -Infinity;
  async function connectHudSocket() {
    if (closed || hudSocket || hudConnecting || hudNow() - hudConnectAt < 60_000) return;
    hudConnecting = true;
    hudConnectAt = hudNow();
    try {
      const token = text(await (clientOptions?.readToken?.() ?? readFile(config.tokenFile, 'utf8')));
      if (closed || !token || /\s/u.test(token)) return;
      const socket = hudSocket = openHudSocket({ headers: { authorization: `Bearer ${token}` },
        handshakeTimeout: 3000, maxPayload: 2 * 1024 * 1024 });
      socket.on('error', () => socket.terminate());
      socket.once('close', () => { hudSubscribed = false; hudSocket = undefined; });
      socket.on('message', raw => {
        let event;
        try { event = JSON.parse(raw.toString()); } catch { return; }
        if (event?.type === 'ready') {
          socket.send(JSON.stringify({ type: 'subscriptions.set', requestID: 'hud', chatIDs: ['*'] }));
        } else if (event?.type === 'subscriptions.updated' && event.requestID === 'hud') {
          hudSubscribed = true;
          hudEvent++;
        } else if (/^(?:chat|message)\.(?:upserted|deleted)$/.test(event?.type)) {
          if (hudEvent === hudSeen) hudEventDue = hudNow() + 1000;
          hudEvent++;
        }
      });
    } catch { /* Older Desktop builds fall back to refreshes while a phone waits. */ }
    finally { hudConnecting = false; }
  }

  async function refreshHudChats() {
    void connectHudSocket();
    refresh(true);
    const now = hudNow();
    if ((hudSeen !== hudEvent && now >= hudEventDue) || (!hudSubscribed && now - hudRefreshAt >= 10_000)) {
      const event = hudEvent;
      hudRefreshAt = now;
      await before(chats.refresh(true), Date.now() + coldWaitMs);
      if (chats.available) hudSeen = event;
    }
  }

  async function hudRevision() {
    await refreshHudChats();
    if (!chats.available) return undefined;
    const listing = chats.read();
    if (listing.partial) return undefined;
    return [...listing.items.values()].filter(row => row.unread)
      .map(row => [row.id, row.date, row.title, row.unreadCount, row.previewText, row.previewType, row.account, row.network]);
  }
  const badRequest = () => new BeeperError('bad request', 400);

  function requireWritableChat(chatId) {
    // Use the same cached read-only flag as chat sharing. Beeper decides if we have no list entry.
    let cached;
    try { cached = chats.read(undefined)?.items.get(chatId); } catch { /* list not available */ }
    if (cached?.readOnly) throw new BeeperError('chat-read-only', 409);
  }

  async function watchMessageWrite(chatId, path, body, accepted) {
    requireWritableChat(chatId);
    let result;
    try { result = await request('POST', path, { body }); }
    catch (error) {
      // A lost or unreadable acknowledgement can follow a queued write. Never replay it.
      if (error.code === 'beeper-network' || error.code === 'beeper-response') throw new BeeperError('send-uncertain', 502);
      throw error;
    }
    if (!accepted(result)) throw new BeeperError('send-uncertain', 502);
    return { ok: true };
  }

  // How long a share's text may be in this chat ({ text, caption } in UTF-8 bytes; app/src/chat-article.mjs
  // shareLimits): Beeper's figure for the chat, else its network's, else the conservative default. The
  // chat list sends it with each chat (shareLimit) and share() checks it, so the review on the phone or
  // the glasses and the send use the same figure. A chat not in the list read so far: the default.
  function chatLimits(chatId) {
    let cached, catalog;
    try { cached = chats.read(undefined)?.items.get(chatId); } catch { /* not read yet */ }
    try { catalog = accounts.read(new Map()); } catch { catalog = new Map(); }
    return shareLimits({ network: cached ? catalog.get(cached.account) ?? cached.network : '', capabilities: cached?.capabilities });
  }

  // Send to a chat (2026-12-02): one message to the chosen chat, its text and at most one file (file:
  // () -> { name, mimeType, bytes } | null, read only when the send runs). At most once per sendId: a
  // repeat (a double tap, a retry after a dropped answer) returns the first result and sends nothing,
  // as mail does. A send that Beeper refused may be tried again with the same id. One whose message
  // request got no answer (the network or a timeout) may have arrived: it is never sent again under
  // that id, and its error says so ('delivery uncertain'). No title, text or chat name is logged.
  // The text's length (2026-12-02): at most the chat's cap (chatLimits; its caption cap when a file goes
  // with it), else 'too long for this chat' (413) and nothing is sent; never more than
  // MAX_SHARE_TEXT_BYTES on any chat (refused the same way, before the send id is remembered).
  const shares = new Map();
  function share({ chatId, sendId, text: message, file = null, verifiedLimits }) {
    if (!validId(chatId) || typeof sendId !== 'string' || !SEND_ID.test(sendId) || typeof message !== 'string' ||
        !message.isWellFormed() || (file !== null && typeof file !== 'function')) throw badRequest();
    if (utf8Length(message) > MAX_SHARE_TEXT_BYTES) throw new BeeperError('too long for this chat', 413);
    const remembered = shares.get(sendId);
    if (remembered) {
      if (remembered.chatId !== chatId) throw new BeeperError('send id used for another chat', 409);
      return remembered.result;
    }
    requireWritableChat(chatId);
    let uncertain = false;
    const result = (async () => {
      const upload = file ? await file() : null;
      if (!upload && !text(message)) throw badRequest();
      const limits = verifiedLimits ?? chatLimits(chatId);
      if (utf8Length(message) > (upload ? limits.caption : limits.text)) throw new BeeperError('too long for this chat', 413);
      let attachment;
      if (upload) {
        const { name, mimeType, bytes } = upload;
        if (!Buffer.isBuffer(bytes) || !bytes.length || !shareFileName(name) || !SHARE_TYPES.has(mimeType)) throw new BeeperError('file not available', 409);
        if (bytes.length > MAX_SHARE_FILE_BYTES) throw new BeeperError('file over 50 MB', 413);
        const uploaded = await request('POST', uploadPath, { body: { content: bytes.toString('base64'), fileName: name, mimeType } });
        if (!uploadId(uploaded?.uploadID) || uploaded.error) throw new BeeperError('upload-failed', 502);
        attachment = { uploadID: uploaded.uploadID, fileName: name, mimeType,
          ...(upload.asImage === true && mimeType === 'image/png' && { type: 'image' }) };
      }
      let sent;
      try {
        sent = await request('POST', messagePath(chatId), { body: attachment
          ? (text(message) ? { text: message, attachment } : { attachment }) : { text: message } });
      } catch (error) {
        // A photo can have been accepted even if Beeper lost its reply or returned an invalid one.
        if (error?.code === 'beeper-network' || error?.code === 'send-uncertain' ||
            (attachment?.type === 'image' && error?.code === 'beeper-response')) {
          uncertain = true;
          throw new BeeperError('delivery uncertain', 502);
        }
        throw error;
      }
      if (!text(sent?.pendingMessageID)) { uncertain = true; throw new BeeperError('delivery uncertain', 502); }
      return { ok: true };
    })();
    shares.set(sendId, { chatId, result, at: Date.now() });
    result.catch(() => { if (!uncertain) shares.delete(sendId); });
    for (const [key, entry] of shares) if (Date.now() - entry.at > SHARE_MEMORY_MS) shares.delete(key);
    return result;
  }

  // ---- Search (2026-12-02; bridge/search.mjs) ----
  // Enter on a Ctrl+F query in the Messaging list. Beeper's own message search (searchPath above), newest
  // match first, 20 messages a request, read until MAX_SEARCH_CHATS chats or SEARCH_REQUESTS requests (100
  // messages): the results are the chats holding a match, each once, at its newest match, with that message
  // (sender first) as the snippet. The list's network filter applies (networks=, as GET /api/chat/list):
  // a network is to Messaging what a mailbox is to Email. Beeper's word search decides what matches; a chat
  // row comes from the bridge's chat list, else from the chat Beeper sends with the results. Read only.
  const SEARCH_REQUESTS = 5, MAX_SEARCH_CHATS = 40;
  const searches = resultCache();
  async function searchChats(query, words, networks) {
    await before(Promise.all(refresh(false)), Date.now() + coldWaitMs);
    const catalog = accounts.read(new Map());
    let known;
    try { known = chats.read(undefined)?.items; } catch { /* not read yet: Beeper's chat details below */ }
    const found = new Map();
    let cursor = '', requests = 0, more = false;
    do {
      const page = await request('GET', searchPath, { query: { query, ...(cursor && { cursor }) } });
      requests++;
      if (!Array.isArray(page?.items)) throw new BeeperError('beeper-response', 502);
      const details = page.chats && typeof page.chats === 'object' && !Array.isArray(page.chats) ? page.chats : {};
      for (const message of page.items) {
        if (found.size >= MAX_SEARCH_CHATS) break;
        if (!visible(message) || !validId(message.chatID) || found.has(message.chatID)) continue;
        const chat = Object.hasOwn(details, message.chatID) ? details[message.chatID] : undefined;
        const cached = known?.get(message.chatID);
        const account = cached?.account ?? (text(chat?.accountID) || text(message.accountID));
        const row = cached ?? (chat && validId(chat.id) && chat.id === message.chatID ? {
          id: chat.id, title: text(chat.title), date: date(chat.lastActivity), account, network: text(chat.network),
          unread: Number(chat.unreadCount) > 0 || chat.isMarkedUnread === true, unreadCount: unreadCount(chat.unreadCount),
          readOnly: chat.isReadOnly === true, previewPdf: false, capabilities: shareCapabilities(chat.capabilities), people: selfFacts(chat),
        } : null);
        if (!row) continue;
        const network = catalog.get(row.account) ?? row.network ?? '';
        if (networks.size && !networks.has(network)) continue;
        const body = text(chatHtmlToText(text(message.text)));
        const sender = message.isSender === true ? '' : text(message.senderName);
        const excerpt = snippetOf([body], words);
        found.set(message.chatID, { row, network, snippet: sender && excerpt ? `${sender}: ${excerpt}` : excerpt });
      }
      more = page.hasMore === true;
      cursor = text(page.oldestCursor);
    } while (more && cursor && requests < SEARCH_REQUESTS && found.size < MAX_SEARCH_CHATS);
    return { hits: [...found.values()].map(({ row, network, snippet }) => {
      const selfName = selfChatName(row, owners.get(row.account));
      const { id, title, date: when, unread, unreadCount: count, readOnly, capabilities } = row;
      return { id, title, date: when, unread, unreadCount: count, readOnly, network, ...(selfName && { selfName }),
        shareLimit: shareLimits({ network, capabilities }), ...((row.previewPdf || pdfChats.get(id)) && { hasPdf: true }), snippet };
    }), partial: more && found.size < MAX_SEARCH_CHATS };
  }

  const routes = {
    'GET /api/chat/search': async params => {
      const { query, words, page, size } = readSearch(params, badRequest);
      const networks = new Set((params.get('networks') ?? '').split(',').filter(Boolean));
      if ([...networks].some(name => name.length > 200)) throw badRequest();
      const key = JSON.stringify([query, [...networks].sort()]);
      const { hits, partial } = await searches.get(key, () => searchChats(query, words, networks), page === 0);
      return pageOf(hits, page, size, { ...(partial && hits.length < MAX_RESULTS && { totalExact: false }) });
    },
    'GET /api/chat/networks': async () => {
      await before(Promise.all(refresh(false)), Date.now() + coldWaitMs);
      return [...new Set(accounts.read(new Map()).values())].sort((a, b) => a.localeCompare(b));
    },
    'GET /api/chat/list': async (params, options) => {
      const watch = options?.watch === true;
      const page = Number(params.get('page') ?? 0);
      const rawSize = params.get('size');
      const size = Number(rawSize ?? PAGE_SIZE);
      if (!Number.isSafeInteger(page) || page < 0 || !Number.isSafeInteger(size) || size < 1 || size > MAX_PAGE_SIZE) throw badRequest();
      // ?sort= (2026-12-02): left out = 'recent'. Anything else is refused, so a typo never shows a
      // list in an order the app does not name.
      const sort = params.get('sort') ?? 'recent';
      if (!CHAT_SORTS.includes(sort)) throw badRequest();
      const unreadFirst = sort === 'unread';
      const networks = new Set((params.get('networks') ?? '').split(',').filter(Boolean));
      const start = page * size, end = start + size;
      const deadline = Date.now() + coldWaitMs;
      const waits = refresh(true);
      if (params.get('hud') === '1') await refreshHudChats();
      const matchesNetwork = (item, catalog) => {
        const network = catalog.get(item.account) ?? item.network;
        return !networks.size || networks.has(watch ? network.toLowerCase() : network);
      };
      if (rawSize === null && !watch) await before(Promise.all(waits), deadline);
      else {
        if (!accounts.ready) await before(accounts.refresh(), deadline);
        const catalog = accounts.read(new Map());
        // Return once this page and its next-page cue are known. The shared scan continues in
        // the background for exact totals and unread counts, even if nobody opens the next page.
        // Beeper pages its chats newest first, so a chat still to be read is older than every chat
        // read so far. Newest first: the first end+1 matches read so far are final. Unread first: only
        // the unread ones are (an older unread chat still to come goes before every read chat), so the
        // page is known once more than end unread matches are in; until then the cold wait runs out
        // and the app reads the page again while totalExact is false.
        await chats.waitFor(snapshot => {
          if (!snapshot) return false;
          if (!snapshot.partial) return true;
          // An older Beeper page can hold a pin that outranks any unpinned chat already read.
          if (watch) return false;
          if (!networks.size && !unreadFirst) return snapshot.items.size > end;
          let matches = 0;
          for (const item of snapshot.items.values()) {
            if (matchesNetwork(item, catalog) && (!unreadFirst || item.unread) && ++matches > end) return true;
          }
          return false;
        }, deadline);
      }
      const catalog = accounts.read(new Map());
      const { items, partial } = chats.read({ items: new Map(), partial: false });
      if (watch && (!chats.ready || partial)) throw new BeeperError('beeper-stale', 503);
      // Sorted before paging, so the pages, row 0's count and the network filter agree in either order.
      const byOrder = unreadFirst ? byUnread : byRecent;
      const matches = [...items.values()].filter(item => matchesNetwork(item, catalog))
        .sort(watch ? (a, b) => Number(b.pinned) - Number(a.pinned) || byOrder(a, b) : byOrder);
      return {
        ...(rawSize !== null && { size }),
        // hasPdf (2026-11-30): 'recent' = the chat's last message (Beeper's preview, part of every chat
        // list read) or the message batch the bridge last read for it (when it was opened), kept until
        // that chat is read again. A list poll never reads a chat's history.
        // shareLimit (2026-12-02): how long a shared text may be in this chat (chatLimits), so the review
        // on the phone or the glasses composes a message the send accepts.
        // selfName (2026-12-02): the owner's name for the owner's own chat (selfChatName); the app shows it with ' (You)'.
        items: matches.slice(start, end).map(row => [row, selfChatName(row, owners.get(row.account))]).map(([{ id, title, date, unread, unreadCount, pinned, readOnly, account, network, previewPdf, capabilities, previewText, previewType }, selfName]) =>
          ({ id, title, date, unread, unreadCount, readOnly, network: catalog.get(account) ?? network ?? '', ...(selfName && { selfName }),
            shareLimit: shareLimits({ network: catalog.get(account) ?? network, capabilities }),
            ...((previewPdf || pdfChats.get(id)) && { hasPdf: true }),
            ...((watch || options?.evenAgent) && { last: chatPreview(previewText, previewType, previewPdf) }),
            ...(watch && pinned && { pinned: true }) })),
        unread: matches.filter(item => item.unread).length, hasMore: end < matches.length || (partial && start < matches.length),
        // Row 0's '1-8 of 56' (Eugene, 2026-11-30): the chats matching the network filter. Exact once
        // every page of Beeper's chat list has been read; while the first read is still paging (or has
        // not answered within the cold wait) it is the count read so far, and the app shows '56+'. A
        // network filter also needs the accounts list (it names each chat's network).
        total: matches.length, totalExact: chats.ready && !partial && (!networks.size || accounts.ready),
      };
    },
    'GET /api/chat/messages': async (params, options) => {
      const id = params.get('id');
      if (!validId(id)) throw badRequest();
      const listing = options?.watch ? before(Promise.all(refresh(true)), Date.now() + coldWaitMs) : undefined;
      const rows = await messages(id);
      await listing;
      return {
        messages: rows.map(row => row.message).sort((a, b) => a.date - b.date),
        ...(options?.watch && { title: chats.ready ? chats.read().items.get(id)?.title ?? '' : '' }),
      };
    },
    'POST /api/chat/transcribe': async (_params, input, { watch } = {}) => {
      if (!input || Object.keys(input).length !== 2 || !validId(input.chatId) || !validId(input.messageId)) throw badRequest();
      const { chatId, messageId } = input;
      const row = (await messages(chatId)).find(row => row.message.id === messageId);
      if (!row?.message.voice) throw new BeeperError('voice-unavailable', 404);
      const answer = ({ text, language, engine }) => ({ text, language, ...(watch && engine && { engine }) });
      const { transcript, language } = row.message.voice;
      if (transcript) return answer({ text: transcript, language: language || '', engine: row.transcriptEngine });
      if (!row.url) throw new BeeperError('voice-unavailable', 404);
      const key = messageKey(chatId, messageId);
      if (transcribing.has(key)) return answer(await transcribing.get(key));
      if (transcribing.size >= 24) throw new BeeperError('voice-busy', 503);
      const pending = (async () => {
        try {
          const result = await speech.transcribe(() => request('GET', assetPath, { query: { url: row.url } }));
          const value = { text: text(result?.text), language: text(result?.language), engine: FUNASR_ENGINE };
          if (!value.text || !value.language) throw new Error('Empty transcript');
          retain(transcripts, key, { ...value, url: row.url });
          return value;
        } catch { throw new BeeperError('transcription-failed', 502); }
        finally { transcribing.delete(key); }
      })();
      transcribing.set(key, pending);
      return answer(await pending);
    },
    // A photo or sticker for the glasses (2026-11-27): the asset from Beeper, dithered by imaging.
    'POST /api/chat/image': async (_params, input, { onImageTarget } = {}) => {
      const extra = Object.keys(input ?? {}).filter(key =>
        !['chatId', 'messageId', 'view', 'region', 'negative', 'expectedEngine', 'expectedModel'].includes(key));
      if (!input || extra.length || !validId(input.chatId) || !validId(input.messageId)) throw badRequest();
      if (!imaging) throw new BeeperError('images-unavailable', 503);
      const { chatId, messageId } = input;
      const view = readView(key => input[key]);
      const row = (await messages(chatId)).find(row => row.message.id === messageId);
      if (!row?.imageUrl) throw new BeeperError('image-unavailable', 404);
      return imaging.render(`chat:${messageKey(chatId, messageId)}`,
        () => request('GET', assetPath, { query: { url: row.imageUrl } }), { ...view, onTarget: onImageTarget });
    },
    // Message text is translated line by line (Eugene, 2026-11-27: a translated list "lost all its
    // formatting"): lines are sent without their bullet or number, and the answer is textLines, one
    // translated line or null per original line, so the app can put each translation on the row under
    // its line. Voice transcripts are translated whole, as before. Optional `target` (2026-12-11, one
    // of CHAT_TRANSLATE_TARGETS) defaults to 'en' so older apps behave the same; cache keys include it.
    'POST /api/chat/translate': async (_params, input) => {
      const keys = input && typeof input === 'object' && !Array.isArray(input) ? Object.keys(input) : [];
      const extra = keys.filter(key => key !== 'chatId' && key !== 'messageIds' && key !== 'target');
      const target = input?.target === undefined ? 'en' : input.target;
      if (!input || extra.length || !validId(input.chatId) || !Array.isArray(input.messageIds) ||
          input.messageIds.length > 200 || !input.messageIds.every(validId) || !isTranslateTarget(target)) throw badRequest();
      const { chatId, messageIds } = input;
      const ids = new Set(messageIds);
      const rows = (await messages(chatId)).map(row => row.message).filter(message => ids.has(message.id));
      const items = rows.map(({ id }) => ({ id }));
      const entries = [];
      const lineSets = new Map(); // item index -> { key, source, lines: (string|null)[] }
      rows.forEach((message, i) => {
        const key = JSON.stringify([chatId, message.id, target]);
        if (message.text) {
          const cached = translations.get(key)?.textLines;
          if (cached?.source === message.text) items[i].textLines = cached.value;
          else {
            const lines = message.text.split('\n');
            lineSets.set(i, { key, source: message.text, lines: lines.map(() => null) });
            lines.forEach((line, n) => {
              const content = line.replace(LINE_PREFIX, '').trim();
              if (shouldTranslateLine(content, target)) entries.push({ i, key, field: 'line', line: n, source: content });
            });
          }
        }
        const voice = !sameLanguage(message.voice?.language, target) && message.voice?.transcript;
        if (voice) {
          const cached = translations.get(key)?.voice;
          if (cached?.source === voice) items[i].voice = cached.value;
          else entries.push({ i, key, field: 'voice', source: voice });
        }
      });
      if (entries.length) {
        const key = JSON.stringify([target, entries.map(({ key, field, source }) => [key, field, source])]);
        let pending = translating.get(key);
        if (!pending) {
          if (translating.size >= 4) throw new BeeperError('translation-busy', 503);
          if (!localModelName(config.translationModel)) throw new BeeperError('translation-model', 502);
          const run = () => translateEntries(config.translationModel, entries.map(entry => entry.source), target, ollamaTransport);
          pending = (imaging?.modelQueue ? imaging.modelQueue.add(run).promise : run())
            .catch(() => { throw new BeeperError('translation-failed', 502); })
            .finally(() => translating.delete(key));
          translating.set(key, pending);
        }
        (await pending).forEach((value, index) => {
          const { i, key, field, source, line } = entries[index];
          if (field === 'line') { lineSets.get(i).lines[line] = value; return; }
          retain(translations, key, { ...translations.get(key), [field]: { source, value } });
          items[i][field] = value;
        });
      }
      for (const [i, { key, source, lines }] of lineSets) {
        retain(translations, key, { ...translations.get(key), textLines: { source, value: lines } });
        items[i].textLines = lines;
      }
      return { items };
    },
    // Opening a chat on the glasses marks it read in Beeper (Eugene, 2026-11-27), as Email does.
    'POST /api/chat/read': async (_params, input) => {
      if (!input || Object.keys(input).length !== 1 || !validId(input.chatId)) throw badRequest();
      // The mark's time is taken before the call: a load that began before it must not undo it.
      const markedAt = Date.now();
      await request('POST', readPath(input.chatId), { body: {} });
      retain(readMarks, input.chatId, markedAt);
      // The list shows it read before the next snapshot; a failure here only waits for that refresh.
      try { const row = chats.read(undefined)?.items.get(input.chatId); if (row) { row.unread = false; row.unreadCount = 0; } } catch { /* next snapshot */ }
      return { ok: true };
    },
    'POST /api/chat/send': async (_params, input) => {
      if (!input || Object.keys(input).length !== 2 || !validId(input.chatId) || !text(input.text)) throw badRequest();
      const result = await request('POST', messagePath(input.chatId), { body: { text: input.text } });
      if (!text(result?.pendingMessageID)) throw new BeeperError('beeper-response', 502);
      return { ok: true };
    },
    // The glasses picture to a chat (2026-12-02; the phone's 'Share what your glasses see' sheet):
    // ?chatId=&sendId=&name=, the body the PNG's bytes (application/octet-stream, up to 8 MB, as Save
    // on the PC takes it; bridge/server.mjs reads it). Sent as an image with no text: the picture
    // carries the HUD Desk mark.
    'POST /api/chat/share-image': async (q, body) => {
      if (!Buffer.isBuffer(body)) throw badRequest();
      if (body.length > MAX_EXPORT_IMAGE_BYTES) throw new BeeperError('image over 8 MB', 413);
      if (!isPng(body)) throw new BeeperError('PNG only', 415);
      const name = q.get('name') ?? '';
      if (name.length > 1000) throw badRequest();
      return share({ chatId: q.get('chatId'), sendId: q.get('sendId'), text: '',
        file: async () => ({ name: exportFileName(name || 'HUD Desk glasses', 'png'), mimeType: 'image/png', bytes: body }) });
    },
  };
  // Which optional Chat features this PC can serve (Eugene, 2026-11-27: turn off what is unavailable).
  // The Ollama check is cached for a minute so capabilities stay fast.
  let translateCheck = { at: 0, value: Promise.resolve(false) };
  const features = async () => {
    if (Date.now() - translateCheck.at > 60000) {
      translateCheck = { at: Date.now(), value: translationAvailable(config.translationModel, ollamaTransport) };
    }
    return { transcribe: speech.available ? speech.available() : true, translate: await translateCheck.value };
  };
  // One PDF attachment for the Reader (2026-11-30; POST /api/chat/pdf in bridge/server.mjs):
  // { chatId, messageId, file } (file: the PDF's place among that message's PDFs, from 0). The asset
  // is read from Beeper (GET /v1/assets/serve, read only); nothing in the chat changes. The answer
  // names the attachment (key) so the same PDF opens its existing document.
  // pdfKey: the attachment's name for the Reader (checked before anything is downloaded).
  function pdfKey(input) {
    if (!input || Object.keys(input).length !== 3 || !validId(input.chatId) || !validId(input.messageId) ||
        !Number.isInteger(input.file) || input.file < 0 || input.file > 9) throw badRequest();
    return JSON.stringify([input.chatId, input.messageId, input.file]);
  }
  async function pdf(input) {
    pdfKey(input);
    const { chatId, messageId, file } = input;
    const row = (await messages(chatId)).find(row => row.message.id === messageId);
    const url = row?.pdfUrls?.[file];
    if (!url) throw new BeeperError('pdf-unavailable', 404);
    let bytes;
    try { bytes = await request('GET', assetPath, { query: { url }, limit: MAX_PDF_BYTES }); }
    catch (error) { throw error instanceof BeeperError ? error : new BeeperError('pdf-unavailable', 502); }
    return { name: row.message.pdfs[file].name, bytes };
  }
  return { routes, features, pdf, pdfKey, share, selfWhatsApp, sorts: CHAT_SORTS, translateTargets: CHAT_TRANSLATE_TARGETS, search: true, cachedChat: id => chats.read({ items: new Map() }).items.get(id),
    watchSpeech: speech,
    async watchReply(chatId, messageId, message) {
      if (!validId(chatId) || !validId(messageId) || !text(message)) throw badRequest();
      return watchMessageWrite(chatId, messagePath(chatId), { text: message, replyToMessageID: messageId },
        result => Boolean(text(result?.pendingMessageID)));
    },
    async watchReact(chatId, messageId, key) {
      if (!validId(chatId) || !validId(messageId) || !WATCH_REACTION_KEYS.includes(key)) throw badRequest();
      return watchMessageWrite(chatId, reactionPath(chatId, messageId), { reactionKey: key }, result => result?.success === true);
    },
    // HUD Watch photos (2026-12-08, POST /api/watch/chat/photo in bridge/watch.mjs): the image asset of one message,
    // as Beeper serves it (GET /v1/assets/serve, read only), or null when the message has no image. The same image
    // the glasses show (POST /api/chat/image): a photo, or a sticker or GIF sent as an image file.
    async watchPhoto(chatId, messageId) {
      if (!validId(chatId) || !validId(messageId)) throw badRequest();
      const row = (await messages(chatId)).find(row => row.message.id === messageId);
      if (!row?.imageUrl) return null;
      return request('GET', assetPath, { query: { url: row.imageUrl }, limit: MAX_IMAGE_BYTES });
    },
    async watchAvailable() {
      await before(Promise.all(refresh(false)), Date.now() + coldWaitMs);
      return accounts.available;
    },
    async watchUnread() {
      // A watch summary refresh must sample Beeper rather than re-date the phone's longer list cache.
      refresh(true);
      const { items } = await chats.fresh(3000);
      return [...items.values()].filter(row => row.unread).length;
    },
    hudRevision,
    close: () => { closed = true; clearInterval(timer); hudSocket?.terminate(); speech.close?.(); } };
}
