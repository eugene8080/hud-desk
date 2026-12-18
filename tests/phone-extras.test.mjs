// Phone extras (2026-12-16, app/src/phone-extras.ts): the public hook private phone-side features register into. The
// public app ships none; these tests drive the controller with invented extras only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { appLoader } from './app-loader.mjs';

const load = appLoader();
const { createPhoneExtras } = load('phone-extras');

function host() {
  const lines = [];
  return { lines, load: async () => '', save: async () => {}, log: line => lines.push(line), exportOffered: () => false,
    exportImage: async () => ({ path: '' }) };
}
// An invented extra entitled by one premium style ID, recording what it was told.
function fakeExtra(id, needs, { mountReturnsNull = false, throwOn = '' } = {}) {
  const calls = [];
  const extra = {
    id,
    mounts: 0,
    entitled: unlocked => unlocked.includes(needs),
    mount() {
      extra.mounts++;
      if (throwOn === 'mount') throw new TypeError('boom');
      if (mountReturnsNull) return null;
      return {
        setEnabled(on) { calls.push(`enabled ${on}`); },
        relabel() { if (throwOn === 'relabel') throw new Error('x'); if (throwOn === 'relabelLate') return Promise.reject(new RangeError('late')); calls.push('relabel'); },
      };
    },
    calls,
  };
  return extra;
}

test('phone extras: none registered (the public app) -> nothing mounts and every call is a no-op', () => {
  const h = host();
  const extras = createPhoneExtras([], h);
  extras.setEntitlements(['any-style']);
  extras.relabel();
  assert.equal(extras.count(), 0);
  assert.deepEqual([...extras.enabledIds()], []);
  assert.deepEqual(h.lines, []);
});

test('phone extras: an extra mounts only once the licence entitles it; off again it hears nothing; no power level hooks', () => {
  const h = host();
  const a = fakeExtra('alpha', 'style-a');
  const extras = createPhoneExtras([a], h);
  extras.setEntitlements([]);
  extras.relabel();
  assert.equal(a.mounts, 0, 'no licence: not mounted, no markup added');
  extras.setEntitlements(['style-a']);
  assert.equal(a.mounts, 1);
  extras.relabel();
  extras.setEntitlements(['style-a']); // unchanged: no second setEnabled
  extras.setEntitlements(['style-b']); // licence now for another style only
  extras.relabel();
  extras.setEntitlements(['style-a']); // back: enabled again, never re-mounted
  assert.equal(a.mounts, 1);
  assert.deepEqual(a.calls, ['enabled true', 'relabel', 'enabled false', 'enabled true']);
  assert.deepEqual([...extras.enabledIds()], ['alpha']);
  // 2026-12-18: a power level that runs on the glasses shows on the glasses only; the host no longer forwards it.
  for (const name of ['powerStart', 'powerFrame', 'powerPhase', 'powerEnd']) assert.equal(extras[name], undefined, name);
});

test('phone extras: a failing extra is logged and never stops the others or the app', () => {
  const h = host();
  const broken = fakeExtra('broken', 'x', { throwOn: 'mount' });
  const empty = fakeExtra('empty', 'x', { mountReturnsNull: true });
  const noisy = fakeExtra('noisy', 'x', { throwOn: 'relabel' });
  const good = fakeExtra('good', 'x');
  const badEntitled = { id: 'judge', entitled() { throw new Error('no'); }, mount() { throw new Error('never'); } };
  const extras = createPhoneExtras([broken, empty, noisy, good, badEntitled], h);
  extras.setEntitlements(['x']);
  extras.setEntitlements(['x']);
  assert.equal(broken.mounts, 1, 'a failed mount is not retried');
  assert.equal(empty.mounts, 1);
  extras.relabel();
  assert.deepEqual(good.calls, ['enabled true', 'relabel']);
  assert.ok(h.lines.includes('Phone extra broken: mount failed (TypeError)'));
  assert.ok(h.lines.includes('Phone extra noisy: relabel failed (Error)'));
  assert.ok(h.lines.includes('Phone extra judge: entitled failed (Error)'));
});

test('phone extras: a rejected async call is caught and logged', async () => {
  const h = host();
  const late = fakeExtra('late', 'x', { throwOn: 'relabelLate' });
  const extras = createPhoneExtras([late], h);
  extras.setEntitlements(['x']);
  extras.relabel();
  await new Promise(resolve => setImmediate(resolve));
  assert.ok(h.lines.includes('Phone extra late: relabel failed (RangeError)'));
});

test('phone extras: the registry loads top-level *.extra.ts files, and the public build strips every private glob', () => {
  const registry = readFileSync(new URL('../app/src/hud-home/styles/private-registry.ts', import.meta.url), 'utf8');
  assert.match(registry, /import\.meta\.glob<PhoneExtra>\('\.\/private\/\*\.extra\.ts'/);
  const vite = readFileSync(new URL('../app/vite.config.ts', import.meta.url), 'utf8');
  assert.match(vite, /import\\\.meta\\\.glob<\(\\w\+\)>/, 'the public build replaces each glob by type');
  // Without HUD_PRIVATE_STYLES=1 the test loader gives no private modules: no extras.
  if (process.env.HUD_PRIVATE_STYLES !== '1') assert.equal(load('hud-home/styles/private-registry').privatePhoneExtras.length, 0);
  // The public page has no extra markup of its own; main.ts mounts extras only when one is registered.
  const main = readFileSync(new URL('../app/src/main.ts', import.meta.url), 'utf8');
  assert.match(main, /if \(privatePhoneExtras\.length\) \{/);
  assert.match(main, /phoneExtras\?\.setEntitlements\(unlocked\);/);
});

test('phone extras: the host gives an extra the glasses own reading function, the shared sound resume and the chat picker; no glasses run reaches an extra', () => {
  const main = readFileSync(new URL('../app/src/main.ts', import.meta.url), 'utf8');
  // One reading function for every path: the saved prime (seven taps on the version) counts for an extra's run too.
  assert.ok(main.includes('nextReading: () => nextPowerLevelReading(),'));
  assert.ok(main.includes('const value = await nextPowerLevelReading(options.force);'), 'the glasses run uses the same function');
  // The sound: play resolves whether it started; unlock resumes the shared context inside the tap.
  assert.ok(main.includes('play: (value, frameMs) => powerLevelSound.play(value, frameMs),'));
  assert.ok(main.includes('unlock: () => powerLevelSound.unlock(),'));
  // The shared context is resumed at each touch and each return to the page, not only at a click.
  assert.ok(main.includes("for (const type of ['pointerdown', 'touchend', 'keydown'])"));
  assert.ok(main.includes("document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') void powerLevelSound.unlock(); });"));
  // A picture to a chat: the glasses picture's bridge call (image/png), through the phone's own picker.
  assert.ok(main.includes('offered: () => canSendToChat(),'));
  assert.ok(main.includes('api.chat.shareImage(target.id, png, sendId, name)'));
  // A power level that runs on the glasses is no longer forwarded to extras (2026-12-18).
  assert.ok(!main.includes('phoneExtras?.power'));
  const types = readFileSync(new URL('../app/src/phone-extras.ts', import.meta.url), 'utf8');
  assert.doesNotMatch(types, /powerStart|powerFrame|powerPhase|powerEnd/);
});
