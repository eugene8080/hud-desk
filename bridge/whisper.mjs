// Upstream local transcription: G2 PCM (16 kHz mono s16le) → whisper.cpp.
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { resolveWhisperModel, whisperBinaries, whisperModelIsMultilingual } from './platform.mjs';
const localVoice = fileURLToPath(new URL('../.local/voice/', import.meta.url));
const { bin: WHISPER_BIN, server: WHISPER_SERVER } = whisperBinaries(localVoice);
export { WHISPER_BIN, WHISPER_SERVER };
export const MODEL = resolveWhisperModel(localVoice);
export function voiceMissing({ server = WHISPER_SERVER, model = MODEL, exists = existsSync } = {}) {
  const missing = [];
  if (!exists(server)) missing.push(`server ${JSON.stringify(server)}`);
  if (!exists(model)) missing.push(`model ${JSON.stringify(model)}`);
  return missing.length ? `missing ${missing.join(' and ')}` : '';
}
export const voiceAvailable = paths => !voiceMissing(paths);

export function startWhisper(missing = voiceMissing()) {
  if (missing) {
    console.warn(`Local speech engine off: ${missing}`);
    return;
  }
  return warmWhisper().then(() => console.log('Local speech engine ready')).catch(e => console.error(e.message));
}
// Same file as bridge/local-cloud-ai.mjs VOICE_GPU_MODEL / platform LARGE_TURBO.
const VOICE_GPU_MODEL = 'ggml-large-v3-turbo-q5_0.bin';
// Whisper invents short phrases ('you', 'Thank you.') for quiet microphone noise,
// and its no-speech probability does not flag them. Silero voice-activity
// detection skips non-speech audio before decoding; silence then yields ''.
export const VAD_MODEL = process.env.WHISPER_VAD_MODEL || join(localVoice, 'ggml-silero-v5.1.2.bin');
// Default matches today's behaviour: base model on the CPU (-ng). Local-or-cloud AI can
// start a GPU worker with the larger model when the user chooses that row.
export const whisperArgs = (port, options = {}) => {
  // Older callers pass a boolean vad flag as the second argument (tests/whisper.test.mjs).
  const opts = typeof options === 'boolean' ? { vad: options } : (options || {});
  const model = opts.model ?? MODEL;
  const gpu = opts.gpu === true;
  const vad = opts.vad ?? existsSync(VAD_MODEL);
  return ['-m', model, '--host', '127.0.0.1', '--port', String(port), '-nt', '-sns',
    ...(gpu ? [] : ['-ng']), ...(vad ? ['--vad', '-vm', VAD_MODEL] : [])];
};

let worker, ready, workerKey, loadedKey;
export function stopWhisper() {
  worker?.kill();
  worker = undefined;
  ready = undefined;
  workerKey = undefined;
  loadedKey = undefined;
}
process.once('exit', stopWhisper);

function modelFor(mode) {
  if (mode === 'local-gpu') {
    const path = join(localVoice, VOICE_GPU_MODEL);
    return existsSync(path) ? path : MODEL;
  }
  return MODEL;
}

const keyFor = (mode, model) => `${mode === 'local-gpu' ? 'gpu' : 'cpu'}:${model}`;

const CPU_ENGINE = 'Whisper';
const GPU_ENGINE = 'Whisper GPU';

// whisper.cpp can continue on CPU even when the GPU was requested.
export function whisperStartupEngine(stderr) {
  const lines = createInterface({ input: stderr });
  let engine;
  lines.on('line', line => {
    if (line.includes('whisper_backend_init_gpu: using ')) engine = GPU_ENGINE;
    if (/whisper_backend_init_gpu: (no GPU found|failed to initialize )/.test(line)) engine = CPU_ENGINE;
  });
  return () => {
    lines.close();
    stderr.resume(); // Drain inference diagnostics without logging or retaining them.
    return engine;
  };
}

export async function warmWhisper(mode) {
  return (await whisperWorker(mode)).base;
}

// Keep the upstream model resident, on loopback only. Never reuse an unknown service.
function whisperWorker(mode = 'local-cpu') {
  const gpu = mode === 'local-gpu';
  const model = modelFor(mode);
  const key = keyFor(mode, model);
  if (ready && workerKey === key) return ready;
  if (ready) stopWhisper();
  workerKey = key;
  ready = (async () => {
    if (!existsSync(WHISPER_SERVER) || !existsSync(model)) {
      throw new Error('Local speech recognition is not configured');
    }
    const reservation = createServer();
    await new Promise((resolve, reject) => { reservation.once('error', reject); reservation.listen(0, '127.0.0.1', resolve); });
    const port = reservation.address().port;
    await new Promise(resolve => reservation.close(resolve));
    const child = spawn(WHISPER_SERVER, whisperArgs(port, { model, gpu }), { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] });
    worker = child;
    let failure;
    const startupEngine = gpu ? whisperStartupEngine(child.stderr) : () => CPU_ENGINE;
    if (!gpu) child.stderr.resume();
    child.on('error', e => { failure = e; });
    child.on('exit', () => { failure ||= new Error('Local speech engine stopped'); if (worker === child) { worker = undefined; ready = undefined; workerKey = undefined; } });
    const base = `http://127.0.0.1:${port}`;
    const deadline = Date.now() + 30000;
    while (Date.now() < deadline) {
      if (failure) throw failure;
      const response = await fetch(`${base}/health`, { signal: AbortSignal.timeout(500) }).catch(() => null);
      if (response?.ok) {
        if (worker === child) loadedKey = key;
        return { base, engine: startupEngine() };
      }
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    throw new Error('Local speech engine startup timed out');
  })().catch(e => { stopWhisper(); throw e; });
  return ready;
}

export function pcmWav(pcm) {
  const h = Buffer.alloc(44);
  h.write('RIFF', 0);
  h.writeUInt32LE(36 + pcm.length, 4);
  h.write('WAVEfmt ', 8);
  h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20); // PCM
  h.writeUInt16LE(1, 22); // mono
  h.writeUInt32LE(16000, 24);
  h.writeUInt32LE(32000, 28);
  h.writeUInt16LE(2, 32);
  h.writeUInt16LE(16, 34);
  h.write('data', 36);
  h.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([h, pcm]);
}

// Glasses calls use the default fail-fast behavior. A waiting watch call shares one
// deadline across all turns, including if another caller claims the engine first.
export function createSpeechSingleFlight() {
  let running;
  return async (work, waitMs = 0) => {
    const deadline = performance.now() + waitMs;
    const busyError = () => new Error('Speech engine is busy; try again when the current transcription finishes');
    while (running) {
      const remaining = deadline - performance.now();
      if (remaining <= 0) throw busyError();
      let timer;
      try {
        const expired = await Promise.race([running, new Promise(resolve => { timer = setTimeout(resolve, remaining, true); })]);
        if (expired) throw busyError();
      } finally {
        clearTimeout(timer);
      }
    }
    const result = Promise.resolve().then(work);
    const mine = result.then(() => {}, () => {});
    running = mine;
    try { return await result; }
    finally { if (running === mine) running = undefined; }
  };
}

const runSingleFlight = createSpeechSingleFlight();

export async function transcribe(pcm, lang, options) {
  return (await transcribeWithEngine(pcm, lang, options)).text;
}

export async function transcribeWithEngine(pcm, lang = 'en', { mode = 'local-cpu', waitMs, timing, prompt = '' } = {}) {
  if (lang !== 'en' && lang !== 'ja') throw new Error('Unsupported transcription language');
  if (!voiceAvailable() && mode === 'local-cpu') throw new Error('Local speech recognition is not configured');
  if (!Buffer.isBuffer(pcm) || pcm.length % 2 || pcm.length > 16000 * 2 * 90) throw new Error('Invalid microphone PCM');
  const model = modelFor(mode);
  if (!existsSync(WHISPER_SERVER) || !existsSync(model)) throw new Error('Local speech recognition is not configured');
  if (lang === 'ja' && !whisperModelIsMultilingual(model)) {
    throw new Error('Japanese transcription requires a multilingual Whisper model (run setup with --multilingual or set WHISPER_MODEL)');
  }
  // Empty/tiny captures and digital silence must not produce a hallucinated reply.
  if (pcm.length < 8000) return { text: '' };
  let energy = 0;
  for (let i = 0; i < pcm.length; i += 2) energy += pcm.readInt16LE(i) ** 2;
  if (Math.sqrt(energy / (pcm.length / 2)) < 30) return { text: '' };
  return runSingleFlight(async () => {
    const cold = !ready || loadedKey !== keyFor(mode, model);
    const started = performance.now();
    let worker;
    try { worker = await whisperWorker(mode); }
    finally {
      if (timing && cold) timing.workerStart = Math.round(performance.now() - started);
    }
    const inference = performance.now();
    try {
      const form = new FormData();
      form.set('file', new Blob([pcmWav(pcm)], { type: 'audio/wav' }), 'speech.wav');
      form.set('language', lang);
      form.set('response_format', 'json');
      form.set('temperature', '0');
      // Clear the prompt on ordinary dictation too. Older server builds can
      // retain multipart parameter values between inference requests.
      form.set('prompt', prompt);
      const response = await fetch(`${worker.base}/inference`, { method: 'POST', body: form, signal: AbortSignal.timeout(60000) });
      if (!response.ok) throw new Error(`Local transcription failed (${response.status})`);
      const result = await response.json();
      if (typeof result.text !== 'string') throw new Error('Invalid local transcription response');
      return { text: result.text.trim(), engine: worker.engine };
    } catch (e) {
      // A timed-out native inference may still be running; discard that worker.
      if (e.name === 'TimeoutError' || e.name === 'AbortError') stopWhisper();
      throw e;
    } finally {
      if (timing) timing.inference = Math.round(performance.now() - inference);
    }
  }, waitMs);
}
