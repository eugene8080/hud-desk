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
        relabel() { calls.push('relabel'); },
        powerStart(value) { if (throwOn === 'powerStart') return Promise.reject(new RangeError('late')); calls.push(`start ${value}`); },
        powerPhase(phase, reading) { calls.push(`phase ${phase} ${reading}`); },
        powerFrame(value, explodes, frame) { if (throwOn === 'powerFrame') throw new Error('x'); calls.push(`frame ${value} ${explodes} ${frame?.phase}`); },
        powerEnd() { calls.push('end'); },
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
  extras.powerStart(5);
  extras.powerFrame(5, false);
  extras.powerEnd();
  extras.relabel();
  assert.equal(extras.count(), 0);
  assert.deepEqual([...extras.enabledIds()], []);
  assert.deepEqual(h.lines, []);
});

test('phone extras: an extra mounts only once the licence entitles it, then gets the power level; off again it hears nothing', () => {
  const h = host();
  const a = fakeExtra('alpha', 'style-a');
  const extras = createPhoneExtras([a], h);
  extras.setEntitlements([]);
  extras.powerStart(1);
  assert.equal(a.mounts, 0, 'no licence: not mounted, no markup added');
  extras.setEntitlements(['style-a']);
  assert.equal(a.mounts, 1);
  extras.powerStart(42);
  extras.powerFrame(42, false, { phase: 'scan', value: 42, progress: 0.5, spin: 0, triangles: false, flash: false });
  extras.powerPhase('buildup', 200_000_000);
  extras.powerEnd();
  extras.relabel();
  extras.setEntitlements(['style-a']); // unchanged: no second setEnabled
  extras.setEntitlements(['style-b']); // licence now for another style only
  extras.powerStart(7);
  extras.setEntitlements(['style-a']); // back: enabled again, never re-mounted
  assert.equal(a.mounts, 1);
  assert.deepEqual(a.calls, ['enabled true', 'start 42', 'frame 42 false scan', 'phase buildup 200000000', 'end', 'relabel',
    'enabled false', 'enabled true']);
  assert.deepEqual([...extras.enabledIds()], ['alpha']);
});

test('phone extras: a failing extra is logged and never stops the others or the app', () => {
  const h = host();
  const broken = fakeExtra('broken', 'x', { throwOn: 'mount' });
  const empty = fakeExtra('empty', 'x', { mountReturnsNull: true });
  const noisy = fakeExtra('noisy', 'x', { throwOn: 'powerFrame' });
  const good = fakeExtra('good', 'x');
  const badEntitled = { id: 'judge', entitled() { throw new Error('no'); }, mount() { throw new Error('never'); } };
  const extras = createPhoneExtras([broken, empty, noisy, good, badEntitled], h);
  extras.setEntitlements(['x']);
  extras.setEntitlements(['x']);
  assert.equal(broken.mounts, 1, 'a failed mount is not retried');
  assert.equal(empty.mounts, 1);
  extras.powerFrame(3, false);
  assert.deepEqual(good.calls, ['enabled true', 'frame 3 false undefined']);
  assert.ok(h.lines.includes('Phone extra broken: mount failed (TypeError)'));
  assert.ok(h.lines.includes('Phone extra noisy: powerFrame failed (Error)'));
  assert.ok(h.lines.includes('Phone extra judge: entitled failed (Error)'));
});

test('phone extras: a rejected async call is caught and logged', async () => {
  const h = host();
  const late = fakeExtra('late', 'x', { throwOn: 'powerStart' });
  const extras = createPhoneExtras([late], h);
  extras.setEntitlements(['x']);
  extras.powerStart(9);
  await new Promise(resolve => setImmediate(resolve));
  assert.ok(h.lines.includes('Phone extra late: powerStart failed (RangeError)'));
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
