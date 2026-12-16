// Synthetic PCM for the Hey Jarvis capture tests (2026-12-16, task jarvis-capture): mono 16 kHz PCM16, built from a
// seeded generator so every run is byte-identical. No recording of anyone's voice is used or stored.
//
// "G2-like" levels: the 1.0.389 bridge log showed that the G2's quiet room level reaches 90 RMS or more (the last
// 20 ms of every wake packet was at 90 or more), but no recording of it exists, so the fixtures sweep the floor
// from a quiet phone-like 20 RMS to a loud 400 RMS (about -38 dBFS). Speech is a voiced harmonic signal with syllable
// envelopes at 1500-3000 RMS (about -27 to -21 dBFS). Levels are frame RMS of int16 samples, as bridge/wake-word.mjs
// measures them.

export const SAMPLE_RATE = 16000;
export const BYTES_PER_MS = 32;

// mulberry32: a small seeded PRNG with a full 2^32 period, good enough for test noise.
export function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Standard normal samples by the Box-Muller transform.
function gaussian(random) {
  const u = Math.max(random(), 1e-12);
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * random());
}

const samples = ms => Math.round(ms * SAMPLE_RATE / 1000);

// Room noise: white Gaussian noise with the given RMS.
export function noise(ms, rms, random) {
  const out = new Float64Array(samples(ms));
  for (let i = 0; i < out.length; i++) out[i] = rms * gaussian(random);
  return out;
}

// One word: a 130 Hz voiced sound with five harmonics, split into syllables (each a raised-cosine envelope), scaled
// so the word's RMS is `rms`. Within-word dips between syllables fall to about 10% of the peak, as in real speech.
export function word(ms, rms, random, syllables = 1) {
  const n = samples(ms), out = new Float64Array(n);
  const pitch = 120 + 20 * random();
  for (let i = 0; i < n; i++) {
    const t = i / SAMPLE_RATE;
    const position = (i / n) * syllables % 1;
    const envelope = 0.1 + 0.9 * Math.sin(Math.PI * position) ** 2;
    let voice = 0;
    for (let h = 1; h <= 5; h++) voice += Math.sin(2 * Math.PI * pitch * h * t) / h;
    out[i] = envelope * (voice + 0.05 * gaussian(random));
  }
  const level = Math.sqrt(out.reduce((sum, v) => sum + v * v, 0) / n);
  for (let i = 0; i < n; i++) out[i] *= rms / level;
  return out;
}

export const silence = ms => new Float64Array(samples(ms));

// Parts end to end, then room noise of `floor` RMS over the whole clip, clipped to int16 and written little-endian.
export function clip(parts, floor, random) {
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const mixed = noise(total * 1000 / SAMPLE_RATE, floor, random);
  let at = 0;
  for (const part of parts) {
    for (let i = 0; i < part.length; i++) mixed[at + i] += part[i];
    at += part.length;
  }
  const pcm = Buffer.alloc(mixed.length * 2);
  for (let i = 0; i < mixed.length; i++) pcm.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(mixed[i]))), i * 2);
  return pcm;
}

// A spoken command after a wake: `lead` ms before the first word, words of [ms, syllables] with `gap` ms between
// them, then quiet to `total` ms. speechEnd is where the last word ends, in ms from the clip start.
export function command({ floor, level = 2500, lead = 300, words, gap = 120, total = 2500, seed = 1 }) {
  const random = seeded(seed);
  const parts = [silence(lead)];
  let at = lead;
  words.forEach(([ms, syllables], i) => {
    if (i) { parts.push(silence(gap)); at += gap; }
    parts.push(word(ms, level, random, syllables));
    at += ms;
  });
  parts.push(silence(Math.max(0, total - at)));
  return { pcm: clip(parts, floor, random), speechEnd: at, speechStart: lead };
}

// The app sends capture audio in 80 ms frames (app/src/wake-word.ts FRAME_BYTES) as soon as each is complete.
export function* packets(pcm, bytes = 2560) {
  for (let offset = 0; offset + bytes <= pcm.length; offset += bytes) yield { offset, pcm: pcm.subarray(offset, offset + bytes) };
}
