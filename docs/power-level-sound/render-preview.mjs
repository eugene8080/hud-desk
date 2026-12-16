// Run from this checkout with Node after installing the app's dependencies.
import { writeFile } from 'node:fs/promises';
import { appLoader } from '../../tests/app-loader.mjs';

const load = appLoader();
const { buildPowerLevelSoundSchedule, POWER_LEVEL_SOUND_VOLUME } = load('power-level-sound');
const { POWER_LEVEL_OVERLOAD } = load('wake-word');
const { scan, lock, scanEnd, end } = buildPowerLevelSoundSchedule(POWER_LEVEL_OVERLOAD);
const rate = 24_000;
const samples = new Float32Array(Math.ceil(end * rate));
const cycle = 2 * Math.PI;

// Render the same oscillator shapes, linear ramps and envelopes as the phone.
for (const [cues, offset, phaseEnd] of [[scan, 0, scanEnd], [lock, scanEnd, end - scanEnd]]) {
  for (const cue of cues) {
    const start = Math.round((offset + cue.at) * rate);
    const length = Math.min(cue.duration, phaseEnd - cue.at);
    const attack = Math.min(cue.attack, length / 2);
    const releaseAt = Math.max(attack, length - cue.release);
    let phase = 0;
    for (let i = 0; i < Math.floor(length * rate); i++) {
      const t = i / rate;
      const level = cue.level * Math.min(t / attack, 1, (length - t) / (length - releaseAt));
      const slope = ((cue.endFrequency ?? cue.frequency) - cue.frequency) / cue.duration;
      const vibrato = cue.vibrato ? cue.vibrato.depth * Math.sin(cycle * cue.vibrato.rate * t) : 0;
      const sine = Math.sin(phase);
      const wave = cue.wave === 'triangle' ? 2 * Math.asin(sine) / Math.PI : sine;
      samples[start + i] += POWER_LEVEL_SOUND_VOLUME * level * wave;
      phase += cycle * (cue.frequency + slope * t + vibrato) / rate;
    }
  }
}

const wav = Buffer.alloc(44 + samples.length * 2);
wav.write('RIFF', 0);
wav.writeUInt32LE(wav.length - 8, 4);
wav.write('WAVEfmt ', 8);
wav.writeUInt32LE(16, 16);
wav.writeUInt16LE(1, 20); // PCM
wav.writeUInt16LE(1, 22); // mono
wav.writeUInt32LE(rate, 24);
wav.writeUInt32LE(rate * 2, 28);
wav.writeUInt16LE(2, 32);
wav.writeUInt16LE(16, 34);
wav.write('data', 36);
wav.writeUInt32LE(wav.length - 44, 40);
for (const [i, sample] of samples.entries()) {
  wav.writeInt16LE(Math.round(Math.max(-1, Math.min(1, sample)) * 32767), 44 + i * 2);
}
await writeFile(new URL('./preview.wav', import.meta.url), wav);
