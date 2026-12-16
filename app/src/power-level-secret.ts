import type { PairingStore } from './demo-mode';
import { POWER_LEVEL_MAX } from './wake-word';

export const POWER_LEVEL_PRIMED_KEY = 'power-level-primed';
export const POWER_LEVEL_TAP_WINDOW_MS = 1500;
const PRIME_TAPS = 7;

export function createPowerLevelSecret(store: PairingStore, randomReading: () => number, now = Date.now) {
  let taps = 0;
  let lastTap = 0;
  let pending: Promise<unknown> = Promise.resolve();

  // A tap and either scan entry point can reach the async SDK store at the same time.
  // Complete each read and write together so one saved prime only forces one scan.
  function update<T>(work: () => Promise<T>): Promise<T> {
    const result = pending.then(work);
    pending = result.catch(() => {});
    return result;
  }

  return {
    async tapVersion(): Promise<number | 'primed' | 'already-primed' | undefined> {
      const at = now();
      if (at - lastTap > POWER_LEVEL_TAP_WINDOW_MS) taps = 0;
      lastTap = at;
      taps++;
      if (taps < 4) return;
      if (taps < PRIME_TAPS) return PRIME_TAPS - taps;
      taps = 0;
      return update(async () => {
        if (await store.get(POWER_LEVEL_PRIMED_KEY) === 'on') return 'already-primed' as const;
        if (!await store.set(POWER_LEVEL_PRIMED_KEY, 'on')) throw new Error('Power level prime could not be saved');
        return 'primed' as const;
      });
    },
    nextReading(force = false): Promise<number> {
      return update(async () => {
        const primed = await store.get(POWER_LEVEL_PRIMED_KEY) === 'on';
        if (primed && !await store.set(POWER_LEVEL_PRIMED_KEY, '')) throw new Error('Power level prime could not be cleared');
        return force || primed ? POWER_LEVEL_MAX : randomReading();
      });
    },
  };
}
