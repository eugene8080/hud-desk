import { spawnSync } from 'node:child_process';
import { existsSync, realpathSync } from 'node:fs';
import { Agent, get } from 'node:http';
import { resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const healthUrl = 'http://127.0.0.1:8787/healthz';
const service = 'com.quietsignal.orca-glass.bridge';

function runLocal(command, args, visible = false) {
  return spawnSync(command, args, {
    cwd: root, encoding: 'utf8', stdio: visible ? 'inherit' : ['inherit', 'pipe', 'pipe'],
  });
}

async function waitForHealth() {
  // Use a dedicated loopback connection, independent of any environment proxy.
  const agent = new Agent();
  const deadline = Date.now() + 30_000;
  try {
    do {
      const ok = await new Promise(resolve => {
        const request = get(healthUrl, { agent }, response => {
          response.resume();
          resolve(response.statusCode === 200);
        });
        request.setTimeout(2_000, () => request.destroy());
        request.on('error', () => resolve(false));
      });
      if (ok) return true;
      await delay(500);
    } while (Date.now() < deadline);
    return false;
  } finally {
    agent.destroy();
  }
}

export async function updateBridge({
  args = [], run = runLocal, platform = process.platform, uid = process.getuid?.(),
  npmPath = process.env.npm_execpath, hasAppBuild = () => existsSync(resolve(root, 'app/dist/index.html')),
  isThisCheckout = directory => realpathSync(directory) === realpathSync(root),
  checkHealth = waitForHealth, log = console.log,
} = {}) {
  if (args.some(arg => arg !== '--dry-run')) throw new Error('Usage: npm run bridge:update -- [--dry-run]');
  if (args.includes('--dry-run')) {
    log('Dry run. No changes.');
    log('Check for tracked changes, an attached branch and an upstream. Fetch and require a fast-forward.');
    log('Fast-forward to the upstream if it has updates. Report the old and new commits and bridge versions.');
    log('Install root dependencies if package.json or package-lock.json changed.');
    log('If app/dist/index.html exists, install app dependencies when its package files changed and rebuild when app files changed.');
    log(`Restart via scripts/restart-bridge.ps1 on Windows or launchctl kickstart -k on macOS. Check ${healthUrl}.`);
    return;
  }
  if (platform !== 'win32' && platform !== 'darwin') throw new Error('Bridge update supports Windows and macOS.');

  function command(binary, args, { visible = false, allowFailure = false } = {}) {
    const result = run(binary, args, visible);
    if (result.error) throw result.error;
    if (result.status !== 0 && !allowFailure) {
      throw new Error(`${binary} ${args.join(' ')} failed (${result.status ?? result.signal}). ${result.stderr?.trim() ?? ''}`.trim());
    }
    return result.status === 0 ? (result.stdout ?? '') : null;
  }
  const git = (args, options) => command('git', args, options)?.trim() ?? null;
  function requireCleanTree() {
    if (git(['status', '--porcelain=v1', '--untracked-files=no'])) {
      throw new Error('Tracked files have local changes. Commit or move your edits before updating.');
    }
  }
  const readVersion = revision => {
    if (!git(['ls-tree', revision, '--', 'bridge/version.mjs'])) return 'unversioned';
    const source = git(['show', `${revision}:bridge/version.mjs`]);
    const version = /^export const BRIDGE_VERSION = ['"](\d+\.\d+\.\d+)['"];?\r?$/m.exec(source)?.[1];
    if (!version) throw new Error('Could not read BRIDGE_VERSION from bridge/version.mjs.');
    return version;
  };

  requireCleanTree();
  if (!git(['symbolic-ref', '--quiet', '--short', 'HEAD'], { allowFailure: true })) {
    throw new Error('HEAD is detached. Check out the HUD Desk branch before updating.');
  }
  if (!git(['rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{u}'], { allowFailure: true })) {
    throw new Error('This branch has no upstream. Set its tracking branch before updating.');
  }
  const oldHead = git(['rev-parse', 'HEAD']);
  git(['fetch'], { visible: true });
  const upstream = git(['rev-parse', '@{u}']);
  const oldShort = git(['rev-parse', '--short', oldHead]);
  const oldVersion = readVersion(oldHead);
  if (oldHead === upstream) {
    log(`Already up to date at ${oldShort} (bridge ${oldVersion}).`);
    return;
  }
  if (git(['merge-base', '--is-ancestor', oldHead, upstream], { allowFailure: true }) === null) {
    throw new Error('The upstream cannot be reached by a fast-forward. Reconcile the branch before updating.');
  }

  const paths = git(['diff', '--name-only', '-z', '--no-renames', oldHead, upstream, '--']).split('\0');
  if (paths.some(path => /^(?:\.local(?:\/|$)|bridge\/(?:config\.local\.json$|\.token$|\.topic$|\.relay-identity|\.widget-key))/.test(path))) {
    throw new Error('The upstream changes a protected local bridge path. Update stopped.');
  }
  const newVersion = readVersion(upstream);
  const newShort = git(['rev-parse', '--short', upstream]);
  const restartTarget = `gui/${uid}/${service}`;
  if (platform === 'darwin') {
    const job = command('launchctl', ['print', restartTarget], { allowFailure: true });
    const directory = job?.match(/^\s*working directory = (.+)$/m)?.[1]?.trim();
    if (!directory || !isThisCheckout(directory)) {
      throw new Error('The HUD Desk LaunchAgent must be installed for this checkout. See docs/self-host-macos.md.');
    }
  }

  requireCleanTree();
  // Pin the fetched @{u} commit so the fast-forward uses the exact paths checked above.
  git(['merge', '--ff-only', '--no-overwrite-ignore', '--no-autostash', upstream], { visible: true });
  log(`Commit ${oldShort} → ${newShort}. Bridge ${oldVersion} → ${newVersion}.`);

  try {
    const npm = args => {
      if (!npmPath) throw new Error('Run the updater through npm run bridge:update.');
      command(process.execPath, [npmPath, ...args], { visible: true });
    };
    if (paths.includes('package.json') || paths.includes('package-lock.json')) npm(['install', '--omit=dev', '--no-save']);
    // The bridge serves app/dist for browser clients. Even Hub installs carry their own app.
    if (hasAppBuild() && (paths.some(path => path.startsWith('app/')) || paths.includes('LICENSE'))) {
      if (paths.includes('app/package.json') || paths.includes('app/package-lock.json')) {
        npm(['--prefix', 'app', 'install', '--no-save']);
      }
      npm(['--prefix', 'app', 'run', 'build']);
    }

    if (platform === 'win32') {
      command('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', 'scripts/restart-bridge.ps1'], { visible: true });
    } else {
      command('launchctl', ['kickstart', '-k', restartTarget], { visible: true });
    }
    if (!(await checkHealth())) throw new Error(`Bridge health check failed at ${healthUrl}.`);
    log(`Bridge is healthy at ${healthUrl}.`);
  } catch (error) {
    throw new Error(`The checkout was updated to ${newShort}, but setup did not finish. ${error.message} See “Update the bridge” in the self-host guide.`, { cause: error });
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  updateBridge({ args: process.argv.slice(2) }).catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
