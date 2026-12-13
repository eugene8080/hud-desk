export type WakeAction = 'start' | 'score' | 'stop';
export type WakePhase = 'idle' | 'starting' | 'listening' | 'command' | 'transcribing' | 'unavailable';

const FRAME_BYTES = 2560; // 80 ms of mono 16 kHz PCM16.
const PACKET_BYTES = 4 * FRAME_BYTES;
const BUFFER_BYTES = 10 * FRAME_BYTES;
const COMMAND_MS = 4000;
const EMPTY = new Uint8Array(0);

export function canListenForWakeWord(state: {
  enabled: boolean; ready: boolean; foreground: boolean; busy: boolean; wearing?: boolean;
}) {
  return state.enabled && state.ready && state.foreground && !state.busy && state.wearing !== false;
}

type WakeDeps = {
  mic: (open: boolean) => Promise<boolean>;
  packet: (id: string, action: WakeAction, pcm: Uint8Array) => Promise<{ detected: boolean }>;
  transcribe: (pcm: Uint8Array) => Promise<string>;
  phaseChanged: (phase: WakePhase) => void;
  command: (text: string, active: () => boolean) => Promise<void>;
  error: (error: unknown) => void;
};

type Session = {
  id: string;
  detector: boolean;
  mic: boolean;
  pending: boolean;
  filled: number;
  audioTimer?: ReturnType<typeof setTimeout>;
  commandAudio?: Uint8Array;
};

export function createWakeWord(deps: WakeDeps) {
  let allowed = false;
  let phase: WakePhase = 'idle';
  let session: Session | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const buffer = new Uint8Array(BUFFER_BYTES);
  const setPhase = (value: WakePhase) => {
    if (phase === value) return;
    phase = value;
    deps.phaseChanged(value);
  };
  function stopDetector(owner: Session) {
    if (!owner.detector) return;
    owner.detector = false;
    void deps.packet(owner.id, 'stop', EMPTY).catch(() => {});
  }
  function closeMic(owner: Session) {
    if (!owner.mic) return;
    owner.mic = false;
    void deps.mic(false).catch(() => {});
  }
  function retire() {
    clearTimeout(timer);
    if (!session) return;
    const owner = session;
    session = undefined;
    clearTimeout(owner.audioTimer);
    closeMic(owner);
    stopDetector(owner);
  }
  function retry(owner: Session, error: unknown) {
    if (session !== owner) return;
    retire();
    setPhase('unavailable');
    deps.error(error);
    if (allowed) timer = setTimeout(() => { void start(); }, 5000);
  }
  function armAudio(owner: Session) {
    clearTimeout(owner.audioTimer);
    owner.audioTimer = setTimeout(() => retry(owner, new Error('No glasses audio')), 3000);
  }
  async function start() {
    if (!allowed || session) return;
    const id = Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2, '0')).join('');
    const owner = { id, detector: false, mic: false, pending: false, filled: 0 };
    session = owner;
    setPhase('starting');
    try {
      await deps.packet(id, 'start', EMPTY);
      // A stop sent while the start was in flight could have arrived first.
      owner.detector = true;
      if (session !== owner) { stopDetector(owner); return; }
      owner.mic = true;
      if (!await deps.mic(true)) throw new Error('Glasses microphone unavailable');
      if (session !== owner) return;
      setPhase('listening');
      armAudio(owner);
    } catch (error) {
      if (session === owner && !owner.detector) void deps.packet(id, 'stop', EMPTY).catch(() => {});
      retry(owner, error);
    }
  }
  async function finishCommand(owner: Session) {
    if (session !== owner || !owner.commandAudio) return;
    closeMic(owner);
    setPhase('transcribing');
    const active = () => session === owner;
    try {
      const pcm = owner.commandAudio.subarray(0, owner.filled - owner.filled % 2);
      const text = pcm.length ? await deps.transcribe(pcm) : '';
      if (active()) await deps.command(text, active);
    } catch (error) {
      if (active()) deps.error(error);
    } finally {
      if (active()) {
        retire();
        // Stop and the next start use independent HTTP requests.
        if (allowed) timer = setTimeout(() => { void start(); }, 350);
        setPhase('idle');
      }
    }
  }
  async function score(owner: Session) {
    if (owner.pending || owner.filled < PACKET_BYTES) return;
    const bytes = owner.filled - owner.filled % FRAME_BYTES;
    const packet = buffer.slice(0, bytes);
    buffer.copyWithin(0, bytes, owner.filled);
    owner.filled -= bytes;
    owner.pending = true;
    try {
      const result = await deps.packet(owner.id, 'score', packet);
      if (session !== owner) return;
      if (result.detected) {
        stopDetector(owner);
        clearTimeout(owner.audioTimer);
        owner.filled = 0;
        owner.commandAudio = new Uint8Array(COMMAND_MS * 32);
        timer = setTimeout(() => { void finishCommand(owner); }, COMMAND_MS);
        setPhase('command');
        return;
      }
      owner.pending = false;
      void score(owner);
    } catch (error) { retry(owner, error); }
  }
  return {
    phase: () => phase,
    update(next: boolean) {
      if (next === allowed) return;
      allowed = next;
      if (next) void start();
      else { retire(); setPhase('idle'); }
    },
    interrupt() {
      retire();
      if (allowed) timer = setTimeout(() => { void start(); }, 350);
      setPhase('idle');
    },
    audio(input: Uint8Array | number[]) {
      const owner = session;
      if (!owner || !input.length) return;
      // Some Even hosts deliver the PCM bytes as a plain array.
      const pcm = input instanceof Uint8Array ? input : Uint8Array.from(input);
      if (phase === 'command' && owner.commandAudio) {
        const bytes = Math.min(pcm.length, owner.commandAudio.length - owner.filled);
        owner.commandAudio.set(pcm.subarray(0, bytes), owner.filled);
        owner.filled += bytes;
        if (owner.filled === owner.commandAudio.length) {
          clearTimeout(timer);
          void finishCommand(owner);
        }
      } else if (phase === 'listening') {
        armAudio(owner);
        // A host may deliver several frames in one SDK event. Flush a packet
        // before queuing the rest so a burst still preserves frame boundaries.
        const first = Math.min(pcm.length, Math.max(0, PACKET_BYTES - owner.filled));
        buffer.set(pcm.subarray(0, first), owner.filled);
        owner.filled += first;
        void score(owner);
        const rest = pcm.subarray(first);
        if (owner.filled + rest.length > buffer.length) {
          retry(owner, new Error('Wake-word audio connection fell behind'));
          return;
        }
        buffer.set(rest, owner.filled);
        owner.filled += rest.length;
        void score(owner);
      }
    },
  };
}

const COMMANDS = {
  coding: ['open coding'], email: ['open email', 'open e mail'],
  chat: ['open messaging', 'open messages'], reader: ['open reader'],
  ai: ['open ai chat', 'open a i chat'], markets: ['open markets'],
  hud: ['back to hud', 'back to h u d'], next: ['next page'],
  previous: ['previous page', 'last page'], newChat: ['new chat'],
  refresh: ['refresh'],
} as const;
export type WakeCommand = keyof typeof COMMANDS;
export const WAKE_COMMAND_PHRASES = Object.values(COMMANDS).map(([phrase]) => phrase);

function oneEdit(a: string, b: string) {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  if (a.length < b.length) return a.slice(i) === b.slice(i + 1);
  if (a.length > b.length) return a.slice(i + 1) === b.slice(i);
  return a.slice(i + 1) === b.slice(i + 1)
    || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
}

export function matchWakeCommand(text: string): WakeCommand | undefined {
  const phrase = text.toLowerCase().replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim()
    .replace(/^(?:hey jarvis |please )+/, '').replace(/ please$/, '');
  if (!phrase) return;
  const words = phrase.split(' ');
  let approximate: WakeCommand | undefined;
  for (const [command, aliases] of Object.entries(COMMANDS) as [WakeCommand, readonly string[]][]) {
    for (const alias of aliases) {
      if (phrase === alias) return command;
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
