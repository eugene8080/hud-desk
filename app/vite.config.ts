import { defineConfig } from 'vite';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { assertPlusLibrary, PLUS_NAME } from '../scripts/plus-release.mjs';
const manifest = JSON.parse(readFileSync(new URL('./app.json', import.meta.url), 'utf8'));
const relayOrigin = process.env.ORCA_GLASS_RELAY_ORIGIN || '';
if (relayOrigin) {
  const url = new URL(relayOrigin);
  if (url.origin !== relayOrigin || (url.protocol !== 'https:' &&
      !(url.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)))) {
    throw new Error('ORCA_GLASS_RELAY_ORIGIN must be an HTTPS origin (HTTP is reserved for localhost testing)');
  }
}

// .ehpk として Even App 内から開かれる時もファイルを辿れるよう相対パスで出力する
export default defineConfig(({ mode }) => ({
  base: './',
  resolve: { preserveSymlinks: true },
  plugins: [{
    name: 'public-hud-build',
    enforce: 'pre',
    transform(code, id) {
      if (process.env.HUD_PRIVATE_STYLES !== '0') return;
      // Remove the glob before Vite expands its eager imports so the private files are never loaded.
      if (id.endsWith('/hud-home/styles/private-registry.ts')) {
        // Every private glob (styles *.style.ts, phone extras *.extra.ts) becomes an empty record of its own type.
        return code.replace(/import\.meta\.glob<(\w+)>\([^\n]+\)/g, (_, type: string) => `{} as Record<string, ${type}>`);
      }
      // Strip premium licence verifier, public keys and pricing config from public-only builds.
      if (id.endsWith('/src/licence.ts')) {
        return [
          'export const LICENCE_PREFIX = "";',
          'export const LICENCE_VERSION = 1;',
          'export const LICENCE_PRODUCT = "";',
          'export const HUD_LICENCE_KEY = "hud-licence";',
          'export const HUD_LICENCE_PICKS_KEY = "hud-licence-picks";',
          'export const PREMIUM_BUY_URL = "";',
          'export const PREMIUM_DEFAULT_PRICE = "";',
          'export const PREMIUM_PACK_PRICES = {};',
          'export const PREMIUM_STYLE_PRICES = {};',
          'export const LICENCE_PUBLIC_KEYS = [];',
          'export const premiumStylePrice = () => "";',
          'export const parseLicencePicks = () => [];',
          'export const serializeLicencePicks = () => "";',
          'export const togglePackPick = () => ({ ok: false, picks: [] });',
          'export const verifyLicence = async () => ({ ok: false, error: "unavailable" });',
        ].join('\n');
      }
    },
  }, {
    name: 'plus-app-name',
    apply: (_config, { mode }) => mode === 'plus',
    configResolved() {
      assertPlusLibrary(fileURLToPath(new URL('./', import.meta.url)));
    },
    transformIndexHtml: html => html.replace('<title>HUD Desk</title>', `<title>${PLUS_NAME}</title>`)
      .replace('id="app-heading">HUD Desk</h3>', `id="app-heading">${PLUS_NAME}</h3>`),
  }, {
    name: 'include-upstream-license',
    // The distributable must retain the upstream copyright and MIT terms, not
    // only link back to a repository that might later move or disappear.
    generateBundle() {
      this.emitFile({
        type: 'asset', fileName: 'LICENSE.txt',
        source: readFileSync(new URL('../LICENSE', import.meta.url), 'utf8'),
      });
      this.emitFile({
        type: 'asset', fileName: 'ATTRIBUTION.txt',
        source: 'Independent Windows/Android fork of Orca Glass by 2ero20ne.\n'
          + 'Original project: https://github.com/2ero20ne/orca-glass\n'
          + 'Fork: https://github.com/eugene8080/hud-desk\n'
          + 'Copyright (c) 2026 2ero20ne\n'
          + 'Used under the MIT License; see LICENSE.txt.\n'
          + 'Shared CJK glyphs: Fusion Pixel Font by TakWolf, with Shinonome fallbacks.\n'
          + 'Phone page font: HD Mono, a subset of IBM Plex Mono (SIL Open Font License 1.1).\n'
          + 'See FONT-LICENSES.txt for the font notices.\n'
          + 'See THEME-LICENSES.md for the colour theme notices.\n',
      });
      this.emitFile({
        type: 'asset', fileName: 'THEME-LICENSES.md',
        source: readFileSync(new URL('../docs/third-party-themes.md', import.meta.url), 'utf8'),
      });
      // Small-text reader fonts and the phone page's font ship with their licences (OFL-1.1 requires
      // the notice to travel with the font; the others are kept for attribution).
      this.emitFile({
        type: 'asset', fileName: 'FONT-LICENSES.txt',
        source: 'HD Mono (the phone page\'s font: IBM Plex Mono, subset and renamed), SIL Open Font License 1.1:\n\n'
          + readFileSync(new URL('./src/fonts/HD-MONO-OFL.txt', import.meta.url), 'utf8')
          + '\n\nDeparture Mono 1.500 (glyph tables), SIL Open Font License 1.1:\n\n'
          + readFileSync(new URL('./src/fonts/DEPARTURE-MONO-OFL.txt', import.meta.url), 'utf8')
          + '\n\nTerminus Font 4.49.1 (glyph table; Reserved Font Name "Terminus Font"), SIL Open Font License 1.1:\n\n'
          + readFileSync(new URL('./src/fonts/TERMINUS-OFL.txt', import.meta.url), 'utf8')
          + '\n\nGohuFont 2.1 (glyph table), WTFPL:\n\n'
          + readFileSync(new URL('./src/fonts/GOHUFONT-LICENSE.txt', import.meta.url), 'utf8')
          + '\n\nscientifica 2.3 (glyph table), SIL Open Font License 1.1:\n\n'
          + readFileSync(new URL('./src/fonts/SCIENTIFICA-OFL.txt', import.meta.url), 'utf8')
          + '\n\nX11 misc-fixed 6x13 and 7x14 (glyph tables):\n\n'
          + readFileSync(new URL('./src/fonts/MISC-FIXED-COPYING.txt', import.meta.url), 'utf8')
          + '\n\nUW ttyp0 2.1, size 8x15 (glyph table, glyphs unchanged), the ttyp0 License:\n\n'
          + readFileSync(new URL('./src/fonts/TTYP0-LICENSE.txt', import.meta.url), 'utf8')
          // Proportional pixel fonts (2026-11-29): X11 Adobe, B&H Lucida, Bitstream Charter, Adobe
          // Utopia and Cronyx bitmaps, Galmuri14 and Pixellari, with every notice their licences ask for.
          + '\n\n' + readFileSync(new URL('./src/fonts/PROPORTIONAL-FONT-LICENSES.txt', import.meta.url), 'utf8')
          + '\n\nShinonome 0.9.11 (wide glyph fallbacks, public domain):\n\n'
          + readFileSync(new URL('./src/fonts/SHINONOME-LICENSE.txt', import.meta.url), 'utf8')
          // One release zip: its zh_HK, ko and zh_hans BDFs carry the same four notices (Fusion Pixel,
          // Ark Pixel, Cubic 11 with JF Dot M+H 12 and M+, Galmuri), all in this file (2026-11-30).
          + '\n\nFusion Pixel Font 12px Mono v2026.11.10, variants zh_HK, ko and zh_hans (shared CJK and Hangul glyphs and upstream notices):\n\n'
          + readFileSync(new URL('./src/fonts/FUSION-PIXEL-LICENSE.txt', import.meta.url), 'utf8'),
      });
    },
  }],
  // Match the simulator's explicit IPv4 URL; Windows localhost may bind ::1 only.
  server: { host: '127.0.0.1', port: 5173, strictPort: true },
  build: mode === 'markets' ? {
    rollupOptions: { input: fileURLToPath(new URL('./markets.html', import.meta.url)) },
  } : undefined,
  define: {
    __BRIDGE_ORIGIN__: JSON.stringify(process.env.ORCA_GLASS_BRIDGE_ORIGIN || ''),
    __RELAY_ORIGIN__: JSON.stringify(relayOrigin),
    __APP_VERSION__: JSON.stringify(manifest.version),
    __MARKETS_BRIDGE_ORIGIN__: JSON.stringify(mode === 'markets' ? process.env.HUD_MARKETS_BRIDGE_ORIGIN || '' : ''),
    __PUBLIC_ONLY_BUILD__: JSON.stringify(process.env.HUD_PRIVATE_STYLES === '0'),
    __PLUS_BUILD__: JSON.stringify(mode === 'plus'),
    __PHONE_APP_NAME__: JSON.stringify(mode === 'plus' ? PLUS_NAME : manifest.name),
  },
}));
