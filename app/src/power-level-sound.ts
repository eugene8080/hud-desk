import { POWER_LEVEL_BUILD_FRAMES, POWER_LEVEL_MAX, POWER_LEVEL_OVERLOAD, POWER_LEVEL_TOTAL_FRAMES } from './wake-word';

export const POWER_LEVEL_SOUND_FRAME_MS = 145;
export const POWER_LEVEL_SOUND_VOLUME = 0.24;
// The longest a held tone may sustain past its nominal end (a backstop; the explosion normally ends it within ~2 s).
const HOLD_LIMIT_SECONDS = 30;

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
  // A continuous cue that ends its phase. In a command (glasses) run it does not end on the nominal clock: it reaches its
  // end frequency and holds there until the next phase starts on the glasses or the command is stopped. The G2 shows
  // frames later than the nominal 145 ms clock (one image write takes 145-900 ms), so a tone that ended on schedule
  // left a silent gap before the frame it led up to (Eugene, 2026-12-16, beta 1.0.399: "the audio always cuts out just
  // before the 200m number refreshes onto the screen").
  hold?: boolean;
};

export function buildPowerLevelSoundSchedule(value: number, frameMs = POWER_LEVEL_SOUND_FRAME_MS) {
  const scanEnd = POWER_LEVEL_BUILD_FRAMES * frameMs / 1000;
  const end = POWER_LEVEL_TOTAL_FRAMES * frameMs / 1000;
  const max = value >= POWER_LEVEL_MAX;
  const scan: Cue[] = [{
    kind: 'spin', at: 0, duration: scanEnd, wave: 'triangle',
    frequency: 115, endFrequency: 720, vibrato: { rate: 9, depth: 7 },
    level: 0.19, attack: 0.45, release: 0.16, hold: max,
  }];
  // At 200,000,000 the beeps keep accelerating (down to 45 ms apart) and merge into one continuous tone that
  // starts at 82% of the scan and runs through the lock phase, rising and getting louder up to the explosion.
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
      level: 0.3, attack: 0.5, release: 0.001, hold: true,
    });
  }
  // Lock offsets are relative to the first lock frame. Match the HUD's inclusive overload threshold.
  if (max) {
    // No lock chime: the tone climbs to the explosion while OVERLOAD pulses come closer and closer together.
    const lockLength = end - scanEnd;
    const lock: Cue[] = [{
      kind: 'tone', at: 0, duration: lockLength, wave: 'triangle',
      frequency: 1380, endFrequency: 1960, vibrato: { rate: 18, depth: 30 },
      level: 0.36, attack: 0.001, release: 0.02, hold: true,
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
  let playback: { kind: 'command' | 'preview'; stop: (fadeSeconds?: number) => void } | undefined;
  let previewRevision = 0;

  // `reason` goes to the diagnostics whenever a playing sound is stopped, so a G2 run's log shows what ended it
  // (2026-12-16: the 200M build-up sound cut out before the explosion; this line names the caller next time).
  function stop(fadeSeconds = 0, reason = 'stopped') {
    previewRevision++;
    const was = playback;
    playback = undefined;
    if (was) diagnostic(`Power level sound stopped (${was.kind}): ${reason}${fadeSeconds > 0 ? `, ${Math.round(fadeSeconds * 1000)} ms fade` : ''}.`);
    was?.stop(fadeSeconds);
  }

  // Resume the shared audio context; resolves true when it is running. Call it inside a tap (the WebView's autoplay rule)
  // and again right before a sound starts: Android suspends the context while the Even app shows its camera, the phone
  // locks or another app is in front (2026-12-18: "sometimes there is sound, sometimes not"). A resume that is
  // already in flight is shared, so two callers never create two contexts.
  let resuming: Promise<boolean> | undefined;
  function unlock(): Promise<boolean> {
    if (!enabled) return Promise.resolve(false);
    if (context?.state === 'running') return Promise.resolve(true);
    resuming ??= (async () => {
      try {
        if (context?.state === 'closed') context = undefined;
        context ??= createContext();
        await context?.resume();
      } catch { /* A future tap can retry. Playback reports unavailability if needed. */ }
      return context?.state === 'running';
    })().finally(() => { resuming = undefined; });
    return resuming;
  }

  function begin(kind: 'command' | 'preview', value: number, frameMs: number) {
    if (!enabled) return;
    stop();
    // A run from the glasses has no tap of its own: try to resume now and let the frames that follow start the sound
    // once it is running (the preview and a phone extra's run resumed before they got here).
    if (context?.state !== 'running') {
      if (kind === 'preview') {
        diagnostic('Power level sound skipped: phone audio is unavailable or suspended.');
        return;
      }
      diagnostic('Power level sound: phone audio is suspended; resuming.');
      void unlock();
    }
    // The audio graph is built once the context is running: now for a preview, at the first frame after the resume for a run
    // from the glasses (the phase that frame belongs to starts at its own offset, so a late start stays in step).
    let audio!: AudioContext;
    let master: GainNode | undefined;
    const attach = () => {
      if (master) return true;
      if (context?.state !== 'running') return false;
      audio = context;
      master = audio.createGain();
      master.gain.value = POWER_LEVEL_SOUND_VOLUME;
      master.connect(audio.destination);
      return true;
    };
    attach();
    const schedule = buildPowerLevelSoundSchedule(value, frameMs);
    const sources = new Set<OscillatorNode>();
    // The held cues of the phase now playing (command runs only): faded out when the next phase starts.
    let held: { gain: GainNode; sources: OscillatorNode[] }[] = [];
    const active = { kind, stop: (fadeSeconds = 0) => {
      if (fadeSeconds > 0) {
        // A short fade instead of a cut (the boom starts at the same moment): the sources stop when it has ended,
        // and the master is disconnected when the last of them reports its end.
        if (!master) return;
        const at = audio.currentTime;
        master.gain.cancelScheduledValues(at);
        master.gain.setValueAtTime(master.gain.value, at);
        master.gain.linearRampToValueAtTime(0, at + fadeSeconds);
        for (const source of sources) source.stop(at + fadeSeconds + 0.01);
        if (!sources.size) master.disconnect();
        return;
      }
      master?.disconnect();
      for (const source of sources) source.stop();
      sources.clear();
    } };
    playback = active;

    // End the held cues at `at` (audio time) with a 20 ms fade, so the next phase's first cue takes over with no gap.
    function releaseHeld(at: number) {
      for (const h of held) {
        h.gain.gain.cancelScheduledValues(at);
        h.gain.gain.setTargetAtTime(0, at, 0.006);
        for (const source of h.sources) source.stop(at + 0.03);
      }
      held = [];
    }

    function play(cues: Cue[], origin: number, offset: number, phaseEnd: number, holdEnds = false) {
      if (playback !== active) return;
      for (const cue of cues) {
        const holding = holdEnds && !!cue.hold && cue.at + cue.duration >= phaseEnd - 1e-9;
        const cueEnd = Math.min(cue.at + cue.duration, phaseEnd);
        // A held cue whose nominal end has already passed (the glasses showed the phase's first frame late) still
        // starts, at its end frequency, and holds; any other cue that has passed is skipped.
        if (cueEnd <= offset && !holding) continue;
        const cursor = Math.min(cueEnd, Math.max(offset, cue.at));
        const from = origin + Math.max(0, cursor - offset);
        const until = Math.max(from, origin + cueEnd - offset);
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
        // A held cue keeps its level past `until` (no release) and its oscillator runs on; releaseHeld() ends it. The
        // HOLD_LIMIT stop is only a backstop should neither the next phase nor a stop ever come.
        const stopAt = holding ? until + HOLD_LIMIT_SECONDS : until;
        if (!holding) {
          gain.gain.setValueAtTime(cue.level, Math.max(peak, until - cue.release));
          gain.gain.linearRampToValueAtTime(0, until);
        }
        oscillator.connect(gain);
        gain.connect(master!);
        const own: OscillatorNode[] = [oscillator];
        if (cue.vibrato) {
          const vibrato = audio.createOscillator();
          const depth = audio.createGain();
          vibrato.frequency.value = cue.vibrato.rate;
          depth.gain.value = cue.vibrato.depth;
          vibrato.connect(depth);
          depth.connect(oscillator.frequency);
          run(vibrato, from, stopAt, () => { vibrato.disconnect(); depth.disconnect(); });
          own.push(vibrato);
        }
        run(oscillator, from, stopAt, () => { oscillator.disconnect(); gain.disconnect(); });
        if (holding) held.push({ gain, sources: own });
      }
    }

    function run(source: OscillatorNode, from: number, until: number, cleanup: () => void) {
      sources.add(source);
      source.onended = () => {
        sources.delete(source);
        cleanup();
        if (sources.size === 0 && playback !== active) master?.disconnect(); // after a faded stop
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

    // Command runs: the caller reports each build-up frame index when the glasses have SHOWN it (the write was
    // acknowledged), and each phase starts then, from that frame's offset into the schedule. The phase's held cues
    // sustain until the next phase starts (scan -> lock) or the command is stopped (lock -> the explosion's boom).
    let phase: 'scan' | 'lock' | undefined;
    return (index: number) => {
      const next = index < POWER_LEVEL_BUILD_FRAMES ? 'scan' : 'lock';
      if (next === phase || playback !== active) return;
      if (phase === 'lock') return; // never back from the lock to the scan
      if (!attach()) { void unlock(); return; } // audio still suspended: this frame is silent, the next one tries again
      phase = next;
      const elapsed = index * frameMs / 1000;
      const start = audio.currentTime + 0.012;
      releaseHeld(start);
      if (next === 'scan') play(schedule.scan, start, elapsed, schedule.scanEnd, true);
      else play(schedule.lock, start, Math.max(0, elapsed - schedule.scanEnd), schedule.end - schedule.scanEnd, true);
    };
  }

  return {
    setEnabled(next: boolean) { enabled = next; if (!next) stop(0, 'power level sound turned off'); },
    unlock,
    // The running context while the sound is on: the explosion sound (power-level-explosion-sound.ts) shares it.
    context: () => (enabled && context?.state === 'running' ? context : undefined),
    start: (value: number, frameMs: number) => begin('command', value, frameMs),
    stop: (reason = 'stopped') => stop(0, reason),
    // Stop the glasses run's sound; fadeSeconds > 0 fades it out instead of cutting it (the explosion's boom takes over).
    stopCommand: (fadeSeconds = 0, reason = 'command stopped') => { if (playback?.kind === 'command') stop(fadeSeconds, reason); },
    // A one-off run of the sound for a given reading and pace (a phone extra's short scan, phone-extras.ts, 2026-12-16): the
    // whole build-up and lock on the nominal clock, like the Settings test. Plays only while the sound is on.
    // Resolves true when the sound started: sound on, audio resumed, and nothing stopped it while it resumed.
    async play(value: number, frameMs: number): Promise<boolean> {
      stop(0, 'another sound started');
      const revision = previewRevision;
      const running = await unlock();
      if (revision !== previewRevision) return false;
      if (!running) { diagnostic('Power level sound skipped: phone audio is unavailable or suspended.'); return false; }
      begin('preview', value, frameMs);
      return playback?.kind === 'preview';
    },
    async preview() {
      stop();
      const revision = previewRevision;
      await unlock();
      if (revision === previewRevision) begin('preview', POWER_LEVEL_OVERLOAD, POWER_LEVEL_SOUND_FRAME_MS);
    },
  };
}
