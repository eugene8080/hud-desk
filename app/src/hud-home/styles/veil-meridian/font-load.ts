// Registers Veil Meridian's Chakra Petch SemiBold subset with the WebView (SIL Open Font License 1.1:
// ./chakra-OFL.txt). Inlined by Vite's '?inline' so no network request is needed at run time.
import chakra from './chakra.ttf?inline';
import { CHAKRA_FAMILY } from './font';

let loading: Promise<boolean> | undefined;

export function loadVeilMeridianFonts(): Promise<boolean> {
  if (loading) return loading;
  const fonts = typeof document !== 'undefined' ? (document as unknown as { fonts?: { add(face: FontFace): void } }).fonts : undefined;
  if (typeof FontFace === 'undefined' || !fonts) return (loading = Promise.resolve(false));
  loading = (async () => {
    try {
      const face = new FontFace(CHAKRA_FAMILY, `url(${chakra})`, { weight: '600' });
      await face.load();
      fonts.add(face);
      return true;
    } catch {
      return false;
    }
  })();
  return loading;
}
