// HUD Desk Personal (2026-12-04; docs/personal-build.md, bridge/widget.mjs): the Dashboard Widget's key.
//
// The Even app fetches the Widget's data natively, without the pairing token: widget/manifest.json binds the
// SDK storage value WIDGET_STORAGE_KEY into the data request's query (config.key, source.localStorage). This
// page fills that value with the bridge's read-only widget key, and WIDGET_ZONE_KEY with the phone's time zone
// (config.tz: the Widget's clock and event times).
//
// Only when the bridge reports the feature on (capabilities.widget, off by default): a store user's bridge
// never does, so the store app makes no widget call at all. The values go to the SDK storage directly, not
// through the Demo mode namespace (app/src/demo-mode.ts), because the manifest binds the exact key name.
// bridge/widget.mjs and personal/widget/manifest.json carry the same two names (tests/widget.test.mjs).

export const WIDGET_STORAGE_KEY = 'hudWidgetKey';
export const WIDGET_ZONE_KEY = 'hudWidgetZone';

// The Even SDK's storage calls (bridge.getLocalStorage / setLocalStorage), or a test's map.
export type WidgetKeyStore = {
  get(key: string): Promise<string>;
  set(key: string, value: string): Promise<unknown>;
};
// GET /api/widget/key: the key, and the storage names the bridge expects (a check that both sides agree).
export type WidgetKeyAnswer = { key: string; storageKey: string; zoneKey: string };
export type WidgetKeySync = { result: 'off' | 'stored' | 'unchanged' | 'failed'; reason?: string };

const KEY = /^[A-Za-z0-9_-]{32}$/;
// An IANA zone name as the bridge accepts it (bridge/calendar.mjs validZone).
const ZONE = /^[A-Za-z0-9_+\-/]{1,64}$/;

// Fetch the key and store it (and the zone) when they differ from what the phone has. setLocalStorage's boolean
// result is checked, then the value is read back: Even's docs say a missing required setting stops the Widget's
// requests, so a silent failure here would leave the Dashboard card on '-' with no hint why.
export async function syncWidgetKey(offered: boolean, fetchKey: () => Promise<WidgetKeyAnswer>, store: WidgetKeyStore,
  zone?: string): Promise<WidgetKeySync> {
  if (!offered) return { result: 'off' };
  let answer: WidgetKeyAnswer;
  try {
    answer = await fetchKey();
  } catch (error) {
    return { result: 'failed', reason: `key request: ${(error as Error)?.message ?? 'failed'}` };
  }
  if (!answer || typeof answer.key !== 'string' || !KEY.test(answer.key)) return { result: 'failed', reason: 'the bridge sent no valid key' };
  if (answer.storageKey !== WIDGET_STORAGE_KEY || answer.zoneKey !== WIDGET_ZONE_KEY) {
    return { result: 'failed', reason: 'the bridge and the app name the storage keys differently' };
  }
  const writes: [string, string][] = [[WIDGET_STORAGE_KEY, answer.key]];
  if (typeof zone === 'string' && ZONE.test(zone)) writes.push([WIDGET_ZONE_KEY, zone]);
  const read = async (name: string) => {
    try {
      const value = await store.get(name);
      return typeof value === 'string' ? value : '';
    } catch {
      return '';
    }
  };
  let changed = false;
  for (const [name, value] of writes) {
    if (await read(name) === value) continue;
    let saved: unknown;
    try {
      saved = await store.set(name, value);
    } catch (error) {
      return { result: 'failed', reason: `setLocalStorage(${name}): ${(error as Error)?.message ?? 'threw'}` };
    }
    if (saved !== true) return { result: 'failed', reason: `setLocalStorage(${name}) returned ${String(saved)}` };
    if (await read(name) !== value) return { result: 'failed', reason: `${name} did not read back as written` };
    changed = true;
  }
  return { result: changed ? 'stored' : 'unchanged' };
}
