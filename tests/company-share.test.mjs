import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import test from 'node:test';
import { parseHTML } from 'linkedom';
import { simpleParser } from 'mailparser';
import { createCanvas } from '@napi-rs/canvas';
import { createBridge } from '../bridge/server.mjs';
import { TOKEN_URL } from '../bridge/gmail.mjs';
import { MAX_EXPORT_IMAGE_BYTES } from '../bridge/reader-export.mjs';
import { appLoader } from './app-loader.mjs';

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ipE8AAAAASUVORK5CYII=', 'base64');
const wait = () => new Promise(resolve => setImmediate(resolve));
const { addCompanyShare, companyImageSender, companyShareGroups, renderCompanyShare } = appLoader({
  globals: { XMLSerializer: class { serializeToString(node) { return node.toString(); } } },
})('company-share');

test('groups complete sections at the page-height limit in order', () => {
  assert.deepEqual(JSON.parse(JSON.stringify(companyShareGroups([200, 410, 210, 300, 200], 700))), [[0, 1], [2, 3], [4]]);
});

test('the image renderer sends an unbranded company page with source attribution to the PNG encoder', async () => {
  const { document, window } = parseHTML('<html data-theme="dark"><head></head><body></body></html>');
  document.styleSheets = [];
  document.fonts = { ready: Promise.resolve() };
  window.getComputedStyle = () => [];
  window.HTMLElement.prototype.getBoundingClientRect = () => ({ height: 140 });
  const create = document.createElement.bind(document);
  const rasterized = [];
  document.createElement = tag => {
    if (tag === 'img') {
      return { decode() { rasterized.push(decodeURIComponent(this.src.split(',')[1])); } };
    }
    if (tag === 'canvas') return { getContext: () => ({ drawImage() {} }), toBlob: resolve => resolve(new Blob([png], { type: 'image/png' })) };
    return create(tag);
  };
  const images = await renderCompanyShare(document, { view: {
    symbol: 'NWTR US Equity', name: 'Northwind Trails', source: 'Demo data', units: 'millions',
    currency: 'USD', valuation: { price: 42.50, sharesM: 10 }, asOf: '2026-12-17T10:00:00Z',
  } }, 'demo', '2Y', Date.parse('2026-12-17T10:01:00Z'));
  assert.equal(images.length, 1);
  assert.deepEqual(Buffer.from(images[0].bytes), png);
  assert.match(rasterized[0], /Northwind Trails/);
  assert.match(rasterized[0], /Source Demo data/);
  assert.doesNotMatch(rasterized[0], /HUD Desk|Jarvis|<footer|<img/);
  assert.equal(document.body.children.length, 0);
});

test('the phone shows own destinations, confirms, sends, and explains when both are unavailable', async () => {
  const { document } = parseHTML('<main></main>');
  const panel = document.querySelector('main');
  const company = { view: { symbol: 'NWTR US Equity' } };
  const parts = [{ name: 'analysis 1-of-2.png', bytes: png }, { name: 'analysis 2-of-2.png', bytes: png }];
  const sends = [];
  let options = ['email'];
  let fail = false;
  addCompanyShare(panel, company, 'demo', () => ({
    options: async () => options, send: async (...args) => {
      if (fail) throw new Error('fixture refusal');
      sends.push(args);
    },
  }), async () => parts);
  const click = async title => {
    const button = [...panel.querySelectorAll('button')].find(node => node.textContent === title && !node.hidden);
    assert.ok(button, title);
    button.click();
    await wait();
  };
  await click('Share');
  assert.doesNotMatch(panel.textContent, /Send to my WhatsApp/);
  assert.match(panel.textContent, /For your own use/);
  await click('Email to me');
  assert.equal(sends.length, 0);
  await click('Send');
  assert.deepEqual(sends.map(([target, part]) => [target, part.name]), [['email', parts[0].name], ['email', parts[1].name]]);
  assert.match(panel.querySelector('[role=status]').textContent, /Sent to your email/);
  await click('Close');
  options = ['whatsapp'];
  fail = true;
  await click('Share');
  await click('Send to my WhatsApp');
  await click('Send');
  assert.match(panel.querySelector('[role=status]').textContent, /fixture refusal/);
  await click('Close');
  options = [];
  await click('Share');
  assert.match(panel.querySelector('[role=status]').textContent, /WhatsApp self-chat.*email account/);
});

test('a multipart retry resumes at the failed part with the same send ID', async () => {
  const calls = [];
  const send = companyImageSender([1, 2, 3], async (part, id) => {
    calls.push([part, id]);
    if (calls.length === 2) throw new Error('fixture failure');
  });
  await assert.rejects(send('og-fixture'), /Sent 1\/3 images/);
  await send('og-fixture');
  assert.deepEqual(calls, [[1, 'og-fixture-1'], [2, 'og-fixture-2'], [2, 'og-fixture-2'], [3, 'og-fixture-3']]);
});

function bridge(t) {
  const address = 'owner@example.test';
  const self = { id: 'owner-id', isSelf: true };
  const ownPhone = { id: 'whatsapp-owner-id', phoneNumber: '+12025550111' };
  const notSelf = { id: 'other-id', phoneNumber: '+12025550112' };
  const ownChat = '!owner:example.test', otherChat = '!other:example.test';
  const chatItem = (id, items, type = 'single') => ({
    id, type, accountID: 'fixture', title: 'Message yourself', participants: { items, total: items.length, hasMore: false },
  });
  const state = { rows: [chatItem(otherChat, [self, notSelf]), chatItem(ownChat, [self, ownPhone])], profile: address };
  const chatWrites = [], uploads = [], mailWrites = [];
  const server = createBridge({
    token: 'fixture', privateHosts: ['device.example.test'], beeperConfig: {},
    beeperOptions: { clientOptions: { readToken: async () => 'fixture', transport: async (url, { body }) => {
      if (url.pathname === '/v1/accounts') return Response.json([{ accountID: 'fixture', bridge: { type: 'whatsapp' }, user: { ...self, phoneNumber: ownPhone.phoneNumber } }]);
      if (url.pathname === '/v1/chats') return Response.json({ items: state.rows, hasMore: false });
      if (url.pathname === '/v1/assets/upload/base64') {
        uploads.push(JSON.parse(body));
        return Response.json({ uploadID: 'fixture-upload' });
      }
      chatWrites.push([decodeURIComponent(url.pathname), JSON.parse(body)]);
      return Response.json({ pendingMessageID: 'fixture-message' });
    } } },
    mailConfig: { windowDays: 30, refreshSeconds: 120, oauthClientFile: 'fixture.json',
      accounts: [{ id: 'first', short: 'F', address, tokenFile: '.local/first.json' }] },
    mailOptions: { gmailOptions: {
      credentials: async () => ({ client_id: 'fixture', client_secret: 'fixture', refresh_token: 'fixture' }),
      transport: async (url, { body }) => {
        if (String(url) === TOKEN_URL) return Response.json({ access_token: 'fixture', expires_in: 600 });
        const { pathname } = new URL(url);
        if (pathname.endsWith('/profile')) return Response.json({ emailAddress: state.profile });
        assert.match(pathname, /\/messages\/send$/);
        const { raw } = JSON.parse(body);
        mailWrites.push(await simpleParser(Buffer.from(raw, 'base64url')));
        return Response.json({ id: 'fixture-email' });
      },
    } },
  });
  t.after(() => server.emit('close'));
  const request = (suffix = '', body, headers = {}) => new Promise(resolve => {
    const req = Readable.from(body ? [body] : []);
    Object.assign(req, { url: '/api/markets/share' + suffix, method: body ? 'POST' : 'GET', headers: {
      host: 'device.example.test', authorization: 'Bearer fixture', 'content-type': 'application/octet-stream', ...headers,
    } });
    const res = {
      setHeader() {},
      writeHead(status) { this.status = status; },
      end(text) { resolve({ status: this.status, answer: JSON.parse(text) }); },
    };
    server.emit('request', req, res);
  });
  const send = (target, extras = '', options = {}) => request(`?target=${target}&name=Analysis.png&sendId=fixture-001${extras}`, options.body ?? png, options.headers);
  return { request, send, chatWrites, uploads, mailWrites, state, ownChat, otherChat, address, chatItem, self, ownPhone, notSelf };
}

test('the bridge rejects caller-selected destinations and delivers only to verified self accounts', async t => {
  const h = bridge(t);
  assert.deepEqual((await h.request()).answer.options, ['whatsapp', 'email']);
  assert.equal((await h.send('whatsapp', '&chatId=' + encodeURIComponent(h.otherChat))).status, 400);
  assert.equal((await h.send('email', '&to=other%40example.test')).status, 400);
  assert.equal((await h.send('email', '&cc=other%40example.test')).status, 400);
  assert.equal((await h.send('email', '', { body: Buffer.from('fake') })).status, 400);
  assert.equal((await h.send('email', '', { headers: { 'content-type': 'application/json' } })).status, 415);
  assert.equal((await h.send('email', '', { headers: { 'content-length': String(MAX_EXPORT_IMAGE_BYTES + 1) } })).status, 413);
  assert.equal((await h.send('whatsapp')).status, 200);
  assert.equal((await h.send('whatsapp')).status, 200);
  assert.deepEqual(h.chatWrites, [[`/v1/chats/${h.ownChat}/messages`, {
    attachment: { uploadID: 'fixture-upload', fileName: 'Analysis.png', mimeType: 'image/png' },
  }]]);
  assert.deepEqual(Buffer.from(h.uploads[0].content, 'base64'), png);
  assert.equal((await h.send('email')).status, 200);
  assert.equal((await h.send('email')).status, 200);
  assert.equal(h.mailWrites.length, 1);
  const [mail] = h.mailWrites;
  assert.deepEqual(mail.to.value.map(person => person.address), [h.address]);
  assert.equal(mail.cc, undefined);
  assert.equal(mail.bcc, undefined);
  assert.equal(mail.attachments[0].contentType, 'image/png');
  assert.deepEqual(mail.attachments[0].content, png);
});

test('Gmail accepts an analysis image bigger than the plain-text send limit', async t => {
  const h = bridge(t);
  const canvas = createCanvas(320, 240);
  const ctx = canvas.getContext('2d');
  const pixels = ctx.createImageData(canvas.width, canvas.height);
  let seed = 37;
  for (let i = 0; i < pixels.data.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    pixels.data[i] = i % 4 === 3 ? 255 : seed >>> 24;
  }
  ctx.putImageData(pixels, 0, 0);
  const body = canvas.toBuffer('image/png');
  assert.ok(body.length > 200_000);
  assert.equal((await h.send('email', '', { body })).status, 200);
  assert.deepEqual(h.mailWrites[0].attachments[0].content, body);
});

test('a WhatsApp group, different participant, incomplete participant list, or ambiguous self-chat fails closed', async t => {
  const h = bridge(t);
  const incomplete = h.chatItem(h.ownChat, [h.self, h.ownPhone]);
  incomplete.participants.hasMore = true;
  for (const rows of [
    [h.chatItem(h.ownChat, [h.self, h.ownPhone], 'group')],
    [h.chatItem(h.ownChat, [h.self, h.notSelf])],
    [incomplete],
    [h.chatItem(h.ownChat, [h.self]), h.chatItem(h.otherChat, [h.self, h.ownPhone])],
  ]) {
    h.state.rows = rows;
    assert.deepEqual((await h.request()).answer.options, ['email']);
    assert.equal((await h.send('whatsapp')).answer.error, 'no-self-whatsapp');
  }
  assert.equal(h.chatWrites.length, 0);
  assert.equal(h.uploads.length, 0);
  h.state.profile = 'different@example.test';
  assert.equal((await h.send('email')).status, 502);
  assert.equal(h.mailWrites.length, 0);
});
