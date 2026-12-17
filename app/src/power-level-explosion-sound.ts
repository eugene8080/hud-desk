// The phone-side sound of the power level explosion (docs/power-explosion.md): a crack, a deep boom, a long rumble and
// crackling debris; as the cloud dissipates the rumble cross-fades into TV-static hiss, which fades out as the cloud
// does. One 10 s buffer. Eugene (2026-12-16): "get rid of the last static screen and just keep the cloud with static
// sound", so the hiss that used to play under a 5 s static screen now plays under the fading cloud.
//
// Why samples and not an oscillator graph (power-level-sound.ts uses oscillators): every part here is shaped noise,
// and an AudioBuffer of computed samples is the plain Web Audio way to play noise. It also makes the sound a pure
// function of (sample rate, seed), so a test can measure it and scripts/render-power-explosion-preview.mjs can write
// the same sound to a WAV without a browser. Original synthesis; no recorded audio.

export const POWER_EXPLOSION_SOUND_SECONDS = 10;
// The cross-fade, in seconds into the explosion: the hiss rises from HISS_FROM to HISS_FULL while the rumble falls from
// HISS_FROM to RUMBLE_GONE; everything fades out over the last FADE_OUT seconds. HISS_FROM is also when the cloud starts
// to dissipate (power-level-explosion.ts imports it, so picture and sound stay together).
export const POWER_EXPLOSION_HISS_FROM = 5;
export const POWER_EXPLOSION_HISS_FULL = 7;
export const POWER_EXPLOSION_RUMBLE_GONE = 8;
export const POWER_EXPLOSION_FADE_OUT = 1.2;
// The hiss's level in the buffer (the boom part peaks at 0.9). With POWER_EXPLOSION_VOLUME 0.6 this plays at about
// 0.11, a little above the old static screen's hiss (0.07), because it now has to carry the end on its own.
export const POWER_EXPLOSION_HISS_LEVEL = 0.18;
// The same master level as the build-up (POWER_LEVEL_SOUND_VOLUME 0.24) would make the boom quieter than the beeps,
// because the boom's energy sits in bass a phone speaker cannot play. 0.6 keeps it the loudest part of the sequence.
export const POWER_EXPLOSION_VOLUME = 0.6;

// mulberry32: a small seeded PRNG, so a seed gives the same sound every time (tests and the WAV preview).
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// One-pole low-pass coefficient for a cutoff in Hz at the given sample rate.
const onePole = (cutoff: number, rate: number) => 1 - Math.exp(-2 * Math.PI * cutoff / rate);

const smoothStep = (a: number, b: number, x: number) => { const k = Math.max(0, Math.min(1, (x - a) / (b - a))); return k * k * (3 - 2 * k); };

// The explosion: returns mono samples in -1..1. The boom part is peak-normalised to 0.9, then the hiss is added at its
// fixed level, so the hiss's loudness does not depend on how loud the boom happened to come out.
export function explosionSamples(rate: number, seed = 1): Float32Array {
  if (!Number.isFinite(rate) || rate < 8000) throw new Error(`Explosion sound: unsupported sample rate ${rate}`);
  const n = Math.round(POWER_EXPLOSION_SOUND_SECONDS * rate);
  const out = new Float32Array(n);
  const rand = seededRandom(seed);
  const noise = () => rand() * 2 - 1;

  // Debris crackles: short noise bursts, dense at first (about 45 a second) and thinning to about 2 a second.
  type Crack = { at: number; length: number; level: number; tone: number };
  const cracks: Crack[] = [];
  for (let t = 0.15; t < POWER_EXPLOSION_SOUND_SECONDS - 0.6;) {
    const rateNow = 2 + 43 * Math.exp(-t / 1.8);
    t += -Math.log(1 - rand() * 0.999) / rateNow; // exponential gaps: a Poisson process
    cracks.push({ at: t, length: 0.002 + rand() * 0.014, level: (0.25 + rand() * 0.55) * Math.exp(-t / 3.2), tone: 0.15 + rand() * 0.6 });
  }
  let crack = 0;

  let brown = 0, rumbleLow = 0, rumbleLow2 = 0, crackHigh = 0, crackPrev = 0, boomPhase = 0;
  const rumbleA = onePole(160, rate), rumbleB = onePole(90, rate);
  // A slow random wobble on the rumble so it rolls instead of hissing steadily.
  let wobble = 0, wobbleTarget = 0;
  for (let i = 0; i < n; i++) {
    const t = i / rate;
    const white = noise();

    // 1. Crack: 80 ms of high-passed noise with a 25 ms decay.
    let sample = 0;
    if (t < 0.08) {
      crackHigh = white - crackPrev + 0.6 * crackHigh; // first-order high-pass (difference) with a little feedback
      crackPrev = white;
      sample += 0.95 * crackHigh * Math.exp(-t / 0.025);
    }

    // 2. Boom: a sine sweeping 95 -> 30 Hz over 1.4 s, 5 ms attack, 0.9 s decay. tanh adds the harmonics a phone
    // speaker can play, so the boom is heard as well as felt.
    const sweep = 30 + 65 * Math.exp(-t / 0.35);
    boomPhase += 2 * Math.PI * sweep / rate;
    const boomEnv = Math.min(1, t / 0.005) * Math.exp(-t / 0.9);
    sample += Math.tanh(2.6 * Math.sin(boomPhase)) * 0.85 * boomEnv;

    // 3. Rumble: brown noise through two low-pass stages, up over 0.3 s, then a 2.6 s decay with a rolling wobble.
    brown = (brown + 0.02 * white) / 1.02;
    rumbleLow += rumbleA * (brown * 6 - rumbleLow);
    rumbleLow2 += rumbleB * (rumbleLow - rumbleLow2);
    if (i % Math.round(rate / 8) === 0) wobbleTarget = 0.6 + 0.4 * rand();
    wobble += 0.0005 * (wobbleTarget - wobble);
    const rumbleEnv = Math.min(1, t / 0.3) * Math.exp(-Math.max(0, t - 0.3) / 2.6);
    sample += Math.tanh(rumbleLow2 * 4) * 0.7 * rumbleEnv * (0.5 + wobble);

    // 4. Debris crackles.
    while (crack < cracks.length && cracks[crack].at + cracks[crack].length < t) crack++;
    for (let c = crack; c < cracks.length && cracks[c].at <= t; c++) {
      const k = cracks[c];
      const local = (t - k.at) / k.length;
      if (local >= 0 && local < 1) sample += white * k.level * (1 - local) * (k.tone + (1 - k.tone) * Math.abs(white));
    }

    // The boom part gives way to the hiss as the cloud dissipates.
    out[i] = sample * (1 - smoothStep(POWER_EXPLOSION_HISS_FROM, POWER_EXPLOSION_RUMBLE_GONE, t));
  }
  let peak = 0;
  for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(out[i]));
  if (peak > 0) for (let i = 0; i < n; i++) out[i] = out[i] * 0.9 / peak;
  // 5. The hiss under the dissipating cloud, then everything fades to silence by 10 s.
  const hiss = hissSamples(rate, n, seed + 1);
  for (let i = 0; i < n; i++) {
    const t = i / rate;
    const rise = smoothStep(POWER_EXPLOSION_HISS_FROM, POWER_EXPLOSION_HISS_FULL, t);
    const tail = Math.max(0, Math.min(1, (POWER_EXPLOSION_SOUND_SECONDS - t) / POWER_EXPLOSION_FADE_OUT));
    out[i] = Math.max(-1, Math.min(1, (out[i] + hiss[i] * POWER_EXPLOSION_HISS_LEVEL * rise) * tail));
  }
  return out;
}

// TV-static hiss, n samples at full level (the caller shapes it): high-passed white noise with a few pops, and a slow
// random swell (about four a second) so it sounds like a detuned set rather than a steady fan.
function hissSamples(rate: number, n: number, seed: number): Float32Array {
  const out = new Float32Array(n);
  const rand = seededRandom(seed);
  let prev = 0, high = 0, swell = 0.8, swellTarget = 0.8;
  const swellStep = Math.round(rate / 4);
  for (let i = 0; i < n; i++) {
    const white = rand() * 2 - 1;
    high = 0.75 * (high + white - prev); // first-order high-pass (difference) with a little feedback
    prev = white;
    if (i % swellStep === 0) swellTarget = 0.65 + 0.35 * rand();
    swell += 0.0004 * (swellTarget - swell);
    const pop = rand() < 0.0004 ? (rand() * 2 - 1) * 2.5 : 0;
    out[i] = Math.max(-1, Math.min(1, high * 0.9 * swell + pop * 0.5));
  }
  return out;
}

type SoundKind = 'explosion';

// Plays the explosion sound through the phone's AudioContext; a new play or stop() ends the previous one at once.
// `getContext` returns the running context shared with the build-up sound, or undefined (sound off or not unlocked).
export function createPowerExplosionSound(getContext: () => AudioContext | undefined, diagnostic: (line: string) => void) {
  let playing: { source: AudioBufferSourceNode; gain: GainNode } | undefined;
  const cache = new Map<string, AudioBuffer>();

  function stop(reason = 'stopped') {
    const was = playing;
    playing = undefined;
    if (!was) return;
    diagnostic(`Power explosion sound stopped: ${reason}.`);
    try { was.source.stop(); } catch { /* already stopped */ }
    was.source.disconnect();
    was.gain.disconnect();
  }

  function buffer(audio: AudioContext, kind: SoundKind): AudioBuffer {
    const key = `${kind}@${audio.sampleRate}`;
    let made = cache.get(key);
    if (!made) {
      const samples = explosionSamples(audio.sampleRate);
      made = audio.createBuffer(1, samples.length, audio.sampleRate);
      made.getChannelData(0).set(samples);
      cache.set(key, made);
    }
    return made;
  }

  return {
    // Compute the buffers ahead (during the build-up), so the explosion starts on time.
    prepare() {
      const audio = getContext();
      if (audio?.state !== 'running') return;
      try { buffer(audio, 'explosion'); } catch (error) { diagnostic(`Power explosion sound: ${(error as Error).message}`); }
    },
    play(kind: SoundKind) {
      stop('replaced by a new play');
      const audio = getContext();
      if (audio?.state !== 'running') {
        diagnostic('Power explosion sound skipped: phone audio is off, unavailable or suspended.');
        return;
      }
      try {
        const source = audio.createBufferSource();
        source.buffer = buffer(audio, kind);
        const gain = audio.createGain();
        gain.gain.value = POWER_EXPLOSION_VOLUME;
        source.connect(gain);
        gain.connect(audio.destination);
        const own = { source, gain };
        source.onended = () => { if (playing === own) { playing = undefined; source.disconnect(); gain.disconnect(); } };
        playing = own;
        source.start(audio.currentTime + 0.01);
      } catch (error) {
        diagnostic(`Power explosion sound: ${(error as Error).message}`);
      }
    },
    stop,
  };
}

// ---- Sound timing for the sequence ----------------------------------------------------------------------------------

// Which sound plays when, driven by what the glasses SHOW (Eugene, 2026-12-16, beta 1.0.399: "explosion is smooth now.
// But the audio always cuts out just before the 200m number refreshes onto the screen"). The build-up sound steps by
// the acknowledged build-up frames and its rising tone holds at the top; the boom starts when the explosion's first
// frame is acknowledged and fades the held tone out at that moment, so there is no silent gap however late the
// glasses write. The explosion's own clock starts at the same moment (power-level-explosion.ts, deps.shown), which
// keeps the cross-fade into hiss and the end in step with the cloud. Pure wiring, so a test can drive it with a fake
// display and a fake AudioContext.
export type PowerExplosionBuildupSound = {
  // Start the build-up sound; returns the frame callback (index shown on the glasses), or undefined when it is off.
  start(): ((index: number) => void) | undefined;
  stopCommand(fadeSeconds?: number, reason?: string): void;
};
export type PowerExplosionBoomSound = { prepare(): void; play(kind: 'explosion'): void; stop(reason?: string): void };
// The held build-up tone fades out over this while the boom starts (the boom's crack covers it).
export const POWER_EXPLOSION_HANDOVER_SECONDS = 0.03;

export function createPowerExplosionAudio(buildup: PowerExplosionBuildupSound, boom: PowerExplosionBoomSound) {
  let frame: ((index: number) => void) | undefined;
  let boomed = false;
  return {
    // The controller's phase changes. With the HUD's own build-up (own false) the HUD starts the build-up sound
    // itself (main.ts runPowerLevelEasterEgg) and drives it from its animator's acknowledged frames.
    phase(phase: 'buildup' | 'explosion' | 'end', detail: { own: boolean; end?: string }) {
      if (phase === 'buildup') {
        boomed = false;
        frame = detail.own ? buildup.start() : undefined;
        return;
      }
      if (phase === 'explosion') {
        // The build-up's frames are over; its held tone keeps sounding until the explosion is on the glasses.
        frame = undefined;
        return;
      }
      frame = undefined;
      buildup.stopCommand(0, `sequence ${detail.end ?? 'ended'}`);
      boom.stop(`sequence ${detail.end ?? 'ended'}`);
    },
    // The takeover's build-up frame now on the glasses.
    buildupShown(index: number) { frame?.(index); },
    // The first frame of a phase is on the glasses.
    shown(phase: 'buildup' | 'explosion') {
      if (phase !== 'explosion' || boomed) return;
      boomed = true;
      // Hand over by scheduling on the one shared AudioContext: the boom starts and the held tone fades in the same
      // instant. Nothing is closed or suspended.
      boom.play('explosion');
      buildup.stopCommand(POWER_EXPLOSION_HANDOVER_SECONDS, 'handover to the boom (first explosion frame shown)');
    },
    prepare() { boom.prepare(); },
  };
}
