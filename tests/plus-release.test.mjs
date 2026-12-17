import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { plusManifest, plusPackage, updatePlus, PLUS_PACKAGE_ID, assertPlusLibrary } from '../scripts/plus-release.mjs';

const main = JSON.parse(readFileSync(new URL('../app/app.json', import.meta.url), 'utf8'));

test('Plus manifest preserves the main version, permissions and SDK with a distinct name and package ID', () => {
  const { name, package_id, ...rest } = plusManifest(main);
  const { name: mainName, package_id: mainId, ...mainRest } = main;
  assert.equal(name, 'HUD Desk+');
  assert.equal(package_id, 'com.eugene8080.huddeskplus');
  assert.notEqual(name, mainName);
  assert.notEqual(package_id, mainId);
  assert.deepEqual(rest, mainRest);
});

test('Plus refuses an absent or disabled library before running release commands', t => {
  const appDir = mkdtempSync(join(tmpdir(), 'hud-plus-'));
  t.after(() => rmSync(appDir, { recursive: true, force: true }));
  assert.throws(() => updatePlus({ args: ['Changes'], appDir, run: () => assert.fail('release command ran') }),
    /requires the linked private style library/);
  const styles = join(appDir, 'src/hud-home/styles/private');
  mkdirSync(styles, { recursive: true });
  writeFileSync(join(styles, 'fixture.style.ts'), '');
  assert.throws(() => assertPlusLibrary(appDir, { HUD_PRIVATE_STYLES: '0' }), /private style library/);
});

test('Plus update targets and promotes the Plus package only', t => {
  const root = mkdtempSync(join(tmpdir(), 'hud-plus-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const appDir = join(root, 'app');
  const styles = join(appDir, 'src/hud-home/styles/private');
  const cli = join(appDir, 'node_modules/@evenrealities/evenhub-cli');
  mkdirSync(styles, { recursive: true });
  mkdirSync(cli, { recursive: true });
  writeFileSync(join(styles, 'fixture.style.ts'), '');
  writeFileSync(join(cli, 'package.json'), JSON.stringify({ bin: { evenhub: 'main.js' } }));
  writeFileSync(join(appDir, 'app.json'), JSON.stringify(main));
  writeFileSync(join(root, 'CHANGELOG.md'), readFileSync(new URL('../CHANGELOG.md', import.meta.url)));
  const commands = [];
  const changelog = `--package-id=${main.package_id}`;
  updatePlus({ args: ['--bridge-unchanged', changelog], appDir, env: {}, run: args => commands.push(args.slice(1)) });
  assert.deepEqual(commands, [
    ['self-check'],
    ['ls', PLUS_PACKAGE_ID],
    ['--plus'],
    ['upload', plusPackage(main.version), '--package-id', PLUS_PACKAGE_ID, `--changelog=${changelog}`],
    ['promote', main.version, '--to', 'beta', '--package-id', PLUS_PACKAGE_ID],
    ['ls', PLUS_PACKAGE_ID],
  ]);
});
