import type { AskAiCommand } from './jarvis-ask-ai';
import type { JarvisAnswer } from './jarvis-answers';
import { wakeWordsSource, wakeWordsSourceWith } from './assistant-name';

export type WakeAction = 'start' | 'score' | 'capture' | 'follow' | 'stop';
export type WakePhase = 'idle' | 'starting' | 'listening' | 'command' | 'followup' | 'transcribing' | 'unavailable';
// noSpeech (bridge 2026-12-16): the wake heard no speech onset within 1.5 s; endBytes is 0 and nothing is transcribed.
export type WakePacket = { detected: boolean; capture?: boolean; startBytes?: number; endBytes?: number; speechBytes?: number; previewBytes?: number; wakeSilenceMs?: number; noSpeech?: boolean };

// "Wait for a command" (Eugene, 2026-12-16, beta 1.0.393: "it only listens for about 2 seconds then goes back to stand
// by ... 5s 10s 15s?"): how long Jarvis waits for speech after the "say a command" cue shows on the glasses. Seconds;
// 5 by default. The 1.0.392-393 wait was 1.5 s from the wake word, which the cue (120-895 ms) mostly used up.
export const WAKE_WAIT_SECONDS = [3, 5, 10, 15] as const;
export function parseWakeWait(value: string | null | undefined) {
  const seconds = Number(value);
  return (WAKE_WAIT_SECONDS as readonly number[]).includes(seconds) ? seconds : 5;
}
// Room for the cue in a paced command buffer: the cue is painted 120-1015 ms after the wake in the bridge logs.
const CUE_ALLOWANCE_MS = 2000;

export function parseWakeFollowUp(value: string | null | undefined) {
  return value === 'off' ? 0 : value === '5' ? 5 : value === '15' ? 15 : 8;
}

const FRAME_BYTES = 2560; // 80 ms of mono 16 kHz PCM16.
const PACKET_BYTES = 2 * FRAME_BYTES;
const BUFFER_BYTES = 32 * FRAME_BYTES;
const PCM_BYTES_PER_MS = 32;
// The longest command after the wake word (bridge/wake-word.mjs MAX_CAPTURE_FRAMES). Jarvis is navigation only
// (docs/jarvis-navigation.md): every command is one to three words, so 2.5 s holds the longest ("previous module")
// with room for a late start; the bridge's 448 ms of silence ends most of them well before the cap.
export const COMMAND_MS = 2500;
const CAPTION_MS = 1500;
export const WAKE_AUDIO_TIMEOUT_MS = 3000;
// The command window after an acknowledgement when the follow-up window is Off.
export const WAKE_ACK_WINDOW_MS = 8000;
const EMPTY = new Uint8Array(0);

export type WakeTimings = Partial<Record<'wakeDelay' | 'wakePacket' | 'cue' | 'capture' | 'speechEnd' | 'endpoint' | 'audio' | 'transcribe' | 'match' | 'page', number>>;
type Timings = WakeTimings;
type WakeDeps = {
  mic: (open: boolean) => Promise<boolean>;
  // wait: with 'capture' of a paced wake command, the no-onset deadline as a byte offset in the command buffer (0 until
  // the cue shows); bridge/wake-word.mjs WAKE_FRAMES.
  packet: (id: string, action: WakeAction, pcm: Uint8Array, options?: { wait?: number }) => Promise<WakePacket>;
  // "Wait for a command" in ms, or 0 when the bridge cannot pace a capture (no capabilities.wakeWait): then the bridge's
  // own 1.5 s from the wake and the 2.5 s cap from the wake apply, as in 1.0.392.
  waitMs?: () => number;
  transcribe: (pcm: Uint8Array, preview?: boolean) => Promise<string>;
  phaseChanged: (phase: WakePhase) => void | Promise<void>;
  command: (command: WakeCommand | undefined, active: () => boolean, failed: boolean, heard: string, inFollowUp: boolean) => Promise<boolean | void>;
  followUpMs?: () => number;
  followTick?: (seconds?: number) => void;
  caption?: (text: string) => void;
  error: (error: unknown) => void;
  watchdog?: () => void;
  timing?: (command: WakeCommand | undefined, stages: Timings, heard: string) => void;
};

type Session = {
  id: string;
  detector: boolean;
  mic: boolean;
  pending: boolean;
  filled: number;
  lastAudio: number;
  audioTimer?: ReturnType<typeof setTimeout>;
  commandTimer?: ReturnType<typeof setTimeout>;
  followTimer?: ReturnType<typeof setTimeout>;
  followUntil?: number;
  startBytes?: number;
  commandAudio?: Uint8Array;
  capturedSent: number;
  captureOnBridge?: boolean;
  preview?: { size: number; pending: boolean; text: Promise<string | undefined> };
  nextCaption?: number;
  wokeAt: number;
  stages: Timings;
  // A paced wake command (waitMs > 0): the wait chosen at the wake, and its deadline in the buffer once the cue showed.
  waitMs?: number;
  waitBytes?: number;
};

export function createWakeWord(deps: WakeDeps) {
  let allowed = false;
  let phase: WakePhase = 'idle';
  let session: Session | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let detectorWrites = Promise.resolve();
  // A held command window with no wake word (openWindow): the power level explosion keeps one open for its whole run
  // so 'stop' or 'exit' can cancel it (docs/power-explosion.md). 0 = none. It survives listenAgain/retire, so a window
  // asked for while the session restarts opens as soon as the detector listens again.
  let windowUntil = 0;
  const buffer = new Uint8Array(BUFFER_BYTES);
  // The last measured cue delay (wake to the cue painted), used when a cue paint is skipped.
  let lastCueDelay = 500;

  function setPhase(value: WakePhase) {
    if (phase === value) return;
    phase = value;
    return deps.phaseChanged(value);
  }

  const capturing = (owner: Session) => session === owner && (phase === 'command' || phase === 'followup');

  // Start and stop are HTTP requests on independent connections. Send them in
  // lease order so a late stop cannot leave a new start stuck behind the old lease.
  function detectorWrite(id: string, action: 'start' | 'stop') {
    const write = detectorWrites.then(() => deps.packet(id, action, EMPTY));
    detectorWrites = write.then(() => {}, () => {});
    return write;
  }

  function retire() {
    clearTimeout(timer);
    const owner = session;
    if (!owner) return;
    session = undefined;
    clearTimeout(owner.audioTimer);
    clearTimeout(owner.commandTimer);
    clearTimeout(owner.followTimer);
    if (owner.mic) void deps.mic(false).catch(() => {});
    if (owner.detector) void detectorWrite(owner.id, 'stop').catch(() => {});
  }

  function resume(delay = 0) {
    if (allowed) timer = setTimeout(() => { void start(); }, delay);
  }

  function listenAgain() {
    retire();
    setPhase('idle');
    resume();
  }

  function retry(owner: Session, error: unknown) {
    if (session !== owner) return;
    retire();
    setPhase('unavailable');
    deps.error(error);
    resume(1000);
  }

  function watchAudio(owner: Session) {
    const remaining = WAKE_AUDIO_TIMEOUT_MS - (performance.now() - owner.lastAudio);
    if (remaining > 0) {
      owner.audioTimer = setTimeout(() => watchAudio(owner), Math.ceil(remaining));
    } else if (session === owner && phase === 'listening') {
      deps.watchdog?.();
      retire();
      resume();
    }
  }

  function watchCommandAudio(owner: Session) {
    if (!capturing(owner)) return;
    const remaining = 700 - (performance.now() - owner.lastAudio);
    if (remaining > 0) {
      owner.audioTimer = setTimeout(() => watchCommandAudio(owner), Math.ceil(remaining));
      return;
    }
    // Some native page rebuilds leave the open microphone without PCM.
    // Reopen once while the command window is still live.
    deps.watchdog?.();
    const closing = deps.mic(false).catch(() => false);
    void closing.then(() => {
      if (capturing(owner)) return deps.mic(true);
    }).catch(error => { if (session === owner) deps.error(error); });
  }

  // The wait for a command starts when the cue is on the glasses: the speaker waits for it before speaking. A phase
  // change whose handler returns no promise painted nothing (the cue was skipped): then the wait starts at the wake
  // plus the last measured cue delay.
  function startWaiting(owner: Session, cueDelay: number) {
    if (!owner.waitMs || owner.followUntil !== undefined) return;
    owner.waitBytes = Math.ceil((cueDelay + owner.waitMs) * PCM_BYTES_PER_MS);
    // The safety cap: the wait plus the longest command, from the cue. The bridge ends a command 2.5 s after its
    // onset, so this fires only if the bridge goes quiet.
    clearTimeout(owner.commandTimer);
    const remaining = owner.wokeAt + cueDelay + owner.waitMs + COMMAND_MS - performance.now();
    owner.commandTimer = setTimeout(() => { void finishCommand(owner); }, Math.max(0, remaining));
  }

  function watchCommandCue(owner: Session, next: 'command' | 'followup') {
    const shown = setPhase(next);
    const painted = typeof (shown as Promise<void> | undefined)?.then === 'function';
    void Promise.resolve(shown).then(() => {
      const delay = performance.now() - owner.wokeAt;
      owner.stages.cue = delay;
      if (painted) lastCueDelay = delay;
      if (!capturing(owner)) return;
      if (next === 'command') startWaiting(owner, painted ? delay : lastCueDelay);
      owner.lastAudio = performance.now();
      watchCommandAudio(owner);
    }).catch(error => retry(owner, error));
  }

  function followCountdown(owner: Session, deadline: number) {
    if (!capturing(owner) || owner.followUntil !== deadline || owner.startBytes !== undefined) return;
    const remaining = deadline - performance.now();
    if (remaining <= 0) { listenAgain(); return; }
    const seconds = Math.ceil(remaining / 1000);
    deps.followTick?.(seconds);
    owner.followTimer = setTimeout(() => followCountdown(owner, deadline), Math.ceil(remaining - (seconds - 1) * 1000));
  }

  function beginFollowing(owner: Session, deadline: number) {
    const now = performance.now();
    Object.assign(owner, { followUntil: deadline, startBytes: undefined, wokeAt: now, stages: {}, preview: undefined,
      filled: 0, capturedSent: 0, pending: true, captureOnBridge: false,
      commandAudio: new Uint8Array(Math.ceil(deadline - now + COMMAND_MS + 160) * PCM_BYTES_PER_MS) });
    watchCommandCue(owner, 'followup');
    followCountdown(owner, deadline);
    void deps.packet(owner.id, 'follow', EMPTY).then(result => {
      if (!capturing(owner) || owner.followUntil !== deadline) return;
      owner.pending = false;
      owner.captureOnBridge = result.capture;
      // A bridge without follow-up capture cannot hold a window: drop it, or listenAgain would reopen it in a loop.
      if (!result.capture) { windowUntil = 0; listenAgain(); return; }
      void capture(owner);
    }).catch(error => {
      if (capturing(owner) && owner.followUntil === deadline) retry(owner, error);
    });
  }

  async function start() {
    if (!allowed || session) return;
    const id = Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2, '0')).join('');
    const owner: Session = { id, detector: true, mic: false, pending: false, filled: 0, capturedSent: 0,
      lastAudio: 0, wokeAt: 0, stages: {} };
    session = owner;
    setPhase('starting');
    try {
      await detectorWrite(id, 'start');
      if (session !== owner) return;
      owner.mic = true;
      if (!await deps.mic(true)) throw new Error('Glasses microphone unavailable');
      if (session !== owner) return;
      setPhase('listening');
      owner.lastAudio = performance.now();
      watchAudio(owner);
      if (windowUntil > performance.now()) openHeldWindow(owner);
    } catch (error) { retry(owner, error); }
  }

  // Turn a listening session into a follow-up window that ends at windowUntil.
  function openHeldWindow(owner: Session) {
    if (session !== owner || phase !== 'listening' || !owner.detector) return;
    clearTimeout(owner.audioTimer);
    owner.filled = 0;
    beginFollowing(owner, windowUntil);
  }

  async function finishCommand(owner: Session, endpoint?: WakePacket) {
    if (!capturing(owner) || !owner.commandAudio) return;
    if (owner.followUntil !== undefined && owner.startBytes === undefined) { listenAgain(); return; }
    clearTimeout(owner.commandTimer);
    clearTimeout(owner.audioTimer);
    clearTimeout(owner.followTimer);
    const size = Math.min(owner.filled, endpoint?.endBytes ?? owner.filled);
    const start = owner.startBytes ?? 0;
    const pcm = owner.commandAudio.subarray(start, size - size % 2);
    const active = () => session === owner;
    const stages = owner.stages;
    const captureEnd = performance.now();
    stages.capture = captureEnd - owner.wokeAt;
    stages.audio = pcm.length / PCM_BYTES_PER_MS;
    if (endpoint?.speechBytes !== undefined) {
      stages.speechEnd = (endpoint.speechBytes - start) / PCM_BYTES_PER_MS;
      stages.endpoint = Math.max(0, stages.capture - stages.speechEnd);
    }
    setPhase('transcribing');
    let command: WakeCommand | undefined;
    let failed = false;
    let completed = false;
    let text = '';
    try {
      try {
        // Whisper serializes inference. If a quiet preview already includes the
        // exact final samples, use its result without a second request.
        const preview = owner.preview;
        const heard = await preview?.text;
        if (!active()) return;
        if (pcm.length) text = (preview?.size === size ? heard : undefined) ?? await deps.transcribe(pcm);
      }
      catch (error) {
        if (active()) deps.error(error);
        failed = true;
      } finally { stages.transcribe = performance.now() - captureEnd; }
      if (!active()) return;
      const matchStart = performance.now();
      command = matchWakeCommand(text);
      const pageStart = performance.now();
      stages.match = pageStart - matchStart;
      const inFollowUp = owner.followUntil !== undefined;
      try { completed = (await deps.command(command, active, failed, text, inFollowUp)) === true; }
      finally { stages.page = performance.now() - pageStart; }
    } catch (error) {
      if (active()) deps.error(error);
    } finally {
      if (active()) {
        deps.timing?.(command, stages, text);
        const duration = deps.followUpMs?.() ?? 0;
        const now = performance.now();
        // A repeated wake word (command 'ack') always opens a fresh command window, also with the follow-up window
        // set to Off: the speaker is about to say the command (Eugene, 2026-12-16).
        const window = command === 'ack' && completed ? Math.max(duration, WAKE_ACK_WINDOW_MS) : duration;
        const deadline = completed ? now + window : owner.followUntil ?? 0;
        if (windowUntil > now) beginFollowing(owner, windowUntil);
        else if (command !== 'stop' && command !== 'powerLevel' && window > 0 && deadline > now) beginFollowing(owner, deadline);
        else listenAgain();
      }
    }
  }

  function previewCommand(owner: Session, bytes: number) {
    const start = owner.startBytes ?? 0;
    if (!owner.detector || !deps.caption || !owner.commandAudio || bytes - start < 8000 || owner.preview?.pending || owner.preview?.size === bytes) return;
    const end = Math.min(bytes, owner.filled) & ~1;
    const pcm = owner.commandAudio.subarray(start, end);
    const preview = { size: end, pending: true, text: Promise.resolve<string | undefined>(undefined) };
    owner.preview = preview;
    owner.nextCaption = owner.filled + CAPTION_MS * PCM_BYTES_PER_MS;
    preview.text = deps.transcribe(pcm, true).then(text => {
      if (capturing(owner) && text) deps.caption?.(text);
      return text;
    }).catch(() => undefined).finally(() => { preview.pending = false; });
  }

  async function capture(owner: Session) {
    if (owner.pending || !owner.captureOnBridge || !owner.commandAudio) return;
    const audio = owner.commandAudio;
    const currentCapture = () => capturing(owner) && owner.commandAudio === audio;
    const unsent = owner.filled - owner.capturedSent;
    if (unsent < FRAME_BYTES) return;
    const size = Math.min(PACKET_BYTES, unsent - unsent % FRAME_BYTES);
    const offset = owner.capturedSent;
    owner.capturedSent += size;
    owner.pending = true;
    try {
      const paced = owner.waitMs && owner.followUntil === undefined ? { wait: owner.waitBytes ?? 0 } : undefined;
      const result = await deps.packet(owner.id, 'capture', audio.subarray(offset, offset + size), paced);
      if (!currentCapture()) return;
      if (owner.followUntil !== undefined && owner.startBytes === undefined && result.startBytes !== undefined) {
        owner.startBytes = result.startBytes;
        owner.wokeAt += result.startBytes / PCM_BYTES_PER_MS;
        clearTimeout(owner.followTimer);
        deps.followTick?.();
        owner.commandTimer = setTimeout(() => { void finishCommand(owner); }, COMMAND_MS);
      }
      if (result.endBytes !== undefined) {
        void finishCommand(owner, result);
        return;
      }
      if (result.previewBytes !== undefined) previewCommand(owner, result.previewBytes);
      else if (owner.followUntil === undefined && owner.capturedSent >= (owner.nextCaption ?? Infinity)) previewCommand(owner, owner.capturedSent);
      owner.pending = false;
      void capture(owner);
    } catch (error) {
      if (!currentCapture()) return;
      if (owner.followUntil !== undefined) { retry(owner, error); return; }
      // The local capture cap still works if an old bridge or a dropped packet interrupts VAD.
      owner.captureOnBridge = false;
      deps.error(error);
    }
  }

  async function score(owner: Session) {
    if (owner.pending || owner.filled < PACKET_BYTES) return;
    const bytes = Math.min(10 * FRAME_BYTES, owner.filled - owner.filled % FRAME_BYTES);
    const packet = buffer.slice(0, bytes);
    buffer.copyWithin(0, bytes, owner.filled);
    owner.filled -= bytes;
    owner.pending = true;
    const sent = performance.now();
    try {
      const result = await deps.packet(owner.id, 'score', packet);
      if (session !== owner) return;
      owner.pending = false;
      if (result.detected) {
        owner.wokeAt = performance.now();
        owner.preview = undefined;
        owner.stages.wakePacket = owner.wokeAt - sent;
        if (result.wakeSilenceMs !== undefined) owner.stages.wakeDelay = result.wakeSilenceMs + owner.stages.wakePacket;
        clearTimeout(owner.audioTimer);
        // A paced command (bridge with capabilities.wakeWait) holds the cue, the wait and the longest command.
        const waitMs = Math.max(0, deps.waitMs?.() ?? 0);
        owner.waitMs = waitMs || undefined;
        owner.waitBytes = undefined;
        const lengthMs = waitMs ? CUE_ALLOWANCE_MS + waitMs + COMMAND_MS : COMMAND_MS;
        owner.commandAudio = new Uint8Array(lengthMs * PCM_BYTES_PER_MS);
        owner.nextCaption = CAPTION_MS * PCM_BYTES_PER_MS;
        // Preserve command onset that arrived during the detection request.
        owner.commandAudio.set(buffer.subarray(0, owner.filled));
        owner.captureOnBridge = result.capture;
        // Until the cue shows (startWaiting), the cap allows for the cue as well.
        owner.commandTimer = setTimeout(() => { void finishCommand(owner); }, lengthMs);
        watchCommandCue(owner, 'command');
        void capture(owner);
        return;
      }
      void score(owner);
    } catch (error) { retry(owner, error); }
  }

  return {
    phase: () => phase,
    following: () => session?.followUntil !== undefined,
    // An explicit push-to-talk request needs no wake detector. It shares the
    // command capture and teardown paths and never opens a background lease.
    async activate() {
      if (session || allowed) return;
      const owner: Session = { id: '', detector: false, mic: true, pending: false,
        filled: 0, capturedSent: 0, lastAudio: 0, wokeAt: performance.now(), stages: {},
        commandAudio: new Uint8Array(COMMAND_MS * PCM_BYTES_PER_MS) };
      session = owner;
      setPhase('starting');
      try {
        if (!await deps.mic(true)) throw new Error('Glasses microphone unavailable');
        if (session !== owner) return;
        owner.commandTimer = setTimeout(() => { void finishCommand(owner); }, COMMAND_MS);
        watchCommandCue(owner, 'command');
      } catch (error) { retry(owner, error); }
    },
    // Hold a command window with no wake word until `until` (performance.now() time). Each utterance in it goes to
    // deps.command with inFollowUp true; the window stays open to its end whatever the command returns.
    openWindow(until: number) {
      windowUntil = until;
      const owner = session;
      if (owner && windowUntil > performance.now()) {
        if (phase === 'listening') openHeldWindow(owner);
        else if (owner.followUntil !== undefined && owner.startBytes === undefined && capturing(owner)) {
          // Already in a follow-up window and not mid-utterance: move its deadline.
          clearTimeout(owner.followTimer);
          owner.followUntil = windowUntil;
          followCountdown(owner, windowUntil);
        }
      }
    },
    // End a held window. An open follow-up window closes now and the detector listens for the wake word again.
    closeWindow() {
      const held = windowUntil > 0;
      windowUntil = 0;
      if (held && session && (phase === 'followup' || phase === 'transcribing') && session.followUntil !== undefined) {
        retire();
        setPhase('idle');
        resume(350);
      }
    },
    holdingWindow: () => windowUntil > performance.now(),
    update(next: boolean) {
      if (next === allowed) return;
      allowed = next;
      if (next) void start();
      else { retire(); setPhase('idle'); }
    },
    interrupt() {
      retire();
      setPhase('idle');
      resume(350);
    },
    audio(input: Uint8Array | number[]) {
      const owner = session;
      if (!owner || !input.length) return;
      const pcm = input instanceof Uint8Array ? input : Uint8Array.from(input);
      if (capturing(owner) && owner.commandAudio) {
        owner.lastAudio = performance.now();
        const bytes = Math.min(pcm.length, owner.commandAudio.length - owner.filled);
        owner.commandAudio.set(pcm.subarray(0, bytes), owner.filled);
        owner.filled += bytes;
        if (owner.filled === owner.commandAudio.length) void finishCommand(owner);
        else {
          if (owner.followUntil === undefined && !owner.captureOnBridge && owner.filled >= (owner.nextCaption ?? Infinity)) previewCommand(owner, owner.filled);
          void capture(owner);
        }
      } else if (phase === 'listening') {
        owner.lastAudio = performance.now();
        if (owner.filled + pcm.length > buffer.length) {
          retry(owner, new Error('Wake-word audio connection fell behind'));
          return;
        }
        buffer.set(pcm, owner.filled);
        owner.filled += pcm.length;
        void score(owner);
      }
    },
  };
}

// The whole-phrase grammar. The first alias of each command is the one the phone's wake-word card and the
// glasses' voice commands page (voice-commands.ts, '?' page 2) show, so those lists come from this table.
// Jarvis is navigation only (Eugene, 2026-12-16, docs/jarvis-navigation.md "Command set"): modules, moving, numbered
// rows, reader position, refresh, menus and stop. Stock lookups, price questions, archive / star mail, new chat and
// AI Chat hand-off were removed; anything else ends at "Not a navigation command".
// Each is a short fixed phrase with no free text; 'menu' is four letters, so the one-edit tolerance below never turns
// 'many' into it.
// Shown phrases (2026-12-15, docs/voice-commands.md "Short or longer phrases"): local Whisper (base.en) on 816 Windows
// voice clips recognised a multi-word form better than the one-word form for stop, refresh, menu, commands, reader,
// the HUD and numbers, so that form comes first; the one-word form stays an accepted alias. 'hud' and 'back to hud'
// were heard as 'heart' / 'hard' (7 of 24 at best): 'go home' (22 of 24) is shown.
export const WAKE_COMMANDS = {
  coding: ['coding', 'code', 'open coding', 'open code'], email: ['email', 'e mail', 'open email', 'open e mail'],
  chat: ['messaging', 'messages', 'open messaging', 'open messages'], reader: ['open reader', 'reader'],
  ai: ['ai chat', 'a i chat', 'open ai chat', 'open a i chat'], markets: ['markets', 'open markets'],
  hud: ['go home', 'home screen', 'back to hud', 'hud', 'h u d', 'back to h u d'], next: ['next', 'next page'],
  previous: ['previous', 'previous page', 'last page'],
  refresh: ['refresh page', 'refresh'], stop: ['stop listening', 'stop', 'done', 'thanks'],
  back: ['back', 'go back', 'exit', 'close', 'cancel', 'go out', 'close this', 'exit this'], nextModule: ['next module'], previousModule: ['previous module'],
  menu: ['open menu', 'menu'], recent: ['recent', 'recent places'], commands: ['voice commands', 'commands', 'help'],
} as const;
export const WAKE_SECRET_COMMANDS = {
  // 'detect power' and 'detect level' (Eugene, 2026-12-16): short forms of 'detect power level'.
  powerLevel: ['detect power level', 'check power level', 'scan power level', 'read power level', 'measure power level', 'power level',
    'detect power', 'detect level'],
  maximumPowerLevel: ['maximum power level', 'max power level', 'full power level'],
} as const;
const COMMANDS = WAKE_COMMANDS;
export type WakeCommandName = keyof typeof WAKE_COMMANDS;
export type WakeSecretCommandName = keyof typeof WAKE_SECRET_COMMANDS;
// 'ack': the transcript was only the wake word again ("Okay Krakora" said while Jarvis already listens). The app answers
// with an acknowledgement (wakeAcks) and opens a fresh command window; never Understanding (Eugene, 2026-12-16).
// { answer }: a personal answer (jarvis-answers.ts, 2026-12-18): usage, catch me up, email from / latest from a name.
// matchWakeCommand never returns it; main.ts runWakeCommand matches it after the navigation grammar missed.
export type WakeCommand = WakeCommandName | WakeSecretCommandName | 'ack' | { select: number } | { page: number } | { percent: number }
  | { answer: JarvisAnswer }
  // { askAi }: "ask AI" (open the screen's Ask AI) or "ask AI <words>" (send them); jarvis-ask-ai.ts, 2026-12-18.
  | { askAi: AskAiCommand };
export const POWER_LEVEL_MAX = 200_000_000;
export const POWER_LEVEL_OVERLOAD = 9_000_000;
export const POWER_LEVEL_BUILD_FRAMES = 50;
export const POWER_LEVEL_LOCK_FRAMES = 19;
export const POWER_LEVEL_TOTAL_FRAMES = POWER_LEVEL_BUILD_FRAMES + POWER_LEVEL_LOCK_FRAMES; // 69 frames * 145 ms = ~10.0 s
export const POWER_LEVEL_HOLD_MS = 3000;

export type PowerLevelFrame = {
  phase: 'scan' | 'lock' | 'overload';
  value: number;
  progress: number;
  spin: number;
  triangles: boolean;
  flash: boolean;
};

// Share of scans that land exactly on POWER_LEVEL_MAX and end in the explosion (Eugene, 2026-12-16: "detect power level
// should go from 1 to 200,000,000. and if it hits 200 million ... jarvis explodes"; the coordinator set 1 in 10).
export const POWER_LEVEL_EXPLOSION_SHARE = 0.1;

export function randomPowerLevel(rand: () => number = Math.random): number {
  const clampUnit = (v: number) => Math.max(0, Math.min(1 - 1e-12, Number.isFinite(v) ? v : 0));
  const first = clampUnit(rand());
  if (first < POWER_LEVEL_EXPLOSION_SHARE) return POWER_LEVEL_MAX;
  // The rest keep the earlier skew over 1 .. 199,999,999: ~85% low/normal readings, ~15% overload (>= 9,000,000).
  const tier = (first - POWER_LEVEL_EXPLOSION_SHARE) / (1 - POWER_LEVEL_EXPLOSION_SHARE);
  const u = clampUnit(rand());
  if (tier < 0.25) return 1 + Math.floor(u * 5_000);
  if (tier < 0.55) return 5_001 + Math.floor(u * (90_000 - 5_001 + 1));
  if (tier < 0.85) return 90_001 + Math.floor(u * (POWER_LEVEL_OVERLOAD - 90_001));
  return Math.min(POWER_LEVEL_MAX - 1, POWER_LEVEL_OVERLOAD + Math.floor(u * (POWER_LEVEL_MAX - POWER_LEVEL_OVERLOAD)));
}

export function buildPowerLevelTimeline(
  target: number,
  opts: { buildFrames?: number; lockFrames?: number; rand?: () => number } = {},
): PowerLevelFrame[] {
  const buildFrames = Math.max(4, Math.round(opts.buildFrames ?? POWER_LEVEL_BUILD_FRAMES));
  const lockFrames = Math.max(2, Math.round(opts.lockFrames ?? POWER_LEVEL_LOCK_FRAMES));
  const rand = opts.rand ?? Math.random;
  const unit = () => Math.max(0, Math.min(1 - 1e-12, Number.isFinite(rand()) ? rand() : 0.5));
  const finalVal = Math.max(0, Math.min(POWER_LEVEL_MAX, Math.round(Number.isFinite(target) ? target : 0)));
  const high = finalVal >= POWER_LEVEL_OVERLOAD;
  const seed = finalVal <= 40
    ? Math.max(0, Math.floor(finalVal * 0.2))
    : Math.min(Math.max(12, Math.floor(finalVal * 0.015)), 420);

  // Brief realistic suspense stalls along the climb (2-3 frames where readout ticks nervously before surging).
  const stallCenters = [0.22, 0.46, 0.68];
  const warpProgress = (p: number): number => {
    let w = p;
    for (const c of stallCenters) {
      const d = p - c;
      if (Math.abs(d) < 0.055) {
        w -= Math.sin((d / 0.055) * Math.PI) * 0.018;
      }
    }
    return Math.max(0, Math.min(1, w));
  };

  const out: PowerLevelFrame[] = [];
  let spin = 0;
  let lastVal = seed;

  for (let i = 0; i < buildFrames; i++) {
    const p = buildFrames > 1 ? i / (buildFrames - 1) : 1;
    const wp = warpProgress(p);
    // Accelerating angular velocity: slow ominous start (~0.09 rad) speeding up to fast climax (~0.52 rad).
    spin += 0.09 + 0.43 * wp * wp;

    let base: number;
    if (finalVal === 0) {
      base = 0;
    } else if (p >= 0.80) {
      // Last ~1.5 s: close in tightly on the final value from ~84%..99.6%.
      const closeT = (p - 0.80) / 0.20;
      const startClose = finalVal * 0.84;
      base = startClose + (finalVal - startClose) * (1 - Math.pow(1 - closeT, 2.2));
    } else if (finalVal > 600) {
      // Log-exponential climb so huge readings rise dramatically from hundreds -> thousands -> millions.
      const climbT = wp / 0.80;
      const eased = Math.pow(Math.max(0, Math.min(1, climbT)), 1.45);
      const lo = Math.log10(Math.max(10, seed));
      const hi = Math.log10(Math.max(10, finalVal * 0.84));
      base = Math.pow(10, lo + (hi - lo) * eased);
    } else {
      const climbT = wp / 0.80;
      base = seed + (finalVal * 0.84 - seed) * Math.pow(Math.max(0, Math.min(1, climbT)), 1.6);
    }

    // Add realistic jitter (small stalls/ticks early, sharp surges mid, narrowing tightly on close-in).
    const jitterAmp = p >= 0.80
      ? (1 - (p - 0.80) / 0.20) * 0.035
      : 0.06 + 0.08 * Math.sin(p * Math.PI);
    const signed = unit() * 2 - 1;
    // Occasional small plateau/stall frame early-to-mid where digits only tick slightly.
    const isStall = p > 0.14 && p < 0.72 && stallCenters.some(c => Math.abs(p - c) < 0.025);
    let val = isStall
      ? Math.round(lastVal * (1 + (unit() * 0.03 - 0.008)))
      : Math.round(base * (1 + signed * jitterAmp));
    if (i === buildFrames - 1) {
      val = finalVal <= 10 ? finalVal : Math.max(0, Math.round(finalVal * (0.985 + unit() * 0.012)));
    }
    // 200,000,000 pegs: the reading hits the maximum over the last 10% of the scan and stays there.
    const pegged = finalVal >= POWER_LEVEL_MAX && p >= 0.9;
    if (pegged) val = POWER_LEVEL_MAX;
    const maxCap = Math.min(POWER_LEVEL_MAX, Math.max(finalVal, Math.round(finalVal * 1.04) + 5));
    val = Math.max(0, Math.min(maxCap, val));
    // Keep the climb visually advancing over time without collapsing far backwards.
    if (i > 0 && p < 0.80 && val < Math.round(lastVal * 0.88)) val = Math.round(lastVal * (0.92 + unit() * 0.08));
    lastVal = val;

    out.push(pegged ? {
      // Pegged frames already read OVERLOAD and flash slowly (every third frame); the lock frames speed it up.
      phase: 'overload',
      value: val,
      progress: p,
      spin,
      triangles: true,
      flash: i % 3 === 0,
    } : {
      phase: 'scan',
      value: val,
      progress: p,
      spin,
      triangles: false,
      flash: false,
    });
  }

  // At 200M the flash period shrinks from 4 frames to 1 (every frame toggles at the end): faster and faster.
  let toggleAt = 0, lit = true;
  for (let j = 0; j < lockFrames; j++) {
    spin += high ? 0.36 + (finalVal >= POWER_LEVEL_MAX ? 0.5 * j / lockFrames : 0) : 0.06;
    const isLast = j === lockFrames - 1;
    let flash: boolean;
    if (finalVal >= POWER_LEVEL_MAX) {
      if (j >= toggleAt) {
        lit = !lit;
        toggleAt = j + Math.max(1, Math.round(4 - 3 * j / Math.max(1, lockFrames - 1)));
      }
      flash = isLast || lit;
    } else flash = high ? (isLast || j % 2 === 0) : j === 0;
    out.push({
      phase: high ? 'overload' : 'lock',
      value: finalVal,
      progress: 1,
      spin,
      triangles: high,
      flash,
    });
  }

  return out;
}

export function powerLevelJitterSamples(count = 8, rand: () => number = Math.random): number[] {
  const out: number[] = [];
  for (let i = 0; i < count; i++) {
    const u = Math.max(0, Math.min(0.9999999, rand()));
    const exp = 2.4 + u * 5.9;
    out.push(Math.min(POWER_LEVEL_MAX, Math.max(10, Math.round(Math.pow(10, exp)))));
  }
  return out;
}
// The numbered forms, as the phone card and the voice commands page write them.
// '<N>' marks the spoken number, as the Hey Even rows write '<name>' (Eugene, 2026-12-15).
export const WAKE_NUMBER_PHRASES = { select: 'number <N> · <N>', page: 'page <N>', percent: '<N> percent' } as const;
export const WAKE_COMMAND_PHRASES = Object.values(COMMANDS).map(([phrase]) => phrase);
const NUMBER_WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten',
  'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty'];
const NUMBER_ALIASES = new Map([
  ['won', 1], ['to', 2], ['too', 2], ['tree', 3], ['free', 3], ['for', 4], ['fore', 4],
  ['fiver', 5], ['sex', 6], ['sicks', 6], ['ate', 8], ['nein', 9], ["nine's", 9], ['end', 10], ['and', 10],
]);
const NUMBER_TENS = ['twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];

function smallNumber(text: string): number | undefined {
  const exact = NUMBER_WORDS.indexOf(text);
  if (exact >= 0) return exact;
  const [tens, units, rest] = text.split(' ');
  if (rest) return;
  const index = NUMBER_TENS.indexOf(tens);
  const digit = units ? NUMBER_WORDS.indexOf(units) : 0;
  if (index >= 0 && (!units || digit >= 1 && digit <= 9)) return (index + 2) * 10 + digit;
}

export function wakeNumberCorrection(text: string, visibleTargets: number): number | undefined {
  if (!visibleTargets || matchWakeCommand(text) !== undefined) return;
  const phrase = text.normalize('NFKC').toLowerCase().replace(/’/g, "'").trim()
    .replace(/[.!?,]+$/, '').replace(new RegExp(`^(?:${wakeWordsSourceWith('[,.!? ]+')}[,.!? ]+|please )+`), '')
    .replace(/ please$/, '').replace(/^(?:number|select)\s+/, '');
  const value = NUMBER_ALIASES.get(phrase);
  if (value !== undefined && value <= visibleTargets) return value;
}

// The transcription prompt: the commands that apply on this screen and the visible row numbers, so Whisper leans
// toward them. Navigation only: no security names (Jarvis does no lookups since 2026-12-16).
export function wakeVocabulary(commands: ReadonlySet<string>, targetCount: number) {
  const names = Object.entries(WAKE_COMMANDS).filter(([id]) => commands.has(id)).map(([, aliases]) => aliases[0]);
  const numbers = Array.from({ length: Math.max(0, Math.min(99, targetCount)) }, (_, i) => {
    const n = i + 1;
    if (n <= 20) return NUMBER_WORDS[n];
    const tens = NUMBER_TENS[Math.floor(n / 10) - 2];
    return n % 10 ? tens + ' ' + NUMBER_WORDS[n % 10] : tens;
  });
  return `Glasses commands: ${[...names, ...(commands.has('page') ? ['page number'] : []),
    ...(commands.has('percent') ? ['percent'] : [])].join(', ')}.`
    + (numbers.length ? ` Numbered choices: ${numbers.join(', ')}.` : '');
}

function wakeNumber(text: string, max: number): number | undefined {
  if (/^\d{1,4}$/.test(text)) {
    const value = Number(text);
    return value <= max ? value : undefined;
  }
  let remaining = text, result = 0;
  for (const [unit, multiplier] of [['thousand', 1000], ['hundred', 100]] as const) {
    const match = new RegExp(`^(.*?) ${unit}(?: |$)`).exec(remaining);
    if (!match) continue;
    const digit = smallNumber(match[1]);
    if (digit === undefined || digit < 1 || digit > 9) return;
    result += digit * multiplier;
    remaining = remaining.slice(match[0].length).replace(/^and /, '');
  }
  const rest = remaining ? smallNumber(remaining) : result ? 0 : undefined;
  if (rest !== undefined && result + rest <= max) return result + rest;
}

// The diagnostic line for one spoken command, also written to the bridge log (docs/voice-commands.md, "Long
// commands"). total: wake word heard to command done (capture + transcribe + match + page). The wake stages in the
// order they happen, then the work after the transcript (understand) and the
// transcript itself, control characters removed, at most 120 characters. withText false (the bridge log copy): the
// word count instead of the words, as the bridge does not log transcripts (store/privacy-and-terms.md).
export function wakeTimingLine(command: WakeCommand | undefined, stages: WakeTimings, work: Record<string, number>, heard: string,
  withText = true) {
  const label = command ? wakeCommandLabel(command).replaceAll(' ', '-') : 'unmatched';
  const total = (stages.capture ?? 0) + (stages.transcribe ?? 0) + (stages.match ?? 0) + (stages.page ?? 0);
  const order = ['wakeDelay', 'wakePacket', 'cue', 'capture', 'speechEnd', 'endpoint', 'audio', 'transcribe', 'match', 'page'] as const;
  const parts = [`total=${Math.round(total)}ms`,
    ...order.filter(stage => stages[stage] !== undefined).map(stage => `${stage}=${Math.round(stages[stage]!)}ms`),
    ...Object.entries(work).map(([stage, ms]) => `${stage}=${Math.round(ms)}ms`)];
  const text = heard.replace(/[\p{Cc}\p{Cf}]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 120);
  return `Wake ${label} ${parts.join(' ')} ${withText ? `heard=[${text}]` : `words=${text ? text.split(' ').length : 0}`}`;
}

export function wakeCommandLabel(command: WakeCommand): string {
  if (command === 'ack') return 'ack';
  if (typeof command === 'string') {
    return command in COMMANDS
      ? COMMANDS[command as WakeCommandName][0]
      : WAKE_SECRET_COMMANDS[command as WakeSecretCommandName][0];
  }
  if ('select' in command) return `select ${command.select}`;
  if ('page' in command) return `page ${command.page}`;
  // Ask AI: whether words came with it, never the words (they are the user's prompt).
  if ('askAi' in command) return command.askAi.prompt ? 'ask ai prompt' : 'ask ai';
  // The kind only: the timing line goes to the bridge log, which holds no names.
  if ('answer' in command) return ({ usage: 'answer usage', catchUp: 'answer catch up', mailFrom: 'answer email from', latestFrom: 'answer latest from' } as const)[command.answer.kind];
  return `${command.percent}%`;
}

function oneEdit(a: string, b: string) {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  if (a.length < b.length) return a.slice(i) === b.slice(i + 1);
  if (a.length > b.length) return a.slice(i + 1) === b.slice(i);
  return a.slice(i + 1) === b.slice(i + 1)
    || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
}

// The wake words as Whisper writes them after punctuation is removed: "Okay Krakora", "OK, Krakora.", "Krakora?",
// "Hey Krakora", "Krakora's" (-> "krakora s"), its mishearings ("cracora", "krakow a", "okay cora") and the configured
// phrase and name (assistant-name.ts wakeWordsSource). Rebuilt when the setting changes.
let wakeWordCache: { source: string; regex: RegExp } | undefined;
function wakeWordRegex(): RegExp {
  const source = wakeWordsSource();
  if (wakeWordCache?.source !== source) wakeWordCache = { source, regex: new RegExp(`^${source}(?: |$)`) };
  return wakeWordCache.regex;
}

function plainPhrase(text: string) {
  return text.normalize('NFKC').toLowerCase().replace(/(?<=\d),(?=\d)/g, '')
    .replace(/[^a-z0-9% ]/g, ' ').replace(/\s+/g, ' ').trim();
}

// Leading wake words and "please" removed, as often as they repeat ("okay krakora okay krakora coding").
function withoutWakeWord(phrase: string) {
  for (let before = ''; before !== phrase;) {
    before = phrase;
    phrase = phrase.replace(wakeWordRegex(), '').replace(/^please(?: |$)/, '').trim();
  }
  return phrase;
}

// The phrase as the matcher reads it: lower case, letters, digits and % only, no wake word or "please", and
// "open the X" / "go to (the) X" read as "open X" ("Open the reader." matched nothing until 2026-12-16).
export function wakePhrase(text: string) {
  return withoutWakeWord(plainPhrase(text)).replace(/ please$/, '')
    .replace(/^(?:open|go to|switch to) (?:the )?(?=\S)/, 'open ');
}

// True when a transcript is the wake word and nothing else (one or more times, any punctuation).
export function isWakeWordOnly(text: string) {
  const phrase = plainPhrase(text);
  return wakeWordRegex().test(phrase) && !withoutWakeWord(phrase).replace(/^please$/, '');
}

// The acknowledgement for a repeated wake word: a random one of the language's list (wakeAcks, entries separated by
// '|'), never the one shown last time. random is injectable so tests stay deterministic.
export function pickWakeAck(list: readonly string[], previous?: string, random: () => number = Math.random) {
  const choices = list.length > 1 ? list.filter(ack => ack !== previous) : list;
  return choices[Math.min(choices.length - 1, Math.floor(random() * choices.length))] ?? '';
}

export function matchWakeCommand(text: string): WakeCommand | undefined {
  if (isWakeWordOnly(text)) return 'ack';
  const phrase = wakePhrase(text);
  if (!phrase) return;
  if (phrase.startsWith('page ')) {
    const page = wakeNumber(phrase.slice(5), 9999);
    return page === undefined || page === 0 ? undefined : { page };
  }
  const percentPhrase = /^(.+?)(?:\s*%| percent)$/.exec(phrase);
  if (percentPhrase) {
    const percent = wakeNumber(percentPhrase[1], 100);
    return percent === undefined ? undefined : { percent };
  }
  const target = wakeNumber(phrase.replace(/^(?:select|number) /, ''), 99);
  if (target) return { select: target };
  const words = phrase.split(' ');
  const allCommands = [
    ...Object.entries(COMMANDS),
    ...Object.entries(WAKE_SECRET_COMMANDS),
  ] as [WakeCommandName | WakeSecretCommandName, readonly string[]][];
  let approximate: WakeCommandName | WakeSecretCommandName | undefined;
  for (const [command, aliases] of allCommands) {
    for (const alias of aliases) {
      if (phrase === alias) return command;
      // Forcing an overload requires the whole phrase. Keep fuzzy matching for the normal commands.
      if (command === 'maximumPowerLevel') continue;
      const expected = alias.split(' ');
      // Permit a spelling error in one longer word. Preserve short action words
      // and reject entire sentences that happen to mention a command.
      if (expected.length !== words.length) continue;
      const different = expected.filter((word, i) => word !== words[i]);
      if (different.length !== 1 || different[0].length < 5) continue;
      if (!oneEdit(words[expected.indexOf(different[0])], different[0])) continue;
      if (approximate && approximate !== command) return;
      approximate = command;
    }
  }
  return approximate;
}
