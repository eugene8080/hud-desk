// Write the whole 200,000,000 sound to a WAV, as the phone plays it (docs/power-explosion.md): the 10 s build-up from
// buildPowerLevelSoundSchedule (power-level-sound.ts), the 10 s explosion and the 5 s static hiss from
// power-level-explosion-sound.ts. The explosion and hiss are the app's own samples; the build-up's oscillator cues are
// rendered here the way play() in power-level-sound.ts schedules them (linear frequency ramp, vibrato, linear gain
// envelope, master 0.24), so the file is a faithful preview, not a recording.
//   node scripts/render-power-explosion-preview.mjs [out.wav]   (default .local/power-explosion/power-level-200m.wav)
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { appLoader } from '../tests/app-loader.mjs';

const RATE = 22_050;
const out = process.argv[2] || '.local/power-explosion/power-level-200m.wav';
const load = appLoader();
const { buildPowerLevelSoundSchedule, POWER_LEVEL_SOUND_VOLUME, POWER_LEVEL_SOUND_FRAME_MS } = load('power-level-sound');
const { explosionSamples, staticSamples, POWER_EXPLOSION_VOLUME, POWER_STATIC_VOLUME } = load('power-level-explosion-sound');
const { POWER_LEVEL_MAX } = load('wake-word');
const { POWER_BUILDUP_MS, POWER_EXPLOSION_MS, POWER_STATIC_MS } = load('power-level-explosion');

const total = Math.ceil((POWER_BUILDUP_MS + POWER_EXPLOSION_MS + POWER_STATIC_MS) / 1000 * RATE);
const mix = new Float32Array(total);
const schedule = buildPowerLevelSoundSchedule(POWER_LEVEL_MAX, POWER_LEVEL_SOUND_FRAME_MS);

// One oscillator cue, clipped to its phase end, starting at `origin` seconds.
function renderCue(cue, origin, phaseEnd) {
  const end = Math.min(cue.at + cue.duration, phaseEnd);
  if (end <= cue.at) return;
  const from = origin + cue.at, until = origin + end;
  const peak = Math.min(from + cue.attack, (from + until) / 2);
  const holdEnd = Math.max(peak, until - cue.release);
  let phase = 0;
  for (let i = Math.floor(from * RATE); i < Math.min(total, Math.ceil(until * RATE)); i++) {
    const t = i / RATE;
    const local = t - origin - cue.at;
    let f = cue.frequency + ((cue.endFrequency ?? cue.frequency) - cue.frequency) * local / cue.duration;
    if (cue.vibrato) f += cue.vibrato.depth * Math.sin(2 * Math.PI * cue.vibrato.rate * local);
    phase += f / RATE;
    const p = phase % 1;
    const wave = cue.wave === 'triangle' ? 1 - 4 * Math.abs(p - 0.5) : Math.sin(2 * Math.PI * p);
    const gain = t < peak ? cue.level * (t - from) / Math.max(1e-6, peak - from)
      : t < holdEnd ? cue.level
        : cue.level * Math.max(0, (until - t) / Math.max(1e-6, until - holdEnd));
    mix[i] += wave * gain * POWER_LEVEL_SOUND_VOLUME;
  }
}
for (const cue of schedule.scan) renderCue(cue, 0, schedule.scanEnd);
for (const cue of schedule.lock) renderCue(cue, schedule.scanEnd, schedule.end - schedule.scanEnd);
const place = (samples, at, volume) => {
  const offset = Math.round(at * RATE);
  for (let i = 0; i < samples.length && offset + i < total; i++) mix[offset + i] += samples[i] * volume;
};
place(explosionSamples(RATE), POWER_BUILDUP_MS / 1000, POWER_EXPLOSION_VOLUME);
place(staticSamples(RATE), (POWER_BUILDUP_MS + POWER_EXPLOSION_MS) / 1000, POWER_STATIC_VOLUME);

// 16-bit PCM mono WAV. Clip rather than normalise, so the levels are the app's levels.
const data = Buffer.alloc(total * 2);
let clipped = 0;
for (let i = 0; i < total; i++) {
  const v = Math.max(-1, Math.min(1, mix[i]));
  if (v !== mix[i]) clipped++;
  data.writeInt16LE(Math.round(v * 32767), i * 2);
}
const header = Buffer.alloc(44);
header.write('RIFF', 0); header.writeUInt32LE(36 + data.length, 4); header.write('WAVE', 8);
header.write('fmt ', 12); header.writeUInt32LE(16, 16); header.writeUInt16LE(1, 20); header.writeUInt16LE(1, 22);
header.writeUInt32LE(RATE, 24); header.writeUInt32LE(RATE * 2, 28); header.writeUInt16LE(2, 32); header.writeUInt16LE(16, 34);
header.write('data', 36); header.writeUInt32LE(data.length, 40);
await mkdir(dirname(out), { recursive: true });
await writeFile(out, Buffer.concat([header, data]));
console.log(`${out}: ${(total / RATE).toFixed(2)} s at ${RATE} Hz, ${clipped} clipped samples`);
