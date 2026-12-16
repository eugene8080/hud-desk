#!/usr/bin/env node
// Release step: add one version to CHANGELOG.md, then regenerate the README block, site/changelog.html and the phone
// app's bundled copy (scripts/changelog.mjs), and make store/features.md's "Paste: what's new" block and its
// "Current beta" line name the same version. CLAUDE.md, "Release policy", runs this before `npm run beta:update`.
//
//   node scripts/changelog-add.mjs 1.0.395 "First change." "Second change."
//   node scripts/changelog-add.mjs 1.0.395 --public "Published on Even Hub ..."   (a public release)
//   options: --date YYYY-MM-DD (default: today, UTC)  --replace (rewrite an existing top entry)
//
// Each text argument is one bullet (a newline inside one argument also starts a new bullet). Write for users: plain
// words, at most two sentences a bullet, no worker names, file paths, test counts or private names.
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { compareVersions, parseChangelog, SOURCE, writeAll } from './changelog.mjs';

const FEATURES = 'store/features.md';
// The Even Hub build note limit (scripts/update-beta.mjs parseBetaArgs; tests/store-features.test.mjs).
export const WHATS_NEW_LIMIT = 500;
export const BULLET_LIMIT = 300;

/** Parse the command line. Throws with a usage line on a bad call. */
export function parseAddArgs(args, today = new Date().toISOString().slice(0, 10)) {
  const usage = 'Usage: node scripts/changelog-add.mjs <1.0.NNN> [--public] [--replace] [--date YYYY-MM-DD] "<change>" ["<change>" ...]';
  let date = today;
  let publicRelease = false;
  let replace = false;
  const rest = [];
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (arg === '--public') publicRelease = true;
    else if (arg === '--replace') replace = true;
    else if (arg === '--date') date = args[(i += 1)] ?? '';
    else rest.push(arg);
  }
  const [version, ...texts] = rest;
  if (!/^\d+\.\d+\.\d+$/.test(version ?? '')) throw new Error(`${usage}\nThe first argument must be a version like 1.0.395.`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error(`${usage}\n--date must be YYYY-MM-DD.`);
  const items = texts.flatMap(text => text.split(/\r?\n/)).map(text => text.replace(/^\s*-\s+/, '').trim()).filter(Boolean);
  if (items.length === 0) throw new Error(`${usage}\nGive at least one change.`);
  for (const item of items) {
    if ([...item].length > BULLET_LIMIT) throw new Error(`A change is ${[...item].length} characters; keep each under ${BULLET_LIMIT}: ${item}`);
  }
  return { version, date, publicRelease, replace, items };
}

/** CHANGELOG.md with the new version on top (or the top entry rewritten with --replace). */
export function addEntry(markdown, { version, date, publicRelease, replace, items }) {
  const { entries } = parseChangelog(markdown);
  const top = entries[0];
  const heading = `## ${version} — ${date}${publicRelease ? ' — public release' : ''}`;
  const block = `${heading}\n\n${items.map(item => `- ${item}`).join('\n')}\n\n`;
  const lines = markdown.replace(/\r\n/g, '\n');
  const start = lines.search(/^## \d+\.\d+\.\d+/m);
  if (start < 0) throw new Error(`${SOURCE} has no version heading to add above`);
  if (entries.some(entry => entry.versions.includes(version))) {
    if (!replace || top.version !== version || top.versions.length !== 1) {
      throw new Error(`${SOURCE} already has ${version}. Use --replace to rewrite the newest entry.`);
    }
    const next = lines.slice(start).search(/\n## /);
    const end = next < 0 ? lines.length : start + next + 1;
    return parseAndReturn(lines.slice(0, start) + block + lines.slice(end));
  }
  if (top && compareVersions(version, top.version) <= 0) throw new Error(`${version} is not newer than ${top.version}, the newest entry in ${SOURCE}`);
  return parseAndReturn(lines.slice(0, start) + block + lines.slice(start));
}

// Parse the result once more, so a bad entry fails here and not in the test run.
function parseAndReturn(markdown) {
  parseChangelog(markdown);
  return markdown;
}

/** store/features.md with the what's-new block and the Current beta line naming this version. */
export function updateFeatures(features, { version, date, items }) {
  const note = `${version}: ${items.join(' ')}`;
  if ([...note].length > WHATS_NEW_LIMIT) {
    throw new Error(`The what's-new note is ${[...note].length} characters; Even Hub takes ${WHATS_NEW_LIMIT}. Shorten the changes.`);
  }
  const text = features.replace(/\r\n/g, '\n');
  const block = /<!-- whatsnew:start -->\n[^]*?\n<!-- whatsnew:end -->/;
  if (!block.test(text)) throw new Error(`${FEATURES} has no whatsnew block`);
  const current = /Updated: \d{4}-\d{2}-\d{2}\. Current beta: \*\*\d+\.\d+\.\d+\*\*/;
  if (!current.test(text)) throw new Error(`${FEATURES} has no 'Updated: <date>. Current beta: **<version>**' line`);
  return text
    .replace(block, () => `<!-- whatsnew:start -->\n${note}\n<!-- whatsnew:end -->`)
    .replace(current, () => `Updated: ${date}. Current beta: **${version}**`);
}

function main(args) {
  const root = new URL('../', import.meta.url);
  const read = path => readFileSync(new URL(path, root), 'utf8').replace(/\r\n/g, '\n');
  const options = parseAddArgs(args);
  const { version: appVersion } = JSON.parse(read('app/app.json'));
  if (appVersion !== options.version) {
    console.warn(`Note: app/app.json is ${appVersion}; the changelog entry is ${options.version}. tests/changelog.test.mjs needs an entry for the app.json version.`);
  }
  writeFileSync(new URL(SOURCE, root), addEntry(read(SOURCE), options), 'utf8');
  writeFileSync(new URL(FEATURES, root), updateFeatures(read(FEATURES), options), 'utf8');
  const changed = writeAll(root);
  console.log(`Added ${options.version} to ${SOURCE}; updated ${[FEATURES, ...changed].join(', ')}.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
