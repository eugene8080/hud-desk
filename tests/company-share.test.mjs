import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import test from 'node:test';
import { parseHTML } from 'linkedom';
import { simpleParser } from 'mailparser';
import { createBridge } from '../bridge/server.mjs';
import { TOKEN_URL } from '../bridge/gmail.mjs';
import { analysisLayout } from '../bridge/analysis-layout.mjs';
import { analysisBrowser, printAnalysis } from '../bridge/analysis-print.mjs';
import { analysisShareRoutes, ANALYSIS_INPUT_LIMIT } from '../bridge/analysis-share.mjs';
import { appLoader } from './app-loader.mjs';

const load = appLoader();
const { addCompanyShare, companyShareReport } = load('company-share');
const { sampleMarkets } = load('markets-demo');
const demo = () => {
  const { document } = parseHTML('<html><body></body></html>');
  const symbol = 'NWTR US Equity';
  const company = { view: sampleMarkets.company(symbol), intraday: sampleMarkets.intraday(symbol) };
  return companyShareReport(document, company, 'demo', '2Y', Date.parse('2026-12-17T10:01:00Z'));
};
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ipE8AAAAASUVORK5CYII=', 'base64');
const fakePdf = Buffer.from('%PDF-1.4 fixture attachment');
const wait = () => new Promise(resolve => setImmediate(resolve));

test('the same Demo company view supplies chart geometry and text tables with source attribution', () => {
  const report = demo();
  const layout = analysisLayout({ ...report, content: report.content.replace('</figure>', '<script>BAD_DATA</script><img src="https://example.test/"><g onload="BAD_DATA"></g></figure>') });
  assert.match(layout.content, /<svg viewBox=|<svg class=/);
  assert.doesNotMatch(layout.content, /BAD_DATA|example\.test|HUD Desk|Jarvis|<footer|<img/);
  assert.match(layout.markdown, /Northwind Trails/);
  assert.match(layout.markdown, /Source Demo data/);
  assert.match(layout.markdown, /Charts are omitted/);
  for (const label of ['Valuation', 'Forward multiples', 'Quarterly EPS', 'Fiscal years', 'Analysts']) {
    assert.match(layout.markdown, new RegExp(`## ${label}.*\\n\\x60{3}`));
  }
  assert.match(layout.markdown, /Northstar Securities/);
  assert.doesNotMatch(layout.markdown, /<svg/);
});

test('Chromium prints searchable A4 PDF and the same PNG pages, with table continuations kept whole',
  { skip: !analysisBrowser() }, async () => {
    const report = demo();
    const rows = Array.from({ length: 100 }, (_, i) => `<tr><td>Fixture row ${i + 1}</td><td>${i + 10}</td></tr>`).join('');
    const layout = analysisLayout({ ...report, content: report.content.replace(/<\/div>$/,
      `<section><h5>Continuation test</h5><table class="cv-table"><thead><tr><th>Firm fixture</th><th>Count</th></tr></thead><tbody>${rows}</tbody></table></section></div>`) });
    const [pdf] = await printAnalysis(layout, 'pdf');
    const images = await printAnalysis(layout, 'images');
    assert.ok(pdf.length < 1024 * 1024);
    const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
    const task = getDocument({ data: new Uint8Array(pdf), verbosity: 0 });
    const doc = await task.promise;
    try {
      assert.ok(doc.numPages >= 3);
      assert.equal(images.length, doc.numPages);
      const texts = [];
      for (let i = 1; i <= doc.numPages; i++) {
        const page = await doc.getPage(i);
        const { width, height } = page.getViewport({ scale: 1 });
        assert.ok(Math.abs(width - 595.28) < 1 && Math.abs(height - 841.89) < 1);
        const printed = (await page.getTextContent()).items.map(item => item.str).join(' ');
        assert.match(printed, /NWTR US/);
        assert.match(printed, /Source Demo data/);
        assert.match(printed, new RegExp(`\\b${i}\\s*\\/\\s*${doc.numPages}\\b`));
        texts.push(printed);
        assert.ok(Math.abs(images[i - 1].readUInt32BE(16) - 1587) < 3);
        assert.ok(Math.abs(images[i - 1].readUInt32BE(20) - 2245) < 3);
      }
      assert.equal(texts.join(' ').match(/Fixture row \d+\b/g).length, 100);
      assert.ok(texts.filter(text => text.includes('Firm fixture')).length >= 2);
    } finally { await task.destroy(); }
    const [imageSheet] = await printAnalysis(analysisLayout(report), 'image-sheet');
    assert.equal(imageSheet.subarray(1, 4).toString(), 'PNG');
    assert.ok(imageSheet.readUInt32BE(20) > images[0].readUInt32BE(20));
  });

test('phone shows available mailboxes and formats, remembers format, and sends once after confirmation', async () => {
  const { document } = parseHTML('<main></main>');
  const panel = document.querySelector('main');
  const sends = [];
  let options = { whatsapp: true, print: true, accounts: [{ id: 'personal', address: 'owner@example.test' }, { id: 'work', address: 'work@example.test' }] };
  let format = 'pdf';
  let fail = false;
  addCompanyShare(panel, { view: { symbol: 'NWTR US Equity' } }, 'demo', () => ({
    options: async () => options, format: () => format, remember: value => { format = value; },
    send: async (...args) => { if (fail) throw new Error('fixture refusal'); sends.push(args); },
  }), demo);
  const click = async title => {
    const button = [...panel.querySelectorAll('button')].find(node => node.textContent === title && !node.hidden);
    assert.ok(button, title);
    button.click();
    await wait();
  };
  await click('Share');
  assert.equal(panel.querySelector('[aria-pressed="true"]').textContent, 'PDF');
  assert.match(panel.textContent, /For your own use/);
  await click('A4 images');
  assert.equal(format, 'images');
  await click('Email to me · work@example.test');
  assert.equal(sends.length, 0);
  await click('Send');
  assert.equal(sends.length, 1);
  assert.equal(sends[0][0].account, 'work');
  assert.equal(sends[0][1], 'images');
  await click('Close');
  await click('Share');
  assert.equal(panel.querySelector('[aria-pressed="true"]').textContent, 'A4 images');
  await click('Send to my WhatsApp');
  assert.match(panel.querySelector('[role=status]').textContent, /one PNG file/);
  fail = true;
  await click('Send');
  assert.match(panel.querySelector('[role=status]').textContent, /fixture refusal/);
  await click('Close');
  fail = false;
  for (const [label, expected] of [['PDF', 'pdf'], ['Text (Markdown)', 'text']]) {
    await click('Share');
    await click(label);
    await click('Email to me · owner@example.test');
    await click('Send');
    assert.equal(sends.at(-1)[1], expected);
    await click('Close');
  }
  options = { accounts: [], whatsapp: false, print: true };
  await click('Share');
  assert.match(panel.querySelector('[role=status]').textContent, /WhatsApp self-chat.*Connect a mailbox in Settings > Email/);
});

function bridge(t) {
  const address = 'owner@example.test', self = { id: 'owner-id', isSelf: true };
  const ownPhone = { id: 'whatsapp-owner-id', phoneNumber: '+12025550111' };
  const notSelf = { id: 'other-id', phoneNumber: '+12025550112' };
  const ownChat = '!owner:example.test', otherChat = '!other:example.test';
  const chatItem = (id, items, type = 'single') => ({
    id, type, accountID: 'fixture', title: 'Message yourself', participants: { items, total: items.length, hasMore: false },
  });
  const state = { rows: [chatItem(otherChat, [self, notSelf]), chatItem(ownChat, [self, ownPhone])], profile: address };
  const chatWrites = [], uploads = [], mailWrites = [], rawMails = [], printed = [];
  const server = createBridge({
    token: 'fixture', privateHosts: ['device.example.test'], beeperConfig: {},
    analysisShareOptions: { hasPrinter: () => true, printer: async (_, format) => {
      printed.push(format);
      return format === 'pdf' ? [fakePdf] : format === 'image-sheet' ? [png] : [png, png, png];
    } },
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
        const raw = Buffer.from(JSON.parse(body).raw, 'base64url');
        rawMails.push(raw.toString());
        mailWrites.push(await simpleParser(raw));
        return Response.json({ id: 'fixture-email' });
      },
    } },
  });
  t.after(() => server.emit('close'));
  const request = (body, headers = {}) => new Promise(resolve => {
    const req = Readable.from(body ? [Buffer.from(JSON.stringify(body))] : []);
    Object.assign(req, { url: '/api/markets/share', method: body ? 'POST' : 'GET', headers: {
      host: 'device.example.test', authorization: 'Bearer fixture', 'content-type': 'application/json', ...headers,
    } });
    const res = {
      setHeader() {}, writeHead(status) { this.status = status; },
      end(text) { resolve({ status: this.status, answer: JSON.parse(text) }); },
    };
    server.emit('request', req, res);
  });
  const send = (target, format = 'pdf', extra = {}, headers) => request({
    target, format, ...(target === 'email' && { account: 'first' }), report: demo(), sendId: 'fixture-001', ...extra,
  }, headers);
  return { request, send, chatWrites, uploads, mailWrites, rawMails, printed, state, ownChat, otherChat, address, chatItem, self, ownPhone, notSelf };
}

test('three A4 PNGs arrive in one self-addressed Gmail message, and a repeated share is deduplicated', async t => {
  const h = bridge(t);
  assert.deepEqual((await h.request()).answer, { whatsapp: true, accounts: [{ id: 'first', address: h.address }], print: true });
  assert.equal((await h.send('whatsapp', 'images', { chatId: h.otherChat })).status, 400);
  assert.equal((await h.send('email', 'images', { to: 'other@example.test' })).status, 400);
  assert.equal((await h.send('email', 'images', { cc: 'other@example.test' })).status, 400);
  assert.equal((await h.send('email', 'images', { account: 'other' })).status, 409);
  assert.equal((await h.send('email', 'images', {}, { 'content-type': 'application/octet-stream' })).status, 415);
  assert.equal((await h.send('email', 'images', {}, { 'content-length': String(ANALYSIS_INPUT_LIMIT + 1) })).status, 413);
  assert.equal((await h.send('email', 'images')).status, 200);
  assert.equal((await h.send('email', 'images')).status, 200);
  assert.deepEqual(h.printed, ['images']);
  assert.equal(h.mailWrites.length, 1);
  const [mail] = h.mailWrites;
  assert.deepEqual(mail.to.value.map(person => person.address), [h.address]);
  assert.deepEqual(mail.from.value.map(person => person.address), [h.address]);
  assert.equal(mail.cc, undefined);
  assert.equal(mail.bcc, undefined);
  assert.deepEqual(mail.attachments.map(part => [part.contentType, part.content]), Array(3).fill(['image/png', png]));
  assert.equal((await h.send('email', 'pdf', { sendId: 'fixture-pdf' })).status, 200);
  assert.deepEqual(h.mailWrites[1].attachments.map(part => [part.contentType, part.content]), [['application/pdf', fakePdf]]);
});

test('WhatsApp sends Images as one full-size PNG document and PDF as one PDF, deduplicating repeats', async t => {
  const h = bridge(t);
  assert.equal((await h.send('whatsapp', 'images')).status, 200);
  assert.equal((await h.send('whatsapp', 'images')).status, 200);
  assert.deepEqual(h.printed, ['image-sheet']);
  assert.equal(h.chatWrites.length, 1);
  assert.equal(h.chatWrites[0][0], `/v1/chats/${h.ownChat}/messages`);
  assert.equal(h.chatWrites[0][1].attachment.mimeType, 'image/png');
  assert.equal(h.chatWrites[0][1].attachment.type, 'file');
  assert.deepEqual(Buffer.from(h.uploads[0].content, 'base64'), png);
  assert.equal((await h.send('whatsapp', 'pdf', { sendId: 'fixture-pdf' })).status, 200);
  assert.deepEqual(h.printed, ['image-sheet', 'pdf']);
  assert.equal(h.chatWrites.length, 2);
  assert.equal(h.chatWrites[1][1].attachment.mimeType, 'application/pdf');
  assert.deepEqual(Buffer.from(h.uploads[1].content, 'base64'), fakePdf);
});

test('Markdown appears in the email and attachment, or in one WhatsApp message with an attachment only if too long', async t => {
  const h = bridge(t);
  assert.equal((await h.send('email', 'text')).status, 200);
  assert.match(h.mailWrites[0].text, /Quarterly EPS/);
  assert.match(h.rawMails[0], /Content-Type: multipart\/alternative/i);
  assert.match(h.rawMails[0], /Content-Type: text\/plain/i);
  assert.match(h.rawMails[0], /Content-Type: text\/html/i);
  assert.match(h.mailWrites[0].html, /<pre style="font-family:Consolas,Menlo,'Courier New',monospace;[^"]*overflow:auto/);
  assert.match(h.mailWrites[0].html, /<span style="white-space:nowrap">[^<]*&nbsp;[^<]*<\/span><br>/);
  assert.equal(h.mailWrites[0].attachments[0].contentType, 'text/markdown');
  assert.match(h.mailWrites[0].attachments[0].content.toString(), /Charts are omitted/);
  assert.equal((await h.send('whatsapp', 'text', { sendId: 'fixture-002' })).status, 200);
  assert.match(h.chatWrites[0][1].text, /Forward multiples/);
  assert.match(h.chatWrites[0][1].text, /^\x60{3}\n[^\n]*\n[\s\S]+?^\x60{3}$/m);
  assert.equal(h.uploads.length, 0);
  h.state.rows[1].capabilities = { maxTextLength: 200 };
  assert.equal((await h.send('whatsapp', 'text', { sendId: 'fixture-003' })).status, 200);
  assert.equal(h.chatWrites.length, 2);
  assert.equal(h.chatWrites[1][1].attachment.mimeType, 'text/markdown');
  assert.match(Buffer.from(h.uploads[0].content, 'base64').toString(), /Fiscal years/);
  assert.equal(h.printed.length, 0);
});

test('any verified mailbox can be selected by ID, and unconnected accounts and overrides are refused', async () => {
  const accounts = [{ id: 'personal', address: 'owner@example.test' }, { id: 'work', address: 'work@example.test' }];
  const deliveries = [];
  const routes = analysisShareRoutes({ mail: {
    selfMailboxes: () => accounts,
    selfAttachment: async (account, bundle) => { deliveries.push({ account, bundle }); return { ok: true }; },
  }, hasPrinter: () => false });
  assert.deepEqual((await routes['GET /api/markets/share']()).accounts, accounts);
  const send = input => routes['POST /api/markets/share'](new URLSearchParams(), input);
  const input = { target: 'email', format: 'text', report: demo(), sendId: 'fixture-multi', account: 'work' };
  assert.throws(() => send({ ...input, address: accounts[0].address }), /bad request/);
  await assert.rejects(send({ ...input, account: 'different' }), /no-self-email/);
  await send(input);
  assert.equal(deliveries[0].account, 'work');
  await send({ ...input, account: 'personal', sendId: 'fixture-multi2' });
  assert.equal(deliveries[1].account, 'personal');
});

test('ambiguous or incomplete WhatsApp identity and a mismatched Gmail profile fail closed', async t => {
  const h = bridge(t);
  const incomplete = h.chatItem(h.ownChat, [h.self, h.ownPhone]);
  incomplete.participants.hasMore = true;
  for (const rows of [
    [h.chatItem(h.ownChat, [h.self, h.ownPhone], 'group')], [h.chatItem(h.ownChat, [h.self, h.notSelf])],
    [incomplete], [h.chatItem(h.ownChat, [h.self]), h.chatItem(h.otherChat, [h.self, h.ownPhone])],
  ]) {
    h.state.rows = rows;
    assert.equal((await h.request()).answer.whatsapp, false);
    assert.equal((await h.send('whatsapp')).answer.error, 'no-self-whatsapp');
  }
  assert.equal(h.chatWrites.length, 0);
  h.state.profile = 'different@example.test';
  assert.equal((await h.send('email')).status, 502);
  assert.equal(h.mailWrites.length, 0);
});
