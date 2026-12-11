// Registers the Prism Chassis outline fonts (Chakra Petch SemiBold and Chivo Mono, SIL Open Font License 1.1; texts
// beside the .ttf subsets) with the WebView. Inlined by Vite '?inline' so the glasses build makes no network requests.
// Falls back cleanly to HUD Desk's bundled Roboto Mono / Blex Mono if not loaded or unavailable.
import chakra from './chakra.ttf?inline';
import chivo from './chivo.ttf?inline';

type FontEntry = { id: string; family: string; url: string; weight?: string };
const ENTRIES: FontEntry[] = [
  { id: 'chakra', family: 'HUDF-chakra', url: chakra },
  { id: 'chivo', family: 'HUDF-chivo', url: chivo, weight: '100 900' },
];

let loading: Promise<string[]> | undefined;

export function loadPrismChassisFonts(): Promise<string[]> {
  if (loading) return loading;
  const fonts = typeof document !== 'undefined' ? (document as unknown as { fonts?: { add(face: FontFace): void } }).fonts : undefined;
  if (typeof FontFace === 'undefined' || !fonts) return (loading = Promise.resolve([]));
  loading = Promise.all(ENTRIES.map(async e => {
    try {
      const face = new FontFace(e.family, `url(${e.url})`, e.weight ? { weight: e.weight } : {});
      await face.load();
      fonts.add(face);
      return e.id;
    } catch { return null; }
  })).then(ids => ids.filter((id): id is string => !!id));
  return loading;
}
