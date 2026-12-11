// Prism Chassis's outline fonts (Chakra Petch SemiBold and Chivo Mono, SIL Open Font License 1.1) are the HUD's shared
// bundle since 2026-12-11 (app/src/hud-home/fonts/, registered by hud-fonts-load.ts): one copy for every style. This
// keeps the style's own entry point. Resolves to the ids that loaded.
import { loadHudFonts } from '../../hud-fonts-load';

export function loadPrismChassisFonts(): Promise<string[]> {
  return loadHudFonts().then(ids => ids.filter(id => id === 'chakra' || id === 'chivo'));
}
