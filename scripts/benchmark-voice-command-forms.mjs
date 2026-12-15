// One-word vs multi-word Hey Jarvis commands on our own pipeline (2026-12-15; Eugene: "if I just say next sometimes
// it doesn't pick it up as well as next page"). Each clip from scripts/voice-command-samples.ps1 goes through the
// bridge's private POST /api/transcribe (the path wake commands use, local Whisper on the CPU, the default) and then
// the app's matchWakeCommand. A clip counts as recognised when the transcript matches the same command the written
// phrase matches. Every clip runs clean and with light noise.
// Generated audio and the per-clip JSON stay in .local/voice-forms. No pairing, no cloud provider.
//   pwsh -NoProfile -File scripts/voice-command-samples.ps1
//   node scripts/benchmark-voice-command-forms.mjs
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { createBridge } from '../bridge/server.mjs';
import { stopWhisper, warmWhisper } from '../bridge/whisper.mjs';
import { appLoader } from '../tests/app-loader.mjs';

const { matchWakeCommand, wakeNumberCorrection, wakeVocabulary } = appLoader()('wake-word');
const comparingNumbers = process.argv.includes('--compare-number-prompts');
const root = resolve(comparingNumbers ? '.local/voice-numbers' : '.local/voice-forms');
const audio = join(root, 'audio');
// The forms file: scripts/voice-command-forms.json (round 1) or the file named on the command line (round 2).
const formsFile = process.argv[2] ?? 'voice-command-forms.json';
const { pairs } = JSON.parse(await readFile(new URL(`./${formsFile.replace(/^scripts[\/]/, '')}`, import.meta.url), 'utf8'));
const label = pair => `${pair.short} / ${pair.long}`;
const token = randomBytes(32).toString('hex');
const SAMPLE_RATE = 16000;
const vocabulary = wakeVocabulary(new Set(['select', 'page', 'next', 'previous', 'back', 'hud', 'coding',
  'email', 'chat', 'reader', 'ai', 'markets', 'menu', 'recent', 'refresh', 'stop', 'commands']), 12);
// Light noise: Gaussian noise at 15 dB below the clip's speech RMS (a quiet room with a fan, not a street).
const NOISE_SNR_DB = 15;
// Silence around the command as the wake capture delivers it: a short lead-in and the bridge's 480 ms endpoint.
const LEAD_MS = 250, TAIL_MS = 480;

// 16-bit PCM from a RIFF WAV file (the data chunk), validated as 16 kHz mono.
function pcmOf(wave, name) {
  assert.equal(wave.toString('ascii', 0, 4), 'RIFF', name);
  let offset = 12, format;
  while (offset + 8 <= wave.length) {
    const id = wave.toString('ascii', offset, offset + 4), size = wave.readUInt32LE(offset + 4);
    if (id === 'fmt ') format = { channels: wave.readUInt16LE(offset + 10), rate: wave.readUInt32LE(offset + 12), bits: wave.readUInt16LE(offset + 22) };
    if (id === 'data') {
      assert.deepEqual(format, { channels: 1, rate: SAMPLE_RATE, bits: 16 }, `${name}: expected 16 kHz 16-bit mono`);
      return wave.subarray(offset + 8, offset + 8 + size);
    }
    offset += 8 + size + size % 2;
  }
  throw new Error(`${name}: no data chunk`);
}

const rms = pcm => {
  let sum = 0, n = 0;
  for (let i = 0; i + 1 < pcm.length; i += 2) { const v = pcm.readInt16LE(i); sum += v * v; n++; }
  return Math.sqrt(sum / Math.max(1, n));
};
// The speech RMS: frames (20 ms) above a floor, so leading and trailing silence do not dilute the level.
function speechRms(pcm) {
  const frame = 640, levels = [];
  for (let i = 0; i + frame <= pcm.length; i += frame) levels.push(rms(pcm.subarray(i, i + frame)));
  const voiced = levels.filter(level => level >= 90);
  return voiced.length ? Math.sqrt(voiced.reduce((sum, level) => sum + level * level, 0) / voiced.length) : 0;
}
// A seeded generator, so every run adds the same noise to the same clip (results repeat).
function gaussian(seed) {
  let state = seed >>> 0 || 1;
  const next = () => { state ^= state << 13; state >>>= 0; state ^= state >>> 17; state ^= state << 5; state >>>= 0; return state / 2 ** 32; };
  return () => Math.sqrt(-2 * Math.log(next() || 1e-12)) * Math.cos(2 * Math.PI * next());
}
function padded(pcm, noise, seed) {
  const out = Buffer.alloc(LEAD_MS * 32 + pcm.length + TAIL_MS * 32);
  pcm.copy(out, LEAD_MS * 32);
  if (noise) {
    const sigma = speechRms(pcm) / 10 ** (NOISE_SNR_DB / 20), random = gaussian(seed);
    for (let i = 0; i + 1 < out.length; i += 2) {
      out.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(out.readInt16LE(i) + sigma * random()))), i);
    }
  }
  return out;
}

const bridge = createBridge({
  token, mailConfig: null, beeperConfig: null, readerConfig: { enabled: false },
  privateHosts: ['127.0.0.1'], localAgentsConfig: { enabled: false }, widgetConfig: { enabled: false },
  aiOptions: { calendar: null }, localCloudOptions: { dir: join(root, 'speech-settings') },
  orcaClient: { listThreads: async () => [] },
});
bridge.listen(0, '127.0.0.1');
await once(bridge, 'listening');
async function transcribe(pcm, prompt) {
  const response = await fetch(`http://127.0.0.1:${bridge.address().port}/api/transcribe?${new URLSearchParams({ lang: 'en', ...(prompt && { prompt }) })}`, {
    method: 'POST', body: pcm, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/octet-stream' },
    signal: AbortSignal.timeout(20000),
  });
  assert.ok(response.ok, `transcribe: ${response.status}`);
  return (await response.json()).text ?? '';
}

const files = (await readdir(audio)).filter(name => name.endsWith('.wav'));
const rows = [];
try {
  await warmWhisper('local-cpu');
  for (const pair of pairs) {
    for (const form of ['short', 'long']) {
      const phrase = pair[form], expected = JSON.stringify(matchWakeCommand(phrase));
      assert.notEqual(expected, undefined, `'${phrase}' is not a command`);
      const slug = phrase.replaceAll(' ', '-');
      const clips = files.filter(name => name.endsWith(`_${slug}.wav`));
      assert.ok(clips.length, `no clips for '${phrase}'`);
      for (const [i, name] of clips.entries()) {
        const pcm = pcmOf(await readFile(join(audio, name)), name);
        assert.ok(speechRms(pcm) > 0, `${name} is silent`);
        for (const noise of [false, true]) {
          const buffer = padded(pcm, noise, i + 1 + phrase.length * 97);
          const text = await transcribe(buffer);
          const [voice, rate] = name.split('_');
          const row = { pair: label(pair), form, phrase, voice, rate: Number(rate), noise, text: text.trim(),
            ok: JSON.stringify(matchWakeCommand(text)) === expected };
          if (comparingNumbers) {
            const biased = await transcribe(buffer, vocabulary);
            row.biased = biased;
            row.biasedOk = JSON.stringify(matchWakeCommand(biased)) === expected;
            row.correction = wakeNumberCorrection(text, 12);
            row.biasedCorrection = wakeNumberCorrection(biased, 12);
            row.target = JSON.parse(expected).select;
          }
          rows.push(row);
        }
      }
    }
  }
} finally {
  await new Promise(done => bridge.close(done));
  stopWhisper();
}

await writeFile(join(root, `results-${formsFile.replace(/\.json$/, '')}.json`), JSON.stringify(rows, null, 2));
// Per pair: recognised / total for each form, clean and noisy together, then the noisy share alone.
const share = list => `${list.filter(row => row.ok).length}/${list.length}`;
console.log('pair                            short   long   short noisy  long noisy');
for (const pair of pairs) {
  const of = (form, noise) => rows.filter(row => row.pair === label(pair) && row.form === form && (noise === undefined || row.noise === noise));
  console.log(`${label(pair).padEnd(30)} ${share(of('short')).padStart(6)} ${share(of('long')).padStart(6)} `
    + `${share(of('short', true)).padStart(12)} ${share(of('long', true)).padStart(11)}`);
}
const total = form => rows.filter(row => row.form === form);
console.log(`all             short ${share(total('short'))}   long ${share(total('long'))}`);
for (const row of rows.filter(row => !row.ok)) console.log(`miss: ${row.phrase} (${row.voice} ${row.rate}${row.noise ? ' noisy' : ''}) -> ${JSON.stringify(row.text)}`);
if (comparingNumbers) {
  const stats = list => ({
    total: list.length,
    exact: list.filter(row => row.ok).length,
    correctConfirmations: list.filter(row => row.correction === row.target).length,
    incorrectConfirmations: list.filter(row => row.correction && row.correction !== row.target).length,
    biasedExact: list.filter(row => row.biasedOk).length,
    biasedWrongSelections: list.filter(row => !row.biasedOk && typeof matchWakeCommand(row.biased) === 'object'
      && 'select' in matchWakeCommand(row.biased)).length,
    baselineWrongSelections: list.filter(row => !row.ok && typeof matchWakeCommand(row.text) === 'object'
      && 'select' in matchWakeCommand(row.text)).length,
    biasedCorrectConfirmations: list.filter(row => row.biasedCorrection === row.target).length,
    biasedIncorrectConfirmations: list.filter(row => row.biasedCorrection && row.biasedCorrection !== row.target).length,
  });
  console.log(JSON.stringify({ short: stats(rows.filter(row => row.form === 'short')),
    long: stats(rows.filter(row => row.form === 'long')), ten: stats(rows.filter(row => row.target === 10)) }));
}
