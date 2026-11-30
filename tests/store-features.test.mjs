// Drift guard for the Even Hub paste texts: store/features.md is the source Eugene opens,
// store/description.txt is the same description kept as the exact portal text, and the
// store/description.<tag>.txt files are its translations into the languages of Even's own app.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { loadI18n } from './load-i18n.mjs';

const fileUrl = path => new URL(`../${path}`, import.meta.url);
// CRLF is read as LF: git stores LF, and a Windows checkout (core.autocrlf) writes CRLF.
const read = path => readFileSync(fileUrl(path), 'utf8').replace(/\r\n/g, '\n');
const block = (text, name) => {
  const match = text.match(new RegExp(`<!-- ${name}:start -->\\n([^]*?)\\n<!-- ${name}:end -->`));
  assert(match, `features.md has a ${name} block`);
  return match[1];
};
// The portal counts characters, not UTF-16 units; spread counts code points.
const length = text => [...text].length;
// Even's app UI languages besides English (docs/growth-options.md, "Where G2 users are").
const LANGUAGES = ['ja', 'zh-Hans', 'zh-Hant', 'ko', 'fr', 'de', 'it', 'es'];
const translations = () => JSON.parse(read('store/translations.json'));

test('store description block matches store/description.txt and fits the portal limit', () => {
  const features = read('store/features.md');
  const description = block(features, 'description');
  assert.equal(read('store/description.txt').trimEnd(), description.trimEnd());
  assert(length(description) <= 2000, `description is ${length(description)} characters`);
});

test('store/translations.json lists the eight languages of the Even app', () => {
  assert.deepEqual([...translations().languages].sort(), [...LANGUAGES].sort());
});

test('every translated description exists, fits the portal limit and keeps the lines and links', () => {
  const english = read('store/description.txt').trimEnd();
  const englishLines = english.split('\n');
  const fixedLines = englishLines.filter(line => /^(?:Source\/setup|Original): /.test(line));
  assert.equal(fixedLines.length, 2, 'the English has a Source/setup line and an Original line');
  const urls = english.match(/https:\/\/\S+/g) ?? [];
  assert(urls.length >= 2, 'the English has its links');
  for (const tag of LANGUAGES) {
    const path = `store/description.${tag}.txt`;
    assert(existsSync(fileUrl(path)), `${path} exists`);
    const text = read(path).trimEnd();
    const lines = text.split('\n');
    assert(length(text) <= 2000, `${path} is ${length(text)} characters`);
    for (const line of fixedLines) assert(lines.includes(line), `${path} keeps the line "${line}"`);
    for (const url of urls) assert(text.includes(url), `${path} keeps ${url}`);
    // Same paragraph structure as the English: as many lines, blank lines in the same places.
    assert.deepEqual(lines.map(line => line === ''), englishLines.map(line => line === ''),
      `${path} has the English description's lines and paragraphs`);
  }
});

test('the translations were made from the current English description', () => {
  const hash = createHash('sha256').update(read('store/description.txt'), 'utf8').digest('hex');
  assert.equal(translations().sourceSha256, hash,
    'store/description.txt changed: re-translate every store/description.<tag>.txt '
    + `(${LANGUAGES.join(', ')}), then write the new sha256 ${hash} into store/translations.json`);
});

test('each store description names the menus, views and modules with the app words of its language', () => {
  const { exports: i18n } = loadI18n();
  // Words the description uses as the app shows them (app/src/i18n/<tag>.ts). Case is ignored: a
  // description writes "barre à gauche" inside a sentence where the menu shows "Barre à gauche".
  const KEYS = ['moduleCoding', 'moduleEmail', 'moduleChat', 'imageViewFit', 'imageViewZoom', 'imageViewRead',
    'imageViewLabels', 'mailFilterLabel', 'chatFilterNetwork', 'backgroundBar', 'backgroundUnderline', 'usageTitle'];
  for (const tag of ['en', ...LANGUAGES]) {
    assert(i18n.LANGS.includes(tag), `the app has a ${tag} dictionary`);
    const words = i18n.dictionaryFor(tag);
    const path = tag === 'en' ? 'store/description.txt' : `store/description.${tag}.txt`;
    const text = read(path).toLocaleLowerCase();
    const has = word => text.includes(word.toLocaleLowerCase());
    for (const key of KEYS) {
      assert(has(words[key]), `${path} uses the app's ${key} "${words[key]}" (re-check it against app/src/i18n/${tag}.ts)`);
    }
    // App brightness: the menu row ('App Brightness: {0}') or the page title; fr and it shorten the row.
    const brightness = [words.brightness.replace(/:\s*\{0\}$/, ''), words.brightnessTitle];
    assert(brightness.some(has), `${path} uses the app's App brightness "${brightness.join('" or "')}"`);
  }
});

test('Paste: other languages names every description file with a tagline within the CLI limit', () => {
  const section = read('store/features.md').split('\n## Paste: other languages\n')[1]?.split('\n## ')[0];
  assert(section, 'features.md has a "Paste: other languages" section');
  // Rows: | Language | `store/description[.<tag>].txt` | tagline |
  const rows = new Map();
  for (const match of section.matchAll(/^\| [^|]+ \| `store\/description(?:\.([\w-]+))?\.txt` \| (.+?) \|$/gm)) {
    rows.set(match[1] ?? 'en', match[2]);
  }
  for (const tag of ['en', ...LANGUAGES]) {
    const tagline = rows.get(tag);
    assert(tagline, `"Paste: other languages" has a row for ${tag}`);
    // evenhub create/update refuse a tagline outside 1..50 characters.
    assert(length(tagline) >= 1 && length(tagline) <= 50, `${tag} tagline is ${length(tagline)} characters`);
  }
});

test('what is new block fits the beta changelog limit and names the current version', () => {
  const features = read('store/features.md');
  const whatsNew = block(features, 'whatsnew');
  assert(length(whatsNew) >= 1 && length(whatsNew) <= 500, `what's new is ${length(whatsNew)} characters`);
  const { version } = JSON.parse(read('app/app.json'));
  assert(whatsNew.startsWith(`${version}:`), `what's new starts with the app.json version ${version}`);
  assert.match(features, new RegExp(`Current beta: \\*\\*${version.replaceAll('.', '\\.')}\\*\\*`));
});
