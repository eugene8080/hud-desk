#!/usr/bin/env node
// Ported from messenger-glass/companion/mail-auth.mjs (MIT).
// Run once per account from the local bridge checkout.
import { createServer } from 'node:http';
import { createHash, randomBytes } from 'node:crypto';
import { execFile } from 'node:child_process';
import { mkdir, link, readFile, rename, rm, rmdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import {
  readOAuthClient, tokenOAuthClient, isSharedOAuthClient, SHARED_GMAIL_CLIENT_FILE, GMAIL_SCOPE, GMAIL_URL, TOKEN_URL,
} from '../bridge/gmail.mjs';
import { readMailConfig } from '../bridge/mail.mjs';
import { parseOrigin } from '../app/src/bridge-origin.mjs';
import { connectImap } from './mail-connect-imap.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const TIMEOUT_MS = 10 * 60 * 1000;
const SHARED_CLIENT_RELEASE =
  'https://github.com/eugene8080/hud-desk/releases/download/google-client/hud-desk-google-client.json';
const execute = promisify(execFile);

export async function openSystemBrowser(url) {
  const [file, ...args] = {
    win32: ['rundll32.exe', 'url.dll,FileProtocolHandler'],
    darwin: ['/usr/bin/open'],
  }[process.platform] ?? ['xdg-open'];
  await execute(file, [...args, url], { windowsHide: true, timeout: 15_000 });
}

// scope: the space-separated scopes to ask for. Gmail by default; scripts/calendar-auth.mjs asks for the calendar
// scopes alone (2026-12-02).
export async function authorizationCode(clientId, openBrowser, timeoutMs, scope = GMAIL_SCOPE) {
  // The verifier stays in this process; state ties the callback to this run.
  const verifier = randomBytes(48).toString('base64url');
  const challenge = createHash('sha256').update(verifier).digest('base64url');
  const state = randomBytes(24).toString('base64url');
  const server = createServer();
  await new Promise((ready, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', ready);
  }).catch(() => { throw new Error('Could not start the local Google sign-in listener.'); });
  const redirectUri = `http://127.0.0.1:${server.address().port}`;
  const consent = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  consent.search = new URLSearchParams({
    client_id: clientId, redirect_uri: redirectUri, response_type: 'code', scope,
    code_challenge: challenge, code_challenge_method: 'S256', state,
    access_type: 'offline', prompt: 'consent',
  });
  let timer;
  try {
    const code = await new Promise((accept, reject) => {
      timer = setTimeout(() => reject(new Error('Google sign-in timed out. Run the command again and finish in the browser.')), timeoutMs);
      server.on('request', (req, res) => {
        const reply = (status, text) => {
          res.writeHead(status, {
            'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store',
            'Connection': 'close', 'Referrer-Policy': 'no-referrer',
          });
          res.end(text);
        };
        if (req.method !== 'GET' || (req.url !== '/' && !req.url.startsWith('/?'))) return reply(404, 'Not found.');
        const params = new URLSearchParams(req.url.slice(2));
        const states = params.getAll('state');
        if (states.length !== 1 || states[0] !== state) return reply(400, 'Invalid consent callback state.');
        if (params.has('error')) {
          reject(new Error('Google sign-in was denied or blocked. Check the browser and try again if you want to grant access.'));
          return reply(400, 'Google sign-in was denied or blocked. Return to the terminal.');
        }
        const codes = params.getAll('code');
        if (codes.length !== 1 || !codes[0]) return reply(400, 'Invalid authorization code.');
        reply(200, 'Authorization received. Close this tab and return to the terminal.');
        accept(codes[0]);
      });
      Promise.resolve().then(() => openBrowser(consent.href)).catch(() =>
        reject(new Error('Could not open the system browser. Run this command from your signed-in desktop session.')));
    });
    return { code, redirectUri, verifier };
  } finally {
    clearTimeout(timer);
    server.close();
  }
}

export async function jsonFrom(transport, url, options, error) {
  try {
    const response = await transport(url, { ...options, redirect: 'error', signal: AbortSignal.timeout(15_000) });
    if (!response.ok) throw new Error();
    return await response.json();
  } catch {
    throw new Error(error);
  }
}

export async function saveJson(path, data, replace) {
  const temporary = `${path}.${randomBytes(8).toString('hex')}.tmp`;
  try {
    await writeFile(temporary, JSON.stringify(data, null, 2) + '\n', { mode: 0o600, flag: 'wx' });
    if (replace) await rename(temporary, path);
    else await link(temporary, path);
  } finally {
    await rm(temporary, { force: true }).catch(() => {});
  }
}

export async function loadSharedClient(root, transport) {
  const path = resolve(root, SHARED_GMAIL_CLIENT_FILE);
  let document;
  try {
    document = JSON.parse(await readFile(path, 'utf8'));
  } catch (error) {
    if (error.code !== 'ENOENT') throw new Error(`Could not read ${SHARED_GMAIL_CLIENT_FILE}. Replace it with a valid HUD Desk release file.`);
    try {
      // GitHub redirects release asset downloads to its asset CDN.
      const response = await transport(SHARED_CLIENT_RELEASE, { signal: AbortSignal.timeout(15_000) });
      if (!response.ok) throw new Error();
      document = await response.json();
    } catch {
      throw new Error('Could not download the HUD Desk Google client from GitHub. Check the connection and try again.');
    }
    if (!isSharedOAuthClient(document)) throw new Error('The HUD Desk Google client release file is invalid.');
    try {
      await mkdir(dirname(path), { recursive: true, mode: 0o700 });
      await saveJson(path, document, false);
    } catch (saveError) {
      // Another setup may have published the file during this download.
      if (saveError.code === 'EEXIST') return loadSharedClient(root, transport);
      throw new Error(`Could not save ${SHARED_GMAIL_CLIENT_FILE}.`);
    }
  }
  if (!isSharedOAuthClient(document)) throw new Error(`Replace the invalid ${SHARED_GMAIL_CLIENT_FILE} with the HUD Desk release file.`);
  const { client_id, client_secret } = document.installed;
  return { client_id, client_secret };
}

async function readConfigText(path) {
  try { return await readFile(path, 'utf8'); }
  catch (error) {
    if (error.code === 'ENOENT') return undefined;
    throw new Error('Could not read bridge/config.local.json.');
  }
}

export async function connectGmail(args, {
  root = ROOT, transport = fetch, openBrowser = openSystemBrowser, timeoutMs = TIMEOUT_MS, log = console.log,
} = {}) {
  if (![2, 4].includes(args.length) || args[0] !== '--account' ||
      !/^[a-zA-Z0-9_-]+$/.test(args[1]) ||
      (args.length === 4 && (args[2] !== '--client' || !args[3]))) {
    throw new Error('Usage: npm run mail:connect -- --account <id> [--client <desktop-client.json>]');
  }
  const id = args[1];
  const configPath = resolve(root, 'bridge/config.local.json');
  const original = await readConfigText(configPath);
  let config;
  try {
    config = original === undefined ? {} : JSON.parse(original);
    if (!config || typeof config !== 'object' || Array.isArray(config)) throw new Error();
  } catch {
    throw new Error('Fix the JSON object in bridge/config.local.json before connecting Gmail.');
  }
  const mail = config.mail === undefined ? { accounts: [], windowDays: 30, refreshSeconds: 120 } : config.mail;
  const tokenFile = `.local/mail/${id}.json`;
  const proposed = { id, short: id[0].toUpperCase(), address: 'pending@example.com', tokenFile };
  const rawAccounts = mail?.accounts;
  if (!Array.isArray(rawAccounts)) throw new Error('Fix the mail block in bridge/config.local.json before connecting Gmail.');
  const existing = rawAccounts.find(entry => entry?.id === id);
  if (!existing && (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(id) ||
      rawAccounts.some(entry => typeof entry?.id === 'string' && entry.id.toLowerCase() === id.toLowerCase()))) {
    throw new Error('Choose a different account ID. That name is already in use or reserved.');
  }
  const settings = readMailConfig(existing ? mail : { ...mail, accounts: [...rawAccounts, proposed] }, root);
  if (!settings) throw new Error('Fix the mail block in bridge/config.local.json before connecting Gmail.');
  const account = settings.accounts.find(entry => entry.id === id);
  if (account.provider !== 'gmail-api') throw new Error('This account ID already belongs to an IMAP account. Choose another name.');
  if (settings.accounts.some(entry => entry !== account &&
      (entry.tokenFile ?? entry.secretFile).toLowerCase() === account.tokenFile.toLowerCase())) {
    throw new Error('The Gmail token path is already in use by another mail account.');
  }
  if (args[3] && (!existing || resolve(args[3]) !== account.oauthClientFile)) {
    throw new Error('Set oauthClientFile for this account in bridge/config.local.json to the same file as --client.');
  }
  // Shared-app reconnects use the current release client. Refreshes still use the original issuer.
  // An explicit account-level override takes precedence when reconnecting.
  const previous = existing && !existing.oauthClientFile && !args[3]
    ? await readFile(account.tokenFile, 'utf8').then(text => {
      const token = JSON.parse(text);
      return { source: token?.oauthClientSource, client: tokenOAuthClient(token) };
    }).catch(() => undefined)
    : undefined;
  const configuredClientFile = existing ? account.oauthClientFile : undefined;
  const useSharedClient = previous?.source === 'hud-desk' || (!previous?.client && configuredClientFile === undefined);
  const client = useSharedClient ? await loadSharedClient(root, transport) : previous?.client ?? await readOAuthClient(configuredClientFile);
  const { client_id, client_secret } = client;
  log('Opening Google sign-in. If Google says it has not verified the app, choose Advanced, then continue to ' +
    (useSharedClient ? 'HUD Desk.' : 'the app you configured.'));
  const { code, redirectUri, verifier } = await authorizationCode(client_id, openBrowser, timeoutMs);
  const token = await jsonFrom(transport, TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code, client_id, client_secret, redirect_uri: redirectUri,
      grant_type: 'authorization_code', code_verifier: verifier,
    }),
  }, 'Google token exchange failed.');
  const scopes = String(token?.scope ?? '').split(/\s+/).filter(Boolean);
  if (!scopes.includes(GMAIL_SCOPE)) throw new Error('Google did not grant gmail.modify.');
  if (typeof token.access_token !== 'string' || !token.access_token ||
      typeof token.refresh_token !== 'string' || !token.refresh_token) throw new Error('Google did not return both tokens.');

  const profile = await jsonFrom(transport, `${GMAIL_URL}/profile?fields=emailAddress`, {
    method: 'GET',
    headers: { Authorization: `Bearer ${token.access_token}` },
  }, 'Google mailbox verification failed.');
  const address = profile?.emailAddress;
  if (typeof address !== 'string' || !/^[^\s@]+@[^\s@]+$/.test(address)) {
    throw new Error('Google did not return a valid mailbox address.');
  }
  if (existing && address.toLowerCase() !== account.address.toLowerCase()) {
    throw new Error('Signed in with the wrong account. Run consent again with the configured mailbox.');
  }
  if (!existing) config.mail = { ...mail, accounts: [...rawAccounts, { ...proposed, address }] };
  const origin = parseOrigin(config.publicOrigin);
  const host = origin && new URL(origin).hostname;
  // Self-host setup supplies this private Tailscale Serve origin before sign-in.
  const addHost = config.privateHosts === undefined && host && host.endsWith('.ts.net');
  if (addHost) config.privateHosts = [host];

  const lock = resolve(root, '.local/mail-connect.lock');
  try {
    await mkdir(dirname(account.tokenFile), { recursive: true, mode: 0o700 });
    await mkdir(lock, { mode: 0o700 });
  } catch (error) {
    if (error.code === 'EEXIST') {
      throw new Error('Another Gmail connection is saving. If none is running, remove the empty .local/mail-connect.lock directory and retry.');
    }
    throw new Error('Could not prepare the local token store under .local/.');
  }
  try {
    if (await readConfigText(configPath) !== original) throw new Error('Bridge config changed during sign-in. Run the command again.');
    try {
      await saveJson(account.tokenFile, {
        account: address, scopes, refresh_token: token.refresh_token, oauthClient: client,
        oauthClientSource: useSharedClient ? 'hud-desk' : undefined, created: new Date().toISOString(),
      }, existing);
    } catch (error) {
      if (!existing && error.code === 'EEXIST') throw new Error('A token file already exists for this name. Choose a different account ID.');
      throw new Error('Could not save the Gmail token under .local/.');
    }
    if (!existing || addHost) {
      try {
        if (await readConfigText(configPath) !== original) {
          throw new Error('Bridge config changed during sign-in. Run the command again.');
        }
        await saveJson(configPath, config, original !== undefined);
      } catch (error) {
        if (!existing) await rm(account.tokenFile, { force: true }).catch(() => {});
        if (error.code) throw new Error('Could not update bridge/config.local.json.');
        throw error;
      }
    }
  } finally {
    await rmdir(lock).catch(() => {});
  }
  log(`Gmail connected for ${address}. Start or restart the bridge to apply the account settings.`);
  if (!config.privateHosts?.length) log('Set privateHosts to your private bridge hostname in bridge/config.local.json before using Email.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  // Keep the original Gmail command valid. The setup menu can also name Gmail explicitly.
  const gmail = args[0] === '--provider' && args[1] === 'gmail';
  const connect = args.includes('--provider') && !gmail ? connectImap(args, { root: ROOT })
    : connectGmail(gmail ? args.slice(2) : args);
  connect.catch(error => {
    const message = error.code === 'auth' ? 'Could not read the installed OAuth client.' : error.message;
    console.error(`[mail-auth] ${message}`);
    process.exitCode = 1;
  });
}
