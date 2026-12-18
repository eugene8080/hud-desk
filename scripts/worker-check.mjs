#!/usr/bin/env node
// Worker branches must not touch release version numbers (Eugene, 2026-12-18): only `npm run release` on main
// bumps app/app.json "version", BRIDGE_VERSION and LATEST_BRIDGE_VERSION. Two workers that each bump them conflict at
// every merge, and a bridge version set by a branch that is never released tells self-hosters about an update that
// does not exist.
//
//   node scripts/worker-check.mjs [<base-ref>]     base defaults to origin/main (or main)
//
// It compares the three version values at the merge base with HEAD and exits 1 when any differ. It does nothing on
// main, or when RELEASE_VERSION_BUMP_OK=1 is set. CI runs it on every non-main branch (.github/workflows/test.yml).
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

export const WATCHED = [
  { path: 'app/app.json', read: text => JSON.parse(text).version, label: 'app/app.json "version"' },
  { path: 'bridge/version.mjs', read: text => /BRIDGE_VERSION = '([^']*)'/.exec(text)?.[1], label: 'BRIDGE_VERSION in bridge/version.mjs' },
  { path: 'app/src/bridge-version.ts', read: text => /LATEST_BRIDGE_VERSION = '([^']*)'/.exec(text)?.[1], label: 'LATEST_BRIDGE_VERSION in app/src/bridge-version.ts' },
];

/** `show(ref, path)` returns the file text at a ref or null. Returns the list of changed version labels. */
export function changedVersions(show, base, head = 'HEAD') {
  const changed = [];
  for (const { path, read, label } of WATCHED) {
    const before = show(base, path);
    const after = show(head, path);
    const a = before == null ? null : read(before);
    const b = after == null ? null : read(after);
    if (a !== b) changed.push(`${label}: ${a} -> ${b}`);
  }
  return changed;
}

function main(argv, env = process.env) {
  const git = args => execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  if (env.RELEASE_VERSION_BUMP_OK === '1') return 0;
  const branch = env.GITHUB_REF_NAME || git(['rev-parse', '--abbrev-ref', 'HEAD']);
  if (branch === 'main') return 0;
  const candidates = [argv[0], 'origin/main', 'main'].filter(Boolean);
  let base = null;
  for (const ref of candidates) {
    try { base = git(['merge-base', ref, 'HEAD']); break; } catch { /* try the next ref */ }
  }
  if (!base) {
    console.error('worker-check: no main or origin/main to compare with (CI needs fetch-depth: 0).');
    return 2;
  }
  const show = (ref, path) => { try { return git(['show', `${ref}:${path}`]); } catch { return null; } };
  const changed = changedVersions(show, base);
  if (!changed.length) return 0;
  console.error(`Branch ${branch} changes release version numbers; only npm run release on main may do that:`);
  for (const line of changed) console.error(`  ${line}`);
  console.error('Revert those lines (the coordinator sets them at release). RELEASE_VERSION_BUMP_OK=1 skips this check.');
  return 1;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) process.exitCode = main(process.argv.slice(2));
