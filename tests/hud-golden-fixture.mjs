// These style goldens show the shipped resting caption on the Demo HUD.
const showJarvis = new Set(['capital-maven', 'rain-archive', 'phosphor-strata', 'veil-meridian', 'smoked-optics', 'prism-chassis', 'sodium-haze']);

export function goldenHudTiles(home, base) {
  return showJarvis.has(home.style().id)
    ? home.paintJarvis(base, { mode: 'listening' }, 0, undefined, false, 0, false)
    : base;
}
