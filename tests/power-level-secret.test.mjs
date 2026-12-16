import test from 'node:test';
import assert from 'node:assert/strict';
import { appLoader } from './app-loader.mjs';

const load = appLoader();
const { createPowerLevelSecret, POWER_LEVEL_TAP_WINDOW_MS } = load('power-level-secret');
const { POWER_LEVEL_MAX } = load('wake-word');

function fixture() {
  let now = 0;
  const saved = new Map();
  const store = {
    get: async key => saved.get(key),
    set: async (key, value) => Boolean(saved.set(key, value)),
  };
  return {
    create: () => createPowerLevelSecret(store, () => 300, () => now),
    advance: ms => { now += ms; },
  };
}

async function sevenTaps(secret) {
  const feedback = [];
  for (let i = 0; i < 7; i++) feedback.push(await secret.tapVersion());
  return feedback;
}

test('the version tap countdown starts at four, resets after the tap window, and primes at seven', async () => {
  const { create, advance } = fixture();
  const secret = create();
  for (let i = 0; i < 3; i++) {
    assert.equal(await secret.tapVersion(), undefined);
    advance(POWER_LEVEL_TAP_WINDOW_MS);
  }
  assert.equal(await secret.tapVersion(), 3, 'the limit is between taps, not from the first tap');
  advance(POWER_LEVEL_TAP_WINDOW_MS + 1);
  assert.equal(await secret.nextReading(), 300, 'an incomplete gesture never primes');
  assert.deepEqual(await sevenTaps(secret), [undefined, undefined, undefined, 3, 2, 1, 'primed']);
  assert.deepEqual(await sevenTaps(secret), [undefined, undefined, undefined, 3, 2, 1, 'already-primed']);
});

test('the prime survives reload and exactly one concurrent scan can consume it', async () => {
  const { create } = fixture();
  await sevenTaps(create());
  const reloaded = create();
  assert.deepEqual(await Promise.all([reloaded.nextReading(), reloaded.nextReading()]), [POWER_LEVEL_MAX, 300]);
  assert.equal(await create().nextReading(), 300, 'a later reload does not bring back a consumed prime');
});

test('an explicitly forced scan also spends a pending prime', async () => {
  const { create } = fixture();
  await sevenTaps(create());
  const reloaded = create();
  assert.equal(await reloaded.nextReading(true), POWER_LEVEL_MAX);
  assert.equal(await reloaded.nextReading(), 300);
  assert.equal(await reloaded.nextReading(true), POWER_LEVEL_MAX, 'the explicit trigger works without a prime');
});
