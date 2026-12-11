// Veil Meridian's Chakra Petch SemiBold (SIL Open Font License 1.1) is the HUD's shared copy since 2026-12-11
// (app/src/hud-home/fonts/chakra.ttf, registered by hud-fonts-load.ts as HUDF-chakra). true when it loaded.
import { loadHudFonts } from '../../hud-fonts-load';

export function loadVeilMeridianFonts(): Promise<boolean> {
  return loadHudFonts().then(ids => ids.includes('chakra'));
}
