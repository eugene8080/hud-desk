// The registry retains every style's renderer. The offered IDs govern the styles available in the app.
import type { HudRenderer } from '../hud-pure.mjs';
import type { HudStyle, HudStyleId } from './types';
import { vectorLedger } from './vector-ledger';
import { capitalMaven } from './capital-maven';
import { rainArchive } from './rain-archive';
import { smokedOptics } from './smoked-optics';
import { phosphorStrata } from './phosphor-strata';
import { veilMeridian } from './veil-meridian';
import { prismChassis } from './prism-chassis';
import { smokedTwin } from './smoked-twin';
import { sodiumHaze } from './sodium-haze';

export type HudStyleFactory = (hud: HudRenderer) => HudStyle;

export const HUD_STYLE_FACTORIES: { id: HudStyleId; factory: HudStyleFactory }[] = [
  { id: 'vector-ledger', factory: vectorLedger },
  { id: 'capital-maven', factory: capitalMaven },
  { id: 'rain-archive', factory: rainArchive },
  // Track 2, built in parallel by the style workers (2026-12-11; docs/hud-home/track-2.md concepts 01-04).
  // Their outline fonts (Chakra Petch, Chivo Mono) are the shared bundle of hud-fonts-load.ts.
  { id: 'smoked-optics', factory: hud => smokedOptics(hud) },
  { id: 'phosphor-strata', factory: () => phosphorStrata },
  { id: 'veil-meridian', factory: hud => veilMeridian(hud) },
  { id: 'prism-chassis', factory: hud => prismChassis(hud) },
  { id: 'smoked-twin', factory: hud => smokedTwin(hud) },
  { id: 'sodium-haze', factory: hud => sodiumHaze(hud) },
];
export const OFFERED_HUD_STYLES: readonly [HudStyleId, ...HudStyleId[]] = [
  'vector-ledger', 'capital-maven', 'rain-archive', 'smoked-optics',
  'phosphor-strata', 'veil-meridian', 'prism-chassis',
];
export const UNRELEASED_HUD_STYLES: readonly HudStyleId[] = ['smoked-twin', 'sodium-haze'];
export function hudStylePickerName(style: { id: string; name: string }, unreleasedLabel: string) {
  const unreleased = UNRELEASED_HUD_STYLES.some(id => id === style.id);
  return unreleased ? `${style.name} (${unreleasedLabel})` : style.name;
}
export const DEFAULT_HUD_STYLE = OFFERED_HUD_STYLES[0];
export const HUD_STYLE_KEY = 'hud-style';

// Every registered style, built once with the app's renderer (its fonts and field catalogue).
export function hudStyles(
  hud: HudRenderer,
  ids: readonly HudStyleId[] = HUD_STYLE_FACTORIES.map(({ id }) => id),
): HudStyle[] {
  return ids.map(id => {
    const entry = HUD_STYLE_FACTORIES.find(style => style.id === id);
    if (!entry) throw new Error(`Unregistered HUD style ${id}`);
    const { factory } = entry;
    const style = factory(hud);
    if (style.id !== id) throw new Error(`HUD style ${id} reports id ${style.id}`);
    return style;
  });
}
// A saved choice that is unavailable in this build falls back to the default.
export const parseHudStyle = (saved: string | null | undefined, styles: readonly { id: string }[]): HudStyleId =>
  (saved && styles.some(s => s.id === saved) ? saved : DEFAULT_HUD_STYLE);
// Each style keeps its own phone overrides: Vector Ledger under the original key, the others under their id.
export const overridesKey = (id: HudStyleId) => (id === 'vector-ledger' ? 'hud-overrides' : `hud-overrides-${id}`);
// Load overrides for every installed style so switching availability does not lose layout changes.
export async function restoreHudStylePrefs(
  prefs: { get: (key: string) => Promise<string | null | undefined>; set: (key: string, value: string) => Promise<unknown> },
  styles: HudStyle[],
  apply: {
    setOverridesFor: (id: HudStyleId, raw: string | null | undefined, style: HudStyle) => void;
    setStyle: (id: HudStyleId) => void;
  },
  onError?: (err: unknown) => void,
  availableStyles: readonly HudStyle[] = styles,
): Promise<HudStyleId> {
  for (const style of styles) apply.setOverridesFor(style.id, await prefs.get(overridesKey(style.id)), style);
  const saved = await prefs.get(HUD_STYLE_KEY);
  const chosen = parseHudStyle(saved, availableStyles);
  apply.setStyle(chosen);
  if (saved && saved !== chosen) {
    await prefs.set(HUD_STYLE_KEY, chosen).catch(e => onError?.(e));
    if (!HUD_STYLE_FACTORIES.some(({ id }) => id === saved)) {
      await prefs.set(overridesKey(saved), '').catch(e => onError?.(e));
    }
  }
  return chosen;
}
export type { HudStyle, HudStyleId, HudStyleFrame, ResolvedSlot, HudRail, HudFontSpec, HudNightMode, HudTextSize } from './types';
