import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  ReleaseAbort, bumpAppJson, bumpReadme, commitMessage, controlCharacters, formatSummary, insertWorklogEntry,
  listingHasVersion, nextPatch, parseKnownFailures, parseReleaseArgs, parseTap, runRelease,
} from '../scripts/release.mjs';

const repo = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const FILES = ['app/app.json', 'README.md', 'bridge/version.mjs', 'app/src/bridge-version.ts', 'CHANGELOG.md',
  'store/features.md', 'docs/worklog.md', 'site/changelog.html', 'app/src/changelog-data.ts'];
const OLD = JSON.parse(repo('app/app.json')).version;
const NEW = nextPatch(OLD);
const TODAY_NOW = new Date(`${new Date().toISOString().slice(0, 10)}T10:00:00Z`);
const TODAY = TODAY_NOW.toISOString().slice(0, 10);
const TAP_OK = '# tests 7\n# pass 7\n# fail 0\n';

/** A scratch tree plus fake git / exec / Even Hub. `script` tweaks behaviour per test. */
function harness(t, script = {}) {
  const root = mkdtempSync(join(tmpdir(), 'hud-release-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, 'app/src/hud-home/styles/private'), { recursive: true });
  writeFileSync(join(root, 'app/src/hud-home/styles/private/x.style.ts'), '');
  const files = new Map(FILES.map(path => [path, repo(path)]));
  const calls = { git: [], exec: [], writes: [], log: [] };
  const listed = { main: new Set(), plus: new Set() };
  const uploadsFail = { main: script.mainUploadFailures ?? 0, plus: script.plusUploadFailures ?? 0 };
  const uploadLands = { main: script.mainUploadLandsDespiteFailure ?? false };
  const deps = {
    root,
    env: { RELEASE_CO_AUTHOR: 'Test Agent <test@example.com>', RELEASE_CLAUDE_SESSION: 'https://example.org/session/1' },
    cliPath: 'cli.js',
    // Today, not a fixed date: during a real release CHANGELOG.md already carries today's entry, and the changelog
    // check refuses an entry dated before it (a pinned 2026-12-18 broke every release from 2026-12-19 on).
    now: () => TODAY_NOW,
    log: line => calls.log.push(line),
    readFile: path => { if (!files.has(path)) throw new Error(`ENOENT ${path}`); return files.get(path); },
    writeFile: (path, text) => { calls.writes.push(path); files.set(path, text); },
    exists: path => files.has(path) || path === 'app/src/hud-home/styles/private',
    fileSize: () => 5 * 1024 * 1024,
    listDir: dir => (dir === 'tests' ? ['a.test.mjs'] : []),
    regenerate: () => [],
    privateRepo: () => null,
    git: args => {
      calls.git.push(args);
      const [cmd, ...rest] = args;
      if (cmd === 'status') return script.status ?? '';
      if (cmd === 'diff' && rest[0] === '--cached') return '';
      if (cmd === 'diff') return script.bridgeDiff ?? '';
      if (cmd === 'rev-parse' && rest[0] === '--abbrev-ref') return 'main';
      if (cmd === 'rev-parse') return 'abc1234';
      if (cmd === 'tag' && rest[0] === '--list') return `${rest[1]}`.replace('*', '');
      if (cmd === 'log') return 'deadbeef';
      return '';
    },
    exec: (command, args) => {
      calls.exec.push([command, ...args]);
      const joined = args.join(' ');
      if (command === 'npx') return { code: script.tscFails ? 1 : 0, stdout: '', stderr: script.tscFails ? 'TS2322' : '' };
      if (command === 'npm') return { code: 0, stdout: '', stderr: '' };
      if (args.includes('--test')) {
        const failing = script.publicFails;
        return { code: failing ? 1 : 0, stdout: failing ? '# tests 7\n# pass 6\n# fail 1\nnot ok 3 - broken thing\n' : TAP_OK, stderr: '' };
      }
      if (args[0] === 'cli.js') {
        const sub = args[1];
        const plus = joined.includes('huddeskplus');
        const bucket = plus ? 'plus' : 'main';
        if (sub === 'self-check') return { code: 0, stdout: 'ok', stderr: '' };
        if (sub === 'ls') return { code: 0, stdout: [...listed[bucket]].join('\n'), stderr: '' };
        if (sub === 'upload') {
          if (uploadsFail[bucket] > 0) {
            uploadsFail[bucket] -= 1;
            if (uploadLands[bucket]) listed[bucket].add(NEW);
            return { code: 1, stdout: '', stderr: 'fetch failed: outcome may be uncertain' };
          }
          listed[bucket].add(NEW);
          return { code: 0, stdout: '', stderr: '' };
        }
        if (sub === 'promote') return { code: 0, stdout: '', stderr: '' };
      }
      return { code: 0, stdout: '', stderr: '' }; // a build step
    },
  };
  return { deps, files, calls, listed };
}

const options = (extra = []) => parseReleaseArgs(['Support row opens the membership page.', '--agent', 'Test Agent 1', '--no-plus', ...extra], {});

test('version arithmetic and argument parsing', () => {
  assert.equal(nextPatch('1.0.419'), '1.0.420');
  assert.throws(() => nextPatch('1.0'), ReleaseAbort);
  const o = parseReleaseArgs(['Hello', 'world', '--dry-run', '--include', 'src\\a.ts'], {});
  assert.equal(o.changelog, 'Hello world');
  assert.deepEqual(o.include, ['src/a.ts']);
  assert.equal(o.plus, true);
  assert.throws(() => parseReleaseArgs(['text'], {}), /Name the agent/);
  assert.equal(parseReleaseArgs(['text'], { RELEASE_AGENT: 'Env Agent' }).agent, 'Env Agent');
  assert.throws(() => parseReleaseArgs(['--agent', 'x'], {}), /changelog/);
  assert.throws(() => parseReleaseArgs(['x', '--bogus'], {}), /Unknown option/);
});

test('file edits move the version only where it appears and fail loudly on a missing anchor', () => {
  assert.equal(bumpAppJson('{"version": "1.0.1"}', '1.0.1', '1.0.2'), '{"version": "1.0.2"}');
  assert.throws(() => bumpAppJson('{"version": "9.9.9"}', '1.0.1', '1.0.2'), /no "version"/);
  assert.match(bumpReadme('the **beta is 1.0.1**', '1.0.1', '1.0.2'), /beta is 1\.0\.2/);
  assert.throws(() => bumpReadme('nothing', '1.0.1', '1.0.2'), /README/);
  const log = 'head\n\n---\n\n2026-12-17 UTC old entry\n';
  assert.equal(insertWorklogEntry(log, 'NEW').split('\n\n')[2], 'NEW');
  assert.throws(() => insertWorklogEntry('no rule', 'x'), /rule/);
});

test('control-character gate covers C0 and C1', () => {
  assert.deepEqual(controlCharacters('ok\t\r\n text'), []);
  assert.deepEqual(controlCharacters(`a${String.fromCharCode(2)}b${String.fromCharCode(0x82)}`), ['U+0002', 'U+0082']);
});

test('TAP and listing parsers', () => {
  const tap = parseTap('ok 1 - a\n  not ok 2 - nested one\nnot ok 3 - top\n# tests 10\n# pass 8\n# fail 2\n');
  assert.deepEqual([tap.tests, tap.pass, tap.fail], [10, 8, 2]);
  assert.deepEqual(tap.failed, ['nested one', 'top']);
  assert.deepEqual([...parseKnownFailures('# c\nA\n\n B \n')], ['A', 'B']);
  assert.equal(listingHasVersion('1.0.419 beta', '1.0.419'), true);
  assert.equal(listingHasVersion('1.0.4190', '1.0.419'), false);
  assert.equal(listingHasVersion('11.0.419', '1.0.419'), false);
});

test('dry run writes nothing, runs no tests and uploads nothing', t => {
  const { deps, files, calls } = harness(t);
  const before = new Map(files);
  const summary = runRelease(options(['--dry-run']), deps);
  assert.equal(summary.dryRun, true);
  assert.equal(summary.version, NEW);
  assert.deepEqual(calls.writes, []);
  assert.deepEqual(calls.exec, []);
  assert.deepEqual([...files], [...before]);
  assert.ok(calls.git.every(args => ['status', 'diff', 'rev-parse', 'tag', 'log'].includes(args[0])), 'no mutating git command');
});

test('app-only release bumps the version, README, changelog and worklog, and leaves the bridge version alone', t => {
  const { deps, files, calls } = harness(t);
  const summary = runRelease(options(), deps);
  assert.equal(summary.bridgeChanged, false);
  assert.match(files.get('app/app.json'), new RegExp(`"version": "${NEW.replace(/\./g, '\\.')}"`));
  assert.match(files.get('README.md'), new RegExp(`beta is ${NEW.replace(/\./g, '\\.')}`));
  assert.match(files.get('CHANGELOG.md'), new RegExp(`## ${NEW.replace(/\./g, '\\.')} — ${TODAY}`));
  assert.equal(files.get('bridge/version.mjs'), repo('bridge/version.mjs'));
  assert.equal(files.get('app/src/bridge-version.ts'), repo('app/src/bridge-version.ts'));
  const worklog = files.get('docs/worklog.md');
  assert.match(worklog, new RegExp(`${TODAY} UTC beta ${NEW.replace(/\./g, '\\.')} \\(bridge unchanged`));
  assert.match(worklog, /public suite 7 tests 7 pass \/ 0 fail/);
  assert.equal(calls.writes.includes('bridge/version.mjs'), false);
});

test('bridge change since the last release bumps both bridge version files to the new version', t => {
  const { deps, files, calls } = harness(t, { bridgeDiff: 'bridge/server.mjs' });
  const summary = runRelease(options(), deps);
  assert.equal(summary.bridgeChanged, true);
  assert.equal(summary.bridge, NEW);
  assert.match(files.get('bridge/version.mjs'), new RegExp(`BRIDGE_VERSION = '${NEW.replace(/\./g, '\\.')}'`));
  assert.match(files.get('app/src/bridge-version.ts'), new RegExp(`LATEST_BRIDGE_VERSION = '${NEW.replace(/\./g, '\\.')}'`));
  assert.ok(calls.exec.some(call => call[0] === 'npm' && call.includes('bridge:restart')), 'bridge restarted');
  assert.equal(summary.bridgeRestart, 'ok');
});

test('a failing public suite aborts before any upload and restores every edited file', t => {
  const { deps, files, calls } = harness(t, { publicFails: true });
  const before = new Map(files);
  assert.throws(() => runRelease(options(), deps), /public suite has 1 failures[^]*broken thing/);
  assert.deepEqual([...files], [...before]);
  assert.equal(calls.exec.some(call => call[1] === 'cli.js'), false, 'no Even Hub command ran');
  assert.equal(calls.git.some(args => ['add', 'commit', 'push'].includes(args[0]) || (args[0] === 'tag' && args[1] !== '--list')), false);
});

test('a tsc failure aborts before the suites and restores files', t => {
  const { deps, files, calls } = harness(t, { tscFails: true });
  const before = new Map(files);
  assert.throws(() => runRelease(options(), deps), /tsc failed/);
  assert.deepEqual([...files], [...before]);
  assert.equal(calls.exec.some(call => call.includes('--test')), false);
});

test('a dirty tree aborts unless the path is passed with --include', t => {
  const dirty = harness(t, { status: ' M app/src/feature.ts' });
  assert.throws(() => runRelease(options(), dirty.deps), /not clean/);
  const included = harness(t, { status: ' M app/src/feature.ts' });
  included.files.set('app/src/feature.ts', 'x');
  runRelease(options(['--include', 'app/src/feature.ts']), included.deps);
  const add = included.calls.git.find(args => args[0] === 'add');
  assert.ok(add.includes('app/src/feature.ts'));
});

test('upload retries only while the listing lacks the version', t => {
  // Two failures, version never lands: third attempt succeeds. Exactly three uploads.
  const retry = harness(t, { mainUploadFailures: 2 });
  runRelease(options(), retry.deps);
  assert.equal(retry.calls.exec.filter(call => call[2] === 'upload').length, 3);

  // One failure, but the version IS listed afterwards: no second upload.
  const landed = harness(t, { mainUploadFailures: 1, mainUploadLandsDespiteFailure: true });
  runRelease(options(), landed.deps);
  assert.equal(landed.calls.exec.filter(call => call[2] === 'upload').length, 1);
  assert.ok(landed.calls.exec.some(call => call[2] === 'promote'), 'promote still runs');

  // Three failures: abort, nothing committed, edits stay (the version may be burned).
  const dead = harness(t, { mainUploadFailures: 5 });
  assert.throws(() => runRelease(options(), dead.deps), /upload failed 3 times/);
  assert.equal(dead.calls.exec.filter(call => call[2] === 'upload').length, 3);
  assert.equal(dead.calls.git.some(args => args[0] === 'commit'), false);
});

test('a version already listed is not built or uploaded again', t => {
  const h = harness(t);
  h.listed.main.add(NEW);
  runRelease(options(), h.deps);
  assert.equal(h.calls.exec.some(call => call[2] === 'upload'), false);
  assert.equal(h.calls.exec.some(call => String(call[1]).endsWith('build-beta.mjs')), false);
  assert.ok(h.calls.exec.some(call => call[2] === 'promote'));
});

test('HUD Desk+ is uploaded after the main package unless --no-plus', t => {
  const h = harness(t);
  runRelease(parseReleaseArgs(['Change.', '--agent', 'Test Agent 1'], {}), h.deps);
  const uploads = h.calls.exec.filter(call => call[2] === 'upload');
  assert.equal(uploads.length, 2);
  assert.ok(uploads[1].includes('com.eugene8080.huddeskplus'));
  assert.ok(uploads[1].some(arg => arg.startsWith('--changelog=')));
  assert.ok(h.calls.exec.some(call => String(call[1]).endsWith('build-beta.mjs') && call.includes('--plus')));
});

test('a Plus failure after the main upload keeps the edits and says how to finish', t => {
  const h = harness(t, { plusUploadFailures: 9 });
  assert.throws(() => runRelease(parseReleaseArgs(['Change.', '--agent', 'A'], {}), h.deps), error => {
    assert.equal(error.uploaded, true);
    assert.match(error.message, /--resume/);
    return true;
  });
  assert.match(h.files.get('app/app.json'), new RegExp(NEW.replace(/\./g, '\\.')));
});

test('commit stages explicit paths only, carries the trailers from the environment, then tags and pushes', t => {
  const h = harness(t);
  const summary = runRelease(options(), h.deps);
  const add = h.calls.git.find(args => args[0] === 'add');
  assert.equal(add[1], '--');
  for (const flag of ['-A', '.', '-u', '--all']) assert.equal(add.includes(flag), false, flag);
  assert.deepEqual(add.slice(2).sort(), ['CHANGELOG.md', 'README.md', 'app/app.json', 'docs/worklog.md', 'store/features.md']);
  const commit = h.calls.git.find(args => args[0] === 'commit');
  assert.equal(commit.includes('-a'), false);
  assert.equal(commit.includes('--'), false, 'no pathspec on commit');
  const trailers = commit[commit.length - 1];
  assert.equal(trailers, 'Agent: Test Agent 1\nCo-Authored-By: Test Agent <test@example.com>\nClaude-Session: https://example.org/session/1');
  assert.ok(h.calls.git.some(args => args[0] === 'tag' && args[1] === `beta-${NEW}`));
  assert.ok(h.calls.git.some(args => args.join(' ') === 'push origin HEAD'));
  assert.ok(h.calls.git.some(args => args.join(' ') === `push origin beta-${NEW}`));
  assert.equal(summary.commit, 'abc1234');
  assert.match(formatSummary(summary), /Release 1\.0\.\d+\n\s+bridge\s+unchanged/);
});

test('commit message and summary carry no hard-coded session or agent', () => {
  const [subject, trailers] = commitMessage({ ctx: { version: '1.0.9', bridge: '1.0.8', bridgeChanged: false },
    options: { changelog: 'Fix.', agent: 'Some Agent', plus: true }, env: {} });
  assert.match(subject, /^Beta 1\.0\.9 \(bridge unchanged 1\.0\.8\): Fix\.; HUD Desk\+ 1\.0\.9/);
  assert.equal(trailers, 'Agent: Some Agent');
});

test('private suite failures are judged against the known list', t => {
  const run = known => {
    const h = harness(t);
    h.deps.listDir = dir => (dir === 'tests' ? ['a.test.mjs'] : dir === 'tests/private-hud' ? ['p.test.mjs'] : []);
    if (known) h.files.set('.local/private-known-failures.txt', known);
    const base = h.deps.exec;
    h.deps.exec = (command, args, extra) => (args.some(arg => String(arg).startsWith('tests/private-hud'))
      ? { code: 1, stdout: '# tests 4\n# pass 3\n# fail 1\nnot ok 2 - golden mismatch\n', stderr: '' }
      : base(command, args, extra));
    return { h, go: () => runRelease(options(), h.deps) };
  };
  assert.throws(run(null).go, /outside .*known-failures[^]*golden mismatch/);
  const ok = run('# baseline\ngolden mismatch\n');
  assert.match(ok.go().tests.privateText, /4 tests 3 pass \/ 1 fail \(1 known\)/);
});
