// Keep the phone's screen on while a Bluetooth keyboard drives the glasses (Eugene, 2026-12-02: "when I'm using
// the BT keyboard with the even app and g2. The second I lock my phone or turn off the phone's screen, the BT
// keyboard stops working. can you make it keep working?").
//
// Why the screen has to stay on: with the screen off or the phone locked, Android sends a hardware keyboard's
// keys to the lock screen, not to an app, so the Even app's WebView (and this page in it) gets none. A page
// cannot show over the lock screen. What it can do is stop the screen from turning off while the keyboard is
// in use. Pressing the power button still locks the phone and stops the keys; nothing here can change that.
//
// Two ways to hold the screen, the first that works:
// 1. The Screen Wake Lock API, navigator.wakeLock.request('screen'). MDN's compat data marks Android WebView
//    "mirror" (as Chrome for Android, 84+), and Chromium's WebView permission manager
//    (android_webview/browser/aw_permission_manager.cc, RequestPermissionsFromCurrentDocument) grants
//    WAKE_LOCK_SCREEN to any frame of a live WebView, with no flag. The API exists only in a secure context
//    (https, localhost): an Even app that serves plugins over plain http has no navigator.wakeLock. The browser
//    drops the lock whenever the page is hidden, so it is requested again when the page is shown and on the
//    next key.
// 2. A playing video. Blink holds a display wake lock for a playing <video> (VideoWakeLock::ShouldBeActive,
//    third_party/blink/renderer/core/html/media/video_wake_lock.cc) only when it is audible, in
//    picture-in-picture, a camera stream, or more than 75 % on screen AND more than 20 % of the viewport
//    (kSizeThreshold = 0.2). So the old NoSleep.js trick, a tiny muted video, holds nothing in today's
//    Chromium, and an audible video would take the phone's audio focus from music. The fallback is a muted,
//    looping 16x16 black VP8 clip (516 bytes) stretched over the whole viewport, fully transparent and not
//    touchable: VideoWakeLock looks at the element's geometry (IntersectionObserver), not at its opacity.
//    Android WebView starts media only after a user gesture (WebSettings.mediaPlaybackRequiresUserGesture,
//    on by default); a keydown and the keyboard button's tap are gestures, and an element started once may
//    play again without one.
// Nothing is held while the switch is off, before the first key, or KEY_AWAKE_IDLE_MS after the last key, so a
// phone put down and forgotten still sleeps.

// Phone storage key of the Settings switch. 'off' turns it off; anything else (also nothing saved) is on.
// Shared by the real and the demo namespace, as the theme (demo-mode.ts SHARED_PREF_KEYS).
export const KEY_AWAKE_KEY = 'phone-key-awake';
// The screen is let go this long after the last key (Eugene's brief: 10 minutes).
export const KEY_AWAKE_IDLE_MS = 10 * 60 * 1000;
// A wake lock request still unanswered after this long counts as refused and the video is tried. It stays
// well inside Chromium's 5 s user-activation window, so the video may still start from the same key.
export const WAKE_LOCK_WAIT_MS = 2000;

// How the screen is held now.
export type AwakeMethod = 'wakeLock' | 'video';
// What the phone shows: 'off' the switch is off; 'idle' nothing held (no key yet, or the idle time passed);
// 'wakeLock' / 'video' the screen is held that way; 'none' both ways were refused on the last try.
export type AwakeStatus = 'off' | 'idle' | AwakeMethod | 'none';
// The dictionary key (app/src/i18n/en.ts) of each status's line: Settings > Bluetooth keyboard and the keyboard
// hint's second line ('Screen on: wake lock' / 'video' / 'not available').
export const AWAKE_TEXT = {
  off: 'keyAwakeOff',
  idle: 'keyAwakeIdle',
  wakeLock: 'keyAwakeWakeLock',
  video: 'keyAwakeVideo',
  none: 'keyAwakeNone',
} as const satisfies Record<AwakeStatus, string>;

// The parts of WakeLock and WakeLockSentinel used here (a test passes fakes).
export interface WakeLockSentinelLike {
  readonly released?: boolean;
  release(): Promise<void>;
  addEventListener?(type: 'release', listener: () => void): void;
}
export interface WakeLockLike {
  request(type: 'screen'): Promise<WakeLockSentinelLike>;
}
// The fallback video, made on first use (createAwakeVideo below, or a test's fake).
export interface AwakeVideo {
  play(): Promise<void>;          // rejects when the WebView refuses to start it
  stop(): void;
  playing(): boolean;
  onStopped(listener: () => void): void; // it paused or ended (also after stop(); the controller then ignores it)
}
export interface AwakeTimers {
  setTimeout(fn: () => void, ms: number): unknown;
  clearTimeout(id: unknown): void;
}
export interface KeyAwakeDeps {
  wakeLock(): WakeLockLike | undefined; // navigator.wakeLock, read at call time
  video(): AwakeVideo | undefined;      // called once, at the first fallback
  visible(): boolean;                   // document.visibilityState !== 'hidden'
  timers: AwakeTimers;
  changed(status: AwakeStatus): void;   // the status the phone shows changed
  log?(line: string): void;             // one line per outcome, for Settings > Help > Diagnostics
}

export interface KeyAwake {
  keyUsed(): void;                      // a key arrived or the keyboard button was pressed
  visibilityChanged(visible: boolean): void;
  setEnabled(on: boolean): void;        // the Settings switch
  enabled(): boolean;
  status(): AwakeStatus;
}

const errorText = (e: unknown) => e instanceof Error ? `${e.name}: ${e.message}` : String(e);

export function createKeyAwake(deps: KeyAwakeDeps): KeyAwake {
  let on = true;            // the switch
  let active = false;       // a key came within KEY_AWAKE_IDLE_MS
  let idleTimer: unknown;   // set while active
  let sentinel: WakeLockSentinelLike | null = null;
  let video: AwakeVideo | undefined;
  let videoMade = false;    // deps.video() is called once; undefined then means no video here
  let method: AwakeMethod | null = null;
  let refused = false;      // the last attempt found neither way
  let pending = false;      // an attempt is running
  // Each attempt and each release takes a new number; an attempt that finishes after a newer one started,
  // or after a release, lets go of what it got instead of keeping it.
  let generation = 0;
  let shown: AwakeStatus | null = null;

  // One line per outcome; the same outcome again (a refused try on every key) is not written again.
  let logged = '';
  const log = (line: string) => {
    if (line === logged) return;
    logged = line;
    try { deps.log?.(line); } catch { /* diagnostics only */ }
  };

  function held(): boolean {
    if (method === 'wakeLock') return !!sentinel && sentinel.released !== true;
    if (method === 'video') return !!video?.playing();
    return false;
  }
  function status(): AwakeStatus {
    if (!on) return 'off';
    if (method && held()) return method;
    return active && refused ? 'none' : 'idle';
  }
  // Tell the page only when what it shows changes (a key per second must not redraw the header).
  function report() {
    const next = status();
    if (next === shown) return;
    shown = next;
    deps.changed(next);
  }

  // Resolves with the lock, or null after logging why there is none.
  async function requestWakeLock(notes: string[]): Promise<WakeLockSentinelLike | null> {
    let api: WakeLockLike | undefined;
    try { api = deps.wakeLock(); } catch { api = undefined; }
    if (!api || typeof api.request !== 'function') { notes.push('no wake lock API'); return null; }
    let request: Promise<WakeLockSentinelLike>;
    try { request = Promise.resolve(api.request('screen')); }
    catch (e) { notes.push(`wake lock refused (${errorText(e)})`); return null; }
    let timer: unknown;
    const late = new Promise<null>(resolve => { timer = deps.timers.setTimeout(() => resolve(null), WAKE_LOCK_WAIT_MS); });
    try {
      const lock = await Promise.race([request, late]);
      if (lock) return lock;
      // No answer in time: a lock that still arrives later is let go, the video holds the screen instead.
      request.then(lateLock => lateLock.release()).catch(() => undefined);
      notes.push(`wake lock: no answer in ${WAKE_LOCK_WAIT_MS / 1000} s`);
      return null;
    } catch (e) {
      notes.push(`wake lock refused (${errorText(e)})`);
      return null;
    } finally {
      deps.timers.clearTimeout(timer);
    }
  }

  async function playVideo(notes: string[]): Promise<boolean> {
    if (!videoMade) {
      videoMade = true;
      try { video = deps.video(); } catch (e) { video = undefined; notes.push(`video not made (${errorText(e)})`); }
      // The WebView stopped it (the page hidden, or the system paused it): the status follows, and the next
      // key or the page shown again starts it once more.
      video?.onStopped(() => { if (method === 'video') { method = null; report(); } });
    }
    if (!video) { notes.push('no video'); return false; }
    try {
      await video.play();
      if (video.playing()) return true;
      notes.push('video did not start');
    } catch (e) {
      notes.push(`video refused (${errorText(e)})`);
    }
    return false;
  }

  // Lets go of whatever holds the screen; a running attempt is made stale.
  function release() {
    generation++;
    pending = false;
    const lock = sentinel;
    sentinel = null;
    if (lock && lock.released !== true) lock.release().catch(() => undefined);
    if (video?.playing()) video.stop();
    method = null;
    refused = false;
  }

  async function acquire() {
    if (!on || !active || pending || held() || !deps.visible()) return;
    pending = true;
    const mine = ++generation;
    const stale = () => mine !== generation || !on || !active;
    const notes: string[] = [];
    try {
      const lock = await requestWakeLock(notes);
      if (lock) {
        if (stale()) { lock.release().catch(() => undefined); return; }
        sentinel = lock;
        method = 'wakeLock';
        refused = false;
        // The browser drops the lock when the page is hidden; the status follows and the page shown again,
        // or the next key, asks for a new one.
        lock.addEventListener?.('release', () => { if (sentinel === lock) { sentinel = null; method = null; report(); } });
        if (video?.playing()) video.stop(); // a video that held the screen before is no longer needed
        log('Keyboard: screen kept on (wake lock)');
        return;
      }
      if (stale()) return;
      const playing = await playVideo(notes);
      if (stale()) { if (playing) video?.stop(); return; }
      if (playing) {
        method = 'video';
        refused = false;
        log(`Keyboard: screen kept on (video; ${notes.join('; ')})`);
        return;
      }
      method = null;
      refused = true;
      log(`Keyboard: screen cannot be kept on (${notes.join('; ')})`);
    } finally {
      if (mine === generation) pending = false;
      report();
    }
  }

  function idle() {
    idleTimer = undefined;
    active = false;
    release();
    log(`Keyboard: screen let go (no key for ${KEY_AWAKE_IDLE_MS / 60000} min)`);
    report();
  }

  return {
    keyUsed() {
      if (!on) return;
      active = true;
      if (idleTimer !== undefined) deps.timers.clearTimeout(idleTimer);
      idleTimer = deps.timers.setTimeout(idle, KEY_AWAKE_IDLE_MS);
      void acquire();
      report();
    },
    visibilityChanged(visible: boolean) {
      if (visible) void acquire();
      report();
    },
    setEnabled(next: boolean) {
      if (next !== on) {
        on = next;
        if (!on) {
          active = false;
          if (idleTimer !== undefined) { deps.timers.clearTimeout(idleTimer); idleTimer = undefined; }
          release();
        }
      }
      report();
    },
    enabled: () => on,
    status,
  };
}

// The fallback clip: 16x16 black VP8 in WebM, 1 frame a second, 2 s, no audio track (ffmpeg -f lavfi -i
// color=c=black:s=16x16:r=1 -t 2 -c:v libvpx -crf 63 -an; 516 bytes). Android WebView decodes VP8 with the
// libvpx that Chromium ships, so no codec of the phone is needed.
export const AWAKE_VIDEO_SRC = 'data:video/webm;base64,' +
  'GkXfo59ChoEBQveBAULygQRC84EIQoKEd2VibUKHgQJChYECGFOAZwEAAAAAAAHUEU2bdLpNu4tTq4QVSalmU6yBoU27i1OrhBZUrmtTrIHGTbuMU6uEElTDZ1Os' +
  'ggEiTbuMU6uEHFO7a1OsggG+7AEAAAAAAABZAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA' +
  'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAVSalmoCrXsYMPQkBNgIRMYXZmV0GETGF2ZkSJiECfQAAAAAAAFlSua9euAQAAAAAAAE7XgQFzxYgAAAAAAAAAAZyBACK1' +
  'nIN1bmSIgQCGhVZfVlA4g4EBI+ODhDuaygDgkLCBELqBEJqBAlWwhFW5gQFV7oEA7AEAAAAAAAACAAASVMNn0HNzzWPAi2PFiAAAAAAAAAABZ8iYRaOHRU5DT0RF' +
  'UkSHi0xhdmMgbGlidnB4Z8ihRaOIRFVSQVRJT05Eh5MwMDowMDowMi4wMDAwMDAwMDAAH0O2dcLngQCjo4EAAIAQAgCdASoQABAAAEcIhYWImYSIAgIADA1gAP7/' +
  'q1CAo5iBA+gAsQEADxH8ABgAMD/0DAAAAP7mtQAcU7trkbuPs4EAt4r3gQHxggF38IED';

// The parts of the document this needs; undefined where the host has no DOM building (the controller tests).
interface VideoDocument {
  body: { append(node: Node): void } | null;
  createElement(tag: 'video'): HTMLVideoElement;
}

// Makes the fallback video: appended to the page once, transparent and untouchable over the whole viewport
// (index.html, .awake-video), muted and inline so the WebView neither takes the audio focus nor opens a
// full-screen player. Returns undefined where there is no document or no media element.
export function createAwakeVideo(doc: VideoDocument | undefined): AwakeVideo | undefined {
  if (!doc || typeof doc.createElement !== 'function' || !doc.body) return undefined;
  const el = doc.createElement('video');
  if (!el || typeof el.play !== 'function') return undefined;
  el.id = 'awake-video';
  el.className = 'awake-video';
  // Muted both as a property and as the attribute: the attribute sets defaultMuted, which a WebView reads
  // when it decides about a gesture-free start.
  el.muted = true;
  el.defaultMuted = true;
  el.setAttribute('muted', '');
  el.playsInline = true;
  el.setAttribute('playsinline', '');
  el.loop = true;
  el.preload = 'auto';
  // A cast session or picture-in-picture would change how VideoWakeLock judges it; neither is wanted.
  el.setAttribute('disableremoteplayback', '');
  el.setAttribute('disablepictureinpicture', '');
  el.setAttribute('aria-hidden', 'true');
  el.tabIndex = -1; // never takes the key focus from the page
  el.src = AWAKE_VIDEO_SRC;
  doc.body.append(el);
  const stopped: Array<() => void> = [];
  // 'pause' is queued as a task, so it also arrives after stop(); the controller ignores it then (its method
  // is no longer 'video').
  const fire = () => { for (const fn of stopped) fn(); };
  el.addEventListener('pause', fire);
  el.addEventListener('ended', fire);
  return {
    // play() returns a promise in every engine this runs in; Promise.resolve covers one that returns nothing.
    play: () => Promise.resolve(el.play()),
    stop: () => el.pause(),
    playing: () => !el.paused && !el.ended,
    onStopped(listener: () => void) { stopped.push(listener); },
  };
}
