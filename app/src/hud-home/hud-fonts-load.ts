// Registers the HUD home's outline fonts with the WebView (2026-12-11), as the editor does: the subset TrueType files
// under app/src/hud-home/fonts/ (SIL Open Font License 1.1, texts beside them), inlined into the build by Vite's
// '?inline' (a data URL), so the glasses build needs no font request at run time. A variable font is registered with
// its weight range, so the canvas draws the design's weight. Resolves to the ids that loaded; a font that fails is
// left out (the canvas then draws that text in its fallback font; the layout is unchanged because widths come from
// the metrics tables).
import robotomono from './fonts/robotomono.ttf?inline';
import blexmono from './fonts/blexmono.ttf?inline';
import chakra from './fonts/chakra.ttf?inline';
import chivo from './fonts/chivo.ttf?inline';
import { HUD_VECTOR_METRICS } from './vector-metrics';

// One copy each, shared by every HUD style (the track-2 styles' Chakra Petch and Chivo Mono included).
const FILES: Record<string, string> = { robotomono, blexmono, chakra, chivo };
let loading: Promise<string[]> | undefined;

export function loadHudFonts(): Promise<string[]> {
  if (loading) return loading;
  // The DOM typings of this TypeScript version omit FontFaceSet#add; the WebView has it.
  const fonts = typeof document !== 'undefined' ? (document as unknown as { fonts?: { add(face: FontFace): void } }).fonts : undefined;
  if (typeof FontFace === 'undefined' || !fonts) return (loading = Promise.resolve([]));
  loading = Promise.all(HUD_VECTOR_METRICS.map(async m => {
    const url = FILES[m.id];
    if (!url) return null;
    try {
      const wght = m.axes?.wght;
      // A variable font with its weight range; a static SemiBold (Chakra Petch) as weight 600, so a 600 request draws it
      // without synthetic bolding.
      const face = new FontFace(m.family, `url(${url})`, wght ? { weight: `${wght[0]} ${wght[2]}` } : /SemiBold/.test(m.name) ? { weight: '600' } : {});
      await face.load();
      fonts.add(face);
      return m.id;
    } catch { return null; }
  })).then(ids => ids.filter((id): id is string => !!id));
  return loading;
}
