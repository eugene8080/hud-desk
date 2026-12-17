import { createHash } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';

// Share each source sample across waiting phones. Only a short digest crosses the private route.
export function createHudChanges(sources, { now = Date.now, sleep = delay, waitMs = 60_000, sampleMs = 4_000 } = {}) {
  const samples = new Map();
  let waiting = 0;

  function sample(name) {
    let entry = samples.get(name);
    if (!entry) samples.set(name, entry = { at: -Infinity });
    if (entry.pending) return entry.pending;
    if (now() - entry.at < sampleMs) return entry.value;
    entry.at = now();
    entry.pending = Promise.resolve().then(sources[name]).then(value => {
      if (value !== undefined) entry.value = createHash('sha256').update(JSON.stringify(value)).digest('hex');
      return entry.value;
    }, () => entry.value).finally(() => { entry.pending = undefined; });
    return entry.pending;
  }

  return async (query, _input, { signal } = {}) => {
    const names = Object.keys(sources).filter(name => query.has(name));
    if (waiting >= 16) return { ok: false, error: 'busy' };
    const deadline = now() + waitMs;
    waiting++;
    try {
      while (!signal?.aborted) {
        const values = await Promise.all(names.map(sample));
        const revisions = Object.fromEntries(names.flatMap((name, i) =>
          values[i] && values[i] !== query.get(name) ? [[name, values[i]]] : []));
        if (Object.keys(revisions).length || !names.length || now() >= deadline) return { ok: true, revisions };
        await sleep(Math.min(sampleMs, deadline - now()), undefined, { signal }).catch(() => {});
      }
      return { ok: true, revisions: {} };
    } finally {
      waiting--;
    }
  };
}
