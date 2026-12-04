import test from 'node:test';
import assert from 'node:assert/strict';
import { updateBridge } from '../scripts/update-bridge.mjs';
import { assertBridgeVersion, parseBetaArgs } from '../scripts/update-beta.mjs';

function updater({ blocked, paths = ['bridge/server.mjs'], appBuild = false, platform = 'win32',
  healthy = true, launchAgentMatches = true } = {}) {
  const events = [];
  const logs = [];
  const old = '1111111';
  const next = blocked === 'current' ? old : '2222222';
  const service = 'gui/501/com.quietsignal.orca-glass.bridge';
  const success = (stdout = '') => ({ status: 0, stdout });
  const failure = () => ({ status: 1 });
  const run = (command, args) => {
    events.push(command === process.execPath ? args.join(' ') : [command, ...args].join(' '));
    if (command === process.execPath || command === 'powershell.exe') return success();
    if (command === 'launchctl') {
      assert.equal(args.at(-1), service);
      return success(args[0] === 'print' ? '\tworking directory = /some/hud-desk\n' : '');
    }
    assert.equal(command, 'git');
    switch (args[0]) {
      case 'status': return success(blocked === 'dirty' ? ' M bridge/server.mjs' : '');
      case 'symbolic-ref': return blocked === 'detached' ? failure() : success('main');
      case 'rev-parse':
        if (args.includes('--abbrev-ref')) return blocked === 'no upstream' ? failure() : success('origin/main');
        return success(args[1] === 'HEAD' ? old : args[1] === '@{u}' ? next : args[2]);
      case 'fetch': return success();
      case 'merge-base': return blocked === 'non-ff' ? failure() : success();
      case 'diff': return success(paths.join('\0'));
      case 'ls-tree': return success(args[1] === old ? '' : 'bridge/version.mjs');
      case 'show': return success("export const BRIDGE_VERSION = '1.0.175';");
      case 'merge':
        assert.deepEqual(args.slice(1), ['--ff-only', '--no-overwrite-ignore', '--no-autostash', next]);
        return success();
      default: assert.fail(`Unexpected command ${command} ${args.join(' ')}`);
    }
  };
  const checkHealth = async () => { events.push('health'); return healthy; };
  const update = args => updateBridge({ args, run, checkHealth, platform, uid: 501, npmPath: 'npm-cli.js',
    hasAppBuild: () => appBuild, isThisCheckout: () => launchAgentMatches, log: message => logs.push(message) });
  return { events, logs, update };
}

for (const [blocked, error] of [
  ['dirty', /Tracked files have local changes/],
  ['detached', /HEAD is detached/],
  ['no upstream', /branch has no upstream/],
  ['non-ff', /fast-forward/],
]) {
  test(`bridge update refuses ${blocked} before merging`, async () => {
    const fixture = updater({ blocked });
    await assert.rejects(fixture.update(), error);
    assert.equal(fixture.events.some(event => /merge |install|kickstart|powershell|health/.test(event)), false);
    assert.equal(fixture.events.includes('git fetch'), blocked === 'non-ff');
  });
}

test('bridge update will not add or modify a protected local path', async () => {
  const fixture = updater({ paths: ['bridge/config.local.json'] });
  await assert.rejects(fixture.update(), /protected local bridge path/);
  assert.equal(fixture.events.some(event => event.startsWith('git merge ')), false);
});

test('bridge update stops after fetch when already current', async () => {
  const fixture = updater({ blocked: 'current' });
  await fixture.update();
  assert.ok(fixture.events.includes('git fetch'));
  assert.equal(fixture.events.some(event => /merge |install|kickstart|powershell|health/.test(event)), false);
  assert.match(fixture.logs.join('\n'), /Already up to date at 1111111 \(bridge unversioned\)/);
});

test('Windows update reports commits and versions, restarts, and checks health without installing on a code-only change', async () => {
  const fixture = updater({ appBuild: true });
  await fixture.update();
  assert.equal(fixture.events.some(event => event.startsWith('npm-cli.js')), false);
  assert.match(fixture.events.at(-3), /^git merge /);
  assert.match(fixture.events.at(-2), /^powershell\.exe .* scripts\/restart-bridge\.ps1$/);
  assert.equal(fixture.events.at(-1), 'health');
  assert.match(fixture.logs.join('\n'), /Commit 1111111 → 2222222\. Bridge unversioned → 1\.0\.175/);
  assert.match(fixture.logs.at(-1), /healthy at http:\/\/127\.0\.0\.1:8787\/healthz/);
});

test('bridge update installs changed root and app lockfiles and rebuilds an existing static app', async () => {
  const fixture = updater({ paths: ['package-lock.json', 'app/package-lock.json'], appBuild: true, platform: 'darwin' });
  await fixture.update();
  assert.deepEqual(fixture.events.slice(-5), [
    'npm-cli.js install --omit=dev --no-save', 'npm-cli.js --prefix app install --no-save',
    'npm-cli.js --prefix app run build', 'launchctl kickstart -k gui/501/com.quietsignal.orca-glass.bridge', 'health',
  ]);
});

test('bridge update rebuilds changed app code without installing and skips app work without a static build', async () => {
  for (const appBuild of [true, false]) {
    const fixture = updater({ paths: appBuild ? ['app/src/main.ts'] : ['app/package-lock.json', 'app/src/main.ts'], appBuild });
    await fixture.update();
    assert.deepEqual(fixture.events.filter(event => event.startsWith('npm-cli.js')), appBuild ? ['npm-cli.js --prefix app run build'] : []);
  }
});

test('macOS update stops before merging when the LaunchAgent belongs to a different checkout', async () => {
  const fixture = updater({ platform: 'darwin', launchAgentMatches: false });
  await assert.rejects(fixture.update(), /LaunchAgent must be installed for this checkout/);
  assert.equal(fixture.events.some(event => /git merge |kickstart|health/.test(event)), false);
});

test('bridge update reports a health failure with the commit already installed', async () => {
  const fixture = updater({ healthy: false });
  await assert.rejects(fixture.update(), /updated to 2222222.*health check failed/);
});

test('bridge update dry run prints the plan without fetching, writing, restarting or checking health', async () => {
  const fixture = updater();
  await fixture.update(['--dry-run']);
  assert.deepEqual(fixture.events, []);
  assert.match(fixture.logs.join('\n'), /Fetch.*fast-forward/);
  assert.match(fixture.logs.join('\n'), /Restart.*healthz/);
});

function releaseGit(changed, untracked = '') {
  return args => {
    switch (args[0]) {
      case 'log':
        assert.deepEqual(args, ['log', '-1', '--format=%H', 'HEAD', '--', 'bridge/version.mjs']);
        return 'bridge-stamp';
      case 'diff':
        assert.deepEqual(args, ['diff', '--name-only', 'bridge-stamp', '--', 'bridge/']);
        return changed;
      case 'ls-files': return untracked;
      default: assert.fail(`Unexpected git call ${args.join(' ')}`);
    }
  };
}

test('beta upload refuses changed bridge files until both versions match', () => {
  const versions = { appVersion: '1.0.176', bridgeVersion: '1.0.175' };
  assert.throws(() => assertBridgeVersion({ ...versions, runGit: releaseGit('bridge/server.mjs') }),
    /Bump BRIDGE_VERSION.*LATEST_BRIDGE_VERSION.*1\.0\.176/);
  assert.throws(() => assertBridgeVersion({ ...versions, runGit: releaseGit('', 'bridge/new-file.mjs') }), /Bridge files changed/);
  assert.doesNotThrow(() => assertBridgeVersion({ ...versions, bridgeVersion: '1.0.176', runGit: releaseGit('bridge/server.mjs') }));
  assert.doesNotThrow(() => assertBridgeVersion({ ...versions, runGit: releaseGit('') }));
});

test('beta upload accepts an explicit bridge exception and keeps the changelog', () => {
  assert.deepEqual(parseBetaArgs(['Fast', 'startup']), { bridgeUnchanged: false, changelog: 'Fast startup' });
  assert.deepEqual(parseBetaArgs(['Fast startup', '--bridge-unchanged']), { bridgeUnchanged: true, changelog: 'Fast startup' });
  assert.throws(() => parseBetaArgs(['--bridge-unchanged']), /Supply a changelog/);
  assert.doesNotThrow(() => assertBridgeVersion({
    appVersion: '1.0.176', bridgeVersion: '1.0.175', bridgeUnchanged: true, runGit: () => assert.fail('flag bypasses Git'),
  }));
});
