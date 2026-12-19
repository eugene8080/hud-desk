import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

const SCRIPT = fileURLToPath(new URL('./wake-word.py', import.meta.url));
const DEFAULT_MODELS_FOLDER = fileURLToPath(new URL('../.local/wake-word/', import.meta.url));
// openWakeWord's shared feature models (Apache-2.0 code; the embedding model is Google's speech_embedding, Apache-2.0),
// downloaded into the ignored .local/wake-word/ folder and checked by size and hash (docs/wake-word.md).
const MODELS = [
  { name: 'melspectrogram.onnx', bytes: 1087958, sha256: 'ba2b0e0f8b7b875369a2c89cb13360ff53bac436f2895cced9f479fa65eb176f' },
  { name: 'embedding_model.onnx', bytes: 1326578, sha256: '70d164290c1d095d1d4ee149bc5e00543250a7316b59f31d056cff7bd3075c1f' },
];
// The built-in wake phrase "Okay Krakora": our own model, trained with openWakeWord's Apache-2.0 tools on data that
// allows commercial use (docs/wake-word.md, "Okay Krakora model"), tracked in the repo. HUD Desk never ships or
// downloads the CC BY-NC-SA Hey Jarvis model (2026-12-18).
export const BUILTIN_CLASSIFIER = fileURLToPath(new URL('./models/okay_krakora.onnx', import.meta.url));
// 0.995 (docs/wake-word.md, "Okay Krakora model", measured 2026-12-19): 3.4 false wakes/h on openWakeWord's held-out
// set, 0.33/h on 3.1 h of real meetings, 99.5% recall on held-out synthetic positives. Eugene's npm run wake:test on
// the G2 microphone decides whether it moves.
export const BUILTIN_THRESHOLD = 0.995;
// A custom model (Settings, advanced): an absolute path to an .onnx of at most this size.
export const MAX_CUSTOM_MODEL_BYTES = 50 * 1024 * 1024;
const IDLE_MS = 8000;
const FRAME_BYTES = 2560;
const VAD_FRAME_BYTES = 640; // 20 ms.
// End of a command: 440 ms of silence. Jarvis is navigation only (docs/jarvis-navigation.md): commands are one to
// three words with no pause inside, so the 640 ms end and the unfinished-phrase hold of 1.0.388, made for long
// stock lookups, were removed on 2026-12-16.
const END_SILENCE_FRAMES = 22;
const PREVIEW_SILENCE_FRAMES = 12;
const START_SPEECH_FRAMES = 3;
const POSTROLL_FRAMES = 8;
// Audio kept before a follow-up reply's detected onset. The onset needs three loud frames, so a soft first sound
// falls before it: 160 ms turned "Facebook" into "Book." on 2026-12-16; 400 ms keeps it.
const PREROLL_FRAMES = 20;
// The longest command, in VAD frames (2.5 s), as the app's COMMAND_MS (app/src/wake-word.ts).
const MAX_CAPTURE_FRAMES = 125;
// A follow-up window waits up to 20 s for its onset (the app's window is 5-15 s).
const FOLLOW_FRAMES = 1000;
// Speech levels (2026-12-16, task jarvis-capture). Until 1.0.389 a frame was speech when its RMS reached
// max(90, 3 x noise), and the noise estimate started at 25 and learned only from frames BELOW that threshold. With a
// microphone whose quiet room level is 90 or more (the G2: in 14 of 14 wakes of 1.0.389 the last 20 ms of the wake
// packet was at 90 or more), every frame counted as speech, the estimate never moved, the 440 ms end never fired, and
// every command ran to the 2.5 s cap; a follow-up window saw an "onset" in room noise and captured 2.5 s of nothing.
// Now the noise floor is a low percentile of the last 2 s of levels, speech or not, carried over from the listening
// audio before the wake, so it follows any steady room level within about 2 s whatever its value.
const MIN_SPEECH_RMS = 90;
// Onset: 3 frames at 3 x the floor (+9.5 dB). Speech continues while frames stay at 2 x the floor (+6 dB): the
// hysteresis keeps a soft word ending inside the command, and room noise (about 1 x) out of it.
const ONSET_RATIO = 3;
const SUSTAIN_RATIO = 2;
const FLOOR_FRAMES = 100; // 2 s window.
// The 20th percentile: steady room noise sits just above it, short bursts (a click, a cough) do not move it. The
// floor does not learn during a speech segment (createEndpoint), so the command itself never raises it.
const FLOOR_RANK = 0.2;
// A wake with no speech onset within 1.5 s ends at once with no audio (a false wake, or the speaker said nothing).
// 1.5 s, not 1.2 s: the "say a command" cue reached the glasses up to 844 ms after a wake in the 1.0.389 log, and a
// speaker who waits for it needs a moment more to start.
const NO_ONSET_FRAMES = 75;
// "Wait for a command" (Eugene, 2026-12-16, beta 1.0.393: "it only listens for about 2 seconds then goes back to stand
// by"): an app that sends `wait` with its capture packets sets the no-onset deadline itself, as a byte offset in its
// command buffer = the moment the cue showed on the glasses + the chosen 3, 5, 10 or 15 s (0 until the cue shows: no
// deadline yet). Such a wake capture runs up to WAKE_FRAMES and ends 2.5 s after the speech ONSET, not after the
// wake, so a speaker who waits for the cue is not cut short (1.0.393 session 4: onset at 1.4 s, cut at 2.4 s).
// Without `wait` (an app of 1.0.394 or older) the 1.5 s from the wake and the 2.5 s from the wake still apply.
const WAKE_FRAMES = 1000;
export const MAX_WAKE_WAIT_BYTES = WAKE_FRAMES * VAD_FRAME_BYTES;
// The level trace (HUD_DESK_WAKE_LEVELS=1) keeps the highest frame RMS of each 80 ms.
const TRACE_FRAMES = 4;
export const MAX_WAKE_WORD_BYTES = 10 * FRAME_BYTES;

export class WakeWordError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// A custom wake-word model from the phone's start packet: { classifier, threshold } or a 400 error. The phone is the
// paired, authenticated owner of this PC, so it may name any .onnx file on it; nothing else is read or run.
export function customClassifier(path, thresholdText) {
  if (typeof path !== 'string' || path.length > 400 || !isAbsolute(path) || !/\.onnx$/i.test(path) || /[\0-\x1f]/.test(path)) {
    throw new WakeWordError(400, 'Invalid wake-word model path');
  }
  const threshold = thresholdText === null || thresholdText === undefined ? 0.5 : Number(thresholdText);
  if (!Number.isFinite(threshold) || threshold < 0.3 || threshold > 0.99) throw new WakeWordError(400, 'Invalid wake-word threshold');
  let info;
  try { info = statSync(path); } catch { throw new WakeWordError(404, 'Wake-word model not found'); }
  if (!info.isFile() || info.size === 0 || info.size > MAX_CUSTOM_MODEL_BYTES) throw new WakeWordError(400, 'Invalid wake-word model file');
  return { classifier: path, threshold };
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

// The room's level: the FLOOR_RANK percentile of the last FLOOR_FRAMES frame levels. Fed with every frame the bridge
// sees in a session (wake scoring, command capture, follow-up), so a capture starts from the level just before it.
export function createNoiseFloor() {
  const levels = new Float64Array(FLOOR_FRAMES);
  let count = 0, next = 0, cached;
  return {
    add(rms) {
      levels[next] = rms;
      next = (next + 1) % FLOOR_FRAMES;
      count = Math.min(count + 1, FLOOR_FRAMES);
      cached = undefined;
    },
    // 0 before the first frame: the MIN_SPEECH_RMS minimum then decides alone, as before 2026-12-16.
    value() {
      if (cached === undefined) {
        // Sorting 100 numbers per 20 ms frame costs microseconds; a request holds at most 40 frames.
        const sorted = Array.from(levels.subarray(0, count)).sort((a, b) => a - b);
        cached = count ? sorted[Math.floor((count - 1) * FLOOR_RANK)] : 0;
      }
      return cached;
    },
  };
}

// End of speech for one command capture (followUp false) or one follow-up window (followUp true). push(pcm) returns
// the packet's answer; report() the level summary the bridge logs. The answer fields are byte offsets in the app's
// own command buffer: startBytes (follow-up: onset minus the pre-roll), previewBytes (a quiet moment: transcribe early),
// speechBytes and endBytes (the end: 440 ms of silence, or 2.5 s after the onset of a paced wake capture), and
// noSpeech (a wake with no onset by its deadline: endBytes 0). push's `wait` paces a wake capture (WAKE_FRAMES above).
export function createEndpoint({ followUp = false, floor = createNoiseFloor(), trace = false } = {}) {
  const floorAtStart = floor.value();
  let frames = 0, consecutive = 0, firstSpeech = 0, lastSpeech = 0, lastPreview = 0, peak = 0, end, reason;
  // paced: the app sends `wait` (decided by the first packet that carries it). waitFrames: the no-onset deadline.
  let paced = false, waitFrames = NO_ONSET_FRAMES;
  const frameLimit = () => followUp ? FOLLOW_FRAMES : paced ? WAKE_FRAMES : MAX_CAPTURE_FRAMES;
  const levels = [];
  const onset = () => followUp && lastSpeech ? { startBytes: Math.max(0, firstSpeech - PREROLL_FRAMES) * VAD_FRAME_BYTES } : {};
  const capped = () => frames >= frameLimit() || (lastSpeech > 0 && frames - firstSpeech >= MAX_CAPTURE_FRAMES);
  return {
    push(pcm, { wait } = {}) {
      if (!followUp && wait !== undefined && (paced || frames === 0)) {
        paced = true;
        waitFrames = wait > 0 ? Math.ceil(wait / VAD_FRAME_BYTES) : Infinity;
      }
      // Every frame of the packet is counted, also after an end, so the byte offsets stay those of the app's own
      // buffer; the end itself is fixed once found.
      for (let offset = 0; offset < pcm.length && frames < frameLimit(); offset += VAD_FRAME_BYTES) {
        const rms = frameRms(pcm, offset);
        const noise = floor.value();
        frames++;
        if (trace && (frames - 1) % TRACE_FRAMES === 0) levels.push(0);
        if (trace) levels[levels.length - 1] = Math.max(levels.at(-1), Math.round(rms));
        peak = Math.max(peak, rms);
        // The floor learns the room, not the command: from the onset to the end of a speech segment it holds the
        // level before it, so unbroken speech (or a long loud sound) can never raise the floor to its own level and
        // end itself; the 2.5 s cap ends that instead.
        if (!lastSpeech || end) floor.add(rms);
        if (end) continue;
        consecutive = rms >= Math.max(MIN_SPEECH_RMS, ONSET_RATIO * noise) ? consecutive + 1 : 0;
        if (!lastSpeech) {
          if (consecutive === START_SPEECH_FRAMES) lastSpeech = frames, firstSpeech = frames - consecutive;
        } else if (rms >= Math.max(MIN_SPEECH_RMS, SUSTAIN_RATIO * noise)) lastSpeech = frames;
        if (lastSpeech && frames - lastSpeech >= END_SILENCE_FRAMES) {
          end = { speechBytes: lastSpeech * VAD_FRAME_BYTES, endBytes: (lastSpeech + POSTROLL_FRAMES) * VAD_FRAME_BYTES };
          reason = 'silence';
        } else if (!followUp && !lastSpeech && frames >= waitFrames) {
          end = { endBytes: 0, noSpeech: true };
          reason = 'no-speech';
        } else if (paced && lastSpeech && frames - firstSpeech >= MAX_CAPTURE_FRAMES) {
          // The longest command, counted from the onset: the audio so far is the command.
          end = { speechBytes: lastSpeech * VAD_FRAME_BYTES, endBytes: frames * VAD_FRAME_BYTES };
          reason = 'cap';
        }
      }
      if (!reason && capped()) reason = 'cap';
      if (end) return { ...onset(), ...end };
      // Give the same snapshot to Whisper early, without ending capture. If the
      // speaker continues, the final endpoint gets a new snapshot instead.
      if (lastSpeech > lastPreview && frames - lastSpeech >= PREVIEW_SILENCE_FRAMES) {
        lastPreview = lastSpeech;
        return { ...onset(), previewBytes: (lastSpeech + POSTROLL_FRAMES) * VAD_FRAME_BYTES };
      }
      return onset();
    },
    // The end found so far: 'silence', 'no-speech', 'cap' (2.5 s of speech, or a wake capture's 2.5 s), or undefined.
    reason: () => reason,
    // One line of levels for the bridge log: frame RMS of 16-bit PCM (full scale 32767), never audio or words.
    report(ended = reason ?? 'closed') {
      const ms = n => `${n * 20}ms`;
      const parts = [`kind=${followUp ? 'follow' : 'wake'}`, `end=${ended}`,
        `floor=${Math.round(floorAtStart)}>${Math.round(floor.value())}`, `peak=${Math.round(peak)}`,
        lastSpeech ? `onset=${ms(firstSpeech)}` : 'onset=none', ...(lastSpeech ? [`speech=${ms(lastSpeech - firstSpeech)}`] : []),
        `heard=${ms(frames)}`, ...(paced ? [`wait=${Number.isFinite(waitFrames) ? ms(waitFrames) : 'pending'}`] : [])];
      if (trace) parts.push(`levels=${levels.join(',')}`);
      return parts.join(' ');
    },
  };
}

// At most one warm detector per bridge. The lease clears audio history on
// every new listening session and retires the process if the phone disappears.
export function createWakeWord({
  folder = process.env.HUD_DESK_WAKE_WORD_MODELS,
  // The built-in classifier (tests pass a stand-in file).
  classifier = BUILTIN_CLASSIFIER,
  python = process.env.HUD_DESK_WAKE_WORD_PYTHON || 'python',
  launch = spawn,
  warmVoice = () => {},
  log = console.info,
  // HUD_DESK_WAKE_LEVELS=1 adds each capture's level trace to its log line (docs/voice-commands.md, "Capture levels").
  traceLevels = process.env.HUD_DESK_WAKE_LEVELS === '1',
} = {}) {
  const modelsFolder = folder || DEFAULT_MODELS_FOLDER;
  // Available = the feature models are there; the classifier (built-in or custom) is checked when a lease starts, so
  // a PC without the built-in file still serves a custom model.
  const available = () => folder
    ? isAbsolute(folder) && MODELS.every(({ name }) => existsSync(join(folder, name)))
    : hasPinnedModels(modelsFolder);
  let active;
  let worker;
  let sessionNumber = 0;
  // One line per command capture or follow-up window with speech: levels only (store/privacy-and-terms.md).
  function report(session, ended) {
    const endpoint = session?.endpoint;
    if (!endpoint || session.reported === endpoint) return;
    if (ended === undefined && !endpoint.reason()) return;
    session.reported = endpoint;
    log(`[wake-word] capture session=${session.number} ${endpoint.report(endpoint.reason() ?? ended)}`);
  }

  function release(reason) {
    const session = active;
    active = undefined;
    report(session, 'closed');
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

  // wait: only with 'capture', a byte offset in the app's command buffer (createEndpoint, WAKE_FRAMES above).
  // model: only with 'start', a custom classifier from customClassifier(); absent = the built-in model.
  async function request(id, action, pcm, { wait, model } = {}) {
    if (model !== undefined && action !== 'start') throw new WakeWordError(400, 'Invalid wake-word model');
    if (wait !== undefined && (action !== 'capture' || !Number.isSafeInteger(wait) || wait < 0 || wait > MAX_WAKE_WAIT_BYTES)) {
      throw new WakeWordError(400, 'Invalid wake-word wait');
    }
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
      const chosen = model ?? { classifier, threshold: BUILTIN_THRESHOLD };
      const modelKey = `${chosen.classifier}\n${chosen.threshold}`;
      // A warm detector for another model is retired; the next lease loads the chosen one.
      if (worker && worker.modelKey !== modelKey && !worker.reply) close('model-changed');
      const reuse = worker;
      if (!reuse) {
        if (!available()) throw new WakeWordError(503, 'Wake-word models are unavailable');
        if (!model && !existsSync(classifier)) throw new WakeWordError(503, 'Wake-word model is unavailable');
        const child = launch(python, ['-I', '-u', SCRIPT, modelsFolder, '--classifier', chosen.classifier,
          '--threshold', String(chosen.threshold)], {
          windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'],
        });
        const process = worker = { child, modelKey };
        const failed = () => { if (worker === process) close('detector-exit'); };
        child.once('error', failed);
        child.once('exit', failed);
        child.stdin.on('error', failed);
        createInterface({ input: child.stdout }).on('line', line => process.reply?.(line));
      }
      const process = worker;
      const session = { id, wakeSilenceMs: 0, number: ++sessionNumber, floor: createNoiseFloor() };
      active = session;
      log(`[wake-word] start session=${session.number} warm=${Boolean(reuse)} model=${model ? 'custom' : 'built-in'}`);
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
      report(session, 'closed');
      session.endpoint = createEndpoint({ followUp: true, floor: session.floor, trace: traceLevels });
      waitForAudio(process);
      return { detected: false, capture: true };
    }
    if (action === 'capture') {
      if (!session.endpoint) throw new WakeWordError(409, 'Wake-word command is inactive');
      waitForAudio(process);
      const answer = session.endpoint.push(pcm, { wait });
      report(session);
      return { detected: false, ...answer };
    }
    if (session.endpoint) throw new WakeWordError(409, 'Wake-word command is already active');
    // The wake delay counts the quiet at the end of the packet, quiet meaning below the speech level over this
    // session's floor (until 2026-12-16 an absolute 90, which a G2 room level exceeds: the delay read 0 every time).
    for (let offset = 0; offset < pcm.length; offset += VAD_FRAME_BYTES) {
      const rms = frameRms(pcm, offset);
      const quiet = rms < Math.max(MIN_SPEECH_RMS, SUSTAIN_RATIO * session.floor.value());
      session.wakeSilenceMs = quiet ? Math.min(1000, session.wakeSilenceMs + 20) : 0;
      session.floor.add(rms);
    }
    clearTimeout(process.idle);
    const result = await reply(process, ['hit', 'quiet'], pcm);
    if (active !== session) throw new WakeWordError(409, 'Wake-word session is inactive');
    waitForAudio(process);
    if (result === 'quiet') return { detected: false };
    session.endpoint = createEndpoint({ floor: session.floor, trace: traceLevels });
    log(`[wake-word] wake session=${session.number}`);
    return { detected: true, capture: true, wakeSilenceMs: session.wakeSilenceMs };
  }

  return { available, request, close };
}
