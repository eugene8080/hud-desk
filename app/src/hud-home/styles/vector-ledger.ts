// Vector Ledger (track 1; Eugene, 2026-12-11): the editor's designs (docs/hud-home/designs/, now v1.2) drawn by the
// editor's own renderer (hud-pure.mjs drawHud + applyGlow). The style object only adapts it to the HudStyle contract.
import type { HudDesign, HudRenderer } from '../hud-pure.mjs';
import { HUD_DESIGN, HUD_DESIGN_FILE, HUD_DESIGN_STYLE } from '../hud-design';
import type { HudStyle } from './types';

// Visible-element Settings headings for Vector Ledger (non-overlapping Upper/Middle/Lower bands).
const VECTOR_LEDGER_GROUPS: Record<string, string> = {
  modules: ':rail',
  time: 'upperLeft:clock',
  nyse: 'upperRight:readout',
  spx: 'upperLeft:dial',
  hkex: 'upperRight:dial',
  ndx: 'middleLeft:dial',
  hsi: 'middleRight:dial',
  nvda: 'middleLeft:box',
  tcnt: 'middleRight:box',
  nvdac: 'middleLeft:bar',
  tcntc: 'middleRight:bar',
  msgs: 'lowerLeft:list',
  agenda: 'lowerRight:list',
  spxarc: 'lower:arc',
};

// The bundled design, validated by the renderer itself (an invalid file fails at start, not on the glasses).
export function vectorLedger(hud: HudRenderer): HudStyle {
  const base: HudDesign = hud.validateDesign(HUD_DESIGN);
  const design: HudDesign = {
    ...base,
    slots: base.slots.map(s => (VECTOR_LEDGER_GROUPS[s.id] ? { ...s, group: VECTOR_LEDGER_GROUPS[s.id] } : s)),
  };
  return {
    id: 'vector-ledger',
    name: HUD_DESIGN_STYLE,
    track: 1,
    design,
    resetLabel: HUD_DESIGN_FILE.replace(/-[a-z]+\.json$/, ''),   // 'v1.2-investor.json' -> 'v1.2'
    draw: (ctx, frame) => frame.hud.drawHud(ctx, frame.data, frame.design),
    post: (rgba, w, h, frame) => frame.hud.applyGlow(rgba, w, h, frame.design),
  };
}
