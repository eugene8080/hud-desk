// Phone extras (2026-12-16): optional phone-side features that a private module adds to the phone page. The public app
// ships none. A private module lives in the ignored folder app/src/hud-home/styles/private/ as a top-level
// `*.extra.ts` file whose default export is a PhoneExtra (loaded by hud-home/styles/private-registry.ts; a public build,
// HUD_PRIVATE_STYLES=0, removes the glob, so the list is empty and nothing here draws or listens).
//
// Contract:
//   - entitled(unlocked): the extra decides from the premium style IDs the licence unlocks (licence.ts unlockedStyles,
//     only installed styles) whether this phone may use it. Without a licence the list is empty.
//   - mount(host): called once, the first time the extra is entitled. It adds its own markup, styles and strings to the
//     page (the public index.html has none) and returns an instance, or null when the page cannot host it.
//   - setEnabled(on): every entitlement change. Off: the extra hides everything it added and stops any device it
//     started (camera, sound). The page never re-mounts an extra.
//   - relabel(): the phone language changed (main.ts useLang); the extra re-reads its strings.
// Since 2026-12-18 an extra hears nothing of a power level that runs on the glasses (Eugene: a run from the glasses
// shows on the glasses only, a run from the phone on the phone only). Its own runs ask the host for the reading
// (nextReading), so the saved prime counts on every path.
// A failing extra never stops the app: each call is guarded and logged once per failure.

import type { PowerLevelRunPlan } from './power-level-explosion';

// One photo from the Even app's own camera or album UI (Even Hub SDK captureImageFromCamera / pickImageFromAlbum,
// 2026-12-17): base64 is the file's bytes (usually JPEG), without a data: prefix.
export type PhoneImage = { name: string; mimeType: string; size: number; base64: string };

export type PhoneExtraHost = {
  // The phone's camera and album through the Even app (app.json permissions 'camera' and 'album'). Each call opens the
  // Even app's UI for one photo and must follow a user tap. null: the user cancelled or refused the permission. Throws
  // where the host has no such call (a browser preview, an older Even app); the extra then uses a file input instead.
  photos?: { camera(): Promise<PhoneImage | null>; album(): Promise<PhoneImage | null> };
  load(key: string): Promise<string>;
  save(key: string, value: string): Promise<unknown>;
  log(line: string): void;
  // Save on the PC is available (bridge capability readerExport, connected, not in Demo).
  exportOffered(): boolean;
  exportImage(name: string, png: Uint8Array): Promise<{ path: string }>;
  // The glasses' modules in the phone bar's order (short names) and the active one.
  modules?(): { labels: string[]; active: number };
  // The reading for the next power level run (main.ts nextPowerLevelReading): the saved prime gives the maximum once and is
  // cleared, else a random reading. The glasses' runs take their reading from the same function (2026-12-18).
  nextReading?(): Promise<number>;
  // The power level sound (power-level-sound.ts). unlock() resumes the shared audio context: call it inside the user's
  // tap, and again before play(); it resolves true when audio is running. play() is a one-off run for a reading and
  // frame pace; it resolves true when the sound started, false when it was skipped (sound off, audio suspended).
  sound?: { play(value: number, frameMs: number): Promise<boolean> | void; stop(): void; unlock?(): Promise<boolean> };
  // The plan of a power level run for this reading: the same function the glasses' run uses (power-level-explosion.ts
  // powerLevelRunPlan) with the active HUD style's frame pace, so an extra's run has the glasses' frames and length.
  powerRun?: { plan(value: number): PowerLevelRunPlan };
  // The explosion of a 200,000,000 reading (power-level-explosion.ts, docs/power-explosion.md) for an extra's own run, drawn
  // by the extra: prepare() before it starts, frame(ms) a 576 x 288 grey picture (0..255) for ms into the 10 s explosion,
  // boom() when the first frame is shown (the boom, rumble and hiss; the build-up sound is sound.play), stop() on close.
  explosion?: { durationMs: number; prepare(): void; frame(ms: number): { w: number; h: number; px: Uint8Array }; boom(): void; stop(): void };
  // Send a picture to a chat (chat-share.ts, bridge Messaging): offered() when the bridge has Messaging; picker() returns
  // the host's chat picker with its review and Send (phone-chat.ts sendToChatView) for one PNG. done: sent or failed;
  // close: Cancel or Close. A sent message calls done('chat', target) and the picker then shows nothing more (the extra leaves its
  // screen in that one tap); a failed send stays in the picker with its reason (2026-12-18).
  chat?: { offered(): boolean; picker(png: Uint8Array, name: string, done: (result: 'chat' | 'chat-failed', target?: string) => void, close: () => void): HTMLElement };
};

export type PhoneExtraInstance = {
  setEnabled(on: boolean): void;
  relabel?(): void;
};

export type PhoneExtra = {
  id: string;
  entitled(unlockedPremiumIds: readonly string[]): boolean;
  mount(host: PhoneExtraHost): PhoneExtraInstance | null;
};

export type PhoneExtras = ReturnType<typeof createPhoneExtras>;

export function createPhoneExtras(extras: readonly PhoneExtra[], host: PhoneExtraHost) {
  // id -> instance (null: mount returned null or threw; never retried).
  const mounted = new Map<string, PhoneExtraInstance | null>();
  const enabled = new Map<string, PhoneExtraInstance>();

  // One guarded call: an extra that throws logs the method and its error name, and the app goes on.
  function guard(id: string, what: string, call: () => unknown) {
    try {
      const result = call();
      // A promise that rejects (an async relabel or setEnabled) is caught too.
      if (result && typeof (result as Promise<unknown>).catch === 'function') {
        (result as Promise<unknown>).catch(error => host.log(`Phone extra ${id}: ${what} failed (${(error as Error)?.name ?? 'Error'})`));
      }
    } catch (error) {
      host.log(`Phone extra ${id}: ${what} failed (${(error as Error)?.name ?? 'Error'})`);
    }
  }
  const each = (what: string, call: (instance: PhoneExtraInstance) => unknown) => {
    for (const [id, instance] of enabled) guard(id, what, () => call(instance));
  };

  return {
    count: () => extras.length,
    enabledIds: () => [...enabled.keys()],
    // The licence changed (or was read at start): mount newly entitled extras, then switch each one on or off.
    setEntitlements(unlockedPremiumIds: readonly string[]) {
      for (const extra of extras) {
        let on = false;
        try { on = !!extra.entitled(unlockedPremiumIds); } catch (error) {
          host.log(`Phone extra ${extra.id}: entitled failed (${(error as Error)?.name ?? 'Error'})`);
        }
        if (on && !mounted.has(extra.id)) {
          let instance: PhoneExtraInstance | null = null;
          try { instance = extra.mount(host); } catch (error) {
            host.log(`Phone extra ${extra.id}: mount failed (${(error as Error)?.name ?? 'Error'})`);
          }
          mounted.set(extra.id, instance);
        }
        const instance = mounted.get(extra.id);
        if (!instance) continue;
        const was = enabled.has(extra.id);
        if (on === was) continue;
        if (on) enabled.set(extra.id, instance); else enabled.delete(extra.id);
        guard(extra.id, 'setEnabled', () => instance.setEnabled(on));
      }
    },
    relabel: () => each('relabel', instance => instance.relabel?.()),
  };
}
