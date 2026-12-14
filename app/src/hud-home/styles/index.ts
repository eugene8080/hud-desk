// The HUD style registry (2026-12-11). One entry per style, in the order the phone lists them. A style module exports a
// factory (renderer) => HudStyle (styles/types.ts); register it here and nowhere else: Settings > HUD home's picker,
// the per-style overrides and 'Reset to ...' all read this list.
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
export const DEFAULT_HUD_STYLE: HudStyleId = 'vector-ledger';
export const HUD_STYLE_KEY = 'hud-style';

// Every registered style, built once with the app's renderer (its fonts and field catalogue).
export function hudStyles(hud: HudRenderer): HudStyle[] {
  return HUD_STYLE_FACTORIES.map(({ id, factory }) => {
    const style = factory(hud);
    if (style.id !== id) throw new Error(`HUD style ${id} reports id ${style.id}`);
    return style;
  });
}
// A saved choice that is no longer registered falls back to the default.
export const parseHudStyle = (saved: string | null | undefined, styles: { id: string }[]): HudStyleId =>
  (saved && styles.some(s => s.id === saved) ? saved : DEFAULT_HUD_STYLE);
// Each style keeps its own phone overrides: Vector Ledger under the original key, the others under their id.
export const overridesKey = (id: HudStyleId) => (id === 'vector-ledger' ? 'hud-overrides' : `hud-overrides-${id}`);
// Restore every registered style's overrides and the saved style choice. If the saved style was retired
// (e.g. Smoked Strata), fall back to Vector Ledger without error and drop the retired style's saved choice and overrides.
export async function restoreHudStylePrefs(
  prefs: { get: (key: string) => Promise<string | null | undefined>; set: (key: string, value: string) => Promise<unknown> },
  styles: HudStyle[],
  apply: {
    setOverridesFor: (id: HudStyleId, raw: string | null | undefined, style: HudStyle) => void;
    setStyle: (id: HudStyleId) => void;
  },
  onError?: (err: unknown) => void,
): Promise<HudStyleId> {
  for (const style of styles) apply.setOverridesFor(style.id, await prefs.get(overridesKey(style.id)), style);
  const saved = await prefs.get(HUD_STYLE_KEY);
  const chosen = parseHudStyle(saved, styles);
  apply.setStyle(chosen);
  if (saved && saved !== chosen) {
    await prefs.set(HUD_STYLE_KEY, chosen).catch(e => onError?.(e));
    await prefs.set(overridesKey(saved), '').catch(e => onError?.(e));
  }
  return chosen;
}
export type { HudStyle, HudStyleId, HudStyleFrame, ResolvedSlot, HudRail, HudFontSpec, HudNightMode, HudTextSize } from './types';
