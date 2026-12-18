import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { join } from 'node:path';
import { BRIDGE_VERSION } from '../bridge/version.mjs';
import { parseChangelog } from './changelog.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const git = args => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();

export function assertBridgeVersion({ appVersion, bridgeVersion = BRIDGE_VERSION, bridgeUnchanged = false, runGit = git }) {
  if (bridgeUnchanged) return;
  const stamp = runGit(['log', '-1', '--format=%H', 'HEAD', '--', 'bridge/version.mjs']);
  // Include staged and unstaged changes: the beta is built before the release commit.
  const changed = !stamp || runGit(['diff', '--name-only', stamp, '--', 'bridge/'])
    || runGit(['ls-files', '--others', '--exclude-standard', '--', 'bridge/']);
  if (changed && bridgeVersion !== appVersion) {
    throw new Error(`Bridge files changed. Bump BRIDGE_VERSION in bridge/version.mjs and LATEST_BRIDGE_VERSION in app/src/bridge-version.ts to ${appVersion}. Use --bridge-unchanged only for edits self-hosters can skip.`);
  }
}

// The user changelog (CHANGELOG.md) must name the version before it is uploaded: README, website and the app's
// What's new are generated from it (scripts/changelog-add.mjs adds the entry and regenerates them).
export function assertChangelogEntry(appVersion, markdown) {
  const { entries } = parseChangelog(markdown);
  if (!entries.some(entry => entry.versions.includes(appVersion))) {
    throw new Error(`CHANGELOG.md has no entry for ${appVersion}. Run: npm run changelog:add -- ${appVersion} "<what changed>"`);
  }
}

export function parseBetaArgs(args, variant = 'beta') {
  const bridgeUnchanged = args.includes('--bridge-unchanged');
  const changelog = args.filter(arg => arg !== '--bridge-unchanged').join(' ').trim();
  if (!changelog || changelog.length > 500) {
    throw new Error(`Supply a changelog of 1–500 characters: npm run ${variant}:update -- "What changed"`);
  }
  return { bridgeUnchanged, changelog };
}

function main(args) {
  const { bridgeUnchanged, changelog } = parseBetaArgs(args);
  const app = join(root, 'app');
  const manifest = JSON.parse(readFileSync(join(app, 'app.json'), 'utf8'));
  assertBridgeVersion({ appVersion: manifest.version, bridgeUnchanged });
  assertChangelogEntry(manifest.version, readFileSync(join(root, 'CHANGELOG.md'), 'utf8'));
  const pkg = join(app, 'node_modules/@evenrealities/evenhub-cli');
  const cli = JSON.parse(readFileSync(join(pkg, 'package.json'), 'utf8'));
  const executable = join(pkg, typeof cli.bin === 'string' ? cli.bin : cli.bin.evenhub);
  const run = args => execFileSync(process.execPath, args, { cwd: app, stdio: 'inherit' });
  // Authentication and ownership must succeed before uploading any new build.
  run([executable, 'self-check']);
  run([executable, 'ls', manifest.package_id]);
  run([join(root, 'scripts/build-beta.mjs')]);
  run([executable, 'upload', join(root, '.local', `orca-glass-${manifest.version}.ehpk`),
    '--package-id', manifest.package_id, '-m', changelog]);
  run([executable, 'promote', manifest.version, '--to', 'beta', '--package-id', manifest.package_id]);
  run([executable, 'ls', manifest.package_id]);
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) main(process.argv.slice(2));
