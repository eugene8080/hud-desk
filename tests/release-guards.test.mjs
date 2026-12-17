import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { addedLines, decodeBuiltIn, loadNames, scanDiff, scanPaths } from '../scripts/private-name-guard.mjs';
import { changedVersions } from '../scripts/worker-check.mjs';

const repoRoot = fileURLToPath(new URL('../', import.meta.url));
// The private name is never written in a tracked file: take it from the guard's own base64 list.
const [PRIVATE] = decodeBuiltIn();

/** A scratch git repo with the tracked hook files and scripts copied in. */
function scratch(t) {
  const dir = mkdtempSync(join(tmpdir(), 'hud-guards-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const git = (...args) => execFileSync('git', args, { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  git('init', '-q', '-b', 'main');
  git('config', 'user.email', 'test@example.com');
  git('config', 'user.name', 'Test');
  git('config', 'commit.gpgsign', 'false');
  git('config', 'core.autocrlf', 'false');
  mkdirSync(join(dir, 'scripts'));
  mkdirSync(join(dir, '.githooks'));
  for (const file of ['scripts/private-name-guard.mjs', 'scripts/install-hooks.mjs', 'scripts/worker-check.mjs', '.githooks/pre-commit', '.githooks/commit-msg', '.gitattributes']) {
    cpSync(join(repoRoot, file), join(dir, file));
  }
  writeFileSync(join(dir, 'package.json'), '{"type":"module"}\n');
  return { dir, git };
}

test('guard finds the name in added lines, file names and messages, case-insensitively, and prints no name', () => {
  const names = loadNames('Extra Name\n# comment\n');
  assert.deepEqual(names.includes(PRIVATE), true);
  assert.deepEqual(names.includes('extra name'), true);
  const diff = ['+++ b/docs/a.md', '@@ -1,2 +1,3 @@', ' context', `+safe line`, `+Mentions ${PRIVATE.toUpperCase()} here`, `-removed ${PRIVATE}`].join('\n');
  assert.deepEqual(addedLines(diff).map(entry => `${entry.file}:${entry.line}`), ['docs/a.md:1', 'docs/a.md:2']);
  assert.deepEqual(scanDiff(diff, names), ['docs/a.md:2']);
  assert.deepEqual(scanPaths([`docs/${PRIVATE}-notes.md`, 'docs/ok.md'], names), [`docs/${PRIVATE}-notes.md (file name)`]);
});

test('the tracked tree does not contain the private name in readable form (guard files included)', () => {
  const files = execFileSync('git', ['ls-files', 'scripts', 'tests/release-guards.test.mjs', '.githooks', '.github'], { cwd: repoRoot, encoding: 'utf8' })
    .split('\n').filter(Boolean);
  for (const file of files) assert.equal(readFileSync(join(repoRoot, file), 'utf8').toLowerCase().includes(PRIVATE), false, file);
});

test('installed hooks refuse a commit with the name in the diff or the message, and accept a clean one', t => {
  const { dir, git } = scratch(t);
  const install = spawnSync(process.execPath, ['scripts/install-hooks.mjs'], { cwd: dir, encoding: 'utf8' });
  assert.equal(install.status, 0, install.stderr);
  assert.equal(git('config', '--get', 'core.hooksPath'), '.githooks');

  writeFileSync(join(dir, 'clean.txt'), 'nothing private\n');
  git('add', 'clean.txt');
  git('commit', '-q', '-m', 'Clean commit');

  writeFileSync(join(dir, 'leak.txt'), `a ${PRIVATE} leak\n`);
  git('add', 'leak.txt');
  const diffRefusal = spawnSync('git', ['commit', '-m', 'Innocent message'], { cwd: dir, encoding: 'utf8' });
  assert.notEqual(diffRefusal.status, 0, 'the diff is refused');
  assert.match(diffRefusal.stderr, /leak\.txt:1/);
  assert.equal(diffRefusal.stderr.toLowerCase().includes(PRIVATE), false, 'the output never repeats the name');
  git('reset', '-q', 'leak.txt');

  writeFileSync(join(dir, 'ok.txt'), 'fine\n');
  git('add', 'ok.txt');
  const messageRefusal = spawnSync('git', ['commit', '-m', `About ${PRIVATE}`], { cwd: dir, encoding: 'utf8' });
  assert.notEqual(messageRefusal.status, 0, 'the message is refused');
  assert.match(messageRefusal.stderr, /commit message/);
  git('commit', '-q', '-m', 'Fine message');
});

test('a second worktree shares the hooks through core.hooksPath and the names file in the common git dir', t => {
  const { dir, git } = scratch(t);
  spawnSync(process.execPath, ['scripts/install-hooks.mjs'], { cwd: dir });
  git('add', '-A'); // scratch repo only: seed its first commit
  git('commit', '-q', '--no-verify', '-m', 'seed');
  const worktree = `${dir}-wt`;
  t.after(() => rmSync(worktree, { recursive: true, force: true }));
  git('worktree', 'add', '-q', '-b', 'topic', worktree);
  writeFileSync(join(worktree, 'extra.txt'), 'has zebra-codename inside\n');
  writeFileSync(join(dir, '.git', 'private-names.txt'), 'zebra-codename\n');
  execFileSync('git', ['add', 'extra.txt'], { cwd: worktree });
  const refused = spawnSync('git', ['commit', '-m', 'x'], { cwd: worktree, encoding: 'utf8' });
  assert.notEqual(refused.status, 0);
  assert.match(refused.stderr, /extra\.txt:1/);
});

test('range mode (CI) scans added lines and messages between two commits', t => {
  const { dir, git } = scratch(t);
  writeFileSync(join(dir, 'a.txt'), 'one\n');
  git('add', '-A');
  git('commit', '-q', '--no-verify', '-m', 'base');
  const base = git('rev-parse', 'HEAD');
  writeFileSync(join(dir, 'a.txt'), `one\ntwo ${PRIVATE}\n`);
  git('commit', '-q', '--no-verify', '-am', 'second');
  const run = spawnSync(process.execPath, ['scripts/private-name-guard.mjs', 'range', base, 'HEAD'], { cwd: dir, encoding: 'utf8' });
  assert.equal(run.status, 1);
  assert.match(run.stderr, /a\.txt:2/);
  const clean = spawnSync(process.execPath, ['scripts/private-name-guard.mjs', 'range', base, base], { cwd: dir, encoding: 'utf8' });
  assert.equal(clean.status, 0);
});

test('worklog.md merge=union keeps both entries when two branches prepend at the same place', t => {
  const { dir, git } = scratch(t);
  mkdirSync(join(dir, 'docs'));
  const head = '# Log\n\n---\n\n';
  writeFileSync(join(dir, 'docs/worklog.md'), `${head}2026-12-17 UTC old entry\n`);
  git('add', '-A');
  git('commit', '-q', '--no-verify', '-m', 'seed');
  git('checkout', '-q', '-b', 'worker-a');
  writeFileSync(join(dir, 'docs/worklog.md'), `${head}2026-12-18 UTC entry from A\n\n2026-12-17 UTC old entry\n`);
  git('commit', '-q', '--no-verify', '-am', 'a');
  git('checkout', '-q', 'main');
  git('checkout', '-q', '-b', 'worker-b');
  writeFileSync(join(dir, 'docs/worklog.md'), `${head}2026-12-18 UTC entry from B\n\n2026-12-17 UTC old entry\n`);
  git('commit', '-q', '--no-verify', '-am', 'b');
  git('checkout', '-q', 'main');
  git('merge', '-q', '--no-edit', 'worker-a');
  git('merge', '-q', '--no-edit', 'worker-b'); // would stop with a conflict without the union rule
  const merged = readFileSync(join(dir, 'docs/worklog.md'), 'utf8');
  assert.match(merged, /entry from A/);
  assert.match(merged, /entry from B/);
  assert.equal(merged.includes('<<<<<<<'), false);
});

test('worker-check reports a changed app version, BRIDGE_VERSION or LATEST_BRIDGE_VERSION and nothing else', () => {
  const files = {
    base: { 'app/app.json': '{"version":"1.0.1","x":1}', 'bridge/version.mjs': "export const BRIDGE_VERSION = '1.0.1';", 'app/src/bridge-version.ts': "export const LATEST_BRIDGE_VERSION = '1.0.1';" },
    same: { 'app/app.json': '{"version":"1.0.1","x":2}', 'bridge/version.mjs': "export const BRIDGE_VERSION = '1.0.1';", 'app/src/bridge-version.ts': "export const LATEST_BRIDGE_VERSION = '1.0.1';" },
    bumped: { 'app/app.json': '{"version":"1.0.2"}', 'bridge/version.mjs': "export const BRIDGE_VERSION = '1.0.2';", 'app/src/bridge-version.ts': "export const LATEST_BRIDGE_VERSION = '1.0.2';" },
  };
  const show = (ref, path) => files[ref][path] ?? null;
  assert.deepEqual(changedVersions(show, 'base', 'same'), [], 'other app.json fields may change');
  assert.equal(changedVersions(show, 'base', 'bumped').length, 3);
});

test('worker-check script fails a branch that bumps the bridge version and passes main', t => {
  const { dir, git } = scratch(t);
  mkdirSync(join(dir, 'app/src'), { recursive: true });
  mkdirSync(join(dir, 'bridge'));
  writeFileSync(join(dir, 'app/app.json'), '{"version":"1.0.1"}\n');
  writeFileSync(join(dir, 'bridge/version.mjs'), "export const BRIDGE_VERSION = '1.0.1';\n");
  writeFileSync(join(dir, 'app/src/bridge-version.ts'), "export const LATEST_BRIDGE_VERSION = '1.0.1';\n");
  git('add', '-A');
  git('commit', '-q', '--no-verify', '-m', 'base');
  git('checkout', '-q', '-b', 'worker');
  writeFileSync(join(dir, 'bridge/version.mjs'), "export const BRIDGE_VERSION = '1.0.2';\n");
  git('commit', '-q', '--no-verify', '-am', 'worker bumps');
  const env = { ...process.env, GITHUB_REF_NAME: '' };
  const fail = spawnSync(process.execPath, ['scripts/worker-check.mjs'], { cwd: dir, encoding: 'utf8', env });
  assert.equal(fail.status, 1);
  assert.match(fail.stderr, /BRIDGE_VERSION in bridge\/version\.mjs: 1\.0\.1 -> 1\.0\.2/);
  const allowed = spawnSync(process.execPath, ['scripts/worker-check.mjs'], { cwd: dir, encoding: 'utf8', env: { ...env, RELEASE_VERSION_BUMP_OK: '1' } });
  assert.equal(allowed.status, 0);
  git('checkout', '-q', 'main');
  assert.equal(spawnSync(process.execPath, ['scripts/worker-check.mjs'], { cwd: dir, encoding: 'utf8', env }).status, 0);
});
