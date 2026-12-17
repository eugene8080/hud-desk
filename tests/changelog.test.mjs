// The user changelog: CHANGELOG.md is the one source; README.md's What's new block, site/changelog.html and
// app/src/changelog-data.ts are generated from it (scripts/changelog.mjs). These tests fail when app/app.json's version
// has no entry, when a generated file is stale, or when the changelog carries private data (the repo is public).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  anchor, APP_COUNT, APP_DATA, compareVersions, inlineHtml, parseChangelog, README, README_COUNT, renderAll,
  renderAppData, renderReadme, renderSitePage, SITE_PAGE, SOURCE, updateReadme, versionRange,
} from '../scripts/changelog.mjs';
import { addEntry, parseAddArgs, updateFeatures, WHATS_NEW_LIMIT } from '../scripts/changelog-add.mjs';
import { assertChangelogEntry } from '../scripts/update-beta.mjs';

// CRLF is read as LF: git stores LF, and a Windows checkout (core.autocrlf) may write CRLF.
const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

const SAMPLE = `# Title

Intro text.

## 1.0.12 — 2026-12-16

- Newest <change> & more.

## 1.0.9–1.0.11 — 2026-12-15

- Folded run.

## 1.0.8 — 2026-12-14 — public release

Published on 2026-12-15. See https://example.org/notes.

- Public item.

## Older versions

See https://example.org/releases.
`;

test('app/app.json\'s version has a CHANGELOG.md entry, and it is the newest', () => {
  const { version } = JSON.parse(read('app/app.json'));
  const { entries } = parseChangelog(read(SOURCE));
  assert(entries.some(entry => entry.versions.includes(version)),
    `${SOURCE} has no entry for ${version}: run npm run changelog:add -- ${version} "<what changed>"`);
  assert.equal(entries[0].version, version, `the newest ${SOURCE} entry is the app.json version ${version}`);
});

test('the generated README block, website page and app data are up to date', () => {
  const outputs = renderAll(read(SOURCE), read(README));
  for (const [path, text] of Object.entries(outputs)) {
    assert.equal(read(path), text, `${path} is out of date: run npm run changelog`);
  }
});

test('store/features.md\'s what\'s new names the newest changelog version', () => {
  const { entries } = parseChangelog(read(SOURCE));
  const note = read('store/features.md').match(/<!-- whatsnew:start -->\n([^]*?)\n<!-- whatsnew:end -->/);
  assert(note, 'store/features.md has a whatsnew block');
  assert(note[1].startsWith(`${entries[0].version}:`), `what's new starts with ${entries[0].version}`);
});

test('CHANGELOG.md is backfilled to the 1.0.233 public release and marks both public releases', () => {
  const { entries } = parseChangelog(read(SOURCE));
  const all = entries.flatMap(entry => entry.versions);
  // Every patch from 1.0.233 to the newest has a heading (alone or in a folded run): nothing skipped silently.
  const newest = entries[0].version;
  assert.deepEqual(all.filter(v => compareVersions(v, '1.0.233') >= 0), versionRange('1.0.233', newest));
  const publics = entries.filter(entry => entry.publicRelease).map(entry => entry.version);
  for (const version of ['1.0.233', '1.0.300']) assert(publics.includes(version), `${version} is marked public`);
  // 1.0.389 removed voice stock lookup; removals are listed as removed.
  assert(entries.find(entry => entry.version === '1.0.389').items.some(item => item.startsWith('Removed:')));
});

test('changelog bullets are short user text', () => {
  const { entries } = parseChangelog(read(SOURCE));
  for (const entry of entries) {
    for (const item of entry.items) {
      assert([...item].length <= 300, `${entry.version}: keep bullets short (${item})`);
      // Internal detail stays out: worker names, file paths, test counts, bridge plumbing.
      assert(!/\bworker\b|\.(?:mjs|ts|md|json)\b|\btests?\b passed|\/api\//i.test(item), `${entry.version}: no internal detail (${item})`);
    }
  }
});

test('the changelog and its generated files hold no private data', () => {
  // This repo is public (CLAUDE.md, 'Public repo: no private data in tracked files').
  const allowedMail = 'quietsignal.apps@gmail.com';
  for (const path of [SOURCE, SITE_PAGE, APP_DATA]) {
    const text = read(path);
    for (const mail of text.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g) || []) {
      assert.equal(mail, allowedMail, `${path}: only the public support address (${mail})`);
    }
    assert(!/\.ts\.net\b/i.test(text), `${path}: no tailnet host name`);
    assert(!/\b(?:\d{1,3}\.){3}\d{1,3}\b/.test(text), `${path}: no IP address`);
    assert(!/\b[A-Z]:[\\/]|%USERPROFILE%|%OneDrive%|\/Users\/|\/home\//i.test(text), `${path}: no local path`);
    assert(!/\bEugene\b/.test(text), `${path}: no personal names`);
  }
});

test('parseChangelog reads single versions, folded runs, public releases and the footer', () => {
  const { entries, footer } = parseChangelog(SAMPLE);
  assert.deepEqual(entries.map(entry => entry.versions), [['1.0.12'], ['1.0.11', '1.0.10', '1.0.9'], ['1.0.8']]);
  assert.deepEqual(entries.map(entry => entry.publicRelease), [false, false, true]);
  assert.deepEqual(entries[2].paragraphs, ['Published on 2026-12-15. See https://example.org/notes.']);
  assert.deepEqual(footer, ['See https://example.org/releases.']);
});

test('parseChangelog rejects bad order, bad headings and empty entries', () => {
  assert.throws(() => parseChangelog('## 1.0.1 — 2026-12-01\n\n- a\n\n## 1.0.2 — 2026-12-02\n\n- b\n'), /newest first/);
  assert.throws(() => parseChangelog('## 1.0.2 — 2026-12-01\n\n- a\n\n## 1.0.1 — 2026-12-02\n\n- b\n'), /dated before/);
  assert.throws(() => parseChangelog('## 1.0.2 - 2026-12-01\n\n- a\n'), /must read/);
  assert.throws(() => parseChangelog('## 1.0.2 — 2026-12-01\n\n## 1.0.1 — 2026-12-01\n\n- b\n'), /no text/);
  assert.throws(() => parseChangelog('## 1.0.2 — 2026-12-01\n\n- a\n  - nested\n'), /unsupported/);
});

test('the website page escapes text, anchors every version and tags public releases', () => {
  const parsed = parseChangelog(SAMPLE);
  const html = renderSitePage(parsed);
  assert(html.includes('Newest &lt;change&gt; &amp; more.'), 'text is escaped');
  for (const version of ['1.0.12', '1.0.11', '1.0.10', '1.0.9', '1.0.8']) {
    assert(html.includes(`id="${anchor(version)}"`), `anchor for ${version}`);
  }
  assert.match(html, /<section class="release public" id="v1-0-8">/);
  assert.match(html, /Public release/);
  assert(html.includes('<a href="https://example.org/notes">https://example.org/notes</a>.'), 'URLs link without the full stop');
  assert.equal(inlineHtml('a "b"'), 'a &quot;b&quot;');
});

test('the README block shows the newest versions and links the full list', () => {
  const { entries } = parseChangelog(SAMPLE);
  const block = renderReadme(entries);
  assert.equal((block.match(/^### /gm) || []).length, Math.min(README_COUNT, entries.length));
  assert.match(block, /### 1\.0\.9–1\.0\.11 \(2026-12-15\)/);
  assert.match(block, /\[CHANGELOG\.md\]\(CHANGELOG\.md\)/);
  assert.throws(() => updateReadme('no markers', entries), /changelog:start/);
});

test('the app data carries every entry and a limit for the recent preview', () => {
  const many = Array.from({ length: APP_COUNT + 4 }, (_, i) => `## 1.0.${100 - i} — 2026-12-16\n\n- Change ${i}.\n`).join('\n');
  const data = renderAppData(parseChangelog(many).entries);
  assert.equal((data.match(/"version":/g) || []).length, APP_COUNT + 4);
  assert(data.includes('"version": "1.0.100"') && data.includes(`"version": "1.0.${100 - APP_COUNT - 3}"`));
  assert(data.includes(`RECENT_CHANGELOG_COUNT = ${APP_COUNT}`));
});

test('changelog-add puts a new version on top and refuses an older or repeated one', () => {
  const options = parseAddArgs(['1.0.13', 'First.', 'Second.\nThird.'], '2026-12-17');
  assert.deepEqual(options.items, ['First.', 'Second.', 'Third.']);
  const next = addEntry(SAMPLE, options);
  const { entries } = parseChangelog(next);
  assert.equal(entries[0].version, '1.0.13');
  assert.deepEqual(entries[0].items, ['First.', 'Second.', 'Third.']);
  assert.throws(() => addEntry(SAMPLE, parseAddArgs(['1.0.7', 'Old.'])), /not newer/);
  assert.throws(() => addEntry(SAMPLE, parseAddArgs(['1.0.12', 'Again.'])), /already has/);
  const replaced = parseChangelog(addEntry(SAMPLE, parseAddArgs(['1.0.12', '--replace', 'Again.'], '2026-12-16'))).entries;
  assert.deepEqual(replaced[0].items, ['Again.']);
  assert.equal(replaced.length, 3);
  const pub = parseChangelog(addEntry(SAMPLE, parseAddArgs(['1.0.13', '--public', 'Out.'], '2026-12-17'))).entries[0];
  assert.equal(pub.publicRelease, true);
  assert.throws(() => parseAddArgs(['1.0.13']), /at least one change/);
  assert.throws(() => parseAddArgs(['latest', 'x']), /version like/);
});

test('changelog-add keeps store/features.md\'s what\'s new and Current beta line in step', () => {
  const features = 'Updated: 2026-12-15. Current beta: **1.0.12**.\n\n<!-- whatsnew:start -->\n1.0.12: old.\n<!-- whatsnew:end -->\n';
  const next = updateFeatures(features, { version: '1.0.13', date: '2026-12-17', items: ['A.', 'B.'] });
  assert.match(next, /Updated: 2026-12-17\. Current beta: \*\*1\.0\.13\*\*/);
  assert.match(next, /<!-- whatsnew:start -->\n1\.0\.13: A\. B\.\n<!-- whatsnew:end -->/);
  assert.throws(() => updateFeatures(features, { version: '1.0.13', date: '2026-12-17', items: ['x'.repeat(WHATS_NEW_LIMIT)] }), /Even Hub takes/);
});

test('beta:update refuses a version that CHANGELOG.md does not name', () => {
  assert.doesNotThrow(() => assertChangelogEntry('1.0.10', SAMPLE));
  assert.throws(() => assertChangelogEntry('1.0.13', SAMPLE), /no entry for 1\.0\.13/);
});
