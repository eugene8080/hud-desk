import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { executable } from './platform.mjs';
import { pcmWav } from './whisper.mjs';

const script = fileURLToPath(new URL('./chat-voice.py', import.meta.url));
const voiceDir = fileURLToPath(new URL('../.local/voice/', import.meta.url));
export const MAX_ASSET_BYTES = 32 * 1024 * 1024;
export const FUNASR_ENGINE = 'FunASR';
const MAX_SECONDS = 300;
const CHAT_IDLE_MS = 2 * 60_000;
const WATCH_IDLE_MS = 10 * 60_000;
const WARM_BACKOFF_MS = 10 * 60_000;

async function convert(ffmpeg, source, wav) {
  // A seekable input handles M4A files with their index at the end. Keep
  // playlists and network protocols out of the demuxer.
  await new Promise((resolve, reject) => {
    const child = spawn(ffmpeg, [
      '-nostdin', '-loglevel', 'error', '-protocol_whitelist', 'file',
      '-format_whitelist', 'ogg,mov,mp3,aac,wav,matroska,webm,amr,flac',
      '-i', source, '-map', '0:a:0', '-vn', '-ac', '1', '-ar', '16000',
      '-t', String(MAX_SECONDS + 1), '-c:a', 'pcm_s16le', '-f', 'wav', wav,
    ], { windowsHide: true, stdio: 'ignore', signal: AbortSignal.timeout(60000) });
    // Wait for close even after abort, so Windows can remove the input file.
    child.on('error', () => {});
    child.on('close', code => code === 0 ? resolve() : reject(new Error('Audio conversion failed')));
  });
}

function startWorker(python, settings, onStop) {
  const args = ['-I', '-u', script, settings.language, settings.script, String(MAX_SECONDS),
    settings.modelDir || '', settings.vadDir || ''];
  const child = spawn(python, args, { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] });
  const lines = createInterface({ input: child.stdout });
  let pending, stopped = false;
  function complete(value, error) {
    if (!pending) return;
    const { timer, resolve, reject } = pending;
    pending = undefined;
    clearTimeout(timer);
    if (error) reject(error);
    else resolve(value);
  }
  function stop() {
    if (stopped) return;
    stopped = true;
    lines.close();
    child.kill();
    complete(null, new Error('Chat speech worker stopped'));
    onStop();
  }
  child.on('error', stop);
  child.on('exit', stop);
  child.stdin.on('error', stop);
  lines.on('close', stop);
  lines.on('line', line => {
    try { complete(JSON.parse(line)); } catch { stop(); }
  });

  function receive(request, timeout) {
    return new Promise((resolve, reject) => {
      if (stopped) { reject(new Error('Chat speech worker stopped')); return; }
      pending = { resolve, reject, timer: setTimeout(stop, timeout) };
      if (request) child.stdin.write(JSON.stringify(request) + '\n');
    });
  }
  const ready = receive(null, 90000).then(value => {
    if (value?.ready !== true) throw new Error('Chat speech setup required');
  });
  return {
    get alive() { return !stopped; },
    ready,
    transcribe: (wav, language) => receive({ wav, language }, 120000),
    stop,
  };
}

export function createChatSpeech(settings, { start = startWorker, convertAudio = convert, now = () => performance.now() } = {}) {
  let queue = Promise.resolve(), idle, retry, worker;
  let closed = false, active = false, ready = false, watchUntil = 0;
  let resident = false, warmAfter = 0, reportWarmFailure;
  const stop = () => {
    clearTimeout(idle);
    const current = worker;
    worker = undefined;
    ready = false;
    current?.stop();
  };
  process.once('exit', stop);
  const ffmpegPath = () => executable('ffmpeg') || (settings.ffmpeg && existsSync(settings.ffmpeg) ? settings.ffmpeg : undefined);
  const pythonPath = () => {
    const venv = process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python';
    const localPython = join(voiceDir, 'venv', venv);
    if (settings.python) return existsSync(settings.python) ? settings.python : undefined;
    return existsSync(localPython) ? localPython : executable('python');
  };
  function scheduleIdle() {
    clearTimeout(idle);
    if (!resident && ready && !active) {
      // Messaging keeps its two-minute timeout without cutting short a recent watch extension.
      idle = setTimeout(stop, Math.max(CHAT_IDLE_MS, watchUntil - now()));
      idle.unref();
    }
  }
  // Keep sharing startup until its promise settles, even if the child has just exited.
  const hasWorker = () => worker && (!ready || worker.alive);
  function scheduleRetry() {
    clearTimeout(retry);
    if (!resident || closed || hasWorker()) return;
    retry = setTimeout(() => {
      if (now() < warmAfter) scheduleRetry();
      else void warmForWatch().catch(() => reportWarmFailure?.());
    }, Math.max(0, Math.ceil(warmAfter - now())));
    retry.unref();
  }
  function backOffWarmUp() {
    warmAfter = now() + WARM_BACKOFF_MS;
    scheduleRetry();
  }
  function workerFailed(current) {
    if (worker !== current) return;
    stop();
    backOffWarmUp();
  }
  function ensureWorker(python, forWatch) {
    if (hasWorker()) return worker;
    clearTimeout(retry);
    stop();
    let starting;
    try {
      starting = worker = start(python, settings, () => {
        // The readiness promise handles exits during startup.
        if (ready && resident) workerFailed(starting);
      });
    } catch (error) {
      backOffWarmUp();
      throw error;
    }
    void starting.ready.then(() => {
      if (worker !== starting) return;
      if (resident && !starting.alive) {
        workerFailed(starting);
        return;
      }
      ready = true;
      // Renew a background warm-up's window only if the key policy has not cleared it.
      if (forWatch && watchUntil > 0) watchUntil = now() + WATCH_IDLE_MS;
      scheduleIdle();
    }, () => {
      if (worker !== starting) return;
      workerFailed(starting);
    });
    return starting;
  }
  function inWorker(prepareWav, language, timing, forWatch = false) {
    const work = queue.then(async () => {
      const python = pythonPath();
      if (closed || !python) throw new Error('Chat speech setup required');
      active = true;
      clearTimeout(idle);
      let folder;
      try {
        folder = await mkdtemp(join(tmpdir(), 'orca-glass-audio-'));
        const wav = join(folder, 'audio.wav');
        await prepareWav(folder, wav);
        if (closed) throw new Error('Chat speech stopped');
        const cold = !ready || !worker?.alive;
        const starting = now();
        let current;
        try {
          current = ensureWorker(python, forWatch);
          await current.ready;
        } finally {
          if (timing && cold) timing.workerStart = Math.round(now() - starting);
        }
        if (closed) throw new Error('Chat speech stopped');
        const inference = now();
        try {
          const result = await current.transcribe(wav, language);
          if (resident && result?.error) workerFailed(current);
          return result;
        } catch (error) {
          if (resident) workerFailed(current);
          else if (worker === current) stop();
          throw error;
        } finally {
          if (timing) timing.inference = Math.round(now() - inference);
        }
      } finally {
        active = false;
        if (forWatch) watchUntil = now() + WATCH_IDLE_MS;
        scheduleIdle();
        if (folder) await rm(folder, { recursive: true, force: true, maxRetries: 3 });
      }
    });
    queue = work.catch(() => {});
    return work;
  }
  async function warmForWatch() {
    if (closed) return;
    watchUntil = now() + WATCH_IDLE_MS;
    if (hasWorker()) {
      scheduleIdle();
      return;
    }
    // Explicit requests still use ensureWorker and may retry during this window.
    if (now() < warmAfter) return;
    const python = pythonPath();
    if (python && ffmpegPath()) await ensureWorker(python, true).ready;
    else if (resident) backOffWarmUp();
  }
  return {
    // Offered to the app only when both tools exist; models are checked by the worker on first use.
    available: () => !closed && Boolean(ffmpegPath() && pythonPath()),
    warmForWatch,
    setWatchResident(enabled, onWarmFailure) {
      if (closed || resident === enabled) return;
      resident = enabled;
      reportWarmFailure = onWarmFailure;
      if (resident) scheduleRetry();
      else {
        clearTimeout(retry);
        watchUntil = 0;
      }
      scheduleIdle();
    },
    transcribe(loadAudio) {
      return inWorker(async (folder, wav) => {
        const ffmpeg = ffmpegPath();
        if (!ffmpeg) throw new Error('Chat speech setup required');
        const source = join(folder, 'audio');
        await writeFile(source, await loadAudio());
        await convertAudio(ffmpeg, source, wav);
      });
    },
    // Watch uploads have already passed the stricter stdin decoder and duration bound.
    transcribePcm: (pcm, language, timing) => inWorker((_folder, wav) => writeFile(wav, pcmWav(pcm)), language, timing, true),
    close() { closed = true; clearTimeout(retry); stop(); process.removeListener('exit', stop); },
  };
}
