import { spawn } from 'node:child_process';
import { access, mkdir, mkdtemp } from 'node:fs/promises';
import { createServer } from 'node:net';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const children = [];
let stopping = false;
let failure;

function stop() {
  if (stopping) return;
  stopping = true;
  for (const child of children) {
    if (child.exitCode === null && child.signalCode === null) child.kill();
  }
}

function launch(label, program, args, env) {
  const child = spawn(program, args, { cwd: root, env, stdio: ['ignore', 'inherit', 'inherit'] });
  children.push(child);
  const ended = new Promise(resolve => {
    child.once('error', error => { failure ??= new Error(`${label} could not start (${error.code}).`); });
    child.once('close', (code, signal) => {
      if (!stopping) failure ??= new Error(`${label} exited (${signal ?? code}).`);
      resolve();
    });
  });
  return ended;
}

function checkFree(port) {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once('error', error => reject(new Error(`Port ${port} is unavailable (${error.code}). Choose another port block.`)));
    probe.listen({ host: '127.0.0.1', port, exclusive: true }, () => probe.close(resolve));
  });
}

async function waitFor(label, probe) {
  const deadline = Date.now() + 30000;
  while (Date.now() < deadline && !stopping) {
    if (failure) throw failure;
    if (await probe().catch(() => false)) return;
    await sleep(250);
  }
  if (!stopping) throw new Error(`${label} did not become ready. See the Orca terminal output.`);
}

const local = port => `http://127.0.0.1:${port}`;
const get = url => fetch(url, { signal: AbortSignal.timeout(1500), redirect: 'error' });

async function main() {
  const [rawPort, flag, ...extra] = process.argv.slice(2);
  if (rawPort === '--help' && !flag) {
    console.log(`Usage: node scripts/bug-hunt/start-sim.mjs <automation-port> [--store|--state|--wake|--phone]
Run in a named PowerShell tab in the current Orca worktree. Ctrl+C stops both processes.
Native Demo is the default. --store loads the richer store samples, --state the mutable
Beeper/session fixture, and --wake the simulated Jarvis fixture. --phone serves store samples
through a mock SDK, with no simulator. The app uses port+1 and native WebView CDP uses port+2.
Use disjoint blocks of three ports (for example 19100 and 19103). Requires root and app npm ci.`);
    return;
  }
  const port = Number(rawPort);
  if (!/^\d+$/.test(rawPort ?? '') || port < 1024 || port > 65533 || extra.length
    || (flag && !['--store', '--state', '--wake', '--phone'].includes(flag))) {
    throw new Error('Expected a port from 1024 to 65533 and at most one fixture option. See --help.');
  }
  const phone = flag === '--phone';
  if (!phone && process.platform !== 'win32') throw new Error('Native simulator launch requires Windows. Use --phone.');
  const appPort = port + 1;
  const cdpPort = port + 2;
  const app = local(appPort);
  const url = `${app}/?code=demo&lang=en`;
  const sim = join(root, 'app/node_modules/@evenrealities/sim-win32-x64/bin/evenhub-simulator.exe');
  if (!phone) await access(sim).catch(() => { throw new Error('Simulator missing. Run npm ci --prefix app.'); });
  await Promise.all((phone ? [appPort] : [port, appPort, cdpPort]).map(checkFree));

  const env = { ...process.env, ORCA_GLASS_BRIDGE_ORIGIN: '', ORCA_GLASS_RELAY_ORIGIN: '',
    HUD_PRIVATE_STYLES: '0', STORE_PREVIEW_PORT: String(appPort), ORCA_GLASS_SIM_PORT: String(appPort),
    ORCA_GLASS_SIM_SCENARIO: flag === '--wake' ? 'wake-word' : '', ORCA_GLASS_SIM_APP_ROOT: join(root, 'app'),
    ORCA_GLASS_SIM_MODULE_DELAY: '0', ORCA_GLASS_SIM_TIMING: '0', ORCA_GLASS_SIM_HUNT: '1' };
  const fixture = phone || flag === '--store'
    ? ['scripts/store-preview.mjs', '--bug-hunt', ...(phone ? ['--phone'] : [])]
    : flag ? ['scripts/simulator-fixture.mjs']
      : ['app/node_modules/vite/bin/vite.js', 'app', '--host', '127.0.0.1', '--port', String(appPort), '--strictPort'];
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
  const fixtureClosed = launch('Fixture', process.execPath, fixture, env);
  await waitFor('Fixture', async () => (await get(url)).ok);
  if (stopping) return;
  if (phone) {
    console.log(`Phone fixture ready at ${url}`);
    await fixtureClosed;
  } else {
    const profileDir = join(root, '.local/bug-hunt');
    await mkdir(profileDir, { recursive: true });
    const profile = await mkdtemp(join(profileDir, `webview-${port}-`));
    if (stopping) return;
    const simClosed = launch('Simulator', sim, [url, '--automation-port', String(port), '--no-glow'], {
      ...env, WEBVIEW2_USER_DATA_FOLDER: profile,
      WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${cdpPort}`,
    });
    await waitFor('Simulator automation', async () => (await get(`${local(port)}/api/ping`)).ok);
    await waitFor('Simulator WebView', async () => {
      const targets = await (await get(`${local(cdpPort)}/json/list`)).json();
      return targets.some(target => target.type === 'page' && target.url.startsWith(`${app}/`));
    });
    if (stopping) return;
    console.log(`Simulator ready for ${url}\nAutomation: ${local(port)}\nCDP: ${local(cdpPort)}`);
    await Promise.race([fixtureClosed, simClosed]);
  }
  if (failure) throw failure;
}

try {
  await main();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  stop();
}
