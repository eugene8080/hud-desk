import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

const SCRIPT = fileURLToPath(new URL('./wake-word.py', import.meta.url));
const DEFAULT_MODELS_FOLDER = fileURLToPath(new URL('../.local/wake-word/', import.meta.url));
const MODELS = [
  { name: 'melspectrogram.onnx', bytes: 1087958, sha256: 'ba2b0e0f8b7b875369a2c89cb13360ff53bac436f2895cced9f479fa65eb176f' },
  { name: 'embedding_model.onnx', bytes: 1326578, sha256: '70d164290c1d095d1d4ee149bc5e00543250a7316b59f31d056cff7bd3075c1f' },
  { name: 'hey_jarvis_v0.1.onnx', bytes: 1271370, sha256: '94a13cfe60075b132f6a472e7e462e8123ee70861bc3fb58434a73712ee0d2cb' },
];
const IDLE_MS = 8000;
const FRAME_BYTES = 2560;
const VAD_FRAME_BYTES = 640; // 20 ms.
// End of a command: 480 ms of silence after a short one ("next", "open reader"), 640 ms once the speech has lasted
// 1.2 s or more. Long commands ("stock chart for Google on Bloomberg") carry pauses between phrases; the short end kept
// "Open the stock chart for..." as the whole command twice on 2026-12-16 (docs/voice-commands.md, "Long commands").
const END_SILENCE_FRAMES = 24;
const LONG_END_SILENCE_FRAMES = 32;
const LONG_SPEECH_FRAMES = 60;
const PREVIEW_SILENCE_FRAMES = 12;
const START_SPEECH_FRAMES = 3;
const POSTROLL_FRAMES = 8;
// Audio kept before a follow-up reply's detected onset. The onset needs three loud frames, so a soft first sound
// (the f of "Facebook") falls before it: 160 ms turned "Facebook" into "Book." on 2026-12-16; 400 ms keeps it.
const PREROLL_FRAMES = 20;
// The longest command, in VAD frames (7 s), as the app's COMMAND_MS (app/src/wake-word.ts). 4 s cut long commands
// whose speaker waited for the cue before speaking.
const MAX_CAPTURE_FRAMES = 350;
export const MAX_WAKE_WORD_BYTES = 10 * FRAME_BYTES;

export class WakeWordError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function hasPinnedModels(folder) {
  try {
    return MODELS.every(({ name, bytes, sha256 }) => {
      const path = join(folder, name);
      const info = statSync(path);
      return info.isFile() && info.size === bytes && createHash('sha256').update(readFileSync(path)).digest('hex') === sha256;
    });
  } catch {
    // The optional files may be missing, still downloading or unreadable.
    return false;
  }
}

function frameRms(pcm, offset) {
  let energy = 0;
  for (let i = offset; i < offset + VAD_FRAME_BYTES; i += 2) energy += pcm.readInt16LE(i) ** 2;
  return Math.sqrt(energy / (VAD_FRAME_BYTES / 2));
}

function createEndpoint(followUp = false) {
  const frameLimit = followUp ? 1000 : MAX_CAPTURE_FRAMES;
  let frames = 0, consecutive = 0, firstSpeech = 0, lastSpeech = 0, lastPreview = 0, noise = 25;
  const onset = () => followUp && lastSpeech ? { startBytes: Math.max(0, firstSpeech - PREROLL_FRAMES) * VAD_FRAME_BYTES } : {};
  return pcm => {
    // Every frame of the packet is counted, also after an end: the app may keep sending audio after an end it judged
    // unfinished ('resume' below), and the byte offsets must stay those of the app's own buffer.
    for (let offset = 0; offset < pcm.length && frames < frameLimit; offset += VAD_FRAME_BYTES) {
      frames++;
      const rms = frameRms(pcm, offset);
      if (rms >= Math.max(90, 3 * noise)) {
        consecutive++;
        if (consecutive === START_SPEECH_FRAMES && !lastSpeech) firstSpeech = frames - consecutive;
        if (consecutive >= START_SPEECH_FRAMES || lastSpeech) lastSpeech = frames;
      } else {
        consecutive = 0;
        noise = 0.95 * noise + 0.05 * rms;
      }
    }
    const endFrames = lastSpeech - firstSpeech >= LONG_SPEECH_FRAMES ? LONG_END_SILENCE_FRAMES : END_SILENCE_FRAMES;
    if (lastSpeech && frames - lastSpeech >= endFrames) {
      // resume: more capture packets are welcome after this end; speech that starts again moves the end later.
      return { ...onset(), speechBytes: lastSpeech * VAD_FRAME_BYTES, endBytes: (lastSpeech + POSTROLL_FRAMES) * VAD_FRAME_BYTES, resume: true };
    }
    // Give the same snapshot to Whisper early, without ending capture. If the
    // speaker continues, the final endpoint gets a new snapshot instead.
    if (lastSpeech > lastPreview && frames - lastSpeech >= PREVIEW_SILENCE_FRAMES) {
      lastPreview = lastSpeech;
      return { ...onset(), previewBytes: (lastSpeech + POSTROLL_FRAMES) * VAD_FRAME_BYTES };
    }
    return onset();
  };
}

// At most one warm detector per bridge. The lease clears audio history on
// every new listening session and retires the process if the phone disappears.
export function createWakeWord({
  folder = process.env.HUD_DESK_WAKE_WORD_MODELS,
  python = process.env.HUD_DESK_WAKE_WORD_PYTHON || 'python',
  launch = spawn,
  warmVoice = () => {},
  log = console.info,
} = {}) {
  const modelsFolder = folder || DEFAULT_MODELS_FOLDER;
  const available = () => folder
    ? isAbsolute(folder) && MODELS.every(({ name }) => existsSync(join(folder, name)))
    : hasPinnedModels(modelsFolder);
  let active;
  let worker;
  let sessionNumber = 0;
  function release(reason) {
    const session = active;
    active = undefined;
    if (session) log(`[wake-word] stop session=${session.number} reason=${reason}`);
  }

  function close(reason = 'shutdown') {
    const process = worker;
    release(reason);
    worker = undefined;
    if (!process) return;
    clearTimeout(process.idle);
    process.reject?.(new WakeWordError(503, 'Wake-word detector stopped'));
    process.child.kill();
  }

  function reply(process, expected, bytes) {
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => { if (worker === process) close('detector-timeout'); }, 7000);
      process.reject = error => { clearTimeout(timeout); reject(error); };
      process.reply = line => {
        clearTimeout(timeout);
        process.reject = undefined;
        process.reply = undefined;
        if (expected.includes(line)) resolve(line);
        else { reject(new WakeWordError(503, 'Wake-word detector failed')); close('detector-reply'); }
      };
      if (bytes) {
        const header = Buffer.alloc(4);
        header.writeUInt32LE(bytes.length);
        process.child.stdin.write(Buffer.concat([header, bytes]));
      }
    });
  }

  function waitForAudio(process) {
    clearTimeout(process.idle);
    process.idle = setTimeout(() => { if (worker === process) close('idle'); }, IDLE_MS);
    process.idle.unref();
  }

  async function request(id, action, pcm) {
    if (!/^[a-f\d]{32}$/.test(id ?? '')
      || !['start', 'score', 'capture', 'follow', 'stop'].includes(action)
      || !Buffer.isBuffer(pcm) || pcm.length > MAX_WAKE_WORD_BYTES
      || (action === 'score' || action === 'capture' ? !pcm.length || pcm.length % FRAME_BYTES : pcm.length !== 0)) {
      throw new WakeWordError(400, 'Invalid wake-word packet');
    }
    if (action === 'stop') {
      if (active?.id === id) {
        if (worker.reply) close('requested');
        else {
          release('requested');
          waitForAudio(worker);
        }
      }
      return { detected: false };
    }
    if (action === 'start') {
      if (active) throw new WakeWordError(409, 'Wake-word detector is in use');
      const reuse = worker;
      if (!reuse) {
        if (!available()) throw new WakeWordError(503, 'Wake-word models are unavailable');
        const child = launch(python, ['-I', '-u', SCRIPT, modelsFolder], {
          windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'],
        });
        const process = worker = { child };
        const failed = () => { if (worker === process) close('detector-exit'); };
        child.once('error', failed);
        child.once('exit', failed);
        child.stdin.on('error', failed);
        createInterface({ input: child.stdout }).on('line', line => process.reply?.(line));
      }
      const process = worker;
      const session = { id, wakeSilenceMs: 0, number: ++sessionNumber };
      active = session;
      log(`[wake-word] start session=${session.number} warm=${Boolean(reuse)}`);
      clearTimeout(process.idle);
      // An empty frame resets all speech context in the warm Python worker.
      await reply(process, ['ready'], reuse ? Buffer.alloc(0) : undefined);
      if (active !== session) throw new WakeWordError(503, 'Wake-word detector stopped');
      if (!reuse) void Promise.resolve().then(warmVoice).catch(() => {});
      waitForAudio(process);
      return { detected: false };
    }
    const session = active;
    const process = worker;
    if (!session || session.id !== id || process.reply) throw new WakeWordError(409, 'Wake-word session is inactive');
    if (action === 'follow') {
      if (!session.endpoint) throw new WakeWordError(409, 'Wake-word command is inactive');
      session.endpoint = createEndpoint(true);
      waitForAudio(process);
      return { detected: false, capture: true };
    }
    if (action === 'capture') {
      if (!session.endpoint) throw new WakeWordError(409, 'Wake-word command is inactive');
      waitForAudio(process);
      return { detected: false, ...session.endpoint(pcm) };
    }
    if (session.endpoint) throw new WakeWordError(409, 'Wake-word command is already active');
    for (let offset = 0; offset < pcm.length; offset += VAD_FRAME_BYTES) {
      session.wakeSilenceMs = frameRms(pcm, offset) >= 90 ? 0 : Math.min(1000, session.wakeSilenceMs + 20);
    }
    clearTimeout(process.idle);
    const result = await reply(process, ['hit', 'quiet'], pcm);
    if (active !== session) throw new WakeWordError(409, 'Wake-word session is inactive');
    waitForAudio(process);
    if (result === 'quiet') return { detected: false };
    session.endpoint = createEndpoint();
    log(`[wake-word] wake session=${session.number}`);
    return { detected: true, capture: true, wakeSilenceMs: session.wakeSilenceMs };
  }

  return { available, request, close };
}
