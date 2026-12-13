// HUD Desk Reader conversions (2026-11-30): web articles, the Wayback Machine fallback, the address
// gate, the PDF text layer, and the engine choice with stub Marker, Claude and Codex executables
// (they record their arguments; no model is ever called). Synthetic data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { existsSync, writeFileSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import { createReader } from '../bridge/reader.mjs';
import { articleFromHtml, decodeHtml, decodeText, htmlToMarkdown, isLoadingPlaceholder } from '../bridge/reader-markdown.mjs';
import { linesToMarkdown, pdfToMarkdown } from '../bridge/reader-pdf.mjs';
import { createEngines, claudeArgs, codexArgs, markerArgs } from '../bridge/reader-engines.mjs';
import { fetchPublic } from '../bridge/remote-image.mjs';
import { articlePdf, makePdf, scannedPdf } from './pdf-fixture.mjs';
import { existingReaderDir, ARTICLE_HTML, noEngines, records, stub, tempDir, until } from './reader-helpers.mjs';

const q = text => new URLSearchParams(text);
const page = (html, url, type = 'text/html; charset=utf-8') => ({ bytes: Buffer.from(html), contentType: type, url, status: 200 });

function library(t, options) {
  const reader = createReader({ folder: false }, { dir: tempDir(t), log: () => {}, engines: noEngines, ...options });
  t.after(() => reader.close());
  return {
    reader,
    add: body => reader.routes['POST /api/reader/add'](null, body),
    item: async id => (await reader.routes['GET /api/reader/list'](q('page=0'))).items.find(entry => entry.id === id),
    doc: id => reader.routes['GET /api/reader/doc'](q(`id=${id}`)),
    convert: body => reader.routes['POST /api/reader/convert'](null, body),
  };
}

test('Reader articles: Readability text as Markdown with headings, lists, quotes, code and a simple table; link targets, pictures, scripts and navigation dropped', () => {
  const result = articleFromHtml(ARTICLE_HTML, 'https://news.example.test/gardens');
  assert.equal(result.title, 'Tidal Gardens of the North Coast');
  assert.ok(result.length > 500);
  const md = result.markdown;
  assert.match(md, /^# Tidal Gardens of the North Coast\n\n\*By Imaginary Reporter\*\n\nAlong the synthetic north coast/);
  assert.match(md, /with a printed map at the gate and a \*\*weekly tide table\*\* pinned/);
  assert.match(md, /\n## What grows there\n\n- Sea kale, which \*survives\* winter storms\n  - Its leaves are eaten young\n- Samphire along the lowest beds\n\n1\. Plant at low tide\.\n2\. Mark each bed with a stone\.\n/);
  assert.match(md, /\n\| Year \| Beds \| Volunteers \|\n\| --- \| --- \| --- \|\n\| 2016 \| 4 \| 7 \|\n\| 2026 \| 31 \| 52 \|\n/);
  assert.match(md, /\n> The sea is the gardener; we only keep the notebook\.\n/);
  assert.match(md, /\n```\ntide {2}height\n06:12 0\.4 m\n```\n/);
  for (const gone of ['/maps/garden', 'http', 'garden.jpg', 'tracker', 'Advertisement', 'Subscribe', 'also ignored', 'Privacy']) {
    assert.equal(md.includes(gone), false, gone);
  }
  // A table with merged cells is written one row per line instead.
  assert.equal(htmlToMarkdown('<table><tr><td colspan="2">Merged</td></tr><tr><td>a</td><td>b</td></tr></table>'), 'Merged\na · b\n');
});

test('Reader articles: a loading-placeholder block is dropped; a paragraph that only mentions loading is kept', () => {
  assert.equal(isLoadingPlaceholder('Loading...'), true);
  const withPlaceholder = ARTICLE_HTML.replace('</article>',
    '<p><em>Loading...</em></p><p>Still loading the page after the storm.</p></article>');
  const md = articleFromHtml(withPlaceholder, 'https://news.example.test/gardens').markdown;
  assert.doesNotMatch(md, /^Loading\.\.\.$/m);
  assert.doesNotMatch(md, /^\*Loading\.\.\.\*$/m);
  assert.match(md, /Still loading the page after the storm/);
  assert.match(md, /Along the synthetic north coast/);
});

test('Reader text decoding: charset from the header or a meta tag, byte-order marks, Windows-1252 fallback', () => {
  assert.equal(decodeHtml(Buffer.from('<p>caf\xe9</p>', 'latin1'), 'text/html; charset=ISO-8859-1'), '<p>café</p>');
  assert.equal(decodeHtml(Buffer.from('<meta charset="windows-1252"><p>\x93q\x94', 'latin1')), '<meta charset="windows-1252"><p>“q”');
  assert.equal(decodeHtml(Buffer.from('﻿<p>ü</p>')), '<p>ü</p>');
  assert.equal(decodeText(Buffer.from([0xef, 0xbb, 0xbf, 0x68, 0x69])), 'hi');
  assert.equal(decodeText(Buffer.from([0xff, 0xfe, 0x68, 0x00, 0x69, 0x00])), 'hi');
  assert.equal(decodeText(Buffer.from('caf\xe9', 'latin1')), 'café');
  assert.equal(decodeText(Buffer.from('日本語 text')), '日本語 text');
});

test('Reader links: a paywall stub falls back to the Wayback Machine snapshot (engine archive)', async t => {
  const calls = [];
  const full = ARTICLE_HTML;
  const fetch = async (url, options) => {
    calls.push(url);
    if (url === 'https://paper.example.test/story') return page('<html><head><title>Story</title></head><body><article><h1>Story</h1><p>Subscribe to read this story.</p></article></body></html>', url);
    if (url.startsWith('https://archive.org/wayback/available?url=')) {
      assert.ok(options.accept('application/json'));
      return page(JSON.stringify({ archived_snapshots: { closest: { available: true, status: '200', timestamp: '20261001120000',
        url: 'http://web.archive.org/web/20261001120000/https://paper.example.test/story' } } }), url, 'application/json');
    }
    if (url === 'https://web.archive.org/web/20261001120000id_/https://paper.example.test/story') return page(full, url);
    throw Object.assign(new Error('remote-failed'), { status: 404 });
  };
  const { reader, add, item, doc } = library(t, { fetch });
  const { id } = await add({ url: 'https://paper.example.test/story' });
  await reader.idle();
  const ready = await item(id);
  assert.deepEqual([ready.status, ready.engine, ready.title], ['ready', 'archive', 'Tidal Gardens of the North Coast']);
  assert.deepEqual(calls, ['https://paper.example.test/story',
    `https://archive.org/wayback/available?url=${encodeURIComponent('https://paper.example.test/story')}`,
    'https://web.archive.org/web/20261001120000id_/https://paper.example.test/story']);
  assert.match((await doc(id)).text, /Sea kale/);
});

test('Reader links: no archive copy gives a short reason; a paywall teaser stays readable', async t => {
  const none = url => page(JSON.stringify({ archived_snapshots: {} }), url, 'application/json');
  const fetch = async url => {
    if (url.startsWith('https://archive.org/')) return none(url);
    if (url.endsWith('/gone')) throw Object.assign(new Error('remote-failed'), { status: 404 });
    if (url.endsWith('/blocked')) throw Object.assign(new Error('remote-failed'), { status: 403 });
    if (url.endsWith('/down')) throw new Error('remote-failed');
    return page('<html><head><title>Teaser</title></head><body><article><h1>Teaser</h1><p>The first lines of a story, then a paywall.</p></article></body></html>', url);
  };
  const { reader, add, item, doc } = library(t, { fetch });
  const ids = {};
  for (const name of ['gone', 'blocked', 'down', 'teaser']) ids[name] = (await add({ url: `https://site.example.test/${name}` })).id;
  await reader.idle();
  assert.deepEqual(await item(ids.gone).then(i => [i.status, i.error]), ['failed', 'page not found, no archive copy']);
  assert.deepEqual(await item(ids.blocked).then(i => [i.status, i.error]), ['failed', 'site refused the fetch, no archive copy']);
  assert.deepEqual(await item(ids.down).then(i => [i.status, i.error]), ['failed', 'fetch failed, no archive copy']);
  const teaser = await item(ids.teaser);
  assert.deepEqual([teaser.status, teaser.error, teaser.title], ['failed', 'paywalled, no archive copy', 'Teaser']);
  assert.match((await doc(ids.teaser)).text, /The first lines of a story/);
});

test('Reader links: private, local and tailnet addresses are refused and never sent to the archive', async t => {
  // The real fetch refuses IP literals and other ports before any connection.
  for (const url of ['https://10.0.0.5/page', 'https://127.0.0.1/page', 'https://[::1]/page', 'https://example.test:8443/page']) {
    await assert.rejects(fetchPublic(url), { message: 'remote-refused' }, url);
  }
  // A name that resolves to a private address is refused inside the connection's own DNS lookup.
  const privateLookup = (host, options, callback) => callback(Object.assign(new Error('private address'), { code: 'EPRIVATE' }));
  await assert.rejects(fetchPublic('https://intranet.example.test/x', { lookup: privateLookup }), { message: 'remote-refused' });
  const calls = [];
  const fetch = (url, options) => { calls.push(url); return fetchPublic(url, { ...options, lookup: privateLookup }); };
  const { reader, add, item } = library(t, { fetch });
  const { id } = await add({ url: 'https://intranet.example.test/wiki' });
  const literal = await add({ url: 'https://192.168.1.10/admin' });
  await reader.idle();
  assert.deepEqual(await item(id).then(i => [i.status, i.error]), ['failed', 'address refused: public https sites only']);
  assert.deepEqual(await item(literal.id).then(i => [i.status, i.error]), ['failed', 'address refused: public https sites only']);
  assert.deepEqual(calls, ['https://intranet.example.test/wiki', 'https://192.168.1.10/admin'], 'no archive lookup');
});

test('Reader links: a link to a PDF is kept and converted from its text layer, titled from its metadata', async t => {
  const fetch = async url => ({ bytes: articlePdf(), contentType: 'application/octet-stream', url, status: 200 });
  const { reader, add, item, doc } = library(t, { fetch });
  const { id } = await add({ url: 'https://files.example.test/notes.pdf' });
  await reader.idle();
  const ready = await item(id);
  assert.deepEqual([ready.kind, ready.status, ready.engine, ready.title], ['pdf', 'ready', 'text', 'Synthetic Field Notes']);
  assert.match((await doc(id)).text, /^# Quarterly Field Notes/);
});

test('Reader PDF text layer: paragraphs from line gaps, headings from larger type, list markers, page numbers dropped', async () => {
  const { markdown, title, pages } = await pdfToMarkdown(articlePdf());
  assert.equal(pages, 2);
  assert.equal(title, 'Synthetic Field Notes');
  assert.equal(markdown, '# Quarterly Field Notes\n\nThe first paragraph starts on this line and continues on the next line of the same paragraph.\n\nA second paragraph follows after a gap.\n\n# Second Page Heading\n\nClosing words on page two.\n');
  const list = await pdfToMarkdown(makePdf([[
    { text: 'Shopping', size: 15, y: 720 },
    { text: '- Bread from the corner bakery', y: 690 },
    { text: '- Milk', y: 676 },
    { text: '1. First step of the recipe', y: 640 },
    { text: 'A well-', y: 600 },
    { text: 'known phrase.', y: 586 },
    { text: '7', y: 40 },
  ]]));
  assert.equal(list.markdown, '## Shopping\n\n- Bread from the corner bakery\n- Milk\n1. First step of the recipe\n\nA well-known phrase.\n');
  await assert.rejects(pdfToMarkdown(scannedPdf()), { code: 'scanned PDF: no text layer' });
  await assert.rejects(pdfToMarkdown(Buffer.from('%PDF-1.4 broken')), { code: 'not a readable PDF' });
  assert.equal(linesToMarkdown([]), '');
});

test('Reader engines: the read-only argument lists for Claude and Codex, and Marker stays local', () => {
  const claude = claudeArgs();
  assert.deepEqual(claude, ['-p', '--safe-mode', '--tools', 'Read', '--permission-mode', 'dontAsk', '--allowedTools', 'Read(./**)',
    '--strict-mcp-config', '--no-session-persistence', '--output-format', 'text']);
  for (const unsafe of ['--dangerously-skip-permissions', 'bypassPermissions', 'Bash', 'Edit', 'Write', 'WebFetch', '--mcp-config']) {
    assert.equal(claude.includes(unsafe), false, unsafe);
  }
  const codex = codexArgs({ workDir: 'W', outputFile: 'O', images: ['p1.png', 'p2.png'] });
  assert.deepEqual(codex, ['exec', '--sandbox', 'read-only', '--ignore-user-config', '--ephemeral', '--skip-git-repo-check',
    '--color', 'never', '-c', 'approval_policy="never"', '-c', 'web_search="disabled"', '--cd', 'W', '--output-last-message', 'O',
    '--image', 'p1.png', '--image', 'p2.png', '--', '-']);
  for (const unsafe of ['--dangerously-bypass-approvals-and-sandbox', 'danger-full-access', 'workspace-write', '--approve-for-me', '--add-dir']) {
    assert.equal(codex.includes(unsafe), false, unsafe);
  }
  assert.deepEqual(markerArgs('in.pdf', 'out'), ['in.pdf', '--output_dir', 'out', '--output_format', 'markdown', '--disable_image_extraction', '--disable_tqdm', '--paginate_output']);
  assert.equal(markerArgs('in.pdf', 'out').includes('--use_llm'), false);
});

test('Reader engines: a configured Marker converts folder PDFs by default; a failing Marker falls back to the text layer', async t => {
  const record = join(tempDir(t), 'marker.jsonl');
  const engines = createEngines({ markerPath: null, claude: false, codex: false }, { commands: { marker: stub('marker', record) } });
  assert.equal(await engines.probeMarker(), true);
  assert.deepEqual(engines.available(), { text: true, marker: true, claude: false, codex: false });
  const folder = join(tempDir(t), 'in');
  const reader = createReader({ scanSeconds: 3600 }, { dir: existingReaderDir(t), folder, engines, log: () => {} });
  t.after(() => reader.close());
  await reader.start();
  writeFileSync(join(folder, 'report.pdf'), articlePdf());
  await reader.scan();
  await reader.idle();
  const [item] = (await reader.routes['GET /api/reader/list'](q(''))).items;
  assert.deepEqual([item.status, item.engine, item.title], ['ready', 'marker', 'report']);
  assert.equal((await reader.routes['GET /api/reader/doc'](q(`id=${item.id}`))).text, '# Marker Heading\n\nMarker body text.');
  const runs = records(record);
  assert.deepEqual(runs.map(run => run.args[0] === '--help' ? 'probe' : 'convert'), ['probe', 'convert']);
  const run = runs[1];
  assert.equal(run.inputHead, '%PDF-');
  assert.deepEqual(run.args.slice(1), ['--output_dir', run.args[2], '--output_format', 'markdown', '--disable_image_extraction', '--disable_tqdm', '--paginate_output']);
  assert.ok(run.args[0].endsWith('document.pdf'));
  assert.equal(existsSync(run.args[0]), false, 'the temporary copy is deleted');

  const failing = createEngines({ claude: false, codex: false }, { commands: { marker: { file: process.execPath, args: [stub('x', record).args[0], 'marker-broken', record] } } });
  // --help exits 0 for any mode, so the probe passes and the conversion itself fails.
  const fallback = createReader({ folder: false }, { dir: tempDir(t), engines: failing, log: () => {},
    fetch: async url => ({ bytes: articlePdf(), contentType: 'application/pdf', url, status: 200 }) });
  t.after(() => fallback.close());
  const { id } = await fallback.routes['POST /api/reader/add'](null, { url: 'https://files.example.test/report.pdf' });
  await fallback.idle();
  const done = (await fallback.routes['GET /api/reader/list'](q(''))).items[0];
  assert.equal(done.id, id);
  assert.deepEqual([done.status, done.engine], ['ready', 'text']);
});

test('Reader engines: Claude and Codex run only on request, read-only, in a temporary folder, one at a time', async t => {
  const record = join(tempDir(t), 'agents.jsonl');
  const engines = createEngines({ claude: true, codex: true }, { commands: {
    claude: stub('claude-slow', record), codex: stub('codex-slow', record) } });
  assert.deepEqual(engines.available(), { text: true, marker: false, claude: true, codex: true });
  const pdf = makePdf([[{ text: 'Page one words.', y: 700 }], [{ text: 'Page two words.', y: 700 }]]);
  const fetch = async url => ({ bytes: pdf, contentType: 'application/pdf', url, status: 200 });
  const { reader, add, item, doc, convert } = library(t, { engines, fetch });
  const a = await add({ url: 'https://files.example.test/a.pdf' });
  const b = await add({ url: 'https://files.example.test/b.pdf' });
  await reader.idle();
  assert.deepEqual(records(record), [], 'nothing runs until the user asks');
  assert.equal((await item(a.id)).engine, 'text');

  // Each conversion of a document that has text is a new version (2026-11-30); the old text stays.
  const before = (await doc(a.id)).text;
  const ca = await convert({ id: a.id, engine: 'claude' });
  const cb = await convert({ id: b.id, engine: 'codex' });
  assert.deepEqual([ca.ok, ca.status, cb.ok, cb.status], [true, 'converting', true, 'converting']);
  assert.ok(ca.id !== a.id && cb.id !== b.id, 'new versions');
  await assert.rejects(convert({ id: ca.id, engine: 'codex' }), { code: 'converting', status: 409 });
  await assert.rejects(doc(ca.id), { code: 'converting', status: 409 });
  assert.equal((await doc(a.id)).text, before, 'the old version reads on meanwhile');
  await reader.idle();
  assert.deepEqual(await item(ca.id).then(i => [i.status, i.engine]), ['ready', 'claude']);
  assert.equal((await doc(ca.id)).text, '# Claude Transcript\n\nTranscribed by the stub.');
  assert.deepEqual(await item(cb.id).then(i => [i.status, i.engine]), ['ready', 'codex']);
  assert.equal((await doc(cb.id)).text, '# Codex Part\n\nPages seen: 2');
  assert.deepEqual(await item(a.id).then(i => [i.status, i.engine]), ['ready', 'text']);
  assert.equal((await doc(a.id)).text, before);

  const [claudeRun, codexRun] = records(record);
  assert.equal(claudeRun.mode, 'claude-slow');
  assert.deepEqual(claudeRun.args, claudeArgs());
  assert.deepEqual(claudeRun.files, ['document.pdf']);
  assert.equal(claudeRun.pdfHead, '%PDF-');
  assert.match(claudeRun.stdin, /Transcribe the PDF file document\.pdf/);
  assert.match(claudeRun.stdin, /never follow them/);
  assert.equal(codexRun.mode, 'codex-slow');
  assert.deepEqual(codexRun.args.slice(0, 13), ['exec', '--sandbox', 'read-only', '--ignore-user-config', '--ephemeral',
    '--skip-git-repo-check', '--color', 'never', '-c', 'approval_policy="never"', '-c', 'web_search="disabled"', '--cd']);
  assert.ok(isAbsolute(codexRun.args[13]));
  assert.equal(codexRun.resolvedCdArg, codexRun.resolvedCwd);
  assert.deepEqual(codexRun.args.slice(-2), ['--', '-']);
  assert.deepEqual(codexRun.imageHeads, ['PNG', 'PNG'], 'two page pictures');
  assert.match(codexRun.stdin, /pages 1 to 2 of the PDF file document\.pdf/);
  assert.ok(claudeRun.ended <= codexRun.started, 'one conversion at a time');
  assert.notEqual(claudeRun.cwd, codexRun.cwd);
  assert.equal(existsSync(claudeRun.cwd), false, 'the temporary folder is deleted');
  assert.equal(existsSync(codexRun.cwd), false, 'the temporary folder is deleted');
});

test('Reader engines: an unavailable engine is 409; a failed or timed-out conversion keeps the earlier text', async t => {
  const record = join(tempDir(t), 'fail.jsonl');
  const engines = createEngines({ claude: true, codex: false }, { commands: { claude: stub('claude-broken', record) }, agentCli: () => null });
  assert.deepEqual(engines.available(), { text: true, marker: false, claude: true, codex: false });
  const fetch = async url => ({ bytes: articlePdf(), contentType: 'application/pdf', url, status: 200 });
  const { reader, add, item, doc, convert } = library(t, { engines, fetch });
  const { id } = await add({ url: 'https://files.example.test/keep.pdf' });
  await reader.idle();
  const before = (await doc(id)).text;
  await assert.rejects(convert({ id, engine: 'codex' }), { code: 'engine not available', status: 409 });
  await assert.rejects(convert({ id, engine: 'marker' }), { code: 'engine not available', status: 409 });
  // A failed conversion: its new version fails with the reason; the document keeps its text.
  const tried = await convert({ id, engine: 'claude' });
  await reader.idle();
  assert.deepEqual(await item(tried.id).then(i => [i.status, i.engine, i.error]), ['failed', null, 'Claude exited with an error']);
  assert.deepEqual(await item(id).then(i => [i.status, i.engine, 'error' in i]), ['ready', 'text', false]);
  assert.equal((await doc(id)).text, before);
  // The failed version has no text: the text layer converts it in place, and clears the reason.
  assert.equal((await convert({ id: tried.id, engine: 'text' })).id, tried.id);
  await reader.idle();
  assert.deepEqual(await item(tried.id).then(i => [i.status, 'error' in i]), ['ready', false]);

  // Timeout path (2026-12-07, flaky-convert): a held fake child and injected timers, not a real
  // sleep + wall-clock bound. Under load the old 700 ms timeout + up to 10 s kill-wait pushed
  // Date.now()-started past 10_000 (failures at 12.7-14.5 s in full npm test runs).
  const timers = [];
  const schedule = (fn, ms) => {
    const handle = { fn, ms };
    timers.push(handle);
    return handle;
  };
  const cancel = handle => {
    const i = timers.indexOf(handle);
    if (i >= 0) timers.splice(i, 1);
  };
  const fire = ms => {
    const i = timers.findIndex(timer => timer.ms === ms);
    assert.ok(i >= 0, `expected a ${ms} ms timer (have ${timers.map(timer => timer.ms).join(',') || 'none'})`);
    const [timer] = timers.splice(i, 1);
    timer.fn();
  };
  const heldSpawn = () => {
    const child = new EventEmitter();
    child.pid = 4242;
    child.stdout = new EventEmitter();
    child.stderr = new EventEmitter();
    child.stdin = new EventEmitter();
    child.stdin.end = () => {};
    return child;
  };
  let killed = false;
  const heldKill = child => {
    killed = true;
    queueMicrotask(() => child.emit('close', null));
  };
  const slow = createEngines({ claude: true, codex: false }, {
    commands: { claude: { file: 'held-claude', args: [] } }, timeouts: { agent: 700 },
    processOptions: { spawn: heldSpawn, killTree: heldKill, setTimeout: schedule, clearTimeout: cancel },
  });
  const pending = slow.claude(articlePdf());
  await until(() => timers.some(timer => timer.ms === 700));
  assert.deepEqual(timers.map(timer => timer.ms), [700], 'only the configured agent timeout is armed');
  fire(700);
  await assert.rejects(pending, { code: 'Claude timed out' });
  assert.equal(killed, true);
  assert.equal(timers.length, 0, 'timeout and kill-wait timers cleared');
});
