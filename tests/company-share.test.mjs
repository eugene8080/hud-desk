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
import { APP_THEMES } from '../app/src/design/tokens.mjs';

const load = appLoader();
const { companyShareReport } = load('company-share');
const { sampleMarkets } = load('markets-demo');
const demo = (brokerCount = 0, symbol = 'NWTR US Equity') => {
  const { document } = parseHTML('<html><body></body></html>');
  const company = { view: sampleMarkets.company(symbol), intraday: sampleMarkets.intraday(symbol) };
  if (brokerCount) {
    const analysts = company.view.analysts;
    const brokers = Array.from({ length: brokerCount }, (_, i) => {
      const broker = analysts.brokers[i % analysts.brokers.length];
      return { ...broker, firm: `Broker ${i + 1} ${broker.firm}` };
    });
    company.view = { ...company.view, analysts: { ...analysts, brokers, brokerCount } };
  }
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
    const photos = await printAnalysis(layout, 'whatsapp-images');
    assert.ok(pdf.length < 1024 * 1024);
    const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
    const task = getDocument({ data: new Uint8Array(pdf), verbosity: 0 });
    const doc = await task.promise;
    try {
      assert.ok(doc.numPages >= 3);
      assert.equal(images.length, doc.numPages);
      assert.equal(photos.length, doc.numPages);
      const texts = [];
      for (let i = 1; i <= doc.numPages; i++) {
        const page = await doc.getPage(i);
        const { width, height } = page.getViewport({ scale: 1 });
        assert.ok(Math.abs(width - 595.28) < 1 && Math.abs(height - 841.89) < 1);
        const items = (await page.getTextContent()).items;
        const printed = items.map(item => item.str).join(' ');
        assert.match(printed, /NWTR US/);
        assert.match(printed, /Source Demo data/);
        assert.match(printed, new RegExp(`\\b${i}\\s*\\/\\s*${doc.numPages}\\b`));
        texts.push(printed);
        assert.ok(Math.abs(images[i - 1].readUInt32BE(16) - 1587) < 3);
        assert.ok(Math.abs(images[i - 1].readUInt32BE(20) - 2245) < 3);
        assert.ok(Math.abs(photos[i - 1].readUInt32BE(16) - 1131) < 3);
        assert.ok(Math.abs(photos[i - 1].readUInt32BE(20) - 1600) < 3);
        const rows = items.filter(item => /^Fixture row /.test(item.str));
        // Legibility on the 1131 x 1600 WhatsApp photo: the print scale's body size is Excel's 9 pt (Eugene, 2026-12-18), which
        // is 17 px of text height at 1600 px; it was 22 px at the earlier 16.5 px body size.
        for (const row of rows) assert.ok(row.height * 1600 / height >= 16);
        if (i === doc.numPages) assert.ok(height - rows.at(-1).transform[5] >= height * 0.30);
      }
      assert.equal(texts.join(' ').match(/Fixture row \d+\b/g).length, 100);
      assert.ok(texts.filter(text => text.includes('Firm fixture')).length >= 2);
    } finally { await task.destroy(); }
  });

test('the last broker page fills at least 30 percent of the printable body', { skip: !analysisBrowser() }, async () => {
  const brokerCount = 38;
  const layout = analysisLayout(demo(brokerCount));
  const [pdf] = await printAnalysis(layout, 'pdf');
  const photos = await printAnalysis(layout, 'whatsapp-images');
  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const task = getDocument({ data: new Uint8Array(pdf), verbosity: 0 });
  const doc = await task.promise;
  try {
    assert.equal(photos.length, doc.numPages);
    const brokerNumbers = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i);
      const { height } = page.getViewport({ scale: 1 });
      const { items } = await page.getTextContent();
      const rows = items.filter(item => /^Broker \d+\b/.test(item.str));
      brokerNumbers.push(...rows.map(item => Number(item.str.match(/^Broker (\d+)/)[1])));
      if (i === doc.numPages) {
        const heading = items.find(item => item.str === 'Analysts');
        const footer = items.find(item => item.str.startsWith('Source Demo data'));
        assert.ok(rows.length > 3);
        const lowest = Math.min(...items.filter(item => item.transform[5] > footer.transform[5] + 14).map(item => item.transform[5]));
        const fraction = (heading.transform[5] - lowest) / (heading.transform[5] - footer.transform[5]);
        assert.ok(fraction >= 0.30, `last broker page fill: ${fraction}`);
        assert.ok(rows.every(row => row.height * 1600 / height >= 16));
      }
    }
    assert.deepEqual(brokerNumbers, Array.from({ length: brokerCount }, (_, i) => i + 1));
  } finally { await task.destroy(); }
});

test('Fabrikam fits the A4 column layout in fewer pages with text inside the page', { skip: !analysisBrowser() }, async () => {
  const layout = analysisLayout(demo(0, 'FBKM US Equity'));
  const [pdf] = await printAnalysis(layout, 'pdf');
  const photos = await printAnalysis(layout, 'whatsapp-images');
  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const task = getDocument({ data: new Uint8Array(pdf), verbosity: 0 });
  const doc = await task.promise;
  try {
    assert.ok(doc.numPages < 5, 'the previous Fabrikam layout took five A4 pages');
    assert.equal(photos.length, doc.numPages);
    const text = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i);
      const { width, height } = page.getViewport({ scale: 1 });
      const { items } = await page.getTextContent();
      for (const item of items.filter(item => item.str?.trim())) {
        const [x, y] = item.transform.slice(4);
        assert.ok(x >= 0 && x + item.width <= width && y > 0 && y + item.height <= height, item.str);
        text.push({ label: item.str, page: i, x, y });
      }
      assert.ok(items.some(item => item.str.startsWith('Source Demo data')));
      assert.ok(items.some(item => item.str === `${i} / ${doc.numPages}`));
    }
    const find = label => {
      const item = text.find(item => item.label.startsWith(label));
      assert.ok(item, label);
      return item;
    };
    const sideBySide = (left, right) => {
      assert.equal(left.page, right.page);
      assert.ok(right.x - left.x > 150 && Math.abs(left.y - right.y) < 2);
    };
    sideBySide(find('Intraday'), find('Valuation (USD m)'));
    // Eugene, 2026-12-17: "the foward multiples, quarterly EPS, and Fiscal years can got in a second row". With the
    // design system's print sizes (app/src/design/share-css.mjs: s2 in a three-column row) the three fit side by side.
    // (The quarterly heading wraps in its column, so its first line is matched.)
    const forward = find('Forward multiples'), quarters = find('Quarterly EPS'), fiscal = find('Fiscal years');
    sideBySide(forward, quarters);
    sideBySide(quarters, fiscal);
    const eps = find('EPS (USD)'), revenue = find('Revenue by segment'), ebit = find('EBIT by segment');
    sideBySide(eps, find('GAAP EBIT'));
    sideBySide(revenue, ebit);
    assert.ok(eps.page < revenue.page || (eps.page === revenue.page && eps.y > revenue.y), 'EPS and EBIT before the segments');
    const summary = find('Consensus'), spread = find('Spread (Tgt-Px)'), brokers = find('Firm');
    assert.ok(summary.page === spread.page && spread.x - summary.x > 150 && spread.y < summary.y);
    assert.ok(brokers.page >= spread.page && Math.abs(brokers.x - summary.x) < 2);
    assert.ok(find('Action').x - brokers.x > 400);
  } finally { await task.destroy(); }
});

test('A4 chart labels stay inside the plot and above neighbouring bars', { skip: !analysisBrowser() }, async () => {
  const content = `<div class="cv"><figure class="cv-chart"><figcaption>Chart fit</figcaption>
    <svg class="cv-svg" viewBox="0 0 240 150">
      <path d="M60 120V103H80V120Z" class="cv-bar"/>
      <path d="M85 120V92H115V120Z" class="cv-bar"/>
      <text x="80" y="99" text-anchor="middle" class="cv-val">160,298</text>
      <text x="233" y="50" text-anchor="middle" class="cv-val">900,562</text>
      <line x1="40" x2="40" y1="20" y2="120" class="cv-axis"/>
      <line x1="40" x2="237" y1="120" y2="120" class="cv-axis"/>
      <line x1="40" x2="237" y1="120" y2="120" class="cv-zero"/>
      <text x="15" y="92">Bar top</text><text x="237" y="22" text-anchor="end">Right edge</text>
    </svg></figure></div>`;
  const [pdf] = await printAnalysis(analysisLayout({ ...demo(), content }), 'pdf');
  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const task = getDocument({ data: new Uint8Array(pdf), verbosity: 0 });
  const doc = await task.promise;
  try {
    const { items } = await (await doc.getPage(1)).getTextContent();
    const find = label => {
      const item = items.find(item => item.str === label);
      assert.ok(item, label);
      return item;
    };
    const first = find('160,298'), barTop = find('Bar top');
    assert.ok(first.transform[5] > barTop.transform[5], 'the value clears the taller bar');
    const last = find('900,562'), edge = find('Right edge');
    assert.ok(last.transform[4] + last.width < edge.transform[4] + edge.width, 'the value fits inside the right axis limit');
  } finally { await task.destroy(); }
});

test('compact financial tables use all three columns when their values fit', { skip: !analysisBrowser() }, async () => {
  const table = (title, type) => `<section class="cv-block"><h5>${title}</h5>
    <table class="cv-table ${type}"><tbody><tr><th>FY26</th><td class="num">123.45</td></tr></tbody></table></section>`;
  const content = `<div class="cv"><div class="cv-pair">${table('Forward fixture', '')}</div>
    ${table('Quarter fixture', 'cv-quarters')}${table('Fiscal fixture', 'cv-years')}</div>`;
  const [pdf] = await printAnalysis(analysisLayout({ ...demo(), content }), 'pdf');
  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const task = getDocument({ data: new Uint8Array(pdf), verbosity: 0 });
  const doc = await task.promise;
  try {
    assert.equal(doc.numPages, 1);
    const page = await doc.getPage(1);
    const { items } = await page.getTextContent();
    const headings = ['Forward fixture', 'Quarter fixture', 'Fiscal fixture']
      .map(title => items.find(item => item.str === title)?.transform);
    assert.ok(headings.every(Boolean));
    const [forward, quarter, fiscal] = headings;
    assert.ok(quarter[4] - forward[4] > 150 && fiscal[4] - quarter[4] > 150);
    assert.ok(headings.every(item => Math.abs(item[5] - forward[5]) < 2));
  } finally { await task.destroy(); }
});

test('phone sends in two or three taps, closes with a toast, and retries a failure with the same ID', async () => {
  const { document } = parseHTML('<main></main>');
  const panel = document.querySelector('main');
  const sends = [];
  let options = { whatsapp: true, print: true, accounts: [{ id: 'personal', address: 'owner@example.test' }, { id: 'work', address: 'work@example.test' }] };
  let format = 'pdf';
  let failure;
  let pending;
  let expireToast;
  const { addCompanyShare } = appLoader({ globals: {
    setTimeout: fn => { expireToast = fn; return 1; },
    clearTimeout: () => { expireToast = undefined; },
  } })('company-share');
  addCompanyShare(panel, { view: { symbol: 'NWTR US Equity' } }, 'demo', () => ({
    options: async () => options, format: () => format, remember: value => { format = value; },
    send: async (...args) => { sends.push(args); if (failure) throw failure; await pending?.promise; },
  }), () => demo());
  const picker = panel.querySelector('header').parentElement;
  const status = picker.querySelector('[role=status]');
  const toast = panel.querySelector('.company-share-toast');
  const close = picker.querySelector('header button');
  const find = title => [...panel.querySelectorAll('button')].find(node =>
    node.textContent === title && !node.closest('[hidden]'));
  const click = async title => {
    const button = find(title);
    assert.ok(button, title);
    button.click();
    await wait();
  };
  await click('Share');
  assert.equal(panel.querySelector('[aria-pressed="true"]').textContent, 'PDF');
  assert.match(panel.textContent, /For your own use/);
  assert.equal(close.getAttribute('aria-label'), 'Close');
  assert.equal(close.className, 'icon-btn');
  assert.ok(close.querySelector('svg'));
  assert.ok(!find('Send'));
  pending = Promise.withResolvers();
  const whatsapp = find('WhatsApp'), mailbox = find('work@example.test');
  await click('WhatsApp');
  assert.equal(sends.length, 1);
  assert.equal(sends[0][1], 'pdf');
  assert.match(whatsapp.textContent, /Sending/);
  assert.ok([...picker.querySelectorAll('button')].every(button => button.disabled));
  whatsapp.click();
  mailbox.click();
  close.click();
  assert.equal(sends.length, 1);
  assert.equal(picker.hidden, false);
  pending.resolve();
  pending = undefined;
  await wait();
  assert.equal(picker.hidden, true);
  assert.equal(toast.hidden, false);
  assert.equal(toast.textContent, 'Sent to WhatsApp');
  expireToast();
  assert.equal(toast.hidden, true);

  await click('Share');
  await click('A4 images');
  assert.equal(format, 'images');
  assert.equal(sends.length, 1);
  await click('work@example.test');
  assert.equal(sends.length, 2);
  assert.equal(sends[1][0].account, 'work');
  assert.equal(sends[1][1], 'images');
  assert.equal(picker.hidden, true);
  assert.equal(toast.textContent, 'Sent to work@example.test.');

  await click('Share');
  assert.equal(panel.querySelector('[aria-pressed="true"]').textContent, 'A4 images');
  const shareProgress = { sent: 1, total: 3 };
  failure = Object.assign(new Error('analysis-album-failed'), { shareProgress });
  await click('WhatsApp');
  assert.equal(picker.hidden, false);
  assert.match(status.textContent, /Sent 1 of 3 pages\. Retry to continue\./);
  assert.equal(find('WhatsApp').disabled, false);
  assert.equal(find('work@example.test').disabled, false);
  failure = undefined;
  await click('WhatsApp');
  assert.equal(sends.at(-1)[3], sends.at(-2)[3]);
  assert.equal(sends.at(-1)[2], sends.at(-2)[2]);

  await click('Share');
  failure = Object.assign(new Error('analysis-album-uncertain'), { shareProgress });
  await click('WhatsApp');
  assert.match(status.textContent, /Sent 1 of 3 pages\. Check WhatsApp/);
  assert.ok(find('WhatsApp').disabled);
  assert.equal(find('work@example.test').disabled, false);
  close.click();
  failure = undefined;
  await click('Share');
  await click('Markdown');
  await click('owner@example.test');
  assert.equal(sends.at(-1)[1], 'text');
  options = { ...options, print: false };
  format = 'pdf';
  await click('Share');
  assert.ok(!find('PDF') && !find('Markdown'), 'omit the format pills when only Markdown is available');
  await click('WhatsApp');
  assert.equal(sends.at(-1)[1], 'text');
  options = { accounts: [], whatsapp: false, print: true };
  await click('Share');
  assert.match(status.textContent, /WhatsApp self-chat.*Connect a mailbox in Settings > Email/);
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
  const chatWrites = [], chatAttempts = [], uploads = [], mailWrites = [], rawMails = [], printed = [];
  const server = createBridge({
    token: 'fixture', privateHosts: ['device.example.test'], beeperConfig: {},
    analysisShareOptions: { hasPrinter: () => true, printer: async (_, format) => {
      printed.push(format);
      return format === 'pdf' ? [fakePdf] : [png, png, png];
    } },
    beeperOptions: { clientOptions: { readToken: async () => 'fixture', transport: async (url, { body }) => {
      if (url.pathname === '/v1/accounts') return Response.json([{ accountID: 'fixture', bridge: { type: 'whatsapp' }, user: { ...self, phoneNumber: ownPhone.phoneNumber } }]);
      if (url.pathname === '/v1/chats') return Response.json({ items: state.rows, hasMore: false });
      if (url.pathname === '/v1/assets/upload/base64') {
        uploads.push(JSON.parse(body));
        return Response.json({ uploadID: 'fixture-upload' });
      }
      const write = [decodeURIComponent(url.pathname), JSON.parse(body)];
      chatAttempts.push(write);
      if (state.refuse?.(write[1])) return Response.json({ error: 'fixture refusal' }, { status: 400 });
      if (state.disconnect?.(write[1])) throw new Error('fixture disconnect');
      if (state.invalidReply?.(write[1])) return new Response('invalid JSON');
      if (state.serverError?.(write[1])) return Response.json({}, { status: 500 });
      chatWrites.push(write);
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
  return { request, send, chatWrites, chatAttempts, uploads, mailWrites, rawMails, printed, state, ownChat, otherChat, address, chatItem, self, ownPhone, notSelf };
}

test('three A4 PNGs arrive in one self-addressed Gmail message, and a repeated share is deduplicated', async t => {
  const h = bridge(t);
  // palettes: the colour themes a share prints in (app/src/design/tokens.mjs APP_THEMES; the phone sends its own only if listed).
  assert.deepEqual((await h.request()).answer, { whatsapp: true, accounts: [{ id: 'first', address: h.address }], print: true, palettes: [...APP_THEMES] });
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

test('WhatsApp sends consecutive inline A4 PNGs with one caption and deduplicates the album', async t => {
  const h = bridge(t);
  assert.equal((await h.send('whatsapp', 'images')).status, 200);
  assert.equal((await h.send('whatsapp', 'images')).status, 200);
  assert.deepEqual(h.printed, ['whatsapp-images']);
  assert.equal(h.chatWrites.length, 3);
  h.chatWrites.forEach(([path, { text, attachment }], i) => {
    assert.equal(path, `/v1/chats/${h.ownChat}/messages`);
    assert.equal(attachment.mimeType, 'image/png');
    assert.equal(attachment.type, 'image');
    assert.match(attachment.fileName, new RegExp(`${i + 1}-of-3\\.png$`));
    assert.equal(text, i === 0 ? 'NWTR US Equity analysis, 17 Dec 2026, 3 pages' : undefined);
    assert.deepEqual(Buffer.from(h.uploads[i].content, 'base64'), png);
  });
  assert.equal((await h.send('whatsapp', 'pdf', { sendId: 'fixture-pdf' })).status, 200);
  assert.deepEqual(h.printed, ['whatsapp-images', 'pdf']);
  assert.equal(h.chatWrites.length, 4);
  assert.equal(h.chatWrites[3][1].attachment.mimeType, 'application/pdf');
  assert.deepEqual(Buffer.from(h.uploads[3].content, 'base64'), fakePdf);
});

test('WhatsApp stops at a refused page and retries from that page without repeating delivered pages', async t => {
  const h = bridge(t);
  const page = ([, request]) => Number(request.attachment.fileName.match(/(\d+)-of-3/)[1]);
  h.state.refuse = request => request.attachment.fileName.includes('2-of-3');
  const failed = await h.send('whatsapp', 'images');
  assert.equal(failed.answer.error, 'analysis-album-failed');
  assert.deepEqual(failed.answer.shareProgress, { sent: 1, total: 3 });
  assert.deepEqual(h.chatAttempts.map(page), [1, 2]);
  h.state.refuse = undefined;
  assert.equal((await h.send('whatsapp', 'images')).status, 200);
  assert.equal((await h.send('whatsapp', 'images')).status, 200);
  assert.deepEqual(h.chatAttempts.map(page), [1, 2, 2, 3]);
  assert.deepEqual(h.chatWrites.map(page), [1, 2, 3]);
});

test('another WhatsApp photo share cannot interleave with an album in progress', async () => {
  const pending = Promise.withResolvers();
  const started = Promise.withResolvers();
  const deliveries = [];
  const routes = analysisShareRoutes({
    chat: {
      selfWhatsApp: async () => ({ id: 'owner', limits: { caption: 1024 } }),
      async share({ file, sendId }) {
        const { name } = await file();
        deliveries.push({ name, sendId });
        if (deliveries.length === 1) {
          started.resolve();
          await pending.promise;
        }
        return { ok: true };
      },
    },
    printer: async () => [png, png],
  });
  const input = { target: 'whatsapp', format: 'images', report: demo(), sendId: 'fixture-first' };
  const send = data => routes['POST /api/markets/share'](new URLSearchParams(), data);
  const first = send(input);
  await started.promise;
  try {
    assert.strictEqual(send(input), first);
    assert.throws(() => send({ ...input, sendId: 'fixture-second' }), /analysis-print-busy/);
    assert.equal(deliveries.length, 1);
  } finally { pending.resolve(); }
  await first;
  assert.match(deliveries[0].sendId, /-1$/);
  assert.equal(deliveries[1].sendId, deliveries[0].sendId.replace(/-1$/, '-2'));
});

test('WhatsApp cannot replay an album when a page has an uncertain delivery', async t => {
  for (const mode of ['disconnect', 'invalidReply', 'serverError']) {
    await t.test(mode, async t => {
      const h = bridge(t);
      h.state[mode] = request => request.attachment.fileName.includes('2-of-3');
      const uncertain = await h.send('whatsapp', 'images');
      assert.equal(uncertain.answer.error, 'analysis-album-uncertain');
      assert.deepEqual(uncertain.answer.shareProgress, { sent: 1, total: 3 });
      h.state[mode] = undefined;
      assert.deepEqual(await h.send('whatsapp', 'images'), uncertain);
      assert.equal(h.chatAttempts.length, 2);
      assert.equal(h.chatWrites.length, 1);
    });
  }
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

test('a share prints in the phone\'s colour theme when the bridge lists it; an unknown theme is refused', async () => {
  // Eugene, 2026-12-18: the colour themes. The phone adds report.palette only when GET lists the theme (an older bridge
  // refuses an unknown report field); the bridge accepts only its own themes.
  const { withSharePalette } = load('company-share');
  const page = parseHTML('<html data-palette="nord"><body></body></html>').document;
  const report = demo();
  assert.equal(withSharePalette(report, page, APP_THEMES).palette, 'nord');
  assert.equal('palette' in withSharePalette(report, page, undefined), false, 'an older bridge: no field');
  assert.equal('palette' in withSharePalette(report, page, ['tokyo-night']), false, 'a theme the bridge lacks: no field');
  const deliveries = [];
  const routes = analysisShareRoutes({ mail: {
    selfMailboxes: () => [{ id: 'work', address: 'work@example.test' }],
    selfAttachment: async (account, bundle) => { deliveries.push(bundle); return { ok: true }; },
  }, hasPrinter: () => false });
  assert.deepEqual((await routes['GET /api/markets/share']()).palettes, [...APP_THEMES]);
  const send = input => routes['POST /api/markets/share'](new URLSearchParams(), input);
  const input = { target: 'email', format: 'text', sendId: 'fixture-palette', account: 'work' };
  assert.throws(() => send({ ...input, report: { ...report, palette: 'current' } }), /bad request/, 'not an app theme');
  assert.throws(() => send({ ...input, report: { ...report, palette: 7 } }), /bad request/);
  await send({ ...input, report: withSharePalette(report, page, APP_THEMES) });
  assert.equal(deliveries.length, 1);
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

// Print type scale (Eugene, 2026-12-18: select everything and change the size): every text of the A4 share is one of
// three sizes derived from the one base token (title = base + 2 pt, body = base, label = base - 1.5 pt), chart text
// included, and changing the base resizes the whole document. Sizes are read from the printed PDF's text items.
test('every A4 text is one of three sizes that follow the one print base token', { skip: !analysisBrowser() }, async () => {
  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const sizesAt = async printBase => {
    const [pdf] = await printAnalysis(analysisLayout({ ...demo(), printBase }), 'pdf');
    const task = getDocument({ data: new Uint8Array(pdf), verbosity: 0 });
    const doc = await task.promise;
    try {
      assert.equal(doc.numPages, 3, `three A4 pages at ${printBase} pt`);
      const found = new Map();
      for (let i = 1; i <= doc.numPages; i++) {
        for (const item of (await (await doc.getPage(i)).getTextContent()).items) {
          if (!item.str.trim()) continue;
          // The text's own scale is its font size in pt, chart text (scaled SVG units) included.
          const size = Math.round(Math.hypot(item.transform[2], item.transform[3]) * 10) / 10;
          found.set(size, [...(found.get(size) ?? []), item.str]);
        }
      }
      return found;
    } finally { await task.destroy(); }
  };
  for (const base of [9, 12]) {
    const found = await sizesAt(base);
    const expected = [base - 1.5, base, base + 2];
    assert.deepEqual([...found.keys()].sort((a, b) => a - b), expected,
      `text sizes at base ${base}: ${JSON.stringify([...found].map(([size, text]) => [size, text.slice(0, 3)]))}`);
    // The roles: titles, body figures and chart ticks land on their step.
    assert.ok(found.get(base + 2).some(text => /^Valuation/.test(text)), 'section heads are the title size');
    assert.ok(found.get(base).includes('Shares (m)'), 'table text is the body size');
    assert.ok(found.get(base - 1.5).includes('FY21'), 'chart ticks are the label size');
  }
});

test('the FY | LTM divider is drawn only where an LTM bar follows fiscal years', () => {
  const { document } = parseHTML('<html><body></body></html>');
  const company = { view: sampleMarkets.company('NWTR US Equity'), intraday: sampleMarkets.intraday('NWTR US Equity') };
  const report = companyShareReport(document, company, 'demo', '2Y', Date.parse('2026-12-17T10:01:00Z'));
  const charts = [...parseHTML(`<body>${report.content}</body>`).document.querySelectorAll('figure.cv-chart')];
  const dividers = charts.filter(chart => chart.querySelector('.cv-divider'));
  assert.equal(dividers.length, 1, 'only the EBIT chart (FY bars then LTM) has the divider');
  assert.match(dividers[0].textContent, /LTM/);
  assert.ok(charts.some(chart => !chart.querySelector('.cv-divider') && !/LTM/.test(chart.textContent)), 'the EPS chart has no LTM bar, so no divider');
});
