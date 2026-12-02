#!/usr/bin/env node
// Calendar access for AI Chat (2026-12-02; docs/calendar.md): a one-time Google sign-in on the PC that lets the
// bridge read the calendars of a Gmail account it already has, and add events the user reviewed.
//
//   npm run calendar:connect -- --account <id>               sign in, save .local/calendar/<id>.json
//   npm run calendar:connect -- --account <id> --disconnect  delete that file (Gmail stays connected)
//
// <id> is a Gmail account in bridge/config.local.json (connected with npm run mail:connect). The sign-in uses
// the Google client that issued that account's mail token, so both grants belong to one Google project.
// The calendar token is a separate file: the mail token is read (to learn its client), never written.
// Run it yourself on the PC; it opens the system browser for Google's consent screen.
import { mkdir, readFile, rm } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { readOAuthClient, tokenOAuthClient, TOKEN_URL } from '../bridge/gmail.mjs';
import { readMailConfig } from '../bridge/mail.mjs';
import { CALENDAR_SCOPES, CALENDAR_URL, calendarTokenFile, scopeState } from '../bridge/calendar.mjs';
import { authorizationCode, loadSharedClient, openSystemBrowser, saveJson } from './mail-auth.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const TIMEOUT_MS = 10 * 60 * 1000;
const USAGE = 'Usage: npm run calendar:connect -- --account <id> [--disconnect]';

// The client that issued the account's mail token: the current HUD Desk release client for a token from the
// shared app, else the client saved in the token, else the account's (or the mail block's) client file, else
// the shared app.
async function clientFor(account, root, transport) {
  let token;
  try { token = JSON.parse(await readFile(account.tokenFile, 'utf8')); } catch { token = undefined; }
  if (token?.oauthClientSource === 'hud-desk') return { client: await loadSharedClient(root, transport), source: 'hud-desk' };
  let saved;
  try { saved = tokenOAuthClient(token); } catch { saved = undefined; }
  if (saved) return { client: saved, source: undefined };
  if (account.oauthClientFile) {
    try { return { client: await readOAuthClient(account.oauthClientFile), source: undefined }; }
    catch { throw new Error('Could not read the Google client file this Gmail account uses (oauthClientFile in bridge/config.local.json).'); }
  }
  return { client: await loadSharedClient(root, transport), source: 'hud-desk' };
}

async function googleJson(transport, url, options) {
  let response;
  try { response = await transport(url, { ...options, redirect: 'error', signal: AbortSignal.timeout(15_000) }); }
  catch { return { ok: false, status: 0, body: null }; }
  return { ok: response.ok, status: response.status, body: await response.json().catch(() => null) };
}

export async function connectCalendar(args, {
  root = ROOT, transport = fetch, openBrowser = openSystemBrowser, timeoutMs = TIMEOUT_MS, log = console.log,
} = {}) {
  const disconnect = args.length === 3 && args[2] === '--disconnect';
  if (!(args.length === 2 || disconnect) || args[0] !== '--account' || !/^[a-zA-Z0-9_-]{1,64}$/.test(args[1] ?? '')) throw new Error(USAGE);
  const id = args[1];
  let config;
  try {
    config = JSON.parse(await readFile(resolve(root, 'bridge/config.local.json'), 'utf8'));
  } catch {
    throw new Error('Could not read bridge/config.local.json. Connect Gmail first: npm run mail:connect -- --account ' + id);
  }
  const settings = readMailConfig(config?.mail, root);
  const account = settings?.accounts.find(entry => entry.id === id);
  if (!account) throw new Error(`No mail account named ${id} in bridge/config.local.json. Connect Gmail first: npm run mail:connect -- --account ${id}`);
  if (account.provider !== 'gmail-api') {
    throw new Error(`${id} is an IMAP account. Calendar access needs a Gmail account connected with Google sign-in (npm run mail:connect -- --account <id>).`);
  }
  const file = calendarTokenFile(root, id);
  if (disconnect) {
    await rm(file, { force: true });
    log(`Calendar access removed from HUD Desk for ${id} (Gmail stays connected). To withdraw Google's grant too, remove the app at https://myaccount.google.com/permissions (that also stops Gmail in HUD Desk).`);
    return;
  }

  const { client, source } = await clientFor(account, root, transport);
  log('Opening Google sign-in for calendar access. Sign in as ' + account.address + ' and tick both calendar boxes; ' +
    '"create, change and delete events on calendars you own" lets HUD Desk add the events you review. ' +
    'If Google says it has not verified the app, choose Advanced, then continue.');
  const scope = [CALENDAR_SCOPES.list, CALENDAR_SCOPES.read, CALENDAR_SCOPES.add].join(' ');
  const { code, redirectUri, verifier } = await authorizationCode(client.client_id, openBrowser, timeoutMs, scope);
  const exchange = await googleJson(transport, TOKEN_URL, {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ code, client_id: client.client_id, client_secret: client.client_secret,
      redirect_uri: redirectUri, grant_type: 'authorization_code', code_verifier: verifier }),
  });
  const token = exchange.body;
  if (!exchange.ok || typeof token?.access_token !== 'string' || !token.access_token) throw new Error('Google token exchange failed.');
  // Granular consent: the user may untick a scope. Reading needs the list and the events; adding is optional.
  const scopes = String(token.scope ?? '').split(/\s+/).filter(Boolean);
  const state = scopeState(scopes);
  if (!state.connected) {
    throw new Error('Google did not grant calendar reading (the calendar list and the events). Run the command again and tick both calendar boxes.');
  }
  if (typeof token.refresh_token !== 'string' || !token.refresh_token) throw new Error('Google did not return a refresh token. Run the command again.');

  // The primary calendar's ID is the account's address: it proves the sign-in was the configured mailbox.
  const primary = await googleJson(transport, `${CALENDAR_URL}/users/me/calendarList/primary?fields=id`, {
    method: 'GET', headers: { Authorization: `Bearer ${token.access_token}` },
  });
  if (!primary.ok) {
    const reasons = [...(primary.body?.error?.errors ?? []).map(entry => entry?.reason), ...(primary.body?.error?.details ?? []).map(entry => entry?.reason)];
    if (primary.status === 403 && reasons.some(reason => reason === 'accessNotConfigured' || reason === 'SERVICE_DISABLED')) {
      throw new Error('The Google Calendar API is off in the Google Cloud project of this sign-in client. ' +
        'Enable "Google Calendar API" there (APIs & Services > Library), then run this command again. Nothing was saved.');
    }
    throw new Error('Google calendar check failed. Nothing was saved; run the command again.');
  }
  if (typeof primary.body?.id !== 'string' || primary.body.id.toLowerCase() !== account.address.toLowerCase()) {
    throw new Error(`Signed in with a different Google account than ${account.address}. Run the command again and choose that account.`);
  }
  await mkdir(dirname(file), { recursive: true, mode: 0o700 });
  try {
    await saveJson(file, { account: account.address, scopes, refresh_token: token.refresh_token, oauthClient: client,
      oauthClientSource: source, created: new Date().toISOString() }, true);
  } catch {
    throw new Error(`Could not save ${file}.`);
  }
  log(`Calendar connected for ${account.address}: ${state.canAdd ? 'read, and add the events you review' : 'read only (adding events was not granted)'}. ` +
    'A running bridge with calendar support reads it within a minute. On the phone, choose the calendars in Settings > Calendars.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  connectCalendar(process.argv.slice(2)).catch(error => {
    console.error(`[calendar-auth] ${error.message}`);
    process.exitCode = 1;
  });
}
