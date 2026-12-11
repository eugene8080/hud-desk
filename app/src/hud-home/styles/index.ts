// The HUD style registry (2026-12-11). One entry per style, in the order the phone lists them. A style module exports a
// factory (renderer) => HudStyle (styles/types.ts); register it here and nowhere else: Settings > HUD home's picker,
// the per-style overrides and 'Reset to ...' all read this list.
import type { HudRenderer } from '../hud-pure.mjs';
import type { HudStyle, HudStyleId } from './types';
import { vectorLedger } from './vector-ledger';
import { rainArchive } from './rain-archive';

export type HudStyleFactory = (hud: HudRenderer) => HudStyle;

export const HUD_STYLE_FACTORIES: { id: HudStyleId; factory: HudStyleFactory }[] = [
  { id: 'vector-ledger', factory: vectorLedger },
  { id: 'rain-archive', factory: rainArchive },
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
export type { HudStyle, HudStyleId, HudStyleFrame, ResolvedSlot, HudRail, HudFontSpec } from './types';
