import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { assertPlusLibrary, evenHubCli, plusManifest, plusPackage } from './plus-release.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const app = join(root, 'app');
const plus = process.argv.includes('--plus');
if (plus) assertPlusLibrary(app);
const mainManifest = JSON.parse(readFileSync(join(app, 'app.json'), 'utf8'));
const manifest = plus ? plusManifest(mainManifest) : mainManifest;
const allowed = manifest.permissions.find(p => p.name === 'network')?.whitelist ?? [];
// No default bridge address in the package (2026-11-30): it would name the developer's PC and tailnet.
// The phone gets its bridge address from the pairing code (eho3 carries it) or the Bridge address field.
const origin = process.env.ORCA_GLASS_BRIDGE_ORIGIN || allowed[0] || '';
const relayOrigin = process.env.ORCA_GLASS_RELAY_ORIGIN || '';
if (origin && (new URL(origin).origin !== origin || !origin.startsWith('https://') || !allowed.includes(origin))) {
  throw new Error('Beta bridge must be an HTTPS origin explicitly listed in app/app.json');
}
if (relayOrigin && (new URL(relayOrigin).origin !== relayOrigin || !relayOrigin.startsWith('https://') || !allowed.includes(relayOrigin))) {
  throw new Error('Beta relay must be an HTTPS origin explicitly listed in app/app.json');
}
const output = join(root, plus ? plusPackage(manifest.version) : `.local/orca-glass-${manifest.version}.ehpk`);
mkdirSync(dirname(output), { recursive: true });
const manifestPath = plus ? join(dirname(output), 'app.json') : 'app.json';
const dist = plus ? join(dirname(output), 'dist') : 'dist';
if (plus) writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');

function run(args) {
  const result = spawnSync(process.execPath, args, {
    cwd: app, stdio: 'inherit',
    env: { ...process.env, ORCA_GLASS_BRIDGE_ORIGIN: origin, ORCA_GLASS_RELAY_ORIGIN: relayOrigin },
  });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`Beta build step failed: ${args[0]} (exit ${result.status})`);
}

// Call Node entrypoints directly so Windows needs no shell argument expansion.
const tsconfig = process.env.HUD_PRIVATE_STYLES === '0' ? 'tsconfig.public.json' : 'tsconfig.json';
run([join(app, 'node_modules/typescript/bin/tsc'), '-p', tsconfig]);
run([join(app, 'node_modules/vite/bin/vite.js'), 'build', ...(plus ? ['--mode', 'plus', '--outDir', dist, '--emptyOutDir'] : [])]);
run([evenHubCli(app), 'pack', manifestPath, dist, '-o', output, '--sdk-ver', manifest.min_sdk_version]);
console.log(`${plus ? manifest.name : 'Beta'} package: ${output}\nBridge: ${origin || 'none in the package (from the pairing code)'}${relayOrigin ? `\nRelay: ${relayOrigin}` : ''}\nPairing credential is entered once on the phone; it is not bundled.`);
