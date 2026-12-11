// HUD home style registry (2026-12-11): switches between Track 1 (Investor v1.2) and Track 2 styles
// (Rain Archive compact + large for live G2 readability comparison; Veil Meridian queues next in this
// same table). Every style shares one HudData snapshot, one standard complication catalogue, and
// per-family phone overrides so swapping styles never loses the user's edits on another style.
import type { HudContext, HudData, HudDesign, HudRenderer, HudReport } from './hud-pure.mjs';
import { HUD_DESIGN } from './hud-design';
import { HUD_OVERRIDES_KEY } from './hud-catalog';
import { drawRainArchiveCompact, drawRainArchiveLarge, RAIN_ARCHIVE_DESIGN, RAIN_ARCHIVE_LARGE_DESIGN } from './hud-rain-archive';

export const HUD_STYLE_KEY = 'hud-style';

export type HudStyleId = 'investor' | 'rain-archive' | 'rain-archive-large';
export const HUD_STYLE_IDS: readonly HudStyleId[] = ['investor', 'rain-archive', 'rain-archive-large'] as const;

export type HudDrawFn = (ctx: HudContext, data: HudData, design: HudDesign, hud: HudRenderer) => HudReport;

export type HudStyleDef = {
  id: HudStyleId;
  labelKey: 'hudStyleInvestor' | 'hudStyleRainArchive' | 'hudStyleRainArchiveLarge';
  resetKey: 'hudReset' | 'hudResetStyle';
  design: HudDesign;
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
    draw: drawRainArchiveCompact,
  },
  'rain-archive-large': {
    id: 'rain-archive-large',
    labelKey: 'hudStyleRainArchiveLarge',
    resetKey: 'hudResetStyle',
    design: RAIN_ARCHIVE_LARGE_DESIGN,
    draw: drawRainArchiveLarge,
  },
};

export function parseHudStyle(raw: string | null | undefined): HudStyleId {
  if (raw === 'rain-archive' || raw === 'rain-archive-large') return raw;
  return 'investor';
}

export function nextHudStyle(current: HudStyleId): HudStyleId {
  const i = HUD_STYLE_IDS.indexOf(current);
  return HUD_STYLE_IDS[(i + 1) % HUD_STYLE_IDS.length];
}

// Per-family override storage key: Investor keeps 'hud-overrides'; Rain Archive compact and large share
// one override store so switching sizes keeps the user's chosen complications identical for A/B testing.
export function hudOverridesKey(style: HudStyleId): string {
  if (style === 'investor') return HUD_OVERRIDES_KEY;
  if (style === 'rain-archive' || style === 'rain-archive-large') return `${HUD_OVERRIDES_KEY}-rain-archive`;
  return `${HUD_OVERRIDES_KEY}-${style}`;
}

export const hudStyleDef = (style: HudStyleId): HudStyleDef => HUD_STYLES[style] ?? HUD_STYLES.investor;
