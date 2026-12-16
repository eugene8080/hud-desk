import { POWER_LEVEL_BUILD_FRAMES, POWER_LEVEL_MAX, POWER_LEVEL_OVERLOAD, POWER_LEVEL_TOTAL_FRAMES } from './wake-word';

export const POWER_LEVEL_SOUND_FRAME_MS = 145;
export const POWER_LEVEL_SOUND_VOLUME = 0.24;

type Cue = {
  kind: 'beep' | 'spin' | 'lock' | 'overload' | 'tone';
  at: number;
  duration: number;
  frequency: number;
  endFrequency?: number;
  vibrato?: { rate: number; depth: number };
  wave: OscillatorType;
  level: number;
  attack: number;
  release: number;
};

export function buildPowerLevelSoundSchedule(value: number, frameMs = POWER_LEVEL_SOUND_FRAME_MS) {
  const scanEnd = POWER_LEVEL_BUILD_FRAMES * frameMs / 1000;
  const end = POWER_LEVEL_TOTAL_FRAMES * frameMs / 1000;
  const scan: Cue[] = [{
    kind: 'spin', at: 0, duration: scanEnd, wave: 'triangle',
    frequency: 115, endFrequency: 720, vibrato: { rate: 9, depth: 7 },
    level: 0.19, attack: 0.45, release: 0.16,
  }];
  // At 200,000,000 the beeps keep accelerating (down to 45 ms apart) and merge into one continuous tone that
  // starts at 82% of the scan and runs through the lock phase, rising and getting louder up to the explosion.
  const max = value >= POWER_LEVEL_MAX;
  const toneStart = 0.82 * scanEnd;
  for (let at = 0; at < (max ? toneStart + 0.4 : scanEnd - 0.1);) {
    const progress = at / scanEnd;
    scan.push({
      kind: 'beep', at, duration: max && progress > 0.6 ? 0.034 : 0.052, wave: 'sine',
      frequency: 420 + 960 * progress, level: 0.44, attack: 0.006, release: max && progress > 0.6 ? 0.02 : 0.035,
    });
    const gap = 0.13 + 0.67 * (1 - progress) ** 1.5;
    at += max ? Math.max(0.045, gap - 0.16 * progress ** 2) : gap;
  }
  if (max) {
    scan.push({
      kind: 'tone', at: toneStart, duration: scanEnd - toneStart, wave: 'triangle',
      frequency: 1220, endFrequency: 1380, vibrato: { rate: 14, depth: 18 },
      level: 0.3, attack: 0.5, release: 0.001,
    });
  }
  // Lock offsets are relative to the first lock frame. Match the HUD's inclusive overload threshold.
  if (max) {
    // No lock chime: the tone climbs to the explosion while OVERLOAD pulses come closer and closer together.
    const lockLength = end - scanEnd;
    const lock: Cue[] = [{
      kind: 'tone', at: 0, duration: lockLength, wave: 'triangle',
      frequency: 1380, endFrequency: 1960, vibrato: { rate: 18, depth: 30 },
      level: 0.36, attack: 0.001, release: 0.02,
    }];
    for (let at = 0.05, gap = 0.34; at < lockLength - 0.05; at += gap, gap = Math.max(0.06, gap * 0.82)) {
      lock.push({
        kind: 'overload', at, duration: Math.min(0.09, gap * 0.6), wave: 'triangle',
        frequency: 765, endFrequency: 595, level: 0.39, attack: 0.006, release: 0.03,
      });
    }
    return { scan, lock, scanEnd, end };
  }
  const lock: Cue[] = [622, 831, 1109].map((frequency, i) => ({
    kind: 'lock', at: i * 0.076, duration: 0.41, wave: 'sine',
    frequency, level: 0.29, attack: 0.016, release: 0.35,
  }));
  if (value >= POWER_LEVEL_OVERLOAD) {
    for (const [i, at] of [0.58, 0.71, 0.84, 1.22, 1.35, 1.48, 1.88].entries()) {
      lock.push({
        kind: 'overload', at, duration: i === 6 ? 0.33 : 0.09, wave: 'triangle',
        frequency: i % 2 === 0 ? 765 : 535, endFrequency: i % 2 === 0 ? 595 : 425,
        level: 0.39, attack: 0.009, release: i === 6 ? 0.24 : 0.035,
      });
    }
  }
  return { scan, lock, scanEnd, end };
}

export function createPowerLevelSound(createContext: () => AudioContext | undefined, diagnostic: (line: string) => void) {
  let enabled = false; // Wait for the saved preference before honoring the first tap.
  let context: AudioContext | undefined;
  let playback: { kind: 'command' | 'preview'; stop: () => void } | undefined;
  let previewRevision = 0;

  function stop() {
    previewRevision++;
    playback?.stop();
    playback = undefined;
  }

  async function unlock(): Promise<void> {
    if (!enabled || context?.state === 'running') return;
    try {
      if (context?.state === 'closed') context = undefined;
      context ??= createContext();
      await context?.resume();
    } catch { /* A future tap can retry. Playback reports unavailability if needed. */ }
  }

  function begin(kind: 'command' | 'preview', value: number, frameMs: number) {
    if (!enabled) return;
    stop();
    if (context?.state !== 'running') {
      diagnostic('Power level sound skipped: phone audio is unavailable or suspended.');
      return;
    }
    const audio = context;
    const schedule = buildPowerLevelSoundSchedule(value, frameMs);
    const master = audio.createGain();
    master.gain.value = POWER_LEVEL_SOUND_VOLUME;
    master.connect(audio.destination);
    const sources = new Set<OscillatorNode>();
    const active = { kind, stop: () => {
      master.disconnect();
      for (const source of sources) source.stop();
      sources.clear();
    } };
    playback = active;

    function play(cues: Cue[], origin: number, offset: number, phaseEnd: number) {
      if (playback !== active) return;
      for (const cue of cues) {
        const cueEnd = Math.min(cue.at + cue.duration, phaseEnd);
        if (cueEnd <= offset) continue;
        const cursor = Math.max(offset, cue.at);
        const from = origin + cursor - offset;
        const until = origin + cueEnd - offset;
        const gain = audio.createGain();
        const oscillator = audio.createOscillator();
        const frequency = (time: number) => cue.frequency
          + ((cue.endFrequency ?? cue.frequency) - cue.frequency) * (time - cue.at) / cue.duration;
        oscillator.type = cue.wave;
        oscillator.frequency.setValueAtTime(frequency(cursor), from);
        if (cue.endFrequency !== undefined) oscillator.frequency.linearRampToValueAtTime(frequency(cueEnd), until);
        gain.gain.setValueAtTime(0, from);
        const peak = Math.min(from + cue.attack, (from + until) / 2);
        gain.gain.linearRampToValueAtTime(cue.level, peak);
        gain.gain.setValueAtTime(cue.level, Math.max(peak, until - cue.release));
        gain.gain.linearRampToValueAtTime(0, until);
        oscillator.connect(gain);
        gain.connect(master);
        if (cue.vibrato) {
          const vibrato = audio.createOscillator();
          const depth = audio.createGain();
          vibrato.frequency.value = cue.vibrato.rate;
          depth.gain.value = cue.vibrato.depth;
          vibrato.connect(depth);
          depth.connect(oscillator.frequency);
          run(vibrato, from, until, () => { vibrato.disconnect(); depth.disconnect(); });
        }
        run(oscillator, from, until, () => { oscillator.disconnect(); gain.disconnect(); });
      }
    }

    function run(source: OscillatorNode, from: number, until: number, cleanup: () => void) {
      sources.add(source);
      source.onended = () => {
        sources.delete(source);
        cleanup();
        if (kind === 'preview' && sources.size === 0 && playback === active) stop();
      };
      source.start(from);
      source.stop(until);
    }

    if (kind === 'preview') {
      const start = audio.currentTime + 0.012;
      play(schedule.scan, start, 0, schedule.scanEnd);
      play(schedule.lock, start + schedule.scanEnd, 0, schedule.end - schedule.scanEnd);
      return;
    }

    let phase: 'scan' | 'lock' | undefined;
    return (index: number) => {
      const next = index < POWER_LEVEL_BUILD_FRAMES ? 'scan' : 'lock';
      if (next === phase || playback !== active) return;
      phase = next;
      const elapsed = index * frameMs / 1000;
      const start = audio.currentTime + 0.012;
      if (next === 'scan') play(schedule.scan, start, elapsed, schedule.scanEnd);
      else play(schedule.lock, start, elapsed - schedule.scanEnd, schedule.end - schedule.scanEnd);
    };
  }

  return {
    setEnabled(next: boolean) { enabled = next; if (!next) stop(); },
    unlock,
    // The running context while the sound is on: the explosion sound (power-level-explosion-sound.ts) shares it.
    context: () => (enabled && context?.state === 'running' ? context : undefined),
    start: (value: number, frameMs: number) => begin('command', value, frameMs),
    stop,
    stopCommand: () => { if (playback?.kind === 'command') stop(); },
    async preview() {
      stop();
      const revision = previewRevision;
      await unlock();
      if (revision === previewRevision) begin('preview', POWER_LEVEL_OVERLOAD, POWER_LEVEL_SOUND_FRAME_MS);
    },
  };
}
