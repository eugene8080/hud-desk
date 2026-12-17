// Keyboard keep-awake and the black cover (Eugene, 2026-12-02: "The second I lock my phone or turn off the
// phone's screen, the BT keyboard stops working. can you make it keep working?"). Synthetic only: the two
// modules in a VM with fake wake locks, videos, timers and touch events; app/index.html as text; the real
// dictionaries. The controller inside the phone page (keys, the hint, Settings, the floating button) is in
// tests/ui.test.mjs. Whether the Even app's WebView grants either method is Eugene's phone test.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import ts from '../app/node_modules/typescript/lib/typescript.js';
import { loadI18n } from './load-i18n.mjs';
import { FIXED } from '../app/src/design/tokens.mjs';

const load = (name, context = {}) => {
  const exports = {};
  vm.runInNewContext(ts.transpileModule(readFileSync(new URL(`../app/src/${name}`, import.meta.url), 'utf8'),
    { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, { exports, ...context });
  return exports;
};
const awakeModule = load('key-awake.ts');
const coverModule = load('black-cover.ts');
const demoMode = load('demo-mode.ts', { JSON });
const theme = load('theme.ts');
const { exports: i18n } = loadI18n();
const html = readFileSync(new URL('../app/index.html', import.meta.url), 'utf8');
const css = html.slice(html.indexOf('<style>'), html.indexOf('</style>'));
const flush = () => new Promise(resolve => setImmediate(resolve));

// Timers the test runs by hand: run(ms) fires every timer of that delay.
function fakeTimers() {
  const timers = new Map();
  let next = 0;
  return {
    timers,
    setTimeout: (fn, ms) => { timers.set(++next, { fn, ms }); return next; },
    clearTimeout: id => { timers.delete(id); },
    pending: ms => [...timers.values()].filter(t => t.ms === ms).length,
    run(ms) {
      const due = [...timers].filter(([, t]) => t.ms === ms);
      for (const [id, t] of due) { timers.delete(id); t.fn(); }
      return due.length;
    },
  };
}

// A Screen Wake Lock API double. mode: 'grant' | 'reject' | 'hang' (never answers until answer() is called).
function fakeWakeLock(initial = 'grant') {
  let mode = initial;
  const requests = [];
  const sentinels = [];
  let answerLate;
  const makeSentinel = () => {
    const sentinel = { released: false, listeners: [], addEventListener(type, fn) { if (type === 'release') this.listeners.push(fn); },
      async release() { if (this.released) return; this.released = true; for (const fn of this.listeners) fn(); } };
    sentinels.push(sentinel);
    return sentinel;
  };
  const api = {
    request(type) {
      requests.push(type);
      if (mode === 'reject') return Promise.reject(Object.assign(new Error('Wake Lock permission request denied'), { name: 'NotAllowedError' }));
      if (mode === 'hang') return new Promise(resolve => { answerLate = () => resolve(makeSentinel()); });
      return Promise.resolve(makeSentinel());
    },
  };
  return { api, requests, sentinels, answer: () => answerLate?.(), setMode: next => { mode = next; } };
}

// A fallback video double. mode: 'play' | 'refuse'.
function fakeVideo(mode = 'play') {
  let playing = false;
  const stopped = [];
  const video = {
    plays: 0,
    stops: 0,
    play() { video.plays++; if (mode === 'refuse') return Promise.reject(Object.assign(new Error('play() can only be initiated by a user gesture'), { name: 'NotAllowedError' })); playing = true; return Promise.resolve(); },
    stop() { video.stops++; playing = false; },
    playing: () => playing,
    onStopped(fn) { stopped.push(fn); },
    // The WebView paused it on its own.
    pausedBySystem() { playing = false; for (const fn of stopped) fn(); },
  };
  return video;
}

function setup({ lock = fakeWakeLock(), video = fakeVideo(), visible = true } = {}) {
  const timers = fakeTimers();
  const changes = [];
  const logs = [];
  let made = 0;
  const page = { visible };
  const awake = awakeModule.createKeyAwake({
    wakeLock: () => lock?.api,
    video: () => { made++; return video ?? undefined; },
    visible: () => page.visible,
    timers,
    changed: status => changes.push(status),
    log: line => logs.push(line),
  });
  return { awake, lock, video, timers, changes, logs, page, made: () => made };
}

test('a key holds the screen with a wake lock; later keys ask for nothing; the status follows', async () => {
  const s = setup();
  assert.equal(s.awake.status(), 'idle', 'idle before any key');
  s.awake.keyUsed();
  await flush();
  assert.deepEqual(s.lock.requests, ['screen']);
  assert.equal(s.awake.status(), 'wakeLock');
  assert.equal(s.changes.at(-1), 'wakeLock');
  for (let i = 0; i < 5; i++) s.awake.keyUsed();
  await flush();
  assert.equal(s.lock.requests.length, 1, 'held: no new request per key');
  assert.equal(s.video.plays, 0, 'the video is not touched while the wake lock works');
  assert.equal(s.made(), 0, 'nor even made');
  assert.equal(s.timers.pending(awakeModule.KEY_AWAKE_IDLE_MS), 1, 'one idle timer, however many keys');
  assert.match(s.logs.at(-1), /wake lock/);
  // Keys in a burst before the first answer still make one request.
  const burst = setup();
  burst.awake.keyUsed(); burst.awake.keyUsed(); burst.awake.keyUsed();
  await flush();
  assert.equal(burst.lock.requests.length, 1);
});

test('the page hidden drops the lock; shown again, it is asked for again; nothing is asked while hidden', async () => {
  const s = setup();
  s.awake.keyUsed();
  await flush();
  // What the browser does when the page is hidden: the sentinel fires 'release'.
  s.page.visible = false;
  s.awake.visibilityChanged(false);
  await s.lock.sentinels[0].release();
  assert.equal(s.awake.status(), 'idle');
  s.awake.keyUsed(); // a key that still arrives while hidden (it should not, but must not ask)
  await flush();
  assert.equal(s.lock.requests.length, 1);
  s.page.visible = true;
  s.awake.visibilityChanged(true);
  await flush();
  assert.equal(s.lock.requests.length, 2, 'asked again when shown');
  assert.equal(s.awake.status(), 'wakeLock');
  // Shown again after the idle time has passed: nothing is asked until a key.
  s.timers.run(awakeModule.KEY_AWAKE_IDLE_MS);
  s.awake.visibilityChanged(true);
  await flush();
  assert.equal(s.lock.requests.length, 2);
});

test('a lock released without a release event (an older engine) reads as not held; the next key asks again', async () => {
  const sentinels = [];
  const requests = [];
  const lock = { api: { request: async () => { requests.push('screen'); const s = { released: false, release: async () => { s.released = true; } }; sentinels.push(s); return s; } } };
  const s = setup({ lock });
  s.awake.keyUsed();
  await flush();
  assert.equal(s.awake.status(), 'wakeLock');
  sentinels[0].released = true; // dropped by the browser, no event
  assert.equal(s.awake.status(), 'idle');
  s.awake.keyUsed();
  await flush();
  assert.equal(requests.length, 2);
  assert.equal(s.awake.status(), 'wakeLock');
});

test('ten minutes without a key let the screen go; the next key holds it again', async () => {
  assert.equal(awakeModule.KEY_AWAKE_IDLE_MS, 10 * 60 * 1000);
  const s = setup();
  s.awake.keyUsed();
  await flush();
  assert.equal(s.timers.run(awakeModule.KEY_AWAKE_IDLE_MS), 1);
  assert.equal(s.lock.sentinels[0].released, true);
  assert.equal(s.awake.status(), 'idle');
  assert.match(s.logs.at(-1), /no key for 10 min/);
  s.awake.keyUsed();
  await flush();
  assert.equal(s.lock.requests.length, 2);
  assert.equal(s.awake.status(), 'wakeLock');
  // The video too.
  const v = setup({ lock: null });
  v.awake.keyUsed();
  await flush();
  assert.equal(v.awake.status(), 'video');
  v.timers.run(awakeModule.KEY_AWAKE_IDLE_MS);
  assert.equal(v.video.playing(), false);
  assert.equal(v.awake.status(), 'idle');
});

test('fallback: no API or a refused request plays the video; neither shows not available, with the reasons logged', async () => {
  // No navigator.wakeLock (an insecure origin, or an old WebView).
  const missing = setup({ lock: null });
  missing.awake.keyUsed();
  await flush();
  assert.equal(missing.awake.status(), 'video');
  assert.equal(missing.video.plays, 1);
  assert.match(missing.logs.at(-1), /screen kept on \(video; no wake lock API\)/);
  // The request refused.
  const refused = setup({ lock: fakeWakeLock('reject') });
  refused.awake.keyUsed();
  await flush();
  assert.equal(refused.awake.status(), 'video');
  assert.match(refused.logs.at(-1), /NotAllowedError/);
  // Neither: not available, and every reason in the log line.
  const none = setup({ lock: fakeWakeLock('reject'), video: fakeVideo('refuse') });
  none.awake.keyUsed();
  await flush();
  assert.equal(none.awake.status(), 'none');
  assert.match(none.logs.at(-1), /cannot be kept on \(wake lock refused \(NotAllowedError: .*\); video refused \(NotAllowedError: .*\)\)/);
  // No video element at all (a host without media).
  const bare = setup({ lock: null, video: null });
  bare.awake.keyUsed();
  await flush();
  assert.equal(bare.awake.status(), 'none');
  assert.match(bare.logs.at(-1), /no wake lock API; no video/);
  // The next key tries again (a refusal may be passing), and the video is made only once; the same refusal is
  // not logged again (the Diagnostics line is not rewritten on every key).
  const lines = none.logs.length;
  none.awake.keyUsed();
  await flush();
  assert.equal(none.lock.requests.length, 2);
  assert.equal(none.made(), 1);
  assert.equal(none.logs.length, lines);
});

test('a wake lock request that does not answer in 2 s falls back to the video; a late lock is let go', async () => {
  const s = setup({ lock: fakeWakeLock('hang') });
  s.awake.keyUsed();
  await flush();
  assert.equal(s.awake.status(), 'idle', 'still waiting');
  assert.equal(s.timers.run(awakeModule.WAKE_LOCK_WAIT_MS), 1);
  await flush();
  assert.equal(s.awake.status(), 'video');
  s.lock.answer();
  await flush();
  assert.equal(s.lock.sentinels[0].released, true, 'the late lock is released');
  assert.equal(s.awake.status(), 'video');
  assert.ok(awakeModule.WAKE_LOCK_WAIT_MS < 5000, 'inside the 5 s user-activation window the video needs');
});

test('the switch off never holds the screen; turned off while held or while asking, it lets go', async () => {
  const off = setup();
  off.awake.setEnabled(false);
  off.awake.keyUsed();
  off.awake.visibilityChanged(true);
  await flush();
  assert.deepEqual(off.lock.requests, []);
  assert.equal(off.video.plays, 0);
  assert.equal(off.awake.status(), 'off');
  assert.equal(off.timers.timers.size, 0, 'no idle timer while off');
  // Held, then off.
  const held = setup();
  held.awake.keyUsed();
  await flush();
  held.awake.setEnabled(false);
  assert.equal(held.lock.sentinels[0].released, true);
  assert.equal(held.awake.status(), 'off');
  assert.equal(held.timers.pending(awakeModule.KEY_AWAKE_IDLE_MS), 0);
  // Asking (the request not answered yet), then off: the answer is let go.
  const asking = setup({ lock: fakeWakeLock('hang') });
  asking.awake.keyUsed();
  await flush();
  asking.awake.setEnabled(false);
  asking.lock.answer();
  await flush();
  assert.equal(asking.lock.sentinels[0].released, true);
  assert.equal(asking.awake.status(), 'off');
  // On again: nothing until a key.
  held.awake.setEnabled(true);
  await flush();
  assert.equal(held.awake.status(), 'idle');
  assert.equal(held.lock.requests.length, 1);
});

test('a video the WebView paused is started again by the next key; each new try asks for the wake lock first', async () => {
  const lock = fakeWakeLock('reject');
  const s = setup({ lock });
  s.awake.keyUsed();
  await flush();
  assert.equal(s.awake.status(), 'video');
  s.video.pausedBySystem();
  assert.equal(s.awake.status(), 'idle');
  assert.equal(s.changes.at(-1), 'idle');
  s.awake.keyUsed();
  await flush();
  assert.equal(s.video.plays, 2);
  assert.equal(s.awake.status(), 'video');
  assert.equal(lock.requests.length, 2, 'the wake lock was asked first again');
  // A playing video holds the screen: keys ask for nothing more.
  s.awake.keyUsed();
  await flush();
  assert.equal(lock.requests.length, 2);
  // Paused again, and now the wake lock is granted (a refusal can pass): the wake lock holds it.
  lock.setMode('grant');
  s.video.pausedBySystem();
  s.awake.keyUsed();
  await flush();
  assert.equal(s.awake.status(), 'wakeLock');
  assert.equal(s.video.plays, 2, 'the video is not started when the wake lock works');
});

test('the status lines: one dictionary key per status, in all nine languages', () => {
  assert.deepEqual(Object.keys(awakeModule.AWAKE_TEXT).sort(), ['idle', 'none', 'off', 'video', 'wakeLock']);
  // blackScreenNote went with the Settings card's Black screen button (2026-12-03).
  const keys = [...Object.values(awakeModule.AWAKE_TEXT), 'keyboardTitle', 'keyAwakeLabel', 'keyAwakeNote', 'keyWarnLabel', 'keyFocusWarn', 'blackScreen', 'blackScreenHint'];
  for (const lang of i18n.LANGS) assert.equal(i18n.dictionaryFor(lang).blackScreenNote, undefined, `${lang}: no blackScreenNote`);
  const en = i18n.dictionaryFor('en');
  assert.deepEqual([en.keyAwakeWakeLock, en.keyAwakeVideo, en.keyAwakeNone], ['Screen on: wake lock', 'Screen on: video', 'Screen on: not available']);
  assert.equal(en.keyAwakeLabel, 'Keep the phone awake for the keyboard');
  assert.match(en.keyAwakeNote, /10 minutes/);
  assert.match(en.keyAwakeNote, /Locking stops the keys/);
  assert.match(en.blackScreenHint, /Hold 1 s/);
  for (const lang of i18n.LANGS) {
    const d = i18n.dictionaryFor(lang);
    for (const key of keys) {
      assert.equal(typeof d[key], 'string', `${lang} ${key}`);
      assert.ok(d[key].trim().length > 0, `${lang} ${key}`);
      if (lang !== 'en') assert.notEqual(d[key], en[key], `${lang} ${key} is translated`);
    }
    // The numbers the texts promise are the ones the code uses.
    assert.match(d.keyAwakeNote, /10/, `${lang} keyAwakeNote names 10 minutes`);
    assert.match(d.blackScreenHint, /1/, `${lang} blackScreenHint names 1 s`);
    // The five status lines are different from each other.
    assert.equal(new Set(Object.values(awakeModule.AWAKE_TEXT).map(key => d[key])).size, 5, lang);
  }
});

test('the switch is shared by the real and the demo namespace, like Appearance', async () => {
  assert.equal(awakeModule.KEY_AWAKE_KEY, 'phone-key-awake');
  assert.ok(demoMode.SHARED_PREF_KEYS.includes(awakeModule.KEY_AWAKE_KEY));
  assert.ok(demoMode.SHARED_PREF_KEYS.includes(theme.THEME_KEY));
  assert.ok(!demoMode.SHARED_PREF_KEYS.includes('phone-keys-seen'));
  assert.ok(demoMode.SHARED_PREF_KEYS.includes('phone-key-warn'));
  assert.ok(demoMode.SHARED_PREF_KEYS.includes('reader-tab'));
  const raw = new Map();
  const store = { get: async key => raw.get(key) ?? '', set: async (key, value) => { raw.set(key, value); } };
  await demoMode.preferenceStore(store, true).set(awakeModule.KEY_AWAKE_KEY, 'off');
  assert.equal(await demoMode.preferenceStore(store, false).get(awakeModule.KEY_AWAKE_KEY), 'off');
  await demoMode.preferenceStore(store, true).set('mail-labels', 'x');
  assert.equal(raw.get('demo:mail-labels'), 'x', 'other keys stay in their namespace');
});

test('the fallback video: muted, inline, looping, untouchable, never focusable; stop and pause are reported', async () => {
  const appended = [];
  const listeners = {};
  const el = {
    attributes: {}, paused: true, ended: false, plays: 0,
    setAttribute(name, value) { this.attributes[name] = value; },
    addEventListener(name, fn) { listeners[name] = fn; },
    play() { this.plays++; this.paused = false; return Promise.resolve(); },
    pause() { this.paused = true; },
  };
  const doc = { body: { append: node => appended.push(node) }, createElement: tag => { assert.equal(tag, 'video'); return el; } };
  const video = awakeModule.createAwakeVideo(doc);
  assert.deepEqual(appended, [el]);
  assert.equal(el.muted, true);
  assert.equal(el.defaultMuted, true);
  assert.equal(el.playsInline, true);
  assert.equal(el.loop, true);
  assert.equal(el.tabIndex, -1);
  assert.equal(el.className, 'awake-video');
  for (const name of ['muted', 'playsinline', 'disableremoteplayback', 'disablepictureinpicture']) assert.ok(name in el.attributes, name);
  assert.equal(el.attributes['aria-hidden'], 'true');
  assert.equal(el.src, awakeModule.AWAKE_VIDEO_SRC);
  await video.play();
  assert.equal(video.playing(), true);
  let stopped = 0;
  video.onStopped(() => stopped++);
  listeners.pause();
  assert.equal(stopped, 1, 'a pause is reported');
  video.stop();
  assert.equal(video.playing(), false);
  // No document or no media element: no video.
  assert.equal(awakeModule.createAwakeVideo(undefined), undefined);
  assert.equal(awakeModule.createAwakeVideo({ body: null, createElement: () => el }), undefined);
  assert.equal(awakeModule.createAwakeVideo({ body: { append() {} }, createElement: () => ({}) }), undefined);
});

test('the fallback clip is a small WebM, and its CSS gives it the geometry VideoWakeLock needs', () => {
  const src = awakeModule.AWAKE_VIDEO_SRC;
  assert.match(src, /^data:video\/webm;base64,/);
  const bytes = Buffer.from(src.slice(src.indexOf(',') + 1), 'base64');
  assert.equal(bytes.readUInt32BE(0), 0x1a45dfa3, 'EBML magic');
  assert.ok(bytes.includes(Buffer.from('webm')), 'DocType webm');
  assert.ok(bytes.includes(Buffer.from('V_VP8')), 'VP8 video');
  assert.ok(!bytes.includes(Buffer.from('A_VORBIS')) && !bytes.includes(Buffer.from('A_OPUS')), 'no audio track');
  assert.ok(bytes.length < 1024, `${bytes.length} bytes`);
  // Over 20 % of the viewport and over 75 % on screen (Blink's kSizeThreshold and visibility threshold):
  // the whole viewport, fixed; invisible and untouchable; behind the page.
  const at = css.indexOf('.awake-video {');
  assert.ok(at >= 0);
  const rule = css.slice(at, css.indexOf('}', at));
  for (const part of ['position: fixed', 'inset: 0', 'width: 100%', 'height: 100%', 'opacity: 0', 'pointer-events: none', 'z-index: -1']) {
    assert.ok(rule.includes(part), part);
  }
  assert.doesNotMatch(rule, /display: none|visibility: hidden/, 'never removed from layout: the observers would see nothing');
});

// ---- Black cover ---------------------------------------------------------------------------------------

function coverSetup() {
  const timers = fakeTimers();
  const listeners = new Map();
  const cover = { hidden: true, addEventListener(type, fn, options) { listeners.set(type, { fn, options }); } };
  const hint = { hidden: true };
  let focus = 0;
  const changes = [];
  const black = coverModule.createBlackCover({ cover, hint, timers, keepFocus: () => { focus++; }, changed: open => changes.push(open) });
  black.start();
  let prevented = 0;
  let stopped = 0;
  const fire = (type, extra = {}) => listeners.get(type).fn({ type, pointerId: 1, clientX: 100, clientY: 400,
    preventDefault() { prevented++; }, stopPropagation() { stopped++; }, ...extra });
  return { black, cover, hint, timers, listeners, fire, changes, focus: () => focus, prevented: () => prevented, stopped: () => stopped };
}

test('the cover listens to every touch, pointer and mouse event, non-passive, and cancels each', () => {
  const s = coverSetup();
  assert.deepEqual([...s.listeners.keys()].sort(), [...coverModule.COVER_EVENTS].sort());
  for (const type of ['pointerdown', 'pointermove', 'pointerup', 'touchstart', 'touchmove', 'click', 'contextmenu']) assert.ok(coverModule.COVER_EVENTS.includes(type), type);
  for (const { options } of s.listeners.values()) assert.equal(options?.passive, false);
  s.black.show();
  for (const type of coverModule.COVER_EVENTS) s.fire(type);
  assert.equal(s.prevented(), coverModule.COVER_EVENTS.length);
  assert.equal(s.stopped(), coverModule.COVER_EVENTS.length);
  assert.equal(s.cover.hidden, false, 'none of them leaves the cover');
});

test('cover: opens black with a 2 s hint; taps, double taps, two fingers and a moving finger do nothing; a still 1 s hold leaves', () => {
  assert.equal(coverModule.COVER_HOLD_MS, 1000);
  assert.equal(coverModule.COVER_HINT_MS, 2000);
  const s = coverSetup();
  s.black.show();
  assert.equal(s.cover.hidden, false);
  assert.equal(s.black.isOpen(), true);
  assert.equal(s.hint.hidden, false, 'the hint shows when it opens');
  assert.deepEqual(s.changes, [true]);
  s.timers.run(coverModule.COVER_HINT_MS);
  assert.equal(s.hint.hidden, true, 'and goes after 2 s');
  // A tap and a double tap.
  for (let i = 0; i < 2; i++) { s.fire('pointerdown'); s.fire('pointerup'); s.fire('click'); }
  s.fire('dblclick');
  assert.equal(s.cover.hidden, false);
  assert.equal(s.timers.pending(coverModule.COVER_HOLD_MS), 0, 'a released finger leaves no hold running');
  assert.equal(s.hint.hidden, false, 'a touch shows the hint again');
  // Two fingers: the second cancels the hold, and lifting it does not start one.
  s.fire('pointerdown', { pointerId: 1 });
  s.fire('pointerdown', { pointerId: 2 });
  assert.equal(s.timers.pending(coverModule.COVER_HOLD_MS), 0);
  s.fire('pointerup', { pointerId: 2 });
  assert.equal(s.timers.run(coverModule.COVER_HOLD_MS), 0);
  s.fire('pointerup', { pointerId: 1 });
  assert.equal(s.cover.hidden, false);
  // A finger that moves more than COVER_SLOP_PX (fabric rubbing): cancelled. Within it: still holding.
  s.fire('pointerdown');
  s.fire('pointermove', { clientX: 100 + coverModule.COVER_SLOP_PX - 4, clientY: 400 });
  assert.equal(s.timers.pending(coverModule.COVER_HOLD_MS), 1);
  s.fire('pointermove', { clientX: 100, clientY: 400 + coverModule.COVER_SLOP_PX + 1 });
  assert.equal(s.timers.pending(coverModule.COVER_HOLD_MS), 0);
  s.fire('pointerup');
  // A cancelled pointer (the system took it) ends the hold.
  s.fire('pointerdown');
  s.fire('pointercancel');
  assert.equal(s.timers.pending(coverModule.COVER_HOLD_MS), 0);
  assert.equal(s.cover.hidden, false);
  // One finger held still for 1 s: the cover closes.
  s.fire('pointerdown');
  assert.equal(s.timers.run(coverModule.COVER_HOLD_MS), 1);
  assert.equal(s.cover.hidden, true);
  assert.equal(s.black.isOpen(), false);
  assert.equal(s.hint.hidden, true);
  assert.deepEqual(s.changes, [true, false]);
  assert.equal(s.timers.timers.size, 0, 'no timer left running');
  // Opened again it starts clean: a finger still down from before does not count.
  s.black.show();
  s.fire('pointerdown', { pointerId: 9 });
  assert.equal(s.timers.pending(coverModule.COVER_HOLD_MS), 1);
});

test('cover: the key focus stays with the page when it opens and closes; the cover is never focusable and takes no keys', () => {
  const s = coverSetup();
  s.black.show();
  assert.equal(s.focus(), 1, 'the page takes the key focus back from the button that opened it');
  s.black.show();
  assert.equal(s.focus(), 1, 'opening twice does nothing');
  s.black.close();
  assert.equal(s.focus(), 2);
  s.black.close();
  assert.equal(s.focus(), 2);
  // index.html: the cover is a plain div, never focusable; it takes no keys (no key listener in the module).
  const coverTag = html.slice(html.indexOf('<div id="black-cover"'), html.indexOf('>', html.indexOf('<div id="black-cover"')) + 1);
  assert.equal(coverTag, '<div id="black-cover" class="black-cover" hidden>');
  assert.ok(!coverModule.COVER_EVENTS.some(type => type.startsWith('key')), 'keys are not the cover\'s');
  const source = readFileSync(new URL('../app/src/black-cover.ts', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /\.focus\(|tabIndex|'key(down|up)'/);
  // Its CSS: black over everything, no scroll, zoom, selection or long-press menu.
  const rule = css.slice(css.indexOf('.black-cover {'), css.indexOf('}', css.indexOf('.black-cover {')));
  // The black is the design system's fixed blackout colour (app/src/design/tokens.mjs), pure black in both themes.
  assert.equal(FIXED.blackout, '#000000');
  for (const part of ['position: fixed', 'inset: 0', 'background: var(--fixed-blackout)', 'touch-action: none', 'user-select: none', '-webkit-touch-callout: none']) {
    assert.ok(rule.includes(part), part);
  }
});

test('index.html: the Settings card and the header button, switch on by default, the header button opens the cover', () => {
  const card = html.slice(html.indexOf('<section class="card" id="keyboard-card"'), html.indexOf('</section>', html.indexOf('id="keyboard-card"')));
  assert.match(card, /<span class="card-tt" id="keyboard-title" data-i18n="keyboardTitle">/);
  assert.match(card, /<label class="check"><input type="checkbox" role="switch" id="key-awake" checked><span data-i18n="keyAwakeLabel">/);
  assert.match(card, /<p id="key-awake-status" class="muted" role="status"><\/p>/);
  assert.match(card, /<label class="check"><input type="checkbox" role="switch" id="key-warn" checked><span data-i18n="keyWarnLabel">/);
  // The card's own Black screen button and its note went (Eugene, 2026-12-03: "Will black screen button in the
  // middle is redundant, it's already at the top of the page. you can remove the explainatin too").
  assert.doesNotMatch(html, /black-screen-settings/);
  assert.doesNotMatch(card, /blackScreen/);
  assert.doesNotMatch(readFileSync(new URL('../app/src/main.ts', import.meta.url), 'utf8'), /black-screen-settings/);
  // Since 2026-12-03 the Black screen button sits in the header, left of the keyboard button (Home / Settings left
  // the header): it never floats over the bottom bar or a row any more.
  const header = html.slice(html.indexOf('<header'), html.indexOf('</header>'));
  assert.match(header, /<button type="button" id="black-screen" class="tab tool" hidden aria-label="Black screen" data-i18n-aria="blackScreen">/);
  assert.ok(header.indexOf('id="black-screen"') < header.indexOf('id="key-focus"'), 'left of the keyboard button');
  assert.equal(html.match(/id="black-screen"/g).length, 1, 'one Black screen button on the page');
  assert.doesNotMatch(css, /black-fab/, 'no floating button rules left');
  // The cover is over everything, the bottom bar included.
  const z = rule => Number(/z-index: (-?\d+)/.exec(rule)[1]);
  const coverRule = css.slice(css.indexOf('.black-cover {'), css.indexOf('}', css.indexOf('.black-cover {')));
  const barRule = css.slice(css.indexOf('.app-bar {'), css.indexOf('}', css.indexOf('.app-bar {')));
  assert.ok(z(coverRule) > z(barRule));
  // The hint keeps its second line (how the screen is held) on its own line.
  const hintRule = css.slice(css.indexOf('.key-hint {'), css.indexOf('}', css.indexOf('.key-hint {')));
  assert.match(hintRule, /white-space: pre-line;/);
});
