#!/usr/bin/env node
// One-command beta release (Eugene, 2026-12-18): replaces the coordinator's hand-run step list.
//
//   npm run release -- "<user changelog text>" [--worklog "<technical entry>"] [--dry-run] [--no-plus]
//     [--agent "Claude Opus 5"] [--include <path> ...] [--resume] [--no-restart] [--no-push]
//   npm run release -- --record-known-failures        (writes the private-suite baseline, releases nothing)
//
// Order: preflight -> edits (version, README, CHANGELOG and its outputs, bridge version) -> control-character gate ->
// tsc -> public suite (0 failures) -> private suite (only failures outside the known list) -> worklog entry ->
// upload main, then HUD Desk+ (each: check, then retry only when `evenhub ls` lacks the version) -> commit explicit
// paths -> tag beta-<version> -> push branch, tag, private repo -> bridge restart when bridge/ changed -> summary.
// Anything that fails before the first upload restores the files it edited and uploads nothing.
//
// Commit trailers come from the command line or the environment, never from this file:
//   --agent / RELEASE_AGENT          "Agent: <provider> <model>"   (required: a release commit must be traceable)
//   RELEASE_CO_AUTHOR                "Co-Authored-By: <value>"     (optional)
//   RELEASE_CLAUDE_SESSION           "Claude-Session: <value>"     (optional)
//
// Every side effect goes through the `deps` object, so tests/release.test.mjs runs the whole flow with fakes.
import { existsSync, readFileSync, writeFileSync, realpathSync, statSync, readdirSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { addEntry, parseAddArgs, updateFeatures } from './changelog-add.mjs';
import { writeAll } from './changelog.mjs';
import { PLUS_PACKAGE_ID, assertPlusLibrary, evenHubCli, plusPackage } from './plus-release.mjs';
import { assertBridgeVersion, assertChangelogEntry } from './update-beta.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
export const TAG_PREFIX = 'beta-';
export const MAX_ATTEMPTS = 3;
export const PUBLIC_TEST_ARGS = ['--test', '--test-concurrency=4', '--test-timeout=120000'];
export const KNOWN_FAILURES_FILE = '.local/private-known-failures.txt';
// Files scripts/changelog.mjs regenerates from CHANGELOG.md (README.md is edited by this script too).
export const CHANGELOG_OUTPUTS = ['site/changelog.html', 'app/src/changelog-data.ts'];
const WORKLOG_RULE = '\n---\n\n';

export class ReleaseAbort extends Error {
  constructor(message, { uploaded = false } = {}) {
    super(message);
    this.uploaded = uploaded;
  }
}

// ---------------------------------------------------------------- pure helpers

export function nextPatch(version) {
  const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(version ?? '');
  if (!match) throw new ReleaseAbort(`Cannot read the version "${version}" (expected 1.0.NNN).`);
  return `${match[1]}.${match[2]}.${Number(match[3]) + 1}`;
}

export function parseReleaseArgs(argv, env = {}) {
  const options = { dryRun: false, plus: true, restart: true, push: true, resume: false, recordKnownFailures: false,
    worklog: '', include: [], agent: env.RELEASE_AGENT ?? '', changelog: '' };
  const words = [];
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--dry-run') options.dryRun = true;
    else if (arg === '--no-plus') options.plus = false;
    else if (arg === '--no-restart') options.restart = false;
    else if (arg === '--no-push') options.push = false;
    else if (arg === '--resume') options.resume = true;
    else if (arg === '--record-known-failures') options.recordKnownFailures = true;
    else if (arg === '--worklog' || arg === '--agent' || arg === '--include') {
      const value = argv[(i += 1)];
      if (!value) throw new ReleaseAbort(`${arg} needs a value.`);
      if (arg === '--include') options.include.push(value.replace(/\\/g, '/'));
      else options[arg.slice(2)] = value;
    } else if (arg.startsWith('--')) throw new ReleaseAbort(`Unknown option ${arg}.`);
    else words.push(arg);
  }
  options.changelog = words.join(' ').trim();
  if (!options.recordKnownFailures) {
    // The upload note limit is the same 500 characters update-beta.mjs enforces.
    if (!options.changelog || [...options.changelog].length > 500) {
      throw new ReleaseAbort('Give the user changelog as 1-500 characters: npm run release -- "What changed"');
    }
    if (!options.dryRun && !options.agent.trim()) {
      throw new ReleaseAbort('Name the agent for the commit trailer: --agent "Claude Opus 5" or RELEASE_AGENT.');
    }
  }
  return options;
}

/** C0 and C1 control characters (CLAUDE.md global rule): tab, LF and CR are allowed. */
export function controlCharacters(text) {
  const found = [];
  for (const char of text) {
    const code = char.codePointAt(0);
    if (code < 9 || (code > 13 && code < 32) || (code >= 0x7f && code <= 0x9f)) found.push(`U+${code.toString(16).padStart(4, '0')}`);
  }
  return found;
}

export function bumpAppJson(text, from, to) {
  const next = text.replace(`"version": "${from}"`, `"version": "${to}"`);
  if (next === text) throw new ReleaseAbort(`app/app.json has no "version": "${from}".`);
  return next;
}

export function bumpReadme(text, from, to) {
  const next = text.replace(`**beta is ${from}**`, `**beta is ${to}**`);
  if (next === text) throw new ReleaseAbort(`README.md has no "**beta is ${from}**".`);
  return next;
}

export function bumpBridgeVersion(text, to) {
  const next = text.replace(/(BRIDGE_VERSION = ')\d+\.\d+\.\d+(')/, `$1${to}$2`);
  if (!/BRIDGE_VERSION = '/.test(text)) throw new ReleaseAbort('The bridge version file has no BRIDGE_VERSION line.');
  return next;
}

export function bumpAppBridgeVersion(text, to) {
  if (!/LATEST_BRIDGE_VERSION = '/.test(text)) throw new ReleaseAbort('app/src/bridge-version.ts has no LATEST_BRIDGE_VERSION line.');
  return text.replace(/(LATEST_BRIDGE_VERSION = ')\d+\.\d+\.\d+(')/, `$1${to}$2`);
}

export function insertWorklogEntry(text, entry) {
  // Windows checkouts may hold CRLF: find the rule in either form and write the entry with the file's own line ending.
  const rule = /(\r?\n)---\r?\n\r?\n/.exec(text);
  if (!rule) throw new ReleaseAbort('docs/worklog.md has no "---" rule to insert under.');
  const eol = rule[1];
  const cut = rule.index + rule[0].length;
  return `${text.slice(0, cut)}${entry}${eol}${eol}${text.slice(cut)}`;
}

export function defaultWorklog({ date, version, bridge, bridgeChanged, changelog, tests, plus }) {
  const bridgeText = bridgeChanged ? `bridge ${bridge}` : `bridge unchanged, ${bridge}`;
  const plusText = plus ? ' HUD Desk+ updated (built with the private library).' : ' HUD Desk+ not updated (--no-plus).';
  return `${date} UTC beta ${version} (${bridgeText}): ${changelog}${plusText} Checked: tsc, public suite `
    + `${tests.public.tests} tests ${tests.public.pass} pass / ${tests.public.fail} fail; private suite ${tests.privateText}.`;
}

/** Parse `node --test --test-reporter=tap` output: totals and the names of failed tests. */
export function parseTap(output) {
  const count = name => Number(new RegExp(`^# ${name} (\\d+)`, 'm').exec(output)?.[1] ?? NaN);
  const failed = new Set();
  for (const line of output.split(/\r?\n/)) {
    const match = /^\s*not ok \d+ - (.+?)(?:\s+# (?:SKIP|TODO).*)?$/.exec(line);
    if (match && !/# (SKIP|TODO)/.test(line)) failed.add(match[1].trim());
  }
  return { tests: count('tests'), pass: count('pass'), fail: count('fail'), failed: [...failed] };
}

export function parseKnownFailures(text) {
  return new Set(text.split(/\r?\n/).map(line => line.trim()).filter(line => line && !line.startsWith('#')));
}

/** Does `evenhub ls` output name this version? Whole-token match, so 1.0.41 never matches 1.0.419. */
export function listingHasVersion(output, version) {
  return new RegExp(`(^|[^\\d.])${version.replace(/\./g, '\\.')}(?![\\d]|\\.\\d)`).test(output);
}

// ---------------------------------------------------------------- real dependencies

export function realDeps(rootDir = root) {
  const exec = (command, args, { cwd = rootDir, env, capture = true } = {}) => {
    // Windows: npm and npx are .cmd shims, which Node only runs through a shell (spawnSync 'npx' gives ENOENT, and a
    // .cmd without a shell gives EINVAL). Only these two fixed-argument commands take the shell route; everything
    // else (node, git, evenhub through node) still runs without a shell, so user text is never shell-parsed.
    const shim = process.platform === 'win32' && (command === 'npm' || command === 'npx');
    const result = spawnSync(shim ? `${command}.cmd` : command, args, { cwd, env: { ...process.env, ...env }, encoding: 'utf8',
      maxBuffer: 512 * 1024 * 1024, stdio: capture ? ['ignore', 'pipe', 'pipe'] : 'inherit', shell: shim });
    return { code: result.status ?? 1, stdout: result.stdout ?? '', stderr: result.stderr ?? result.error?.message ?? '' };
  };
  return {
    root: rootDir,
    env: process.env,
    now: () => new Date(),
    log: line => console.log(line),
    // trimEnd only: the first column of `git status --porcelain` can be a space.
    git: args => execFileSync('git', args, { cwd: rootDir, encoding: 'utf8' }).trimEnd(),
    exec,
    readFile: rel => readFileSync(join(rootDir, rel), 'utf8'),
    writeFile: (rel, text) => writeFileSync(join(rootDir, rel), text, 'utf8'),
    exists: rel => existsSync(join(rootDir, rel)),
    fileSize: rel => { try { return statSync(join(rootDir, rel)).size; } catch { return null; } },
    listDir: rel => { try { return readdirSync(join(rootDir, rel)); } catch { return []; } },
    regenerate: () => writeAll(pathToFileURL(rootDir.endsWith('/') || rootDir.endsWith('\\') ? rootDir : `${rootDir}/`)),
    privateRepo: () => {
      // The private style library is a link into its own git repository (docs/supporters.md); resolve it.
      const link = join(rootDir, 'app/src/hud-home/styles/private');
      if (!existsSync(link)) return null;
      try {
        const top = execFileSync('git', ['-C', realpathSync(link), 'rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim();
        return realpathSync(top) === realpathSync(rootDir) ? null : top;
      } catch { return null; }
    },
    privateGit: (top, args) => execFileSync('git', ['-C', top, ...args], { encoding: 'utf8' }).trim(),
  };
}

// ---------------------------------------------------------------- stages

function say(deps, line) { deps.log(line); }

/** Version, last-release reference and bridge decision. Pure reads. */
export function plan(options, deps) {
  const manifest = JSON.parse(deps.readFile('app/app.json'));
  const current = manifest.version;
  const version = options.resume ? current : nextPatch(current);
  const previous = options.resume ? deps.git(['tag', '--list', `${TAG_PREFIX}*`, '--sort=-v:refname']).split(/\r?\n/)
    .map(tag => tag.replace(TAG_PREFIX, '')).find(tag => tag && tag !== version) ?? '' : current;
  // The last release: its tag, else the newest commit that changed app/app.json (every release commit does).
  const tagged = previous && deps.git(['tag', '--list', `${TAG_PREFIX}${previous}`]);
  const lastRelease = tagged ? `${TAG_PREFIX}${previous}` : deps.git(['log', '-1', '--format=%H', 'HEAD', '--', 'app/app.json']);
  const bridgeNow = /BRIDGE_VERSION = '(\d+\.\d+\.\d+)'/.exec(deps.readFile('bridge/version.mjs'))?.[1];
  if (!bridgeNow) throw new ReleaseAbort('Cannot read BRIDGE_VERSION from bridge/version.mjs.');
  let bridgeChanged;
  if (options.resume) bridgeChanged = bridgeNow === version;
  else {
    const committed = lastRelease ? deps.git(['diff', '--name-only', lastRelease, 'HEAD', '--', 'bridge/']) : 'unknown';
    const included = options.include.some(path => path.startsWith('bridge/'));
    bridgeChanged = Boolean(committed) || included;
  }
  return { manifest, current, version, lastRelease, bridgeNow, bridgeChanged,
    bridge: bridgeChanged ? version : bridgeNow, tag: `${TAG_PREFIX}${version}` };
}

export function preflight(options, deps) {
  const status = deps.git(['status', '--porcelain', '--untracked-files=all']).split(/\r?\n/).filter(Boolean);
  const allowed = new Set(options.include);
  const stray = status.filter(line => !allowed.has(line.slice(3).replace(/\\/g, '/').replace(/^"|"$/g, '')));
  if (!options.resume && stray.length) {
    throw new ReleaseAbort(`The working tree is not clean; commit it or pass --include <path> for each file that belongs to this release:\n${stray.join('\n')}`);
  }
  if (deps.git(['diff', '--cached', '--name-only'])) throw new ReleaseAbort('Something is already staged; unstage it first.');
  const branch = deps.git(['rev-parse', '--abbrev-ref', 'HEAD']);
  if (branch === 'HEAD') throw new ReleaseAbort('HEAD is detached; check out the branch to release from.');
  for (const path of options.include) {
    if (!deps.exists(path)) throw new ReleaseAbort(`--include ${path}: no such file.`);
  }
  return branch;
}

/** Compute every edit as {path: newText}. Writes nothing. */
export function computeEdits(options, ctx, deps, worklogEntry = null) {
  const date = deps.now().toISOString().slice(0, 10);
  const edits = new Map();
  const set = (path, text) => edits.set(path, text);
  const items = options.changelog.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  set('app/app.json', bumpAppJson(deps.readFile('app/app.json'), ctx.current, ctx.version));
  set('README.md', bumpReadme(deps.readFile('README.md'), ctx.current, ctx.version));
  const entryArgs = { version: ctx.version, date, publicRelease: false, replace: false, items };
  parseAddArgs([ctx.version, ...items], date); // same validation as the CLI (length limits)
  set('CHANGELOG.md', addEntry(deps.readFile('CHANGELOG.md').replace(/\r\n/g, '\n'), entryArgs));
  set('store/features.md', updateFeatures(deps.readFile('store/features.md'), entryArgs));
  if (ctx.bridgeChanged) {
    set('bridge/version.mjs', bumpBridgeVersion(deps.readFile('bridge/version.mjs'), ctx.version));
    set('app/src/bridge-version.ts', bumpAppBridgeVersion(deps.readFile('app/src/bridge-version.ts'), ctx.version));
  }
  if (worklogEntry) set('docs/worklog.md', insertWorklogEntry(deps.readFile('docs/worklog.md'), worklogEntry));
  return { edits, date };
}

export function assertNoControlCharacters(files, deps) {
  for (const [path, text] of files) {
    const found = controlCharacters(text);
    if (found.length) throw new ReleaseAbort(`${path} contains control characters (${[...new Set(found)].join(', ')}).`);
  }
  return files.length;
}

/** Run the test suites. Returns counts; throws ReleaseAbort on a failure. */
export function runChecks(options, ctx, deps) {
  const tsc = deps.exec('npx', ['--prefix', 'app', 'tsc', '-p', 'app', '--noEmit']);
  if (tsc.code !== 0) throw new ReleaseAbort(`tsc failed:\n${(tsc.stdout + tsc.stderr).slice(-2000)}`);
  const pub = deps.exec(process.execPath, [...PUBLIC_TEST_ARGS, '--test-reporter=tap', ...deps.listDir('tests').filter(name => name.endsWith('.test.mjs')).map(name => `tests/${name}`)]);
  const publicResult = parseTap(pub.stdout);
  if (!(publicResult.tests > 0)) throw new ReleaseAbort(`The public suite produced no result:\n${(pub.stdout + pub.stderr).slice(-2000)}`);
  if (pub.code !== 0 || publicResult.fail !== 0) {
    throw new ReleaseAbort(`The public suite has ${publicResult.fail} failures (must be 0):\n${publicResult.failed.join('\n')}`);
  }
  let privateText = 'skipped (no tests/private-hud)';
  const privateFiles = deps.listDir('tests/private-hud').filter(name => name.endsWith('.test.mjs'));
  if (privateFiles.length) {
    const known = deps.exists(KNOWN_FAILURES_FILE) ? parseKnownFailures(deps.readFile(KNOWN_FAILURES_FILE)) : new Set();
    const run = deps.exec(process.execPath, ['--test', '--test-reporter=tap', ...privateFiles.map(name => `tests/private-hud/${name}`)],
      { env: { HUD_PRIVATE_STYLES: '1' } });
    const result = parseTap(run.stdout);
    if (!(result.tests > 0)) throw new ReleaseAbort(`The private suite produced no result:\n${(run.stdout + run.stderr).slice(-2000)}`);
    const unexpected = result.failed.filter(name => !known.has(name));
    if (unexpected.length) throw new ReleaseAbort(`The private suite has failures outside ${KNOWN_FAILURES_FILE}:\n${unexpected.join('\n')}`);
    privateText = `${result.tests} tests ${result.pass} pass / ${result.fail} fail (${result.fail} known)`;
  }
  return { public: publicResult, privateText };
}

/** `evenhub ls` for a package; returns the text. A failing ls aborts the caller's attempt. */
function listing(deps, cli, packageId, appDir) {
  const result = deps.exec(process.execPath, [cli, 'ls', packageId], { cwd: appDir });
  if (result.code !== 0) throw new ReleaseAbort(`evenhub ls ${packageId} failed: ${(result.stderr || result.stdout).trim()}`);
  return result.stdout + result.stderr;
}

/**
 * Upload one package and promote it to beta. Retry only when the listing proves the version is missing:
 * "fetch failed ... outcome may be uncertain" can mean the upload went through.
 */
export function publishPackage({ deps, cli, appDir, packageId, version, uploadArgs, buildArgs, label }) {
  const run = args => deps.exec(process.execPath, args, { cwd: appDir });
  const self = run([cli, 'self-check']);
  if (self.code !== 0) throw new ReleaseAbort(`${label}: evenhub self-check failed: ${(self.stderr || self.stdout).trim()}`);
  if (listingHasVersion(listing(deps, cli, packageId, appDir), version)) {
    say(deps, `${label}: ${version} is already on Even Hub; skipping build and upload.`);
  } else {
    const build = run(buildArgs);
    if (build.code !== 0) throw new ReleaseAbort(`${label}: build failed:\n${(build.stdout + build.stderr).slice(-2000)}`);
    for (let attempt = 1; ; attempt += 1) {
      const upload = run([cli, 'upload', ...uploadArgs]);
      if (upload.code === 0) break;
      const there = listingHasVersion(listing(deps, cli, packageId, appDir), version);
      say(deps, `${label}: upload attempt ${attempt} failed (${(upload.stderr || upload.stdout).trim().slice(0, 200)}); version ${there ? 'IS' : 'is NOT'} listed.`);
      if (there) break; // the upload landed even though the client reported failure
      if (attempt >= MAX_ATTEMPTS) throw new ReleaseAbort(`${label}: upload failed ${MAX_ATTEMPTS} times and ${version} is not listed.`);
    }
  }
  for (let attempt = 1; ; attempt += 1) {
    const promote = run([cli, 'promote', version, '--to', 'beta', '--package-id', packageId]);
    if (promote.code === 0) break;
    say(deps, `${label}: promote attempt ${attempt} failed: ${(promote.stderr || promote.stdout).trim().slice(0, 200)}`);
    if (attempt >= MAX_ATTEMPTS) throw new ReleaseAbort(`${label}: promote failed ${MAX_ATTEMPTS} times; ${version} is uploaded but not on the beta channel.`, { uploaded: true });
  }
  if (!listingHasVersion(listing(deps, cli, packageId, appDir), version)) {
    throw new ReleaseAbort(`${label}: ${version} is not listed after upload and promote.`, { uploaded: true });
  }
  say(deps, `${label}: ${version} uploaded, promoted to beta and listed.`);
}

export function commitMessage({ ctx, options, env }) {
  const bridge = ctx.bridgeChanged ? `bridge ${ctx.bridge}` : `bridge unchanged ${ctx.bridge}`;
  const plus = options.plus ? `; HUD Desk+ ${ctx.version} (built with the private library)` : '';
  const trailers = [`Agent: ${options.agent.trim()}`];
  if (env.RELEASE_CO_AUTHOR) trailers.push(`Co-Authored-By: ${env.RELEASE_CO_AUTHOR}`);
  if (env.RELEASE_CLAUDE_SESSION) trailers.push(`Claude-Session: ${env.RELEASE_CLAUDE_SESSION}`);
  return [`Beta ${ctx.version} (${bridge}): ${options.changelog.split(/\r?\n/)[0]}${plus}.`, trailers.join('\n')];
}

// ---------------------------------------------------------------- orchestration

export function runRelease(options, deps) {
  const env = deps.env ?? {};
  const summary = { uploaded: false };
  const originals = new Map();
  const restore = () => {
    for (const [path, text] of originals) deps.writeFile(path, text);
  };
  const write = (path, text) => {
    if (!originals.has(path)) originals.set(path, deps.readFile(path));
    deps.writeFile(path, text);
  };

  const branch = preflight(options, deps);
  const ctx = plan(options, deps);
  Object.assign(summary, { version: ctx.version, bridge: ctx.bridge, bridgeChanged: ctx.bridgeChanged, branch, tag: ctx.tag });
  say(deps, `Release ${ctx.current} -> ${ctx.version}${options.resume ? ' (resume)' : ''}; bridge ${ctx.bridgeChanged ? `CHANGED -> ${ctx.version}` : `unchanged ${ctx.bridgeNow}`}; last release ${ctx.lastRelease}.`);

  // Dry run: validate every edit in memory (the changelog parse, the anchors, the control-character gate) and stop.
  const draft = options.resume ? { edits: new Map(), date: deps.now().toISOString().slice(0, 10) } : computeEdits(options, ctx, deps, 'dry-run');
  assertNoControlCharacters([...draft.edits], deps);
  if (options.plus) assertPlusLibrary(join(deps.root, 'app'), env);
  if (options.dryRun) {
    say(deps, `Dry run: would edit ${[...draft.edits.keys()].join(', ')}; nothing written, no tests, no upload, no git changes.`);
    summary.dryRun = true;
    return summary;
  }

  try {
    if (!options.resume) {
      const { edits } = computeEdits(options, ctx, deps, null);
      for (const path of CHANGELOG_OUTPUTS) if (deps.exists(path)) originals.set(path, deps.readFile(path));
      for (const [path, text] of edits) write(path, text);
      deps.regenerate();
    }
    assertChangelogEntry(ctx.version, deps.readFile('CHANGELOG.md'));
    assertBridgeVersion({ appVersion: ctx.version, bridgeVersion: ctx.bridge, bridgeUnchanged: !ctx.bridgeChanged, runGit: args => deps.git(args) });
    summary.tests = runChecks(options, ctx, deps);
  } catch (error) {
    // Nothing is uploaded yet: put every edited file back.
    restore();
    throw error;
  }

  // The worklog entry names the test counts, so it is written once the suites have passed.
  const checked = `Checked: tsc, public suite ${summary.tests.public.tests} tests ${summary.tests.public.pass} pass / ${summary.tests.public.fail} fail; private suite ${summary.tests.privateText}.`;
  try {
    if (!options.resume) {
      const technical = options.worklog.trim();
      const entry = technical
        ? `${draft.date} UTC beta ${ctx.version} (bridge ${ctx.bridgeChanged ? ctx.bridge : `unchanged, ${ctx.bridge}`}): ${technical} ${checked}`
        : defaultWorklog({ date: draft.date, version: ctx.version, bridge: ctx.bridge, bridgeChanged: ctx.bridgeChanged,
          changelog: options.changelog.split(/\r?\n/)[0].trim(), plus: options.plus, tests: summary.tests });
      write('docs/worklog.md', insertWorklogEntry(deps.readFile('docs/worklog.md'), entry));
    }
    const edited = [...originals.keys()].filter(path => deps.exists(path));
    assertNoControlCharacters(edited.map(path => [path, deps.readFile(path)]), deps);
  } catch (error) {
    restore();
    throw error;
  }

  // Uploads. After the first one a failure leaves the edits in place: the version is spent.
  const appDir = join(deps.root, 'app');
  const cli = deps.cliPath ?? evenHubCli(appDir);
  const manifest = JSON.parse(deps.readFile('app/app.json'));
  const mainPackage = join(deps.root, '.local', `orca-glass-${ctx.version}.ehpk`);
  publishPackage({ deps, cli, appDir, packageId: manifest.package_id, version: ctx.version, label: 'HUD Desk',
    buildArgs: [join(deps.root, 'scripts/build-beta.mjs')],
    uploadArgs: [mainPackage, '--package-id', manifest.package_id, '-m', options.changelog] });
  summary.uploaded = true;
  summary.mainSize = deps.fileSize(`.local/orca-glass-${ctx.version}.ehpk`);
  if (options.plus) {
    try {
      publishPackage({ deps, cli, appDir, packageId: PLUS_PACKAGE_ID, version: ctx.version, label: 'HUD Desk+',
        buildArgs: [join(deps.root, 'scripts/build-beta.mjs'), '--plus'],
        uploadArgs: [join(deps.root, plusPackage(ctx.version)), '--package-id', PLUS_PACKAGE_ID, `--changelog=${options.changelog}`] });
    } catch (error) {
      error.uploaded = true;
      error.message += `\nHUD Desk ${ctx.version} is already uploaded and the edits stay in the working tree. Finish with: npm run release -- --resume "<same changelog>" --agent "<agent>"`;
      throw error;
    }
    summary.plusSize = deps.fileSize(plusPackage(ctx.version));
  }

  // Commit explicit paths only; the index was empty at the start, so these are the only staged files.
  const resumed = options.resume ? deps.git(['status', '--porcelain', '--untracked-files=all']).split(/\r?\n/).filter(Boolean).map(line => line.slice(3).replace(/\\/g, '/')) : [];
  const changed = [...originals].filter(([path, before]) => deps.exists(path) && deps.readFile(path) !== before).map(([path]) => path);
  const paths = [...new Set([...changed, ...resumed, ...options.include])].filter(path => deps.exists(path));
  deps.git(['add', '--', ...paths]);
  const [subject, trailers] = commitMessage({ ctx, options, env });
  deps.git(['commit', '-m', subject, '-m', trailers]);
  summary.commit = deps.git(['rev-parse', '--short', 'HEAD']);
  summary.paths = paths;
  deps.git(['tag', ctx.tag]);

  const problems = [];
  if (options.push) {
    for (const args of [['push', 'origin', 'HEAD'], ['push', 'origin', ctx.tag]]) {
      try { deps.git(args); } catch (error) { problems.push(`git ${args.join(' ')} failed: ${error.message.split('\n')[0]}`); }
    }
    const top = deps.privateRepo?.();
    if (top) {
      try {
        const ahead = Number(deps.privateGit(top, ['rev-list', '--count', '@{u}..HEAD']));
        if (ahead > 0) { deps.privateGit(top, ['push']); summary.privatePushed = ahead; } else summary.privatePushed = 0;
      } catch (error) { problems.push(`private repo push failed: ${error.message.split('\n')[0]}`); }
    }
  }
  if (ctx.bridgeChanged && options.restart) {
    const restart = deps.exec('npm', ['run', 'bridge:restart']);
    summary.bridgeRestart = restart.code === 0 ? 'ok' : 'FAILED';
    if (restart.code !== 0) problems.push(`npm run bridge:restart failed: ${(restart.stderr || restart.stdout).trim().slice(-300)}`);
  }
  summary.problems = problems;
  return summary;
}

export function formatSummary(s) {
  const kb = bytes => (bytes == null ? 'n/a' : `${(bytes / 1024 / 1024).toFixed(1)} MB`);
  const lines = [
    `Release ${s.version}${s.dryRun ? ' (DRY RUN)' : ''}`,
    `  bridge   ${s.bridgeChanged ? `changed -> ${s.bridge}` : `unchanged ${s.bridge}`}${s.bridgeRestart ? `; restart ${s.bridgeRestart}` : ''}`,
  ];
  if (s.tests) {
    lines.push(`  tests    public ${s.tests.public.tests} (${s.tests.public.pass} pass / ${s.tests.public.fail} fail); private ${s.tests.privateText}`);
  }
  if (s.mainSize != null || s.plusSize != null) lines.push(`  sizes    HUD Desk ${kb(s.mainSize)}; HUD Desk+ ${kb(s.plusSize)}`);
  if (s.commit) lines.push(`  commit   ${s.commit} on ${s.branch}, tag ${s.tag}${s.privatePushed ? `; private repo pushed ${s.privatePushed} commit(s)` : ''}`);
  for (const problem of s.problems ?? []) lines.push(`  PROBLEM  ${problem}`);
  return lines.join('\n');
}

export function recordKnownFailures(deps) {
  const files = deps.listDir('tests/private-hud').filter(name => name.endsWith('.test.mjs'));
  if (!files.length) throw new ReleaseAbort('There is no tests/private-hud folder to record.');
  const run = deps.exec(process.execPath, ['--test', '--test-reporter=tap', ...files.map(name => `tests/private-hud/${name}`)], { env: { HUD_PRIVATE_STYLES: '1' } });
  const result = parseTap(run.stdout);
  const header = `# Private-suite failures accepted by npm run release (recorded ${deps.now().toISOString().slice(0, 10)}). Gitignored: .local/.\n`;
  deps.writeFile(KNOWN_FAILURES_FILE, `${header}${result.failed.join('\n')}\n`);
  return result;
}

function main(argv) {
  const deps = realDeps();
  try {
    const options = parseReleaseArgs(argv, process.env);
    if (options.recordKnownFailures) {
      const result = recordKnownFailures(deps);
      console.log(`Recorded ${result.failed.length} known failure(s) in ${KNOWN_FAILURES_FILE}.`);
      return;
    }
    const summary = runRelease(options, deps);
    console.log(formatSummary(summary));
    if (summary.problems?.length) process.exitCode = 2;
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    console.error(error.uploaded ? 'STOPPED AFTER AN UPLOAD: the version is spent; see the message above.' : 'Aborted. Nothing was uploaded; any edited file was restored.');
    process.exitCode = 1;
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) main(process.argv.slice(2));
