// The HUD home's fonts on the glasses (2026-12-11; docs/hud-home/README.md 'Glasses build v1').
//
// Pixel fonts: the editor embeds HUD Desk's own pixel fonts (scripts/build-hud-home-fonts.mjs copies them out of
// app/src/fonts/), so the app hands the renderer the SAME tables it already ships, converted here at start to the
// editor's table format. Nothing is duplicated in the bundle. The conversion is the generator's, line for line:
// - only printable ASCII, the degree sign, the middle dot and the ellipsis are kept (the HUD draws those only);
// - a cell font's glyph 'hex:rows' becomes 'hex:width,width,height,0,ascent-height,rows' (the whole cell is the box,
//   its bottom row sits height-ascent below the baseline);
// - a proportional font's entries are already 'hex:adv,w,h,xoff,yoff,rows'.
// Outline fonts: their metrics come from ./vector-metrics.ts (generated); the font files are registered with the
// WebView by ./hud-fonts-load.ts before the first draw.
import { DEPARTURE_MONO, TERMINUS, GOHU, SCIENTIFICA, FIXED, FIXED14, TTYP0_15, CJK_12 } from '../fonts/glyphs';
import { DOGI_PIXEL_8, DOGI_8, BLEX_MONO_14, HELVETICA_14, GALMURI_11, ARK_PIXEL_16, ROBOTO_MONO_14, CRONYX_17, MS_SANS_SERIF_20, HELVETICA_17,
  GALMURI_14 } from '../fonts/proportional';
import type { HudPixelFont, HudVectorFont } from './hud-pure.mjs';
import { HUD_VECTOR_METRICS } from './vector-metrics';

type CellTable = { width: number; height: number; ascent: number; glyphs: string };
type PropTable = { prop: true; height: number; ascent: number; glyphs: string };

// The ids the editor uses (fine-text.ts's CELL_TABLES and PROP_TABLES keys), in the app's menu order.
const PIXEL_TABLES: Record<string, CellTable | PropTable> = {
  scientifica: SCIENTIFICA, gohu: GOHU, terminus: TERMINUS, fixed: FIXED, departure: DEPARTURE_MONO, fixed14: FIXED14, ttyp15: TTYP0_15,
  dogipixel: DOGI_PIXEL_8 as PropTable, dogi: DOGI_8 as PropTable, blex14: BLEX_MONO_14 as PropTable, helv14: HELVETICA_14 as PropTable, galmuri11: GALMURI_11 as PropTable, ark16: ARK_PIXEL_16 as PropTable,
  roboto14: ROBOTO_MONO_14 as PropTable, cronyx17: CRONYX_17 as PropTable, mssans20: MS_SANS_SERIF_20 as PropTable,
  helv17: HELVETICA_17 as PropTable, galmuri14: GALMURI_14 as PropTable,
};
export const HUD_PIXEL_FONT_IDS = Object.keys(PIXEL_TABLES);

const keep = (code: number) => (code >= 0x20 && code < 0x7f) || code === 0xb0 || code === 0xb7 || code === 0x2026;

// The app's shared 12x12 CJK table (Hong Kong forms, Big5 level 1, JIS level 1 and kana, KS X 1001 Hangul, GB2312),
// the one every small font falls back to on the module lists (fine-text.ts WIDE), in the editor's entry format:
// advance 13 (the glyph and one pixel of space, as a proportional list font sets it), the 12 px box with its bottom
// two rows below the baseline. Built once.
let cjkEntries: string[] | null = null;
function cjk(): string[] {
  if (cjkEntries) return cjkEntries;
  const t = CJK_12 as CellTable;
  cjkEntries = t.glyphs.split(';').filter(Boolean).map(entry => {
    const [hex, rows] = entry.split(':');
    return `${hex}:${t.width + 1},${t.width},${t.height},0,${t.ascent - t.height},${rows}`;
  });
  return cjkEntries;
}

// One app font in the editor's table format. Throws on a table the editor format cannot hold (a cell wider than
// 8 px), as the generator does, so a font change fails the tests rather than drawing garbage.
// wide (the glasses since 2026-12-11, after Eugene's G2 check: a Chinese message drew as boxes): every glyph the app
// font has, not only ASCII, plus the shared CJK table for what it lacks. The editor keeps ASCII only.
export function hudPixelFont(id: string, wide = false): HudPixelFont {
  // Pony (sony16) was removed 2026-12-18: a saved HUD style that names it draws in Helv 17, as the app's fonts do.
  const table = PIXEL_TABLES[id === 'sony16' ? 'helv17' : id];
  if (!table) throw new Error(`unknown HUD pixel font ${id}`);
  const prop = 'prop' in table && table.prop;
  const entries: string[] = [];
  for (const entry of table.glyphs.split(';')) {
    const colon = entry.indexOf(':');
    if (colon < 0) continue;
    const hex = entry.slice(0, colon), rest = entry.slice(colon + 1), code = parseInt(hex, 16);
    if (!wide && !keep(code)) continue;
    if (prop) { entries.push(`${hex}:${rest}`); continue; }
    const cell = table as CellTable;
    if (cell.width > 8) throw new Error(`${id}: cells wider than 8 px are not supported`);
    entries.push(`${hex}:${cell.width},${cell.width},${cell.height},0,${cell.ascent - cell.height},${rest}`);
  }
  if (!entries.some(e => e.startsWith('30:'))) throw new Error(`${id}: no digit zero`);
  if (wide) {
    const have = new Set(entries.map(e => e.slice(0, e.indexOf(':'))));
    for (const e of cjk()) if (!have.has(e.slice(0, e.indexOf(':')))) entries.push(e);
  }
  return { id, name: id, mono: !prop, height: table.height, ascent: table.ascent, glyphs: entries.join(';') };
}

// Text the HUD can draw: a character some pixel font of the design or the CJK table has. Anything else (emoji,
// symbols no font has) is dropped, never drawn as the renderer's missing-glyph box; variation selectors and joiners
// go with it.
export function hudTextFilter(fonts: HudPixelFont[]): (text: string) => string {
  const codes = new Set<number>();
  for (const f of fonts) for (const entry of f.glyphs.split(';')) codes.add(parseInt(entry.slice(0, entry.indexOf(':')), 16));
  return (text: string) => Array.from(String(text ?? '')).filter(ch => {
    const c = ch.codePointAt(0)!;
    return c === 0x20 || codes.has(c);
  }).join('');
}

// The pixel fonts a design draws with, plus Terminus (the renderer's fallback when no outline font is bundled under
// the default id). Converting only these keeps start-up cheap (each table is a few kB of hex).
export function hudPixelFontsFor(ids: Iterable<string>, wide = true): HudPixelFont[] {
  const wanted = new Set(['terminus', ...ids]);
  return HUD_PIXEL_FONT_IDS.filter(id => wanted.has(id)).map(id => hudPixelFont(id, wide));
}

export const hudVectorFonts = (): HudVectorFont[] => HUD_VECTOR_METRICS.map(m => ({ ...m }));

// Every font id a design names (global value and label fonts, each slot's overrides).
export function designFontIds(design: { global?: { font?: string; labelFont?: string }; slots?: { font?: string; labelFont?: string }[] }): string[] {
  const ids = new Set<string>();
  for (const id of [design.global?.font, design.global?.labelFont, ...(design.slots ?? []).flatMap(s => [s.font, s.labelFont])]) if (id) ids.add(id);
  return [...ids];
}
