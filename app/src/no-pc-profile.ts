// "Act as if there is no PC bridge" as a profile (Eugene, 2026-12-18, beta 1.0.427: "When I press it, it should
// just default to all my no-PC providers: Chesly for Messaging and Email, Twelve Data + FMP (then FMP, then
// Twelve Data) for Markets, OpenRouter API key for AI Chat. Then when I toggle it again ... all my settings
// should be back to the previous setting").
//
// The pattern is demo-mode.ts: On saves one slot in phone storage, reads it back and compares, and only then
// changes the sources. Off writes the slot's values back, reads them back and compares, and only then clears
// the slot. The slot lives in phone storage, so an app restart while the switch is on keeps it.
//
// Decision (2026-12-18): Off restores the values from before the switch went on. A source the user changed
// while the switch was on is dropped, as Eugene asked for "back to the previous setting before the toggle".
//
// A module with no no-PC provider set up (no saved key) is left as it is; it shows its normal "needs a PC /
// set up a key" state. The keys themselves are never changed or copied into the slot: only the four
// source choices are.
//
// Storage names are repeated here as strings so this file has no imports (tests load it alone).
// tests/no-pc-profile.test.mjs checks each one against the module that owns it.

export const NO_PC_SLOT_KEY = 'no-pc-saved-sources';

export const CHAT_SOURCE_KEY = 'chat-source';      // chesly.ts CHESLY_CHAT_SOURCE_KEY
export const MAIL_SOURCE_KEY = 'mail-source';      // chesly.ts CHESLY_MAIL_SOURCE_KEY
export const MARKETS_SOURCE_KEY = 'markets-source'; // markets-desk.ts SOURCE
export const AI_ENGINE_KEY = 'ai-default-engine';  // ai-chat.ts AI_DEFAULT_ENGINE_KEY

// Keys whose presence says a no-PC provider is set up on this phone.
export const CHESLY_KEY_KEY = 'chesly-api-key';          // chesly.ts CHESLY_KEY_STORAGE
export const TWELVE_KEY_KEY = 'markets-twelve-key';      // markets-desk.ts TWELVE_KEY
export const FMP_KEY_KEY = 'markets-fmp-key';            // markets-desk.ts FMP_KEY
export const OPENROUTER_KEY_KEY = 'ai-openrouter-phone-key'; // ai-phone.ts KEY

// Provider ids.
export const MARKETS_COMBINED = 'twelve-fmp'; // markets-combined.ts COMBINED
export const MARKETS_FMP = 'fmp';             // markets-fmp.ts FMP
export const MARKETS_TWELVE = 'twelve-data';  // markets-twelve-data.ts TWELVE_DATA
export const AI_PHONE_ENGINE = 'openrouter-phone'; // ai-phone.ts PHONE_AI

export const SOURCE_KEYS = [CHAT_SOURCE_KEY, MAIL_SOURCE_KEY, MARKETS_SOURCE_KEY, AI_ENGINE_KEY] as const;
export type SourceKey = typeof SOURCE_KEYS[number];
export type SourceValues = Record<SourceKey, string>;

// The SDK's storage calls, or a test's map (the same shape as demo-mode.ts PairingStore).
export type ProfileStore = {
  get(key: string): Promise<string>;
  set(key: string, value: string): Promise<unknown>;
};

export class NoPcProfileError extends Error {}

// A missing key reads as '' from the SDK; null or undefined from a host that differs are treated alike.
const read = async (store: ProfileStore, key: string): Promise<string> => {
  const value = await store.get(key);
  return typeof value === 'string' ? value : '';
};

const hasKey = async (store: ProfileStore, key: string) => (await read(store, key)).trim() !== '';

// Version 1 slot: JSON with the four strings exactly as stored ('' for a never-set key, which restores as '').
export function encodeSlot(values: SourceValues): string {
  return JSON.stringify({ v: 1, values });
}

export function decodeSlot(text: string): SourceValues | null {
  if (!text) return null;
  try {
    const parsed = JSON.parse(text) as unknown;
    if (!parsed || typeof parsed !== 'object') return null;
    const { v, values } = parsed as { v?: unknown; values?: unknown };
    if (v !== 1 || !values || typeof values !== 'object') return null;
    const out = {} as SourceValues;
    for (const key of SOURCE_KEYS) {
      const value = (values as Record<string, unknown>)[key];
      if (typeof value !== 'string') return null;
      out[key] = value;
    }
    return out;
  } catch {
    return null;
  }
}

export async function readSlot(store: ProfileStore): Promise<SourceValues | null> {
  return decodeSlot(await read(store, NO_PC_SLOT_KEY));
}

// Markets: both keys -> Twelve Data + FMP together; else FMP alone; else Twelve Data alone; else null (leave as is).
export function marketsProviderFor(twelveKey: boolean, fmpKey: boolean): string | null {
  return twelveKey && fmpKey ? MARKETS_COMBINED : fmpKey ? MARKETS_FMP : twelveKey ? MARKETS_TWELVE : null;
}

// What the switch will set, from the keys saved on this phone. A missing entry means "leave that source".
export async function planProfile(store: ProfileStore): Promise<Partial<SourceValues>> {
  const [chesly, twelve, fmp, openrouter] = await Promise.all([
    hasKey(store, CHESLY_KEY_KEY), hasKey(store, TWELVE_KEY_KEY), hasKey(store, FMP_KEY_KEY), hasKey(store, OPENROUTER_KEY_KEY),
  ]);
  const plan: Partial<SourceValues> = {};
  if (chesly) { plan[CHAT_SOURCE_KEY] = 'chesly'; plan[MAIL_SOURCE_KEY] = 'chesly'; }
  const markets = marketsProviderFor(twelve, fmp);
  if (markets) plan[MARKETS_SOURCE_KEY] = markets;
  if (openrouter) plan[AI_ENGINE_KEY] = AI_PHONE_ENGINE;
  return plan;
}

// Write a value, read it back and compare; a failure throws so the caller can stop before it goes on.
async function writeChecked(store: ProfileStore, key: string, value: string): Promise<void> {
  await store.set(key, value);
  if (await read(store, key) !== value) throw new NoPcProfileError(`the setting ${key} could not be written`);
}

// Turn the profile on. 'already': a slot exists (an earlier On was not undone, e.g. the app was closed part
// way), so it is kept: it still holds the user's real sources, and the profile values must not replace it.
// 'entered': the slot was saved and read back, then the plan applied.
export async function enterNoPcProfile(store: ProfileStore): Promise<{ result: 'entered' | 'already'; applied: SourceKey[] }> {
  if (await readSlot(store)) return { result: 'already', applied: await applyPlan(store) };
  const before = {} as SourceValues;
  for (const key of SOURCE_KEYS) before[key] = await read(store, key);
  const slot = encodeSlot(before);
  await store.set(NO_PC_SLOT_KEY, slot);
  // The sources change only once their copy is known to be stored.
  if (await read(store, NO_PC_SLOT_KEY) !== slot) throw new NoPcProfileError('the current sources could not be saved');
  return { result: 'entered', applied: await applyPlan(store) };
}

async function applyPlan(store: ProfileStore): Promise<SourceKey[]> {
  const plan = await planProfile(store);
  const applied: SourceKey[] = [];
  for (const key of SOURCE_KEYS) {
    const value = plan[key];
    if (value === undefined) continue;
    await writeChecked(store, key, value);
    applied.push(key);
  }
  return applied;
}

// Turn the profile off: the slot's values are written back and compared; only then is the slot cleared.
// 'restored': done. 'no-slot': nothing was saved (the switch was on from an older version, or already off):
// the sources stay as they are.
export async function leaveNoPcProfile(store: ProfileStore): Promise<'restored' | 'no-slot'> {
  const slot = await readSlot(store);
  if (!slot) return 'no-slot';
  for (const key of SOURCE_KEYS) await store.set(key, slot[key]);
  for (const key of SOURCE_KEYS) {
    if (await read(store, key) !== slot[key]) throw new NoPcProfileError('the previous sources could not be restored');
  }
  // Cleared last: until now a failure leaves the slot in place and Off can be tried again.
  await store.set(NO_PC_SLOT_KEY, '');
  return 'restored';
}
