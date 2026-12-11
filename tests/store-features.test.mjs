// Drift guard for the Even Hub paste texts: store/features.md is the source Eugene opens,
// store/description.txt is the same description kept as the exact portal text. The listing has
// one description and one tagline (no language choice, Eugene in the portal 2026-11-30); only the
// review release notes are per language.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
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

test('store description block matches store/description.txt and fits the portal limit', () => {
  const features = read('store/features.md');
  const description = block(features, 'description');
  assert.equal(read('store/description.txt').trimEnd(), description.trimEnd());
  assert(length(description) <= 2000, `description is ${length(description)} characters`);
});

test('the store description keeps its source and fork lines', () => {
  const lines = read('store/description.txt').trimEnd().split('\n');
  // Eugene's portal edit of 2026-12-11 lists the repo link bare; the 'Source: ' label is optional, the link is not.
  assert(lines.includes('Source: https://github.com/eugene8080/hud-desk') || lines.includes('https://github.com/eugene8080/hud-desk'),
    'the source repo line');
  assert(lines.includes('Fork of: https://github.com/2ero20ne/orca-glass under MIT License'), 'the Fork of line');
});

test('the store description names the modules with the app words and links the website', () => {
  const { exports: i18n } = loadI18n();
  // Since 2026-12-02 the description is a teaser that links the website for the full feature list (Eugene: "this
  // is just a description to get them excited"; store/features.md, Description). It no longer lists menus and
  // views, so only the module names are checked: as the app shows them (app/src/i18n/en.ts), case ignored.
  const words = i18n.dictionaryFor('en');
  const text = read('store/description.txt').toLocaleLowerCase();
  const has = word => text.includes(word.toLocaleLowerCase());
  for (const key of ['moduleCoding', 'moduleEmail', 'moduleReader']) {
    assert(has(words[key]), `store/description.txt uses the app's ${key} "${words[key]}" (re-check it against app/src/i18n/en.ts)`);
  }
  // Up to the 1.0.133 beta, the published module was named Chat. Feature branches leave
  // the release metadata in place until release, when the listing must name both modules.
  const { version } = JSON.parse(read('app/app.json'));
  const [major, minor, patch] = version.split('.').map(Number);
  const hasAiChat = major > 1 || major === 1 && (minor > 0 || patch > 133);
  for (const label of hasAiChat ? [words.moduleChat, words.moduleAi] : ['Chat']) {
    assert(has(label), `store/description.txt uses the ${version} module label "${label}"`);
  }
  // The website the teaser sends readers to (app/src/share.ts SITE_URL).
  assert(has('https://eugene8080.github.io/hud-desk/'), 'store/description.txt links the website');
});

test('the review release notes cover every language in app.json supported_languages', () => {
  // Even Hub asks for release notes per supported_language when a build is submitted for review
  // (docs/ship/app-submission, 'Release notes'). Format in features.md: '<tag>:', a blank line, a fenced block.
  const section = read('store/features.md').split('\n## Paste: review release notes')[1]?.split('\n## ')[0];
  assert(section, 'features.md has a "Paste: review release notes" section');
  const { supported_languages: languages } = JSON.parse(read('app/app.json'));
  for (const tag of languages) {
    const match = section.match(new RegExp(`^${tag}:\\n\\n\`\`\`\\n([^]*?)\\n\`\`\`$`, 'm'));
    assert(match && match[1].trim(), `a review release note for ${tag}`);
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
