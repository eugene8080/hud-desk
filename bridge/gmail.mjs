import { readFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';

export const GMAIL_SCOPE = 'https://www.googleapis.com/auth/gmail.modify';
export const TOKEN_URL = 'https://oauth2.googleapis.com/token';
export const GMAIL_URL = 'https://gmail.googleapis.com/gmail/v1/users/me';
export const SHARED_GMAIL_CLIENT_FILE = '.local/google-oauth-client.json';
const sharedClientPath = new URL(`../${SHARED_GMAIL_CLIENT_FILE}`, import.meta.url);
const RATE_REASONS = new Set(['rateLimitExceeded', 'userRateLimitExceeded']);
const ID = '[a-zA-Z0-9_-]+';
// messages/{id}/attachments/{id}: image parts for the glasses (2026-11-27), read only.
const GET_PATH = new RegExp(`^/(?:profile|labels(?:/${ID})?|threads(?:/${ID})?|messages/${ID}(?:/attachments/${ID})?)$`);
const MODIFY_PATH = new RegExp(`^/threads/${ID}/modify$`);

export class MailError extends Error {
  constructor(code, status) {
    super(code);
    this.code = code;
    this.status = status;
  }
}

// Thread label changes the Email module makes (Eugene, 2026-11-27, keyboard actions): one label,
// added or removed. UNREAD: mark read / unread; INBOX: archive / undo; STARRED: star / unstar.
const MODIFY_LABELS = new Set(['UNREAD', 'INBOX', 'STARRED']);
// trash / untrash move a thread to and from Trash; permanent delete is never allowed.
const TRASH_PATH = new RegExp(`^/threads/${ID}/(?:trash|untrash)$`);
const SEND_PATH = '/messages/send';
const MAX_RAW = 200_000;
export const MAX_DRAFT_RAW = 20 * 1024 * 1024;
const DRAFT_ID_PATH = new RegExp(`^/drafts/${ID}$`);
const exactKeys = (object, keys) => {
  const own = Reflect.ownKeys(object);
  return own.length === keys.length && keys.every(key => Object.hasOwn(object, key));
};
const oneLabel = labels => Array.isArray(labels) && labels.length === 1 && Reflect.ownKeys(labels).length === 2 &&
  MODIFY_LABELS.has(labels[0]);

function permittedBody(method, path, body) {
  if (method === 'GET' && GET_PATH.test(path) && body === undefined) return undefined;
  if (method === 'POST' && MODIFY_PATH.test(path) && body && typeof body === 'object') {
    // Serialize the exact allowed mutation independently of the caller's object.
    if (exactKeys(body, ['removeLabelIds']) && oneLabel(body.removeLabelIds)) return JSON.stringify({ removeLabelIds: [body.removeLabelIds[0]] });
    if (exactKeys(body, ['addLabelIds']) && oneLabel(body.addLabelIds)) return JSON.stringify({ addLabelIds: [body.addLabelIds[0]] });
  }
  if (method === 'POST' && TRASH_PATH.test(path) && body === undefined) return undefined;
  // The raw message is built by bridge/mail-compose.mjs; only its envelope shape is checked here.
  if (method === 'POST' && path === SEND_PATH && body && typeof body === 'object' &&
      typeof body.raw === 'string' && body.raw.length > 0 && body.raw.length <= MAX_RAW && /^[A-Za-z0-9_-]+$/.test(body.raw)) {
    if (exactKeys(body, ['raw'])) return JSON.stringify({ raw: body.raw });
    if (exactKeys(body, ['raw', 'threadId']) && typeof body.threadId === 'string' && new RegExp(`^${ID}$`).test(body.threadId)) {
      return JSON.stringify({ raw: body.raw, threadId: body.threadId });
    }
  }
  throw new MailError('disallowed', 400);
}

function validOAuthClient(client) {
  return typeof client?.client_id === 'string' && client.client_id &&
    typeof client.client_secret === 'string' && client.client_secret;
}

export function isSharedOAuthClient(document) {
  const client = document?.installed;
  return Boolean(validOAuthClient(client) &&
    /^[a-z0-9-]+\.apps\.googleusercontent\.com$/i.test(client.client_id) &&
    client.project_id === 'hud-desk' && client.client_secret.trim() &&
    Array.isArray(client.redirect_uris) && client.redirect_uris.includes('http://localhost'));
}

export function tokenOAuthClient(token) {
  const client = token?.oauthClient;
  if (client !== undefined && !validOAuthClient(client)) throw new MailError('auth', 502);
  return client;
}

export async function readOAuthClient(file) {
  try {
    const document = JSON.parse(await readFile(file ?? sharedClientPath, 'utf8'));
    const installed = document?.installed;
    if (file === undefined ? !isSharedOAuthClient(document) : !validOAuthClient(installed)) throw new Error();
    return { client_id: installed.client_id, client_secret: installed.client_secret };
  } catch {
    throw new MailError('auth', 502);
  }
}

async function loadCredentials(clientFile, account) {
  try {
    const token = JSON.parse(await readFile(account.tokenFile, 'utf8'));
    if (token.account?.toLowerCase() !== account.address.toLowerCase() ||
        !Array.isArray(token.scopes) || !token.scopes.includes(GMAIL_SCOPE) ||
        typeof token.refresh_token !== 'string' || !token.refresh_token) throw new Error();
    // The issuing client travels with new tokens. Older tokens use the configured client file.
    const client = tokenOAuthClient(token) ?? await readOAuthClient(clientFile);
    return { ...client, refresh_token: token.refresh_token };
  } catch {
    throw new MailError('auth', 502);
  }
}

export function createGmail(clientFile, account, {
  transport = fetch, credentials = () => loadCredentials(clientFile, account),
  now = Date.now, sleep = delay, jitter = () => Math.floor(Math.random() * 250),
} = {}) {
  let access;
  let refreshing;

  async function request(url, options) {
    try {
      return await transport(url, {
        ...options, redirect: 'error', signal: AbortSignal.timeout(15_000),
      });
    } catch {
      throw new MailError('network', 502);
    }
  }

  async function refresh() {
    const { client_id, client_secret, refresh_token } = await credentials();
    const response = await request(TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ client_id, client_secret, refresh_token, grant_type: 'refresh_token' }),
    });
    const token = await response.json().catch(() => ({}));
    if (!response.ok || typeof token.access_token !== 'string' || !token.access_token) {
      throw new MailError(response.status >= 500 || response.status === 429 ? 'network' : 'auth', 502);
    }
    const expires = Number(token.expires_in) || 3600;
    access = { token: token.access_token, expiresAt: now() + expires * 1000 };
    return access.token;
  }

  function googleAccessToken() {
    if (access && now() < access.expiresAt) return access.token;
    refreshing ??= refresh().finally(() => { refreshing = undefined; });
    return refreshing;
  }

  async function api(method, path, query, data) {
    const url = new URL(GMAIL_URL + path);
    if (query) url.search = new URLSearchParams(query).toString();
    let retriedAuth = false;
    for (let attempt = 0; ; attempt++) {
      const token = await googleAccessToken();
      const headers = { Authorization: `Bearer ${token}` };
      if (data) headers['Content-Type'] = 'application/json';
      const response = await request(url, { method, headers, body: data });
      if (response.status === 401 && !retriedAuth) {
        if (access?.token === token) access = undefined;
        retriedAuth = true;
        attempt--;
        continue;
      }
      // Google answers 204 No Content, with no body, when the fields mask leaves nothing to send:
      // threads.list with fields=threads(id),nextPageToken on a label with no thread in the window
      // (2026-11-29, Eugene's personal mailbox: 48 of 53 labels). That is an empty list, not an
      // error; reading it as JSON failed and the whole Email page answered 502 'network'.
      if (response.status === 204) return {};
      const result = await response.json().catch(() => null);
      if (response.ok && result !== null) return result;
      const reasons = result?.error?.errors;
      const limited = response.status === 429 || (response.status === 403 &&
        Array.isArray(reasons) && reasons.some(entry => RATE_REASONS.has(entry?.reason)));
      if (limited && attempt < 4) {
        await sleep(1000 * 2 ** attempt + jitter());
        continue;
      }
      if (limited) throw new MailError('rate-limit', 503);
      if (response.status === 404) throw new MailError('not found', 404);
      if (response.status === 401 || response.status === 403) throw new MailError('auth', 502);
      throw new MailError('network', 502);
    }
  }

  async function gmail(method, path, { query, body } = {}) {
    if (typeof path !== 'string' || /\s/.test(path)) throw new MailError('disallowed', 400);
    return api(method, path, query, permittedBody(method, path, body));
  }

  // Internal self-delivery only. The caller builds the MIME from the verified mailbox and bounded attachments.
  gmail.sendSelfAttachment = async raw => {
    if (typeof raw !== 'string' || !raw.length || raw.length > MAX_DRAFT_RAW || !/^[A-Za-z0-9_-]+$/.test(raw)) {
      throw new MailError('disallowed', 400);
    }
    return api('POST', SEND_PATH, { fields: 'id' }, JSON.stringify({ raw }));
  };

  // The AI mail feature receives these fixed operations without the general Gmail request function.
  function draftPath(key) {
    const path = `/drafts/${key}`;
    if (typeof key !== 'string' || key.length > 256 || !DRAFT_ID_PATH.test(path)) throw new MailError('disallowed', 400);
    return path;
  }
  async function saveDraft(path, method, raw, threadId) {
    if (typeof raw !== 'string' || !raw.length || raw.length > MAX_DRAFT_RAW || !/^[A-Za-z0-9_-]+$/.test(raw) ||
        (threadId !== undefined && (typeof threadId !== 'string' || !new RegExp(`^${ID}$`).test(threadId)))) {
      throw new MailError('disallowed', 400);
    }
    return api(method, path, { fields: 'id' }, JSON.stringify({ message: { raw, threadId } }));
  }
  gmail.drafts = Object.freeze({
    create: (raw, threadId) => saveDraft('/drafts', 'POST', raw, threadId),
    update: (key, raw, threadId) => saveDraft(draftPath(key), 'PUT', raw, threadId),
    get: key => api('GET', draftPath(key), { format: 'raw', fields: 'id,message(raw,threadId)' }),
    list: () => api('GET', '/drafts', { maxResults: '8', fields: 'drafts(id,message(id))' }),
  });
  return gmail;
}
