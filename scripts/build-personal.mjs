// npm run personal:pack (2026-12-04; docs/personal-build.md). Packs HUD Desk Personal: the same app as the beta
// (built the same way), plus the Dashboard Widget whose endpoints point at Eugene's own bridge, under its own
// package id. Everything it writes is under .local/personal/ (gitignored): the bridge address never enters a
// tracked file, and app/dist (the store build) never gets a widget/ folder.
//
// The bridge origin comes from ORCA_GLASS_PERSONAL_ORIGIN, else .local/personal.json { "origin": "https://..." }.
// Options: --check also asks Even Hub whether the package id is free (evenhub pack --check; no sign-in needed);
// --no-build packs the current app/dist without building it again.
// It never runs evenhub create, upload, promote, testers or login: the coordinator does those after review.
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { join } from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));

export const PERSONAL_PACKAGE_ID = 'com.eugene8080.huddeskpersonal';
export const PERSONAL_NAME = 'HUD Desk Personal';
export const PERSONAL_ICON = 'store/icon/hud-desk-icon.png';
export const TEMPLATE_DIR = join(root, 'personal', 'widget');
const ORIGIN_HINT = 'Set ORCA_GLASS_PERSONAL_ORIGIN, or write .local/personal.json as { "origin": "https://<pc>.<tailnet>.ts.net:8443" } ' +
  '(the bridge address the phone page uses; https, no path).';

// The bridge origin, checked: https, a host, no path, query, fragment or credentials. Throws with a clear message.
export function personalOrigin({ env = process.env, file = join(root, '.local', 'personal.json') } = {}) {
  let value = env.ORCA_GLASS_PERSONAL_ORIGIN?.trim(), from = 'ORCA_GLASS_PERSONAL_ORIGIN';
  if (!value) {
    if (!existsSync(file)) throw new Error(`No bridge origin for HUD Desk Personal. ${ORIGIN_HINT}`);
    let saved;
    try { saved = JSON.parse(readFileSync(file, 'utf8')); }
    catch { throw new Error(`.local/personal.json is not valid JSON. ${ORIGIN_HINT}`); }
    value = typeof saved?.origin === 'string' ? saved.origin.trim() : '';
    from = '.local/personal.json';
    if (!value) throw new Error(`.local/personal.json has no "origin". ${ORIGIN_HINT}`);
  }
  let url;
  try { url = new URL(value); } catch { throw new Error(`${from} is not a URL. ${ORIGIN_HINT}`); }
  // URL.origin drops a default port (:443) and any path; the value must already be exactly that form.
  if (url.protocol !== 'https:' || !url.hostname || url.username || url.password || url.origin !== value) {
    throw new Error(`${from} must be an https origin with no path, e.g. https://bridge.example.test:8443. ${ORIGIN_HINT}`);
  }
  return value;
}

// The Widget manifest with the real endpoints. Even's docs require data.endpoint = data.request.url and
// data.interval = interval.seconds (the legacy fields are kept for upload compatibility); notify is separate.
export function personalManifest(template, origin) {
  const manifest = structuredClone(template);
  const widget = new URL('/api/widget', origin).href, notify = new URL('/api/notify', origin).href;
  manifest.data.endpoint = widget;
  manifest.data.request.url = widget;
  manifest.interval = { seconds: manifest.data.interval };
  manifest.notify = { ...manifest.notify, endpoint: notify };
  return manifest;
}

// app.json of the personal package: the store app's, with its own id and name, same version and SDK floor.
// min_app_version is pinned to 2.5.0 (coordinator, 2026-12-04): Even's widgets skill says Widgets need Even App
// 2.5.0+, and the CLI stamps only the SDK's floor (2.2.10) even with a Widget. A stricter app.json value is kept
// at pack time ('a stricter value in app.json is kept'), so an older Even app is refused at install, not left
// with a Dashboard card that never loads.
// The network whitelist stays as the store app's ([]): evenhub-cli 0.3.1 packs a Widget without it (checked
// 2026-12-04), and the phone page gets its bridge address from the pairing code as the store app does.
export const PERSONAL_MIN_APP_VERSION = '2.5.0';
export function personalAppJson(app) {
  return { ...structuredClone(app), package_id: PERSONAL_PACKAGE_ID, name: PERSONAL_NAME, min_app_version: PERSONAL_MIN_APP_VERSION };
}

function run(args, { cwd, capture = false, env = process.env } = {}) {
  const result = spawnSync(process.execPath, args, { cwd, env, stdio: capture ? ['ignore', 'pipe', 'inherit'] : 'inherit', encoding: 'utf8' });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`Step failed: ${args.slice(0, 2).join(' ')} (exit ${result.status})${capture && result.stdout ? `\n${result.stdout}` : ''}`);
  return result.stdout;
}

// The CLI prints progress lines and, with --json, one JSON object: the last line that parses.
function lastJson(output) {
  for (const line of String(output).trim().split(/\r?\n/).reverse()) {
    try { return JSON.parse(line); } catch { /* a progress line */ }
  }
  throw new Error(`evenhub printed no JSON:\n${output}`);
}

function main(argv) {
  const check = argv.includes('--check'), build = !argv.includes('--no-build');
  const origin = personalOrigin();
  const appDir = join(root, 'app'), out = join(root, '.local', 'personal'), dist = join(out, 'dist');
  const app = JSON.parse(readFileSync(join(appDir, 'app.json'), 'utf8'));
  const cliDir = join(appDir, 'node_modules/@evenrealities/evenhub-cli');
  const cliPackage = JSON.parse(readFileSync(join(cliDir, 'package.json'), 'utf8'));
  if (!/^0\.3\./.test(cliPackage.version)) throw new Error(`evenhub-cli ${cliPackage.version} cannot check Widgets; run npm --prefix app ci (0.3.x).`);
  const cli = join(cliDir, typeof cliPackage.bin === 'string' ? cliPackage.bin : cliPackage.bin.evenhub);

  if (build) {
    // As npm run beta:pack builds it: no bridge or relay origin compiled in (the pairing code carries it).
    const env = { ...process.env, ORCA_GLASS_BRIDGE_ORIGIN: '', ORCA_GLASS_RELAY_ORIGIN: '' };
    run([join(appDir, 'node_modules/typescript/bin/tsc')], { cwd: appDir, env });
    run([join(appDir, 'node_modules/vite/bin/vite.js'), 'build'], { cwd: appDir, env });
  }
  if (existsSync(join(appDir, 'dist', 'widget'))) throw new Error('app/dist has a widget/ folder: the store build must not. Remove it and build again.');

  rmSync(dist, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  cpSync(join(appDir, 'dist'), dist, { recursive: true });
  mkdirSync(join(dist, 'widget'), { recursive: true });
  const template = JSON.parse(readFileSync(join(TEMPLATE_DIR, 'manifest.json'), 'utf8'));
  writeFileSync(join(dist, 'widget', 'manifest.json'), JSON.stringify(personalManifest(template, origin), null, 2) + '\n');
  for (const name of ['layout.json', 'fixture.json']) cpSync(join(TEMPLATE_DIR, name), join(dist, 'widget', name));
  writeFileSync(join(out, 'app.json'), JSON.stringify(personalAppJson(app), null, 2) + '\n');

  const output = `hud-desk-personal-${app.version}.ehpk`;
  const packed = lastJson(run([cli, 'pack', 'app.json', 'dist', '-o', output, '--sdk-ver', app.min_sdk_version, '--json'], { cwd: out, capture: true }));
  console.log(JSON.stringify(packed, null, 2));
  if (check) {
    // evenhub pack --check (0.3.1, observed 2026-12-04): a free id packs and exits 0; a taken one prints
    // 'Package ID is already taken: <id>' and exits 4 (the store id answers so). Its --json has no field for it.
    const result = spawnSync(process.execPath, [cli, 'pack', 'app.json', 'dist', '--check', '--sdk-ver', app.min_sdk_version,
      '-o', join(out, 'check.ehpk')], { cwd: out, encoding: 'utf8' });
    rmSync(join(out, 'check.ehpk'), { force: true });
    const said = `${result.stdout ?? ''}${result.stderr ?? ''}`;
    console.log(result.status === 0 ? `Package id check: ${PERSONAL_PACKAGE_ID} is free (evenhub pack --check exit 0).`
      : /already taken/i.test(said) ? `Package id check: ${PERSONAL_PACKAGE_ID} is TAKEN (exit ${result.status}). It is yours if evenhub create already ran.`
        : `Package id check failed (exit ${result.status}):\n${said.trim()}`);
  }
  console.log([
    `HUD Desk Personal ${app.version}: ${join(out, output)}`,
    `Widget endpoints: ${origin}/api/widget and ${origin}/api/notify (only inside the tailnet).`,
    'Bridge: widget.enabled true in bridge/config.local.json, then a bridge restart (Eugene approves each one).',
    `Not run here: evenhub create ${join('.local', 'personal', output)} --package-id ${PERSONAL_PACKAGE_ID} --name "${PERSONAL_NAME}" --icon ${PERSONAL_ICON} ...`,
  ].join('\n'));
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  try { main(process.argv.slice(2)); }
  catch (error) { console.error(error.message); process.exitCode = 1; }
}
