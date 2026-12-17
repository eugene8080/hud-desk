#!/usr/bin/env node
// Point git at the tracked hooks in .githooks/ (private-name guard). Run once per clone: `npm run hooks:install`.
// core.hooksPath lives in the shared repository config, so every worktree of this clone uses the hooks.
// It also creates <git-common-dir>/private-names.txt (extra names, one per line; the built-in name needs no entry).
import { execFileSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { NAMES_FILE } from './private-name-guard.mjs';

const HOOKS = ['pre-commit', 'commit-msg'];

export function installHooks(root) {
  const git = args => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
  for (const hook of HOOKS) {
    const path = join(root, '.githooks', hook);
    if (!existsSync(path)) throw new Error(`Missing tracked hook ${path}.`);
    try { chmodSync(path, 0o755); } catch { /* Windows has no execute bit; Git for Windows runs the hook through sh anyway. */ }
  }
  git(['config', 'core.hooksPath', '.githooks']);
  const common = resolve(root, git(['rev-parse', '--git-common-dir']));
  mkdirSync(common, { recursive: true });
  const names = join(common, NAMES_FILE);
  if (!existsSync(names)) writeFileSync(names, '# Extra private names for scripts/private-name-guard.mjs, one per line (the built-in name needs no entry).\n', 'utf8');
  return { hooksPath: git(['config', '--get', 'core.hooksPath']), namesFile: names };
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  try {
    const result = installHooks(dirname(dirname(fileURLToPath(import.meta.url))));
    console.log(`core.hooksPath = ${result.hooksPath}; extra names file: ${result.namesFile}`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
