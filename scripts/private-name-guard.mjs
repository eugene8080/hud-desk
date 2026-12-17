#!/usr/bin/env node
// Private-name guard (Eugene, 2026-12-18). This repo is public; a private feature name must never reach a commit,
// its message or the pushed history from now on (CLAUDE.md, "Public repo").
//
//   node scripts/private-name-guard.mjs staged                     pre-commit: added lines and file names in the index
//   node scripts/private-name-guard.mjs message <message-file>     commit-msg: the message being written
//   node scripts/private-name-guard.mjs range <base> [<head>]      CI: lines added and messages in base..head
//
// The names are never written in a tracked file in readable form (a tracked match would break the rule the guard
// enforces): the built-in list is base64, and more names go one per line into `<git-common-dir>/private-names.txt`,
// a file inside .git that every worktree shares and nothing tracks. Output names the file and line, never the name.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export const BUILT_IN_B64 = ['c2NvdXRlcg=='];
export const NAMES_FILE = 'private-names.txt';

export function decodeBuiltIn() {
  return BUILT_IN_B64.map(value => Buffer.from(value, 'base64').toString('utf8'));
}

/** Built-in names plus the lines of the shared names file (blank lines and # comments ignored), lower-cased. */
export function loadNames(extraText = '') {
  const extra = extraText.split('\n').map(line => line.trim()).filter(line => line && !line.startsWith('#'));
  return [...new Set([...decodeBuiltIn(), ...extra].map(name => name.toLowerCase()))];
}

export function findInText(text, names) {
  const lower = text.toLowerCase();
  return names.some(name => lower.includes(name));
}

/** Parse `git diff -U0` output into [{file, line, text}] for each added line. */
export function addedLines(diff) {
  const found = [];
  let file = '';
  let line = 0;
  for (const raw of diff.split('\n')) {
    if (raw.startsWith('+++ ')) { file = raw.slice(4).replace(/^b\//, ''); continue; }
    const hunk = /^@@ -\d+(?:,\d+)? \+(\d+)/.exec(raw);
    if (hunk) { line = Number(hunk[1]); continue; }
    if (raw.startsWith('+') && !raw.startsWith('+++')) { found.push({ file, line, text: raw.slice(1) }); line += 1; }
  }
  return found;
}

export function scanDiff(diff, names) {
  return addedLines(diff).filter(entry => findInText(entry.text, names)).map(entry => `${entry.file}:${entry.line}`);
}

export function scanPaths(paths, names) {
  return paths.filter(path => findInText(path, names)).map(path => `${path} (file name)`);
}

function git(args, cwd) {
  return execFileSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
}

export function namesFromRepo(cwd) {
  const common = resolve(cwd, git(['rev-parse', '--git-common-dir'], cwd).trim());
  const file = join(common, NAMES_FILE);
  return loadNames(existsSync(file) ? readFileSync(file, 'utf8') : '');
}

export function run(mode, args, cwd = process.cwd()) {
  const names = namesFromRepo(cwd);
  const hits = [];
  if (mode === 'staged') {
    hits.push(...scanPaths(git(['diff', '--cached', '--name-only'], cwd).split('\n').filter(Boolean), names));
    hits.push(...scanDiff(git(['diff', '--cached', '--no-color', '-U0', '--no-ext-diff'], cwd), names));
  } else if (mode === 'message') {
    if (!args[0]) throw new Error('message mode needs the message file path.');
    if (findInText(readFileSync(args[0], 'utf8'), names)) hits.push('commit message');
  } else if (mode === 'range') {
    const [base, head = 'HEAD'] = args;
    if (!base) throw new Error('range mode needs a base commit.');
    hits.push(...scanPaths(git(['diff', '--name-only', `${base}...${head}`], cwd).split('\n').filter(Boolean), names));
    hits.push(...scanDiff(git(['diff', '--no-color', '-U0', '--no-ext-diff', `${base}...${head}`], cwd), names));
    for (const sha of git(['rev-list', `${base}..${head}`], cwd).split('\n').filter(Boolean)) {
      if (findInText(git(['log', '-1', '--format=%B', sha], cwd), names)) hits.push(`commit message of ${sha.slice(0, 10)}`);
    }
  } else {
    throw new Error('Usage: private-name-guard.mjs staged | message <file> | range <base> [<head>]');
  }
  return hits;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  try {
    const [mode, ...args] = process.argv.slice(2);
    const hits = run(mode, args);
    if (hits.length) {
      console.error('Refused: a private feature name is in this change (this repo is public). Replace it with a neutral word.');
      for (const hit of hits) console.error(`  ${hit}`);
      console.error('The names are listed in the built-in guard list and in <git-common-dir>/private-names.txt.');
      process.exitCode = 1;
    }
  } catch (error) {
    console.error(`private-name-guard: ${error.message}`);
    process.exitCode = 2;
  }
}
