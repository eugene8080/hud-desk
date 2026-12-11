// Smoked Optics's display outline font (Chakra Petch SemiBold, SIL OFL 1.1) is the HUD's shared copy since 2026-12-11
// (app/src/hud-home/fonts/chakra.ttf, registered by hud-fonts-load.ts as HUDF-chakra), not a copy of its own.
import { loadHudFonts } from '../../hud-fonts-load';

export const CHAKRA_FAMILY = 'HUDF-chakra';

export function loadSmokedOpticsFont(): Promise<boolean> {
  return loadHudFonts().then(ids => ids.includes('chakra'));
}
