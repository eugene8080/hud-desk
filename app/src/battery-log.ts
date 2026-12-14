export const BATTERY_SAMPLE_MS = 5 * 60_000;
const KEEP_MS = 14 * 24 * 60 * 60_000;
const HOUR_MS = 60 * 60_000;
const MAX_GAP_MS = BATTERY_SAMPLE_MS * 1.5;
const MIN_SEGMENT_MS = 20 * 60_000;

export type BatteryState = {
  foreground: boolean;
  jarvis: boolean;
  listening: boolean;
  visible: boolean;
  worn: boolean | null;
  charging: boolean | null;
  inCase: boolean | null;
};
type Reading = BatteryState & { glasses: number | null; phone: number | null };
export type BatterySample = Reading & { time: number; start?: true };
type Scope = 'samples' | 'demo';
export const BATTERY_GROUPS = ['listening', 'open', 'away'] as const;

function sameState(a: BatteryState, b: BatteryState) {
  return a.foreground === b.foreground && a.jarvis === b.jarvis && a.listening === b.listening
    && a.visible === b.visible && a.worn === b.worn && a.charging === b.charging && a.inCase === b.inCase;
}

export function batteryPercent(value: unknown) {
  return typeof value === 'number' && value >= 0 && value <= 100 ? Math.round(value) : null;
}

export function summarizeBatteryLog(samples: BatterySample[]) {
  const groups = {
    listening: { ms: 0, lost: 0, segments: 0 },
    open: { ms: 0, lost: 0, segments: 0 },
    away: { ms: 0, lost: 0, segments: 0 },
  };
  let first: BatterySample | undefined;
  let last: BatterySample | undefined;
  const finish = () => {
    if (first && last && last.time - first.time >= MIN_SEGMENT_MS) {
      const group = groups[!first.foreground ? 'away' : first.listening ? 'listening' : 'open'];
      group.ms += last.time - first.time;
      group.lost += first.glasses! - last.glasses!;
      group.segments++;
    }
    first = last = undefined;
  };
  for (const sample of [...samples].sort((a, b) => a.time - b.time)) {
    if (sample.start || (last && (!sameState(last, sample) || sample.time - last.time > MAX_GAP_MS))) finish();
    if (sample.charging || sample.inCase) {
      finish();
      continue;
    }
    if (sample.glasses === null) continue;
    // An increase may reveal a charge the host did not report. Discard the preceding segment.
    if (last && sample.glasses > last.glasses!) first = undefined;
    first ??= sample;
    last = sample;
  }
  finish();
  const result = (group: (typeof groups)[keyof typeof groups]) => {
    const hours = group.ms / HOUR_MS;
    return {
      hours,
      rate: hours ? group.lost / hours : null,
      // Each segment has up to about one percentage point of endpoint rounding error.
      lowConfidence: hours < 2 || group.segments > hours,
    };
  };
  return { listening: result(groups.listening), open: result(groups.open), away: result(groups.away) };
}

export function createBatteryStore() {
  let opening: Promise<IDBDatabase> | undefined;
  function open() {
    return opening ??= new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('hud-desk-battery-log', 1);
      request.onupgradeneeded = () => {
        for (const name of ['samples', 'demo']) {
          request.result.createObjectStore(name, { autoIncrement: true }).createIndex('time', 'time');
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    }).catch(error => {
      opening = undefined;
      throw error;
    });
  }
  async function update(scope: Scope, sample?: BatterySample, read = false): Promise<BatterySample[]> {
    const db = await open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(scope, 'readwrite');
      const store = tx.objectStore(scope);
      const index = store.index('time');
      // Delete and append in the same transaction. IndexedDB orders records with
      // equal UTC timestamps by insertion order, including rapid state changes.
      const expired = index.openKeyCursor(IDBKeyRange.upperBound(Date.now() - KEEP_MS, true));
      expired.onsuccess = () => {
        const cursor = expired.result;
        if (cursor) {
          store.delete(cursor.primaryKey);
          cursor.continue();
        }
      };
      if (sample) store.add(sample);
      const result = read ? index.getAll(IDBKeyRange.lowerBound(Date.now() - KEEP_MS)) : undefined;
      tx.oncomplete = () => resolve(result?.result ?? []);
      tx.onabort = () => reject(tx.error);
    });
  }
  return {
    append: (scope: Scope, sample: BatterySample) => update(scope, sample),
    read: (scope: Scope) => update(scope, undefined, true),
    prune: () => Promise.all([update('samples'), update('demo')]),
  };
}

export function createBatteryRecorder(deps: {
  snapshot: () => Reading;
  refresh: (active: () => boolean) => Promise<void>;
  save: (scope: Scope, sample: BatterySample) => void;
}) {
  let run: { scope: Scope; due: number; last?: BatterySample; pending?: true } | undefined;
  let piggyback = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  function syncTimer() {
    clearTimeout(timer);
    timer = undefined;
    // Reader views already wake the WebView. Elsewhere use one five-minute timer,
    // which naturally stops making progress if the host suspends the WebView.
    if (run && !piggyback && !run.pending) timer = setTimeout(tick, Math.max(0, run.due - Date.now()));
  }
  function capture(periodic = false) {
    if (!run) return;
    const sample: BatterySample = { time: Date.now(), ...deps.snapshot() };
    const last = run.last;
    if (!periodic && last && sameState(last, sample) && last.glasses === sample.glasses && last.phone === sample.phone) return;
    if (!last) sample.start = true;
    run.last = sample;
    deps.save(run.scope, sample);
  }
  function tick() {
    const activeRun = run;
    if (!activeRun || activeRun.pending || Date.now() < activeRun.due) {
      if (timer !== undefined) syncTimer();
      return;
    }
    activeRun.pending = true;
    const active = () => run === activeRun;
    void deps.refresh(active).catch(() => undefined).then(() => {
      if (!active()) return;
      capture(true);
      delete activeRun.pending;
      activeRun.due = Date.now() + BATTERY_SAMPLE_MS;
      syncTimer();
    });
  }
  return {
    enabled: () => Boolean(run),
    configure(enabled: boolean, scope: Scope) {
      if (run?.scope === scope && enabled) return;
      run = enabled ? { scope, due: Date.now() } : undefined;
      capture();
      tick();
      syncTimer();
    },
    piggyback(on: boolean) {
      if (piggyback === on) return;
      piggyback = on;
      syncTimer();
    },
    observe: () => {
      capture();
      if (run && Date.now() >= run.due) tick();
    },
    tick,
  };
}
