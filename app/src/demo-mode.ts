// Demo mode as a switch that keeps the user's pairing (Eugene, 2026-12-01, beta 1.0.146: "i clicked the
// 'try the demo (no PC needed)' button and it cleared my pairing code and bridge. That button should be
// a toggle and when i toggle it back off, it should restore my previous pairing code/bridge address so
// it's not lost").
//
// The pairing is two phone-storage values: 'code' (eho1/eho2/eho3; the topic, token, relay route and
// key, and any address are all inside it, see pairing.ts) and 'bridge-origin' (the typed address
// override). Demo mode is 'code' === 'demo', as before, so an install already in demo from an older
// version, and the previews' ?code=demo, read as demo mode.
//
// On: both values are copied as they are into one saved slot, the slot is read back and compared, and
// only then is 'code' set to 'demo'. 'bridge-origin' is not touched.
// Off: the slot's two values are written back, read back and compared; only after that is the slot
// cleared. With no slot (demo entered with an older version, which overwrote the code), 'code' is
// cleared and 'bridge-origin' kept as it is: the app shows the pairing form.
// Save and reconnect while demo is on: leaves demo with the values in the form (the slot's, unless the
// user typed new ones); the old pairing is replaced only by that press.

export const DEMO_CODE = 'demo';
export const CODE_KEY = 'code';
export const ORIGIN_KEY = 'bridge-origin';
export const DEMO_SLOT_KEY = 'demo-saved-pairing';

// The Even SDK's storage calls (bridge.getLocalStorage / setLocalStorage), or a test's map.
export type PairingStore = {
  get(key: string): Promise<string>;
  set(key: string, value: string): Promise<unknown>;
};

// Phone choices about the phone itself, the same in the real and the demo namespace: Appearance
// (theme.ts THEME_KEY), keeping the screen on for the Bluetooth keyboard (key-awake.ts KEY_AWAKE_KEY,
// 2026-12-02), and the keyboard-button warning (phone-header.ts KEY_WARN_KEY, 2026-12-07:
// a demo switch must not turn the warning back on). tests/key-awake.test.mjs checks the
// names against those modules.
// reader-tab: the Reader list's Saved/News/PC selection (2026-12-07); shared so a demo switch keeps it.
// phone-colour-theme: the colour theme (colour-theme.ts COLOUR_THEME_KEY, 2026-12-18), like Appearance.
export const HUD_LICENCE_KEY = 'hud-licence';
export const HUD_LICENCE_PICKS_KEY = 'hud-licence-picks';
export const SHARED_PREF_KEYS: readonly string[] = [
  'phone-theme', 'phone-colour-theme', 'phone-key-awake', 'phone-key-warn', 'reader-tab', HUD_LICENCE_KEY, HUD_LICENCE_PICKS_KEY,
];

// Bind a store to one mode so delayed writes still land in the namespace that started them.
// Pairing is managed separately above this store, and the SHARED_PREF_KEYS are deliberately shared.
export function preferenceStore(store: PairingStore, demo: boolean): PairingStore {
  const keyFor = (key: string) => demo && !SHARED_PREF_KEYS.includes(key) ? `demo:${key}` : key;
  return {
    get: key => store.get(keyFor(key)),
    set: (key, value) => store.set(keyFor(key), value),
  };
}

export type SavedPairing = { code: string; origin: string };

export class DemoModeError extends Error {}

export const isDemoCode = (code: string | null | undefined) => code === DEMO_CODE;

// A missing key reads as '' from the SDK; null or undefined from a host that differs are treated alike.
const read = async (store: PairingStore, key: string) => {
  const value = await store.get(key);
  return typeof value === 'string' ? value : '';
};

// Version 1 slot: JSON with both strings exactly as they were stored (JSON escapes keep every
// character, so the round trip is exact).
export function encodeSlot(saved: SavedPairing): string {
  return JSON.stringify({ v: 1, code: saved.code, origin: saved.origin });
}

export function decodeSlot(text: string): SavedPairing | null {
  if (!text) return null;
  try {
    const value = JSON.parse(text) as unknown;
    if (!value || typeof value !== 'object') return null;
    const { v, code, origin } = value as Record<string, unknown>;
    if (v !== 1 || typeof code !== 'string' || typeof origin !== 'string') return null;
    // A slot never holds the demo code itself: that would restore demo mode.
    return isDemoCode(code) ? null : { code, origin };
  } catch {
    return null;
  }
}

export async function readSlot(store: PairingStore): Promise<SavedPairing | null> {
  return decodeSlot(await read(store, DEMO_SLOT_KEY));
}

export async function inDemo(store: PairingStore): Promise<boolean> {
  return isDemoCode(await read(store, CODE_KEY));
}

// Turn demo mode on. 'already': it was on (an existing slot is left as it is).
export async function enterDemo(store: PairingStore): Promise<'entered' | 'already'> {
  const code = await read(store, CODE_KEY);
  if (isDemoCode(code)) return 'already';
  const origin = await read(store, ORIGIN_KEY);
  const slot = encodeSlot({ code, origin });
  await store.set(DEMO_SLOT_KEY, slot);
  // The pairing is replaced by 'demo' only once its copy is known to be stored.
  if (await read(store, DEMO_SLOT_KEY) !== slot) throw new DemoModeError('the pairing could not be saved');
  await store.set(CODE_KEY, DEMO_CODE);
  return 'entered';
}

// Turn demo mode off. `typed`: Save and reconnect pressed while demo is on (the form's code and
// address); otherwise the saved slot comes back.
// 'restored': the slot came back. 'replaced': the typed pairing was saved instead. 'no-slot': nothing to
// restore (an older version's demo), the pairing form shows. 'not-demo': demo was not on, nothing done.
export async function leaveDemo(store: PairingStore, typed?: SavedPairing): Promise<'restored' | 'replaced' | 'no-slot' | 'not-demo'> {
  if (!await inDemo(store)) return 'not-demo';
  const slot = await readSlot(store);
  const target = typed ?? slot ?? { code: '', origin: await read(store, ORIGIN_KEY) };
  if (isDemoCode(target.code)) throw new DemoModeError('the demo code is not a pairing');
  // The address first and the code last: until the code changes the app is still in demo mode, so a
  // failure part way leaves the slot in place and Off can be tried again.
  await store.set(ORIGIN_KEY, target.origin);
  await store.set(CODE_KEY, target.code);
  if (await read(store, ORIGIN_KEY) !== target.origin || await read(store, CODE_KEY) !== target.code) {
    throw new DemoModeError('the pairing could not be restored');
  }
  // Cleared only after the restore is confirmed.
  if (slot) await store.set(DEMO_SLOT_KEY, '');
  return typed ? 'replaced' : slot ? 'restored' : 'no-slot';
}
