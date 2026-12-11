// Registers Smoked Optics's display outline font (Chakra Petch SemiBold subset, SIL OFL 1.1 in ./chakra-OFL.txt)
// with the WebView, inlined by Vite as a data URL so the glasses build makes no network font request.
import chakraUrl from './chakra.ttf?inline';

export const CHAKRA_FAMILY = 'HUDF-chakra';

let loading: Promise<boolean> | undefined;

export function loadSmokedOpticsFont(): Promise<boolean> {
  if (loading) return loading;
  const fonts = typeof document !== 'undefined'
    ? (document as unknown as { fonts?: { add(face: FontFace): void } }).fonts
    : undefined;
  if (typeof FontFace === 'undefined' || !fonts || !chakraUrl) return (loading = Promise.resolve(false));
  loading = (async () => {
    try {
      const face = new FontFace(CHAKRA_FAMILY, `url(${chakraUrl})`, { weight: '600' });
      await face.load();
      fonts.add(face);
      return true;
    } catch {
      return false;
    }
  })();
  return loading;
}
