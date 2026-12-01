import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { EventEmitter } from 'node:events';
import { access, mkdir, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PassThrough } from 'node:stream';
import { createServer } from 'node:tls';
import { readMailConfig } from '../bridge/mail.mjs';
import { newImap, newSmtp } from '../bridge/mail-imap.mjs';
import { connectImap, mailPrompt } from '../scripts/mail-connect-imap.mjs';

const address = 'mailbox@example.com';
const secret = 'syntheticmailfixture';
const grouped = 'synthetic mail fixture';
const passwordFile = '.local/mail/fixture-password.txt';
const yahooArgs = ['--provider', 'yahoo', '--account', 'fixture', '--address', address];

async function harness(t, answers = [grouped]) {
  const root = await mkdtemp(join(tmpdir(), 'hud-mail-connect-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(join(root, 'bridge'));
  const configPath = join(root, 'bridge/config.local.json');
  const path = join(root, passwordFile);
  const log = [], prompts = [], calls = [];
  const options = {
    root, log: text => log.push(text),
    prompt: () => ({ ask: async (...args) => { prompts.push(args); return answers.shift(); }, close() {} }),
    createClient: opts => Object.assign(new EventEmitter(), {
      capabilities: new Map([['IMAP4rev1', true]]),
      async connect() { calls.push(['IMAP', opts]); },
      async list() { calls.push(['LIST']); return [{ path: 'Inbox' }, { path: 'Bulk' }, { path: 'Sent' }, { path: 'Draft' }]; },
      async logout() { calls.push(['LOGOUT']); },
      close() { calls.push(['IMAP close']); },
    }),
    createTransport: opts => ({
      async verify() { calls.push(['SMTP AUTH', opts]); return true; },
      sendMail() { assert.fail('setup must never submit a message'); },
      close() { calls.push(['SMTP close']); },
    }),
  };
  return { root, options, calls, prompts, log, configPath, path,
    config: async () => JSON.parse(await readFile(configPath, 'utf8')) };
}

test('all presets check IMAP capabilities and folders plus SMTP AUTH before saving', async t => {
  for (const [provider, imapHost, smtpHost, smtpPort] of [
    ['yahoo', 'imap.mail.yahoo.com', 'smtp.mail.yahoo.com', 465],
    ['aol', 'imap.aol.com', 'smtp.aol.com', 465],
    ['icloud', 'imap.mail.me.com', 'smtp.mail.me.com', 587],
    ['fastmail', 'imap.fastmail.com', 'smtp.fastmail.com', 465],
  ]) {
    await t.test(provider, async t => {
      const h = await harness(t, provider === 'icloud' ? [address, '', grouped] : [address, grouped]);
      await connectImap(['--account', 'fixture', '--provider', provider], h.options);
      assert.match(h.prompts[0][0], /Email address/);
      assert.deepEqual(h.prompts.at(-1), ['App password (hidden): ', true]);
      assert.deepEqual(h.calls.map(([name]) => name), ['IMAP', 'LIST', 'LOGOUT', 'IMAP close', 'SMTP AUTH', 'SMTP close']);
      const imap = h.calls[0][1], smtp = h.calls[4][1];
      assert.deepEqual([imap.host, imap.port, imap.secure, imap.auth.user], [imapHost, 993, true,
        provider === 'icloud' ? 'mailbox' : address]);
      assert.deepEqual([smtp.host, smtp.port, smtp.secure, smtp.requireTLS, smtp.auth.user],
        [smtpHost, smtpPort, smtpPort === 465, smtpPort !== 465, address]);
      for (const connection of [imap, smtp]) {
        assert.equal(connection.logger, false);
        assert.equal(connection.auth.pass, secret);
        assert.equal(connection.tls.rejectUnauthorized, true);
      }
      const { mail } = await h.config();
      assert.equal(mail.accounts[0].passwordFile, passwordFile);
      assert.ok(readMailConfig(mail, h.root));
      assert.equal(await readFile(h.path, 'utf8'), secret);
      assert.doesNotMatch(h.log.join('\n') + JSON.stringify(mail), /synthetic.?mail.?fixture/);
    });
  }
});

test('password input is hidden during raw terminal editing and raw mode is restored', async () => {
  const input = new PassThrough(), output = new PassThrough();
  const raw = [];
  input.isTTY = output.isTTY = true;
  input.setRawMode = value => { raw.push(value); input.isRaw = value; };
  let transcript = '';
  output.on('data', chunk => { transcript += chunk; });
  const terminal = mailPrompt(input, output);
  const publicAnswer = terminal.ask('Email address: ');
  input.write(address + '\r');
  assert.equal(await publicAnswer, address);
  const privateAnswer = terminal.ask('App password (hidden): ', true);
  input.write('synthetic mail x');
  input.write('\x7f');
  input.write('fixture\rtrailing-paste');
  assert.equal(await privateAnswer, grouped);
  terminal.close();
  assert.match(transcript, /Email address:.*mailbox@example\.com/s);
  assert.match(transcript, /App password \(hidden\):/);
  assert.doesNotMatch(transcript, /synthetic|fixture|mail x|trailing-paste/);
  assert.deepEqual(raw, [true, false]);
  assert.throws(() => mailPrompt(new PassThrough(), output), /interactive terminal/);
});

test('hidden input can be cancelled without echoing text', async () => {
  const input = new PassThrough(), output = new PassThrough();
  input.isTTY = output.isTTY = true;
  input.setRawMode = value => { input.isRaw = value; };
  let transcript = '';
  output.on('data', chunk => { transcript += chunk; });
  const terminal = mailPrompt(input, output);
  const answer = terminal.ask('App password (hidden): ', true);
  input.write(grouped + '\x03');
  await assert.rejects(answer, /cancelled/);
  assert.equal(input.isRaw, false);
  assert.ok(!transcript.includes('synthetic'));
});

test('errors identify the failed check and leave the config and password untouched', async t => {
  for (const [label, error, expected] of [
    ['IMAP', { authenticationFailed: true }, /IMAP sign-in failed.*app password/],
    ['IMAP', { responseText: 'IMAP disabled' }, /IMAP access is disabled/],
    ['IMAP', { code: 'ETIMEOUT' }, /IMAP connection timed out/],
    ['IMAP', { code: 'ECONNREFUSED' }, /Could not reach or complete the IMAP check/],
    ['SMTP', { code: 'EAUTH' }, /SMTP sign-in failed.*app password/],
  ]) {
    const h = await harness(t);
    const original = '{ "marker": "keep" }\n';
    await writeFile(h.configPath, original);
    const fail = async () => { throw Object.assign(new Error(secret), error); };
    if (label === 'IMAP') {
      const client = h.options.createClient();
      client.connect = fail;
      h.options.createClient = () => client;
    } else h.options.createTransport = () => ({ verify: fail });
    await assert.rejects(connectImap(yahooArgs, h.options), failure =>
      expected.test(failure.message) && !failure.message.includes(secret));
    assert.equal(await readFile(h.configPath, 'utf8'), original);
    await assert.rejects(access(h.path), { code: 'ENOENT' });
    assert.ok(!h.log.join('\n').includes(secret));
    assert.match(h.log[0], /^Your normal account password does not work here; create an app password: https:\/\/.*sln15241\.html$/);
  }
});

test('IMAP and SMTP replies redact passwords, addresses and encoded AUTH payloads before display', async t => {
  const password = 'syntheticlongword!?abc';
  const spaced = 'syntheticlongword !? abc';
  const encode = value => Buffer.from(value).toString('base64');
  const plain = encode('\0' + address + '\0' + password);
  const login = encode(password);
  const arbitrary = 'QkFTRTY0LVVOS05PV04=';
  const reply = '535 Bad login: \x1b[31m' + address.toUpperCase() + '\x1b[0m ' +
    password + ' ' + spaced + ' ' + plain + ' ' + login + ' ' + arbitrary + '\r\nTry again.\u0085\u202E';
  for (const protocol of ['IMAP', 'SMTP']) {
    const h = await harness(t, [spaced]);
    if (protocol === 'IMAP') {
      const client = h.options.createClient();
      client.connect = async () => {
        throw Object.assign(new Error('private details ' + password), {
          authenticationFailed: true, responseText: reply, serverResponseCode: 'AUTHENTICATIONFAILED',
        });
      };
      h.options.createClient = () => client;
    } else {
      h.options.createTransport = () => ({ verify: async () => {
        throw Object.assign(new Error('private details ' + password), { code: 'EAUTH', response: reply });
      } });
    }
    await assert.rejects(connectImap(yahooArgs, h.options), error => {
      assert.equal(error.message.split('\n')[1],
        'Server reply: 535 Bad login: [redacted] [redacted] [redacted] [redacted] [redacted] [redacted] Try again.');
      const output = [...h.log, error.message].join('\n');
      for (const privateValue of [password, spaced, address, plain, login, arbitrary, 'private details']) {
        assert.ok(!output.toLowerCase().includes(privateValue.toLowerCase()));
      }
      assert.doesNotMatch(output, /[\x00-\x09\x0b-\x1f\x7f-\x9f\u202e]/i);
      assert.ok(h.log.includes('App password characters received after removing spaces: ' + password.length + '.'));
      assert.ok(h.log.includes('Yahoo app passwords are 16 letters.'));
      return true;
    });
  }
});

test('IMAP uses a server code if reply text is missing, and SMTP caps reply text after redaction', async t => {
  const imap = await harness(t);
  const client = imap.options.createClient();
  client.connect = async () => { throw Object.assign(new Error('internal details'), { serverResponseCode: 'UNAVAILABLE' }); };
  imap.options.createClient = () => client;
  await assert.rejects(connectImap(yahooArgs, imap.options), /Server reply: UNAVAILABLE$/);

  const icloud = await harness(t, ['b', 'a?']);
  const shortPlain = Buffer.from('\0b\0a?').toString('base64');
  const icloudClient = icloud.options.createClient();
  icloudClient.connect = async () => {
    throw Object.assign(new Error('internal details'), { authenticationFailed: true, responseText: 'No: ' + shortPlain });
  };
  icloud.options.createClient = () => icloudClient;
  await assert.rejects(connectImap(['--provider', 'icloud', '--account', 'fixture', '--address', address], icloud.options),
    /Server reply: No: \[redacted\]$/);

  const smtp = await harness(t, ['a?']);
  const shortLogin = Buffer.from('a?').toString('base64');
  const twelveCharToken = Buffer.from('testdata').toString('base64');
  smtp.options.createTransport = () => ({ verify: async () => {
    throw Object.assign(new Error('internal details'), {
      code: 'EAUTH', response: '535 ' + shortLogin + ' ' + twelveCharToken + ' ' + 'x '.repeat(110),
    });
  } });
  await assert.rejects(connectImap(yahooArgs, smtp.options), error => {
    const reply = error.message.split('\n')[1].replace(/^Server reply: /, '');
    assert.match(reply, /^535 \[redacted\] \[redacted\] x /);
    assert.equal(reply.length, 200);
    assert.ok(!error.message.includes(shortLogin));
    return true;
  });
});

test('an empty Yahoo or AOL paste reports zero characters and never reaches a server', async t => {
  for (const provider of ['yahoo', 'aol']) {
    const h = await harness(t, [provider === 'yahoo' ? '' : '   ']);
    await assert.rejects(connectImap(['--provider', provider, '--account', 'fixture', '--address', address], h.options),
      /Enter a valid app password/);
    assert.deepEqual(h.calls, []);
    assert.match(h.log[0], /^Your normal account password does not work here; create an app password: https:\/\//);
    assert.deepEqual(h.log.slice(1), ['App password characters received after removing spaces: 0.', 'Yahoo app passwords are 16 letters.']);
  }
});

test('Yahoo reports a correctly grouped 16-letter count without the mismatch hint', async t => {
  const h = await harness(t, ['abcd efgh ijkl mnop']);
  const client = h.options.createClient();
  client.connect = async () => { throw Object.assign(new Error('denied'), { authenticationFailed: true }); };
  h.options.createClient = () => client;
  await assert.rejects(connectImap(yahooArgs, h.options), /IMAP sign-in failed/);
  assert.ok(h.log.includes('App password characters received after removing spaces: 16.'));
  assert.ok(!h.log.includes('Yahoo app passwords are 16 letters.'));
  assert.doesNotMatch(h.log.join('\n'), /abcd|efgh|ijkl|mnop/);
});

test('connect merges accounts, updates only the named IMAP entry, and protects its password file', async t => {
  const h = await harness(t);
  const gmail = { id: 'work', short: 'W', address: 'work@example.com', tokenFile: '.local/mail/work.json' };
  const imap = { id: 'fixture', short: 'Y', address, provider: 'imap', secretFile: '.local/legacy.txt',
    imap: { host: 'imap.example.com', port: 993, tls: 'implicit' },
    smtp: { host: 'smtp.example.com', port: 465, tls: 'implicit' }, saveSent: false };
  const original = { publicOrigin: 'https://bridge.example.ts.net:8443', other: { enabled: false },
    mail: { accounts: [gmail, imap], windowDays: 21, refreshSeconds: 89 } };
  await writeFile(h.configPath, JSON.stringify(original));
  await connectImap(yahooArgs, h.options);
  const after = await h.config();
  assert.deepEqual(after.other, original.other);
  assert.equal(after.publicOrigin, original.publicOrigin);
  assert.deepEqual(after.privateHosts, ['bridge.example.ts.net']);
  assert.deepEqual(after.mail.accounts[0], gmail);
  assert.deepEqual(after.mail.accounts[1], { id: 'fixture', short: 'Y', address, provider: 'imap', saveSent: false,
    passwordFile, imap: { host: 'imap.mail.yahoo.com', port: 993, tls: 'implicit' },
    smtp: { host: 'smtp.mail.yahoo.com', port: 465, tls: 'implicit' } });
  assert.equal(after.mail.windowDays, 21);
  assert.equal(after.mail.refreshSeconds, 89);
  h.options.prompt = () => ({ ask: async () => 'new synthetic fixture', close() {} });
  await connectImap(yahooArgs, h.options);
  assert.deepEqual(await h.config(), after);
  assert.equal(await readFile(h.path, 'utf8'), 'newsyntheticfixture');
  if (process.platform === 'win32') {
    const script = [
      '$acl = [System.IO.File]::GetAccessControl($env:HUD_MAIL_TEST_ACL)',
      '$sid = [System.Security.Principal.WindowsIdentity]::GetCurrent().User',
      '$rules = $acl.GetAccessRules($true, $true, [System.Security.Principal.SecurityIdentifier])',
      'if (-not $acl.AreAccessRulesProtected -or $rules.Count -ne 1 -or $rules[0].IdentityReference -ne $sid -or',
      "    $rules[0].AccessControlType -ne 'Allow') { exit 1 }",
    ].join('\n');
    execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(script, 'utf16le').toString('base64')],
      { env: { ...process.env, HUD_MAIL_TEST_ACL: h.path }, windowsHide: true });
  } else assert.equal((await stat(h.path)).mode & 0o777, 0o600);
  await assert.rejects(connectImap(['--provider', 'yahoo', '--account', 'work'], h.options), /belongs to a Gmail account/);
});

test('config edits during verification are kept and setup can be retried', async t => {
  const h = await harness(t);
  const edited = '{ "new": true }\n';
  h.options.createTransport = () => ({ async verify() { await writeFile(h.configPath, edited); return true; } });
  await assert.rejects(connectImap(yahooArgs, h.options), /config changed during sign-in/);
  assert.equal(await readFile(h.configPath, 'utf8'), edited);
  await assert.rejects(access(h.path), { code: 'ENOENT' });
  await assert.rejects(access(join(h.root, '.local/mail-connect.lock')), { code: 'ENOENT' });
});

const openssl = process.platform === 'win32'
  ? [join(process.env.ProgramFiles ?? 'C:/Program Files', 'Git', 'usr', 'bin', 'openssl.exe'), 'openssl']
  : ['openssl'];
const certificateTool = openssl.find(command => spawnSync(command, ['version'], { windowsHide: true }).status === 0);

async function tlsStub(t, key, cert, greeting, reply) {
  const sockets = new Set();
  const server = createServer({ key, cert }, socket => {
    sockets.add(socket);
    socket.on('close', () => sockets.delete(socket));
    socket.setEncoding('utf8');
    socket.on('error', () => {});
    socket.write(greeting + '\r\n');
    let buffer = '';
    socket.on('data', chunk => {
      buffer += chunk;
      let next;
      while ((next = buffer.indexOf('\r\n')) !== -1) {
        const line = buffer.slice(0, next);
        buffer = buffer.slice(next + 2);
        const response = reply(line);
        if (response) socket.write(response + '\r\n');
      }
    });
  });
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve));
  t.after(() => {
    for (const socket of sockets) socket.destroy();
    return new Promise(resolve => server.close(resolve));
  });
  return server.address().port;
}

test('loopback IMAP and SMTP over TLS report refusals safely and verify without sending', { skip: !certificateTool, timeout: 20_000 }, async t => {
  const answers = [];
  const h = await harness(t, answers);
  const certPath = join(h.root, 'cert.pem'), keyPath = join(h.root, 'key.pem');
  execFileSync(certificateTool, ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1', '-subj', '/CN=localhost',
    '-keyout', keyPath, '-out', certPath], { windowsHide: true, stdio: 'ignore' });
  const [key, cert] = await Promise.all([readFile(keyPath), readFile(certPath)]);
  let imapLogin = false, listed = false, smtpLogin = false;
  let refuse = 'IMAP';
  const unexpected = [];
  const imapPort = await tlsStub(t, key, cert, '* OK Test IMAP', line => {
    const [tag, verb] = line.split(' ');
    switch (verb) {
      case 'CAPABILITY': return '* CAPABILITY IMAP4rev1\r\n' + tag + ' OK capability';
      case 'LOGIN':
        imapLogin = line.includes(secret);
        if (refuse === 'IMAP') return tag + ' NO [AUTHENTICATIONFAILED] Bad app password ' + secret;
        return tag + (imapLogin ? ' OK login' : ' NO incorrect');
      case 'LIST': listed = true; return '* LIST (\\HasNoChildren) "/" Inbox\r\n' + tag + ' OK list';
      case 'LSUB': return '* LSUB (\\HasNoChildren) "/" Inbox\r\n' + tag + ' OK lsub';
      case 'LOGOUT': return '* BYE done\r\n' + tag + ' OK logout';
      default: unexpected.push(verb); return tag + ' BAD';
    }
  });
  const smtpPort = await tlsStub(t, key, cert, '220 localhost test SMTP', line => {
    const [verb, mechanism, token] = line.split(' ');
    if (verb === 'EHLO') return '250-localhost\r\n250 AUTH PLAIN';
    if (verb === 'AUTH' && mechanism === 'PLAIN') {
      smtpLogin = Buffer.from(token, 'base64').toString() === '\0' + address + '\0' + secret;
      if (refuse === 'SMTP') return '535 Bad app password ' + token;
      return smtpLogin ? '235 authenticated' : '535 incorrect';
    }
    if (verb === 'QUIT') return '221 done';
    unexpected.push(verb);
    return '500 unsupported';
  });
  const connect = () => {
    answers.push('127.0.0.1', String(imapPort), 'implicit', '', '127.0.0.1', String(smtpPort), 'implicit', '', grouped);
    return connectImap(['--provider', 'imap', '--account', 'fixture', '--address', address], h.options);
  };
  // Trust only the temporary certificate for this test. Endpoints stay on loopback.
  const trust = options => ({ ...options, tls: { ...options.tls, ca: cert, servername: 'localhost' } });
  h.options.createClient = options => newImap(trust(options));
  h.options.createTransport = options => newSmtp(trust(options));
  await assert.rejects(connect(), /IMAP sign-in failed[^\n]*\nServer reply: .*Bad app password \[redacted\]$/);
  assert.equal(smtpLogin, false);
  refuse = 'SMTP';
  await assert.rejects(connect(), /SMTP sign-in failed[^\n]*\nServer reply: 535 Bad app password \[redacted\]$/);
  await assert.rejects(access(h.path), { code: 'ENOENT' });
  refuse = undefined;
  await connect();
  assert.equal(imapLogin && listed && smtpLogin, true);
  assert.deepEqual(unexpected, []);
  assert.equal(await readFile(h.path, 'utf8'), secret);
});
