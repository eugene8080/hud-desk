import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const appDir = join(root, 'app');
const out = join(root, '.local', 'markets');
const dist = join(out, 'dist');
const readJson = path => JSON.parse(readFileSync(path, 'utf8'));
const { version, min_app_version, min_sdk_version } = readJson(join(appDir, 'app.json'));
const manifest = { ...readJson(join(appDir, 'app.markets.json')), version, min_app_version, min_sdk_version };
const bridgeOrigin = process.env.HUD_MARKETS_BRIDGE_ORIGIN?.trim() || '';
const env = { ...process.env, HUD_MARKETS_BRIDGE_ORIGIN: bridgeOrigin, ORCA_GLASS_BRIDGE_ORIGIN: '', ORCA_GLASS_RELAY_ORIGIN: '' };

function run(bin, args, cwd) {
  const result = spawnSync(process.execPath, [bin, ...args], { cwd, env, stdio: 'inherit' });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`Step failed: ${bin} (exit ${result.status})`);
}

try {
  if (bridgeOrigin) {
    const url = new URL(bridgeOrigin);
    if (url.protocol !== 'https:' || url.origin !== bridgeOrigin) {
      throw new Error('HUD_MARKETS_BRIDGE_ORIGIN must be an HTTPS origin with no path or credentials.');
    }
    const network = manifest.permissions.find(permission => permission.name === 'network');
    network.whitelist.push(bridgeOrigin);
    network.desc += ' Bloomberg connects to your paired HUD Desk bridge on your PC.';
  }
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, 'app.json'), JSON.stringify(manifest, null, 2) + '\n');
  run(join(appDir, 'node_modules/typescript/bin/tsc'), ['--noEmit'], appDir);
  run(join(appDir, 'node_modules/vite/bin/vite.js'), ['build', '--mode', 'markets', '--outDir', dist, '--emptyOutDir'], appDir);
  const cliDir = join(appDir, 'node_modules/@evenrealities/evenhub-cli');
  const { bin } = readJson(join(cliDir, 'package.json'));
  const output = `hud-markets-${version}.ehpk`;
  run(join(cliDir, typeof bin === 'string' ? bin : bin.evenhub),
    ['pack', 'app.json', 'dist', '-o', output, '--sdk-ver', min_sdk_version, '--json'], out);
  console.log(`HUD Markets package: ${join(out, output)}`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
