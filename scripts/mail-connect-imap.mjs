import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { lstat, link, mkdir, readFile, realpath, rename, rm, rmdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { promisify, stripVTControlCharacters } from 'node:util';
import { parseOrigin } from '../app/src/bridge-origin.mjs';
import { mailConnectionOptions, newImap, newSmtp } from '../bridge/mail-imap.mjs';
import { readMailConfig } from '../bridge/mail.mjs';

const endpoint = (host, port = 993, tls = 'implicit') => ({ host, port, tls });
const presets = {
  yahoo: { imap: endpoint('imap.mail.yahoo.com'), smtp: endpoint('smtp.mail.yahoo.com', 465),
    help: 'https://ca.help.yahoo.com/kb/new-yahoo-mail/learn-generate-third-party-passwords-sln15241.html' },
  aol: { imap: endpoint('imap.aol.com'), smtp: endpoint('smtp.aol.com', 465),
    help: 'https://help.aol.com/articles/create-and-manage-app-password' },
  icloud: { imap: endpoint('imap.mail.me.com'), smtp: endpoint('smtp.mail.me.com', 587, 'starttls'),
    help: 'https://support.apple.com/en-us/102654' },
  fastmail: { imap: endpoint('imap.fastmail.com'), smtp: endpoint('smtp.fastmail.com', 465),
    help: 'https://www.fastmail.help/hc/en-us/articles/360058752854-App-passwords' },
};
const usage = 'Usage: npm run mail:connect -- --provider yahoo|aol|icloud|fastmail|imap --account <name> [--address you@example.com]';
const safeId = /^[a-z0-9_-]{1,100}$/i;
const configError = 'Fix the mail settings in bridge/config.local.json before connecting this mailbox.';
const own = (object, key) => Object.hasOwn(object, key);
class ConnectError extends Error {}

// Keep readline's editing and Ctrl+C handling, with all terminal output muted during
// the password question. Refuse redirected input so the terminal always has raw mode.
export function mailPrompt(input = process.stdin, output = process.stdout) {
  if (!input.isTTY || !output.isTTY || typeof input.setRawMode !== 'function') {
    throw new ConnectError('Open an interactive terminal to enter the app password securely.');
  }
  let hidden = false;
  const display = new Writable({
    write(chunk, encoding, done) { if (!hidden) output.write(chunk, encoding); done(); },
  });
  Object.defineProperty(display, 'columns', { get: () => output.columns });
  const rl = createInterface({ input, output: display, terminal: true, historySize: 0 });
  return {
    async ask(question, secret = false) {
      const controller = new AbortController();
      const cancel = () => controller.abort();
      rl.once('close', cancel);
      rl.once('SIGINT', cancel);
      hidden = secret;
      if (secret) output.write(question);
      try {
        return await rl.question(secret ? '' : question, { signal: controller.signal });
      } catch {
        throw new ConnectError('Mailbox setup cancelled.');
      } finally {
        rl.off('close', cancel);
        rl.off('SIGINT', cancel);
        // Close while muted so a multiline paste cannot echo trailing input.
        if (secret || controller.signal.aborted) rl.close();
        hidden = false;
        if (secret) output.write('\n');
      }
    },
    close() { rl.close(); },
  };
}

function parseArgs(args) {
  const values = new Map();
  for (let i = 0; i < args.length; i += 2) {
    const [key, value] = args.slice(i, i + 2);
    if (!['--provider', '--account', '--address'].includes(key) || values.has(key) || !value || value.startsWith('--')) {
      throw new ConnectError(usage);
    }
    values.set(key, value);
  }
  const provider = values.get('--provider'), id = values.get('--account');
  if ((provider !== 'imap' && !own(presets, provider)) || !safeId.test(id ?? '')) throw new ConnectError(usage);
  return { provider, id, address: values.get('--address') };
}

async function readConfig(path) {
  try { return await readFile(path, 'utf8'); }
  catch (error) {
    if (error.code === 'ENOENT') return undefined;
    throw new ConnectError('Could not read bridge/config.local.json.');
  }
}

async function genericEndpoint(ask, label) {
  const host = (await ask(label + ' hostname: ')).trim();
  const portText = (await ask(label + ' port: ')).trim();
  const tls = (await ask(label + ' TLS (implicit or starttls): ')).trim().toLowerCase();
  const username = (await ask(label + ' username [full email address]: ')).trim();
  return { host, port: /^\d+$/.test(portText) ? Number(portText) : NaN, tls, ...(username && { username }) };
}

const oneLine = value => stripVTControlCharacters(value)
  .replace(/[\r\n\t\u2028\u2029]/g, ' ')
  .replace(/[\p{Cc}\p{Cf}]/gu, '');

function safeServerReply(error, protocol, account, { entered, password }) {
  const imapText = typeof error?.responseText === 'string' ? error.responseText.trim() : '';
  const response = protocol === 'IMAP'
    ? imapText || error?.serverResponseCode
    : error?.response;
  // Read only server response fields, never the transport's error message,
  // which can include a copy of the command or connection options.
  if (typeof response !== 'string') return '';
  const username = (protocol === 'IMAP' ? account.imap : account.smtp).username ?? account.address;
  const privateValues = [entered, password, account.address, username];
  const encoded = [...privateValues, ['', username, password].join('\0')].flatMap(value => {
    const bytes = Buffer.from(value);
    const base64 = bytes.toString('base64');
    return [base64, base64.replace(/=+$/, ''), bytes.toString('base64url')];
  });
  // Cover exact credentials and their LOGIN and PLAIN encodings even when short.
  const patterns = [...new Set([...privateValues, ...encoded].map(oneLine).filter(Boolean))]
    .sort((a, b) => b.length - a.length)
    .map(value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const text = oneLine(response);
  const base64Tokens = [...text.matchAll(/[A-Za-z0-9+/_-]+={0,2}/g)].filter(match => match[0].length >= 12);
  const matches = [...text.matchAll(new RegExp(patterns.join('|'), 'gi')),
    ...base64Tokens].sort((a, b) => a.index - b.index);
  // Merge overlaps before replacing. A literal can be part of a larger token,
  // and the spaced password can itself contain a long base64-looking word.
  let redacted = '', cursor = 0;
  for (const match of matches) {
    if (match.index >= cursor) redacted += text.slice(cursor, match.index) + '[redacted]';
    cursor = Math.max(cursor, match.index + match[0].length);
  }
  redacted += text.slice(cursor);
  return [...redacted.replace(/\s+/g, ' ').trim()].slice(0, 200).join('');
}

function probeError(error, protocol, account, credentials) {
  const code = String(error?.code ?? '');
  const response = String(error?.responseText ?? error?.response ?? error?.message ?? '');
  const reply = safeServerReply(error, protocol, account, credentials);
  const withReply = message => new ConnectError(message + (reply ? '\nServer reply: ' + reply : ''));
  if (error?.disabled || (protocol === 'IMAP' &&
      /(?:imap|login|mailbox access).{0,35}(?:disabled|not enabled|not allowed)|(?:enable|disabled).{0,20}imap/i.test(response))) {
    return withReply('IMAP access is disabled or unavailable. Enable IMAP in your mail account settings and retry.');
  }
  if (/TIMEOUT|ETIMEDOUT/i.test(code) || /\btimed? ?out\b/i.test(response)) {
    return withReply(protocol + ' connection timed out. Check your network and the server settings, then retry.');
  }
  if (error?.authenticationFailed || code === 'EAUTH' || error?.serverResponseCode === 'AUTHENTICATIONFAILED') {
    return withReply(protocol + ' sign-in failed. Check your email address and app password.');
  }
  return withReply('Could not reach or complete the ' + protocol + ' check. Check the network, server name, port and TLS setting.');
}

async function checkImap(account, credentials, createClient) {
  let client, connected;
  try {
    client = await createClient(mailConnectionOptions(account, 'imap', credentials.password));
    client.on('error', () => {}); // Server diagnostics may contain credentials.
    await client.connect();
    connected = true;
    const folders = await client.list();
    if (!client.capabilities?.size || !folders.some(folder => /^inbox$/i.test(folder.path) &&
        !folder.flags?.has('\\Noselect') && !folder.flags?.has('\\NonExistent'))) {
      throw new ConnectError('IMAP signed in but did not report capabilities and a selectable Inbox. Check IMAP access for this mailbox.');
    }
  } catch (error) {
    if (error instanceof ConnectError) throw error;
    throw probeError(error, 'IMAP', account, credentials);
  } finally {
    if (connected) { try { await client.logout(); } catch { /* Close below. */ } }
    try { client?.close(); } catch { /* The socket may already be closed. */ }
  }
}

async function checkSmtp(account, credentials, createTransport) {
  let transport;
  try {
    transport = await createTransport(mailConnectionOptions(account, 'smtp', credentials.password));
    if (!await transport.verify()) throw new Error();
  } catch (error) {
    throw probeError(error, 'SMTP', account, credentials);
  } finally {
    try { transport?.close(); } catch { /* The socket may already be closed. */ }
  }
}

async function protectWindowsFile(path) {
  if (process.platform !== 'win32') return;
  // fs mode bits do not set a Windows DACL. Remove inheritance before writing
  // the password, and grant access to the current user by SID.
  const script = [
    "$ErrorActionPreference = 'Stop'",
    '$sid = [System.Security.Principal.WindowsIdentity]::GetCurrent().User',
    '$acl = [System.Security.AccessControl.FileSecurity]::new()',
    '$acl.SetAccessRuleProtection($true, $false)',
    "$acl.AddAccessRule([System.Security.AccessControl.FileSystemAccessRule]::new($sid, 'FullControl', 'Allow'))",
    '[System.IO.File]::SetAccessControl($env:HUD_DESK_MAIL_PENDING_FILE, $acl)',
  ].join("\n");
  await promisify(execFile)('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand',
    Buffer.from(script, 'utf16le').toString('base64')], {
    env: { ...process.env, HUD_DESK_MAIL_PENDING_FILE: path }, windowsHide: true, timeout: 15_000,
  });
}

async function saveAccount(root, configPath, original, config, passwordPath, password, replaces) {
  const local = resolve(root, '.local');
  const mailDir = dirname(passwordPath);
  const lock = resolve(local, 'mail-connect.lock'); // Shared with Gmail setup.
  const suffix = '.' + randomUUID() + '.tmp';
  const pendingPass = passwordPath + suffix, pendingConfig = configPath + suffix;
  const backup = passwordPath + suffix + '.previous';
  let locked, saved, backedUp, keepBackup;
  try {
    await mkdir(mailDir, { recursive: true, mode: 0o700 });
    if (await realpath(mailDir) !== resolve(await realpath(root), '.local/mail')) {
      throw new ConnectError('Use a regular .local/mail directory inside this HUD Desk checkout.');
    }
    try {
      await mkdir(lock, { mode: 0o700 });
      locked = true;
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
      throw new ConnectError('Another mail connection is saving. If none is running, remove the empty .local/mail-connect.lock directory and retry.');
    }
    const assertConfigUnchanged = async () => {
      if (await readConfig(configPath) !== original) {
        throw new ConnectError('Bridge config changed during sign-in. Run the command again.');
      }
    };
    await assertConfigUnchanged();
    const existing = await lstat(passwordPath).catch(error => {
      if (error.code !== 'ENOENT') throw error;
    });
    if (existing && (!replaces || !existing.isFile() || existing.nlink !== 1)) {
      throw new ConnectError('A password file already uses this path. Choose a different account name or move the existing file.');
    }
    await writeFile(pendingPass, '', { flag: 'wx', mode: 0o600 });
    try { await protectWindowsFile(pendingPass); }
    catch {
      throw new ConnectError('Could not set owner-only permissions on the Windows password file.');
    }
    await writeFile(pendingPass, password);
    await writeFile(pendingConfig, JSON.stringify(config, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
    if (existing) {
      await link(passwordPath, backup);
      backedUp = true;
    }
    await assertConfigUnchanged();
    if (existing) await rename(pendingPass, passwordPath);
    else await link(pendingPass, passwordPath);
    saved = true;
    await assertConfigUnchanged();
    if (original !== undefined) await rename(pendingConfig, configPath);
    else await link(pendingConfig, configPath);
  } catch (error) {
    if (saved) {
      try {
        if (backedUp) await rename(backup, passwordPath);
        else await rm(passwordPath, { force: true });
      } catch {
        keepBackup = backedUp;
        throw new ConnectError('Could not restore the password after a config write failure. Check .local/mail before retrying.');
      }
    }
    if (error instanceof ConnectError) throw error;
    throw new ConnectError('Could not save the password and account settings. Check write access to .local/mail and bridge/config.local.json.');
  } finally {
    if (locked) {
      for (const path of [pendingPass, pendingConfig, ...(!keepBackup && backedUp ? [backup] : [])]) {
        await rm(path, { force: true }).catch(() => {});
      }
      await rmdir(lock).catch(() => {});
    }
  }
}

export async function connectImap(args, {
  root, prompt = mailPrompt, createClient = newImap, createTransport = newSmtp, log = console.log,
} = {}) {
  const { provider, id, address: suppliedAddress } = parseArgs(args);
  const configPath = resolve(root, 'bridge/config.local.json');
  const original = await readConfig(configPath);
  let config;
  try { config = original === undefined ? {} : JSON.parse(original); }
  catch { throw new ConnectError('Fix the JSON in bridge/config.local.json before connecting a mailbox.'); }
  if (!config || typeof config !== 'object' || Array.isArray(config)) throw new ConnectError(configError);
  const mail = config.mail === undefined ? { accounts: [], windowDays: 30, refreshSeconds: 120 } : config.mail;
  if (!Array.isArray(mail?.accounts) || (mail.accounts.length > 0 && !readMailConfig(mail, root))) {
    throw new ConnectError(configError);
  }
  const existing = mail.accounts.find(account => account.id === id);
  if (mail.accounts.some(account => account !== existing && account.id.toLowerCase() === id.toLowerCase())) {
    throw new ConnectError('That mailbox name is already in use. Choose a different account name.');
  }
  if (existing && existing.provider !== 'imap') {
    throw new ConnectError('That mailbox name belongs to a Gmail account. Choose a different account name.');
  }
  const passwordFile = '.local/mail/' + id + '-password.txt';
  const passwordPath = resolve(root, passwordFile);
  const oldFile = existing ? resolve(root, existing.passwordFile ?? existing.secretFile) : undefined;
  const replaces = oldFile?.toLowerCase() === passwordPath.toLowerCase();
  const preset = own(presets, provider) ? presets[provider] : undefined;
  const terminal = prompt();
  let account, entered, password;
  try {
    const ask = terminal.ask.bind(terminal);
    log('Your normal account password does not work here; create an app password' +
      (preset?.help ? ': ' + preset.help : ' in your mail provider’s security settings.'));
    const address = (suppliedAddress ?? await ask('Email address' + (existing ? ' [keep current]' : '') + ': ')).trim()
      || (suppliedAddress === undefined ? existing?.address : undefined);
    const imap = preset ? { ...preset.imap } : await genericEndpoint(ask, 'IMAP');
    const smtp = preset ? { ...preset.smtp } : await genericEndpoint(ask, 'SMTP');
    if (provider === 'icloud') {
      const fallback = existing?.imap.host === imap.host && existing.imap.username
        ? existing.imap.username : address?.split('@')[0];
      imap.username = (await ask('iCloud IMAP username [' + (fallback ?? 'local part') + ']: ')).trim() || fallback;
    }
    account = { ...existing, id, short: existing?.short ?? id[0].toUpperCase(), address, provider: 'imap', passwordFile, imap, smtp };
    delete account.secretFile;
    config.mail = { ...mail, accounts: existing
      ? mail.accounts.map(entry => entry === existing ? account : entry) : [...mail.accounts, account] };
    const validated = readMailConfig(config.mail, root);
    if (!validated) throw new ConnectError('Invalid mailbox settings. Check the email address, hostnames, ports and TLS modes.');
    if (validated.accounts.some(entry => entry.id !== id &&
        (entry.tokenFile ?? entry.secretFile).toLowerCase() === passwordPath.toLowerCase())) {
      throw new ConnectError('The password file path is already used by another mail account.');
    }
    entered = await ask('App password (hidden): ', true);
    password = entered.replace(/[\p{Zs}]/gu, '');
    const length = [...password].length;
    log('App password characters received after removing spaces: ' + length + '.');
    if ((provider === 'yahoo' || provider === 'aol') && length !== 16) log('Yahoo app passwords are 16 letters.');
    if (!password || password.length > 4096 || /[\x00-\x1f\x7f-\x9f]/.test(password)) {
      throw new ConnectError('Enter a valid app password.');
    }
  } finally {
    terminal.close();
  }

  log('Checking IMAP sign-in and folder access…');
  await checkImap(account, { entered, password }, createClient);
  log('Checking SMTP sign-in…');
  await checkSmtp(account, { entered, password }, createTransport);

  const origin = parseOrigin(config.publicOrigin);
  const host = origin && new URL(origin).hostname;
  if (config.privateHosts === undefined && host?.endsWith('.ts.net')) config.privateHosts = [host];
  await saveAccount(root, configPath, original, config, passwordPath, password, replaces);
  log('Mailbox connected. Start or restart the HUD Desk bridge to apply the account settings.');
  if (!config.privateHosts?.length) log('Set privateHosts to your private bridge hostname in bridge/config.local.json before using Email.');
}
