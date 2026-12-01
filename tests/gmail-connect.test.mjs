import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createGmail, GMAIL_SCOPE, GMAIL_URL, SHARED_GMAIL_CLIENT_FILE, TOKEN_URL } from '../bridge/gmail.mjs';
import { readMailConfig } from '../bridge/mail.mjs';
import { connectGmail } from '../scripts/mail-auth.mjs';

const address = 'sam@example.com';
const oldClient = { client_id: 'old-desktop-id', client_secret: 'old-desktop-fixture' };
const newerClient = { client_id: 'new-desktop-id', client_secret: 'new-desktop-fixture' };
const shared = { client_id: 'fixture-desktop.apps.googleusercontent.com', client_secret: 'fixture-shared-desktop' };
const release = { installed: { ...shared, project_id: 'hud-desk', redirect_uris: ['http://localhost'] } };
const releaseUrl = 'https://github.com/eugene8080/hud-desk/releases/download/google-client/hud-desk-google-client.json';
const imap = {
  id: 'imap', short: 'I', address: 'mail@example.org', provider: 'imap', secretFile: '.local/imap.json',
  imap: { host: 'imap.example.org', port: 993, tls: 'implicit' },
  smtp: { host: 'smtp.example.org', port: 465, tls: 'implicit' },
};

async function fixture(t, config = { publicOrigin: 'https://desk.example.ts.net:8443' }) {
  const root = await mkdtemp(join(tmpdir(), 'hud-gmail-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(join(root, 'bridge'));
  await mkdir(join(root, '.local', 'mail'), { recursive: true });
  const configPath = join(root, 'bridge', 'config.local.json');
  await writeFile(configPath, JSON.stringify(config));
  return { root, configPath, tokenPath: join(root, '.local', 'mail', 'personal.json') };
}

async function callback(consent, params) {
  const url = new URL('/', consent.searchParams.get('redirect_uri'));
  url.search = new URLSearchParams(params);
  // The only real request in these tests stays on the command's loopback port.
  assert.equal(url.hostname, '127.0.0.1');
  return fetch(url);
}
const readJson = async file => JSON.parse(await readFile(file, 'utf8'));

test('one-step Gmail connect uses the shared app, PKCE and state and saves a verified mailbox', async t => {
  const { root, configPath, tokenPath } = await fixture(t, {
    publicOrigin: 'https://desk.example.ts.net:8443', mail: {
      oauthClientFile: '.local/legacy.json', accounts: [imap], windowDays: 40, refreshSeconds: 90,
    },
  });
  const messages = [];
  let downloads = 0;
  let challenge;
  let redirect;
  let requests = 0;
  const browser = [];
  await connectGmail(['--account', 'personal'], {
    root, log: message => messages.push(message),
    openBrowser: consentUrl => {
      const consent = new URL(consentUrl);
      const params = consent.searchParams;
      assert.equal(consent.origin + consent.pathname, 'https://accounts.google.com/o/oauth2/v2/auth');
      assert.ok(params.get('client_id') === shared.client_id);
      assert.equal(params.get('response_type'), 'code');
      assert.equal(params.get('scope'), GMAIL_SCOPE);
      assert.equal(params.get('access_type'), 'offline');
      assert.equal(params.get('prompt'), 'consent');
      assert.equal(params.get('code_challenge_method'), 'S256');
      assert.ok(!params.has('client_secret'));
      redirect = params.get('redirect_uri');
      assert.match(redirect, /^http:\/\/127\.0\.0\.1:[1-9]\d+$/);
      challenge = params.get('code_challenge');
      const state = params.get('state');
      assert.match(state, /^[\w-]{32}$/);
      const interaction = (async () => {
        assert.equal((await callback(consent, { state: 'wrong', code: 'wrong' })).status, 400);
        assert.equal(requests, 0);
        assert.equal((await callback(consent, { state, code: 'valid-code' })).status, 200);
      })();
      browser.push(interaction);
      return interaction;
    },
    transport: async (url, options) => {
      if (url === releaseUrl) {
        downloads++;
        return Response.json(release);
      }
      requests++;
      if (url === TOKEN_URL) {
        const params = options.body;
        assert.equal(options.method, 'POST');
        assert.equal(params.get('grant_type'), 'authorization_code');
        assert.equal(params.get('code'), 'valid-code');
        assert.equal(params.get('redirect_uri'), redirect);
        assert.ok(params.get('client_id') === shared.client_id);
        assert.ok(params.get('client_secret') === shared.client_secret);
        const verifier = params.get('code_verifier');
        assert.match(verifier, /^[\w-]{64}$/);
        assert.equal(createHash('sha256').update(verifier).digest('base64url'), challenge);
        return Response.json({ access_token: 'short-lived', refresh_token: 'fixture-refresh', scope: GMAIL_SCOPE });
      }
      assert.equal(url, `${GMAIL_URL}/profile?fields=emailAddress`);
      assert.equal(options.method, 'GET');
      assert.equal(options.headers.Authorization, 'Bearer short-lived');
      return Response.json({ emailAddress: address });
    },
  });
  await Promise.all(browser);
  assert.equal(downloads, 1);
  assert.deepEqual(await readJson(join(root, SHARED_GMAIL_CLIENT_FILE)), release);
  assert.equal(requests, 2);
  assert.match(messages[0], /Advanced.*HUD Desk/);
  assert.ok(messages.every(message => !message.includes(shared.client_secret)));
  const token = await readJson(tokenPath);
  assert.equal(token.account, address);
  assert.equal(token.refresh_token, 'fixture-refresh');
  assert.ok(token.oauthClient.client_id === shared.client_id && token.oauthClient.client_secret === shared.client_secret);
  assert.equal(token.oauthClientSource, 'hud-desk');
  assert.ok(!Object.hasOwn(token, 'access_token'));
  const config = await readJson(configPath);
  assert.deepEqual(config.privateHosts, ['desk.example.ts.net']);
  assert.equal(config.mail.oauthClientFile, '.local/legacy.json');
  assert.equal(config.mail.windowDays, 40);
  assert.deepEqual(config.mail.accounts[0], imap);
  assert.deepEqual(config.mail.accounts[1], { id: 'personal', short: 'P', address, tokenFile: '.local/mail/personal.json' });
});

test('legacy Gmail tokens refresh with configured clients and new tokens retain their issuer', async t => {
  const account = { id: 'personal', short: 'P', address, tokenFile: '.local/mail/personal.json' };
  const mail = { accounts: [imap, account], windowDays: 30, refreshSeconds: 120, oauthClientFile: '.local/old.json' };
  const { root, tokenPath } = await fixture(t, { mail });
  await writeFile(join(root, '.local', 'old.json'), JSON.stringify({ installed: oldClient }));
  await writeFile(join(root, '.local', 'new.json'), JSON.stringify({ installed: newerClient }));
  const legacyToken = { account: address, scopes: [GMAIL_SCOPE], refresh_token: 'legacy-refresh' };
  const before = readMailConfig(mail, root);
  assert.equal(before.accounts[0].provider, 'imap');

  async function refresh(config, token, expected) {
    await writeFile(tokenPath, JSON.stringify(token));
    const entry = readMailConfig(config, root).accounts[1];
    const gmail = createGmail(entry.oauthClientFile, entry, {
      transport: async (url, options) => {
        if (url === TOKEN_URL) {
          assert.equal(options.body.get('grant_type'), 'refresh_token');
          assert.equal(options.body.get('client_id'), expected.client_id);
          assert.equal(options.body.get('client_secret'), expected.client_secret);
          assert.equal(options.body.get('refresh_token'), legacyToken.refresh_token);
          return Response.json({ access_token: 'fixture-access' });
        }
        assert.equal(String(url), `${GMAIL_URL}/profile`);
        return Response.json({ emailAddress: address });
      },
    });
    assert.deepEqual(await gmail('GET', '/profile'), { emailAddress: address });
  }

  await refresh(mail, legacyToken, oldClient);
  const override = { ...mail, accounts: [imap, { ...account, oauthClientFile: '.local/new.json' }] };
  await refresh(override, legacyToken, newerClient);
  await refresh(override, { ...legacyToken, oauthClient: oldClient }, oldClient);
});

test('reconnecting a configured mailbox honors its own client and refuses a different mailbox', async t => {
  const account = {
    id: 'personal', short: 'P', address, tokenFile: '.local/mail/personal.json', oauthClientFile: '.local/new.json',
  };
  const config = {
    mail: { accounts: [account], windowDays: 30, refreshSeconds: 120, oauthClientFile: '.local/old.json' },
    privateHosts: ['fixed.example.org'],
  };
  const { root, configPath, tokenPath } = await fixture(t, config);
  await writeFile(join(root, '.local', 'new.json'), JSON.stringify({ installed: newerClient }));
  const original = { account: address, scopes: [GMAIL_SCOPE], refresh_token: 'old-refresh' };
  await writeFile(tokenPath, JSON.stringify(original));
  let consentClientId;
  let exchange;
  let mailbox = 'other@example.com';
  const options = {
    root, log: () => {},
    openBrowser: async url => {
      const consent = new URL(url);
      consentClientId = consent.searchParams.get('client_id');
      await callback(consent, { state: consent.searchParams.get('state'), code: 'valid-code' });
    },
    transport: async (url, { body }) => {
      if (url === TOKEN_URL) {
        exchange = body;
        return Response.json({ access_token: 'fixture-access', refresh_token: 'new-refresh', scope: GMAIL_SCOPE });
      }
      return Response.json({ emailAddress: mailbox });
    },
  };
  await assert.rejects(connectGmail(['--account', 'personal'], options), /wrong account/);
  assert.deepEqual(await readJson(tokenPath), original);
  mailbox = address;
  await connectGmail(['--account', 'personal', '--client', join(root, '.local', 'new.json')], options);
  assert.equal(consentClientId, newerClient.client_id);
  assert.equal(exchange.get('client_id'), newerClient.client_id);
  assert.equal(exchange.get('client_secret'), newerClient.client_secret);
  const token = await readJson(tokenPath);
  assert.equal(token.refresh_token, 'new-refresh');
  assert.deepEqual(token.oauthClient, newerClient);
  assert.deepEqual(await readJson(configPath), config);
});

test('denial, timeout and an IMAP name collision never reach Google token or profile endpoints', async t => {
  const mail = { accounts: [imap], windowDays: 30, refreshSeconds: 120 };
  const { root, configPath, tokenPath } = await fixture(t, { mail });
  await writeFile(join(root, SHARED_GMAIL_CLIENT_FILE), JSON.stringify(release));
  const options = {
    root, log: () => {}, transport: () => assert.fail('Unexpected Google request'),
    openBrowser: () => assert.fail('Unexpected browser open'),
  };
  await assert.rejects(connectGmail(['--account', 'imap'], options), /belongs to an IMAP account/);
  await assert.rejects(connectGmail(['--account', 'personal'], {
    ...options,
    openBrowser: async url => {
      const consent = new URL(url);
      await callback(consent, { state: consent.searchParams.get('state'), error: 'access_denied' });
    },
  }), /denied or blocked/);
  await assert.rejects(connectGmail(['--account', 'personal'], {
    ...options, openBrowser: () => {}, timeoutMs: 20,
  }), /timed out/);
  assert.deepEqual(await readJson(configPath), { mail });
  await assert.rejects(readFile(tokenPath), { code: 'ENOENT' });
});

test('invalid release files are refused before opening the browser or writing the client', async t => {
  const { root } = await fixture(t);
  for (const invalid of [
    {}, { project_id: 'other-project' }, { client_id: 'fake-client' },
    { client_secret: ' ' }, { redirect_uris: ['https://example.com'] },
  ]) {
    const installed = Object.keys(invalid).length ? { ...release.installed, ...invalid } : undefined;
    await assert.rejects(connectGmail(['--account', 'personal'], {
      root, log: () => {},
      openBrowser: () => assert.fail('Unexpected browser open'),
      transport: async url => {
        assert.equal(url, releaseUrl);
        return Response.json({ installed });
      },
    }), /release file is invalid/);
    await assert.rejects(readFile(join(root, SHARED_GMAIL_CLIENT_FILE)), { code: 'ENOENT' });
  }
});

test('reconnecting a shared account uses the replacement release file despite a legacy mail-wide client', async t => {
  const account = { id: 'personal', short: 'P', address, tokenFile: '.local/mail/personal.json' };
  const mail = { accounts: [account], windowDays: 30, refreshSeconds: 120, oauthClientFile: '.local/legacy.json' };
  const { root, tokenPath } = await fixture(t, { mail });
  const original = { account: address, scopes: [GMAIL_SCOPE], refresh_token: 'old-refresh',
    oauthClient: oldClient, oauthClientSource: 'hud-desk' };
  await writeFile(tokenPath, JSON.stringify(original));
  let consentClientId;
  let requestedClientId;
  await connectGmail(['--account', 'personal'], {
    root, log: () => {},
    openBrowser: async url => {
      const consent = new URL(url);
      consentClientId = consent.searchParams.get('client_id');
      await callback(consent, { state: consent.searchParams.get('state'), code: 'valid-code' });
    },
    transport: async (url, { body }) => {
      if (url === releaseUrl) return Response.json(release);
      if (url === TOKEN_URL) {
        requestedClientId = body.get('client_id');
        return Response.json({ access_token: 'fake-access', refresh_token: 'new-refresh', scope: GMAIL_SCOPE });
      }
      assert.equal(url, `${GMAIL_URL}/profile?fields=emailAddress`);
      return Response.json({ emailAddress: address });
    },
  });
  assert.equal(consentClientId, shared.client_id);
  assert.equal(requestedClientId, shared.client_id);
  assert.deepEqual((await readJson(tokenPath)).oauthClient, shared);
});
