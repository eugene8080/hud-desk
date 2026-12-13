type Levels = { glasses: number | null; phone: number | null };
type Sample = Levels & { time: number };
export type BatteryMode = 'on' | 'off';
type Run = { mode: BatteryMode; samples: Sample[]; interrupted: boolean };
const SAMPLE_MS = 5 * 60_000;

export function batteryRate(samples: Sample[], device: keyof Levels): number | null {
  const readable = samples.filter(sample => sample[device] !== null);
  const first = readable[0], last = readable.at(-1);
  if (!first || !last || last.time - first.time < SAMPLE_MS) return null;
  return (first[device]! - last[device]!) * 3600_000 / (last.time - first.time);
}

export function createWakeBattery(read: () => Promise<Levels>, changed: () => void) {
  const results = new Map<BatteryMode, Run>();
  let current: Run | undefined;
  let interval: ReturnType<typeof setInterval> | undefined;
  let sampling = false;
  async function sample(run: Run) {
    const time = Date.now();
    const levels = await read().catch(() => ({ glasses: null, phone: null }));
    run.samples.push({ time, ...levels });
    changed();
  }
  return {
    results,
    mode: () => current?.mode,
    start(mode: BatteryMode) {
      if (current || sampling) return;
      const run: Run = { mode, samples: [], interrupted: false };
      results.set(mode, run);
      current = run;
      changed();
      const tick = async () => {
        if (current !== run || sampling) return;
        sampling = true;
        try { await sample(run); }
        finally { sampling = false; }
      };
      void tick();
      interval = setInterval(() => { void tick(); }, SAMPLE_MS);
    },
    stop() {
      if (!current) return;
      clearInterval(interval);
      const run = current;
      current = undefined;
      if (!sampling) {
        sampling = true;
        void sample(run).finally(() => { sampling = false; changed(); });
      }
      changed();
    },
    interrupt() {
      if (!current || current.interrupted) return;
      current.interrupted = true;
      changed();
    },
  };
}
