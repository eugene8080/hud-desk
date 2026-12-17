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
//   - power*(): the power level easter egg (wake-word.ts power level, docs/power-explosion.md) as it runs on the
//     glasses; forwarded only to enabled extras.
// A failing extra never stops the app: each call is guarded and logged once per failure.
import type { PowerLevelFrame } from './wake-word';

export type PowerPhase = 'buildup' | 'explosion' | 'end';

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
  // The power level sound (power-level-sound.ts): a one-off run for a reading and frame pace, and stop.
  sound?: { play(value: number, frameMs: number): void; stop(): void };
};

export type PhoneExtraInstance = {
  setEnabled(on: boolean): void;
  relabel?(): void;
  powerStart?(value: number): unknown;
  powerPhase?(phase: PowerPhase, reading?: number): void;
  powerFrame?(value: number, explodes: boolean, frame?: PowerLevelFrame): void;
  powerEnd?(): void;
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
      // A promise that rejects (powerStart is async in some extras) is caught too.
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
    powerStart: (value: number) => each('powerStart', instance => instance.powerStart?.(value)),
    powerPhase: (phase: PowerPhase, reading?: number) => each('powerPhase', instance => instance.powerPhase?.(phase, reading)),
    powerFrame: (value: number, explodes: boolean, frame?: PowerLevelFrame) =>
      each('powerFrame', instance => instance.powerFrame?.(value, explodes, frame)),
    powerEnd: () => each('powerEnd', instance => instance.powerEnd?.()),
  };
}
