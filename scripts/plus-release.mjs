import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { assertBridgeVersion, assertChangelogEntry, parseBetaArgs } from './update-beta.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const app = join(root, 'app');
export const PLUS_PACKAGE_ID = 'com.eugene8080.huddeskplus';
export const PLUS_NAME = 'HUD Desk+';
export const PLUS_TAGLINE = 'Supporter beta with premium HUD styles';
export const plusManifest = manifest => ({ ...manifest, package_id: PLUS_PACKAGE_ID, name: PLUS_NAME });
export const plusPackage = version => `.local/plus/hud-desk-plus-${version}.ehpk`;

export function assertPlusLibrary(appDir, env = process.env) {
  const folder = join(appDir, 'src/hud-home/styles/private');
  if (env.HUD_PRIVATE_STYLES === '0' || !existsSync(folder)
    || !readdirSync(folder, { withFileTypes: true }).some(entry => entry.isFile() && entry.name.endsWith('.style.ts'))) {
    throw new Error('HUD Desk+ requires the linked private style library and HUD_PRIVATE_STYLES enabled. See docs/supporters.md.');
  }
}

export function evenHubCli(appDir = app) {
  const manifestFile = join(appDir, 'node_modules/@evenrealities/evenhub-cli/package.json');
  const { bin } = JSON.parse(readFileSync(manifestFile, 'utf8'));
  return join(dirname(manifestFile), typeof bin === 'string' ? bin : bin.evenhub);
}

export function updatePlus({ args, appDir = app, env = process.env, run = command =>
  execFileSync(process.execPath, command, { cwd: dirname(appDir), env, stdio: 'inherit' }) }) {
  assertPlusLibrary(appDir, env);
  const { bridgeUnchanged, changelog } = parseBetaArgs(args, 'plus');
  const version = JSON.parse(readFileSync(join(appDir, 'app.json'), 'utf8')).version;
  assertBridgeVersion({ appVersion: version, bridgeUnchanged });
  assertChangelogEntry(version, readFileSync(join(dirname(appDir), 'CHANGELOG.md'), 'utf8'));
  const cli = evenHubCli(appDir);
  // Ownership check before uploading. Both write commands carry the explicit Plus target.
  run([cli, 'self-check']);
  run([cli, 'ls', PLUS_PACKAGE_ID]);
  run([join(root, 'scripts/build-beta.mjs'), '--plus']);
  run([cli, 'upload', plusPackage(version), '--package-id', PLUS_PACKAGE_ID, `--changelog=${changelog}`]);
  run([cli, 'promote', version, '--to', 'beta', '--package-id', PLUS_PACKAGE_ID]);
  run([cli, 'ls', PLUS_PACKAGE_ID]);
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  try {
    const [operation, ...args] = process.argv.slice(2);
    if (operation === 'create') {
      const { version } = JSON.parse(readFileSync(join(app, 'app.json'), 'utf8'));
      console.log(`evenhub create "${plusPackage(version)}" --package-id ${PLUS_PACKAGE_ID} --name "${PLUS_NAME}" --tagline "${PLUS_TAGLINE}" --icon store/icon/hud-desk-icon.png`);
    } else if (operation === 'update') {
      updatePlus({ args });
    } else {
      throw new Error('Use npm run plus:create or npm run plus:update -- "<changelog>".');
    }
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
