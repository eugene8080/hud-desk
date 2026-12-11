// HUD home style registry (2026-12-11): switches between Track 1 (Investor v1.2) and Track 2 styles
// (starting with Rain Archive; Veil Meridian queues next in this same table). Every style shares one
// HudData snapshot, one standard complication catalogue, and per-style phone overrides so switching
// styles never loses the user's edits on another style.
import type { HudContext, HudData, HudDesign, HudRenderer, HudReport } from './hud-pure.mjs';
import { HUD_DESIGN } from './hud-design';
import { HUD_OVERRIDES_KEY } from './hud-catalog';
import { drawRainArchive, RAIN_ARCHIVE_DESIGN } from './hud-rain-archive';

export const HUD_STYLE_KEY = 'hud-style';

export type HudStyleId = 'investor' | 'rain-archive';
export const HUD_STYLE_IDS: readonly HudStyleId[] = ['investor', 'rain-archive'] as const;

export type HudDrawFn = (ctx: HudContext, data: HudData, design: HudDesign, hud: HudRenderer) => HudReport;

export type HudStyleDef = {
  id: HudStyleId;
  // i18n key for the style's display name (phone picker + glasses hold menu).
  labelKey: 'hudStyleInvestor' | 'hudStyleRainArchive';
  // i18n key for the phone's Reset button when this style is active.
  resetKey: 'hudReset' | 'hudResetStyle';
  design: HudDesign;
  // Undefined = Track 1 standard hud-pure.mjs drawHud(); defined = custom Track 2 renderer.
  draw?: HudDrawFn;
};

export const HUD_STYLES: Record<HudStyleId, HudStyleDef> = {
  investor: {
    id: 'investor',
    labelKey: 'hudStyleInvestor',
    resetKey: 'hudReset',
    design: HUD_DESIGN as HudDesign,
  },
  'rain-archive': {
    id: 'rain-archive',
    labelKey: 'hudStyleRainArchive',
    resetKey: 'hudResetStyle',
    design: RAIN_ARCHIVE_DESIGN,
    draw: drawRainArchive,
  },
};

export function parseHudStyle(raw: string | null | undefined): HudStyleId {
  return raw === 'rain-archive' ? 'rain-archive' : 'investor';
}

export function nextHudStyle(current: HudStyleId): HudStyleId {
  const i = HUD_STYLE_IDS.indexOf(current);
  return HUD_STYLE_IDS[(i + 1) % HUD_STYLE_IDS.length];
}

// Per-style override storage key: Investor keeps 'hud-overrides' for backwards compatibility.
export function hudOverridesKey(style: HudStyleId): string {
  return style === 'investor' ? HUD_OVERRIDES_KEY : `${HUD_OVERRIDES_KEY}-${style}`;
}

export const hudStyleDef = (style: HudStyleId): HudStyleDef => HUD_STYLES[style] ?? HUD_STYLES.investor;
