// The phone-side sound of the power level explosion (docs/power-explosion.md): a crack, a deep boom, a long rumble and
// crackling debris that fade over the 10 s explosion, then a faint TV hiss under the 5 s static.
//
// Why samples and not an oscillator graph (power-level-sound.ts uses oscillators): every part here is shaped noise,
// and an AudioBuffer of computed samples is the plain Web Audio way to play noise. It also makes the sound a pure
// function of (sample rate, seed), so a test can measure it and scripts/render-power-explosion-preview.mjs can write
// the same sound to a WAV without a browser. Original synthesis; no recorded audio.

export const POWER_EXPLOSION_SOUND_SECONDS = 10;
export const POWER_STATIC_SOUND_SECONDS = 5;
// The same master level as the build-up (POWER_LEVEL_SOUND_VOLUME 0.24) would make the boom quieter than the beeps,
// because the boom's energy sits in bass a phone speaker cannot play. 0.5 keeps it the loudest part of the sequence.
export const POWER_EXPLOSION_VOLUME = 0.5;
export const POWER_STATIC_VOLUME = 0.18;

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

// The explosion: returns mono samples in -1..1, peak-normalised to 0.9.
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

    // The last 1.5 s fade to silence, so the explosion ends cleanly at 10 s.
    const tail = Math.min(1, (POWER_EXPLOSION_SOUND_SECONDS - t) / 1.5);
    out[i] = sample * tail;
  }
  let peak = 0;
  for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(out[i]));
  if (peak > 0) for (let i = 0; i < n; i++) out[i] = out[i] * 0.9 / peak;
  return out;
}

// The static hiss: high-passed noise with a little crackle, 100 ms fade in and 300 ms fade out.
export function staticSamples(rate: number, seed = 2): Float32Array {
  if (!Number.isFinite(rate) || rate < 8000) throw new Error(`Static sound: unsupported sample rate ${rate}`);
  const n = Math.round(POWER_STATIC_SOUND_SECONDS * rate);
  const out = new Float32Array(n);
  const rand = seededRandom(seed);
  let prev = 0, high = 0;
  for (let i = 0; i < n; i++) {
    const t = i / rate;
    const white = rand() * 2 - 1;
    high = 0.75 * (high + white - prev);
    prev = white;
    const pop = rand() < 0.0004 ? (rand() * 2 - 1) * 2.5 : 0;
    const env = Math.min(1, t / 0.1) * Math.min(1, (POWER_STATIC_SOUND_SECONDS - t) / 0.3);
    out[i] = Math.max(-1, Math.min(1, (high * 0.45 + pop * 0.3) * env));
  }
  return out;
}

type SoundKind = 'explosion' | 'static';

// Plays one of the two sounds through the phone's AudioContext; a new play or stop() ends the previous one at once.
// `getContext` returns the running context shared with the build-up sound, or undefined (sound off or not unlocked).
export function createPowerExplosionSound(getContext: () => AudioContext | undefined, diagnostic: (line: string) => void) {
  let playing: { source: AudioBufferSourceNode; gain: GainNode } | undefined;
  const cache = new Map<string, AudioBuffer>();

  function stop() {
    const was = playing;
    playing = undefined;
    if (!was) return;
    try { was.source.stop(); } catch { /* already stopped */ }
    was.source.disconnect();
    was.gain.disconnect();
  }

  function buffer(audio: AudioContext, kind: SoundKind): AudioBuffer {
    const key = `${kind}@${audio.sampleRate}`;
    let made = cache.get(key);
    if (!made) {
      const samples = kind === 'explosion' ? explosionSamples(audio.sampleRate) : staticSamples(audio.sampleRate);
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
      try { buffer(audio, 'explosion'); buffer(audio, 'static'); } catch (error) { diagnostic(`Power explosion sound: ${(error as Error).message}`); }
    },
    play(kind: SoundKind) {
      stop();
      const audio = getContext();
      if (audio?.state !== 'running') {
        diagnostic('Power explosion sound skipped: phone audio is off, unavailable or suspended.');
        return;
      }
      try {
        const source = audio.createBufferSource();
        source.buffer = buffer(audio, kind);
        const gain = audio.createGain();
        gain.gain.value = kind === 'explosion' ? POWER_EXPLOSION_VOLUME : POWER_STATIC_VOLUME;
        source.connect(gain);
        gain.connect(audio.destination);
        const own = { source, gain };
        source.onended = () => { if (playing === own) stop(); };
        playing = own;
        source.start(audio.currentTime + 0.01);
      } catch (error) {
        diagnostic(`Power explosion sound: ${(error as Error).message}`);
      }
    },
    stop,
  };
}
