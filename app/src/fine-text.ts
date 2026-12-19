// Small-text reader pages. The Even SDK has no font or size control for native
// text, so in small-text mode the whole screen (frame, chat, divider and status
// row) is drawn on the phone and sent as four greyscale image tiles: the SDK
// maximum of four images, each 288x144, together exactly the 576x288 canvas.
//
// Every glyph is whole pixels, copied pixel-exact from a glyph table: no canvas text and no
// anti-aliasing, each font at its own native pixel grid (the G2 shows the 576x288 canvas 1:1,
// confirmed with the display test pattern on 2026-11-09). Monospace fonts (app/src/fonts/glyphs.ts)
// are a fixed cell; a page is as many whole cells as fit inside the 1px frame. Proportional fonts
// (app/src/fonts/proportional.ts, since 2026-11-29) give each glyph its own advance and ink box and
// wrap by pixel width, like native text.
// Bitmap fonts come from their BDF files, outline pixel fonts are rasterised at their own pixel grid,
// JetBrains Mono by FreeType in monochrome mode (see scripts/build-fine-fonts.py).
// Missing characters: box drawing as geometric lines and Braille as dots, both
// fitted to the cell; anything else via the WebView monospace font, thresholded
// to on/off pixels. East Asian wide characters take two cells.
import { getLang, t, type Lang } from './i18n';
import { fitLabel, readerPages, ROW_BREAK, NO_ROWS, type ReaderPage } from './text';
import { DEPARTURE_MONO, TERMINUS, GOHU, SCIENTIFICA, FIXED, FIXED14, TTYP0_15, CJK_12 } from './fonts/glyphs';
import { DOGI_PIXEL_8, DOGI_8, BLEX_MONO_14, HELVETICA_14, GALMURI_11, ARK_PIXEL_16, ROBOTO_MONO_14, CRONYX_17, MS_SANS_SERIF_20, HELVETICA_17,
  GALMURI_14 } from './fonts/proportional';

// Menu order: smallest first. Monospace fonts by cell, then height, then letter size (Misc Fixed
// 7x14's capitals are 10 px, Departure 7x14's 8). (2026-11-10: Spleen, Monogram, Cozette, Pixeloid
// Mono and JetBrains Mono removed at the user's request. 2026-11-29: Misc Fixed 7x14, UW ttyp0 8x15
// and UW ttyp0 9x17 added, Eugene's steps 4-6 of the font ladder, scripts/font-ladder.mjs.)
const CELL_TABLES = {
  scientifica: SCIENTIFICA, gohu: GOHU, terminus: TERMINUS, fixed: FIXED, departure: DEPARTURE_MONO,
  fixed14: FIXED14, ttyp15: TTYP0_15,
};
// Proportional pixel fonts. 1.0.104 (Eugene, 2026-11-29: 'UW ttyp0 9x17 is too wide, replace it;
// add the rest of your fonts, I will decide on the next turn') put the font ladder page's 15 within
// native on trial; UW ttyp0 9x17 left the app (its table stays in glyphs.ts for the review page).
// 1.0.105 (Eugene: 'keep galmuri14, helvetica 17, cronyx17. remove the rest of the new ones. I only
// want thin, single pixel thick fonts. are there more options single pixel thick?' and the Garmin
// watch faces' fonts): those three, plus on trial the thin ones the survey found (1 px stems and
// bars, capitals 11-14, no wider or taller than native): Helvetica 14, Galmuri11, Ark Pixel 16,
// Roboto Mono 14 (from the Garmin faces' repository; its ExtraLight weight since 1.0.109), MS Sans Serif 20 (Wine) and Sony 8x16
// (monospace). 1.0.106 (Eugene: 'what happened to IBM Plex mono, can you add it?', the Garmin grid
// face's typeface): Blex 14, IBM Plex Mono at 14 px in an 8 px cell with its 2 px stems drawn 1 px
// (ExtraLight, wght 200, in 1.0.110; since 1.0.112 wght 250 with each glyph on the rows and with
// the stroke ends of FreeType's anti-aliased drawing, Eugene: 'blex is now missing pixels')
// (named Blex because the OFL reserves 'Plex' for the unmodified font). Order: capitals, then
// average advance. Built by scripts/build-prop-fonts.py.
const DOGI_TABLES = { dogipixel: DOGI_PIXEL_8, dogi: DOGI_8 };
const PROP_TABLES = {
  ...DOGI_TABLES, blex14: BLEX_MONO_14, helv14: HELVETICA_14, galmuri11: GALMURI_11, ark16: ARK_PIXEL_16, roboto14: ROBOTO_MONO_14, cronyx17: CRONYX_17,
  mssans20: MS_SANS_SERIF_20, helv17: HELVETICA_17, galmuri14: GALMURI_14,
};
// Dogi Pixel and Dogi (Dogica, 8 px; Eugene, 2026-12-18) have the capitals of Scientifica (7 px) and a wider
// advance, so by the order rule they follow it, before GohuFont (8 px capitals): the first key sets the place,
// the spreads below only fill in the tables.
const TABLES = { ...{ scientifica: SCIENTIFICA }, ...DOGI_TABLES, ...CELL_TABLES, ...PROP_TABLES };
export type FineFont = keyof typeof TABLES;
export const FINE_FONTS = Object.keys(TABLES) as FineFont[];
export const isProportional = (font: FineFont) => Object.prototype.hasOwnProperty.call(PROP_TABLES, font);
// Dogi's 8 px glyph cell has no built-in leading. Keep its bitmaps and baseline
// intact and reserve three blank pixels between successive lines.
export const fontHeight = (font: FineFont) => TABLES[font].height + (font === 'dogi' || font === 'dogipixel' ? 3 : 0);
// The layout unit every count below is in (columns, cells, maxCells): one cell of a monospace font,
// one pixel of a proportional one. So the cell arithmetic of the monospace fonts serves both, with a
// proportional character `advance` units wide (cellWidth).
export const unitOf = (font: FineFont) => isProportional(font) ? 1 : (TABLES[font] as { width: number }).width;
const NAMES: Record<FineFont, string> = {
  scientifica: 'Scientifica', gohu: 'GohuFont', terminus: 'Terminus', fixed: 'Misc Fixed', departure: 'Departure',
  fixed14: 'Misc Fixed', ttyp15: 'UW ttyp0',
  // Proportional fonts: the family and its pixel size ('Helv 17' is the review page's
  // 'Helvetica 17px'; Galmuri's sizes are in its names). The monospace ones on this path take their
  // cell like the cell fonts ('Terminus 6x12'; Roboto Mono and IBM Plex Mono drop 'Mono' as Departure
  // Mono does: 'Roboto 8x19 mono', 'Blex 8x19 mono' in Compare fonts).
  dogipixel: 'Dogi Pixel', dogi: 'Dogi', blex14: 'Blex', helv14: 'Helv 14', galmuri11: 'Galmuri11', ark16: 'Ark Pixel 16', roboto14: 'Roboto',
  cronyx17: 'Cronyx 17', mssans20: 'Sans Serif 20', helv17: 'Helv 17',
  galmuri14: 'Galmuri14',
};
// Monospace: a cell font, or a table on the proportional path whose printable ASCII all share one
// advance (Sony 8x16, Roboto, Blex: drawn from their own boxes, but every character as wide).
export function isMonospace(font: FineFont): boolean {
  if (!isProportional(font)) return true;
  const advance = propGlyph(font, 0x30)?.adv;
  for (let c = 0x21; c <= 0x7e; c++) if (propGlyph(font, c)?.adv !== advance) return false;
  return true;
}
// The name and size the long-press menu row shows ('Font: Terminus 6x12'): short, because the glasses
// menu cuts a row past about 210 px (Pixeloid Mono -> Pixeloid). A monospace font shows its cell,
// a proportional one the size in its name.
export function fineMenuLabel(font: FineFont): string {
  if (!isMonospace(font)) return NAMES[font];
  const cell = isProportional(font) ? propGlyph(font, 0x30)!.adv : unitOf(font);
  return `${NAMES[font]} ${cell}x${TABLES[font].height}`;
}
// Compare fonts (the font selector) adds 'mono' to every monospace font (Eugene, 2026-11-29: "can
// you add a mono suffix to the names of the fonts that are mono?"). Not on the menu row: with it,
// 'Font: Misc Fixed 7x14 mono' is 238 px.
export const fineLabel = (font: FineFont) => isMonospace(font) ? `${fineMenuLabel(font)} mono` : NAMES[font];
// User-turn backgrounds. Ink 1 is the panel's lowest step, so every dimmer option lights only part
// of the band at Ink 1. Fill fractions come from one 4x4 ordered (Bayer) dither in absolute screen
// coordinates, so they read as an even, finer grey. Eugene, 2026-11-27 (second pass): Ink 5/8, Ink
// 1/2 and Ink 1/4 only (solid Ink 1, 7/8 and 3/4 removed). Ink 1/2 and 1/4 are pixel-for-pixel the
// former Dots 1/2 (1px checker) and Dots 1/4 (one pixel in each 2x2), so a saved 'dots2'/'dots4'
// carries over; Dots 1/3 (5/16 lit) stays. Lines light every 3rd, 4th or 8th pixel row (Lines 1/2
// removed). G2 note (2026-11-09): 1px line gratings looked even, a 1px checker blotchy.
// Tube (2026-11-27, "a tube TV look like my terminal watch face", claude-usage-widget
// garmin/faces/terminal): a CRT scanline on every third pixel row (rows y % 3 == 2, the face's
// SCAN_PITCH and phase), dark in the lit band and dimming any text it crosses by 38 % (the face's
// "on text" 38 %). Tube turns scans your turns only; Tube scans the whole screen, as the face does.
// Tube dim scans your turns only: every third row dark, a half-lit (checker) band. Tube turns and
// Tube wide were removed in the second pass (2026-11-27).
// Third pass (Eugene, 2026-11-27): Lines 1/8 removed; Dots 1/4, Dots 1/8, Tube x dim and Tube xx
// dim added. Ink 1/4 already lights one pixel in each 2x2 on a square grid, so Dots 1/4 staggers
// the same quarter: every second row, the dots of alternate rows offset by one pixel (diagonal
// rows of dots). Dots 1/8 is the Bayer 2/16, which staggers the same way. Tube x dim and xx dim
// are Tube dim with a quarter-lit and an eighth-lit band. Ids dots14/dots18 because 'dots4' is
// an older saved value that maps to Ink 1/4. Labels name the lit fraction of the band, Tube 1/2
// (was Tube dim), 1/4, 1/8: 'Background: Tube xx dim' is 218 px, past the menu's ~210 px.
// 1px frame: a thin outline at Ink 2 around your turns; consecutive messages of yours share one
// frame, including blank rows between them (Eugene, 2026-11-27).
// Terminal-style highlights (Eugene, 2026-11-27: "what did early terminals use? ... see the
// background highlight but aren't too bright and you can still see the text"). Nothing lights
// the band behind the letters:
// - Left bar: a bar (cell width - 2 px: 4px in a 6px font; "thicker", Eugene) in the first text
//   column of your turns, in place of the '/' marker, down
//   every row of the turn (the quote bar of mail clients). In the text column because Departure 7x14
//   fills the full width and the other fonts leave only 2px beside the frame.
// - Underline: a 1px line under the letters of each row of yours (the VT100 underline attribute).
// - Dim replies: no background; the other rows' letters at 55 % (the IBM 3270's normal versus
//   intensified fields). Email has no turns of yours, so its reader shows it as None.
// - Halo (a toggle, not an option; on by default): with Ink, Lines, Dots or Tube, the background
//   pixels within HALO_RADIUS of a letter (square neighbourhood) stay dark, so each letter stands on
//   black. 1 px in 1.0.79-1.0.83; 2 px from 1.0.84 (Eugene: "make it stronger still").
// Default Lines 1/3 (Eugene, 2026-11-27). Ink 2/3 were dropped; a saved one falls back to the default.
// Fourth pass (Eugene, 2026-11-29: "for the backgrounds with actual backgrounds, can you dim the
// background's pixels? ie dim the lines, ink, dots, tube. also make dim replies the default and
// place it second after none."). The band is already at Ink 1, the lowest step above black, so it
// cannot get dimmer by level; Eugene chose "Fewer pixels": every lit band lights half the pixels it
// lit in 1.0.112, at Ink 1, keeping its look. Each label names the new fraction:
// - Ink 5/8, 1/2, 1/4 -> Ink 5/16, 1/4, 1/8: the Bayer count halved (10, 8, 4 of 16 -> 5, 4, 2).
// - Dots 1/3 (5/16) -> Dots 1/6 (5/32): 2.5 of 16 is not a 4x4 count, so the dither is the 8x8
//   Bayer matrix (10 of 64). Its multiples of 4 are the 4x4 patterns, so the other counts draw the
//   same pixels as before. (2 of 16 would equal Ink 1/8; 3 of 16 is 3/16, as far off as 2.)
// - Dots 1/8 (Bayer 2) -> Dots 1/16 (Bayer 1: one pixel in each 4x4).
// - Dots 1/4 (staggered: every 2nd row, every 2nd pixel, alternate rows offset by 1) -> Dots 1/8:
//   the same lattice turned 45 degrees and spaced sqrt(2) wider (one pixel per row, x = 5y mod 8).
//   Halving it on its own rows (every 4th pixel, rows offset by 2) is Bayer 2, which is Ink 1/8.
// - Lines 1/3, 1/4 -> Lines 1/6, 1/8: the same rows, dotted (every other pixel), the dots of
//   consecutive lines offset by one pixel so they do not stack into columns.
// - Tube 1/2, 1/4, Tube -> Tube 1/4, 1/8, 1/2: the same pitch-3 scanlines and text dimming, the
//   rows between them at half their fill (8, 4, 16 of 16 -> 4, 2, 8).
// Order: None, then Dim replies (now the default), then the others as before.
export const TURN_BACKGROUNDS = ['none', 'dimreplies', 'ink58', 'ink12', 'ink14', 'lines3', 'lines4', 'dots3',
  'dots14', 'dots18', 'tubedim', 'tubexdim', 'tube', 'frame', 'bar', 'underline'] as const;
// Options drawn as marks or text levels rather than a lit band (no TURN_PATTERNS entry).
type MarkBackground = 'none' | 'frame' | 'bar' | 'underline' | 'dimreplies';
const MARKS: readonly string[] = ['none', 'frame', 'bar', 'underline', 'dimreplies'];
const BAR_INK = 5, UNDERLINE_INK = 4, DIM_REPLIES = 0.55;
export const HALO_RADIUS = 2;
// Saved values from earlier betas that map onto an option that still exists.
// Tube 1/8 (tubexxdim) was removed on 2026-11-27; a saved one shows as Tube 1/4 (1.0.112's
// tubexdim, which 2026-11-29 draws at half and labels Tube 1/8).
// Ids keep their 1.0.112 names when the fourth pass halves them, so a saved choice stays on its
// option (now drawn at half); the id no longer spells the label (lines3 is Lines 1/6).
const RENAMED: Record<string, TurnBackground> = { dots2: 'ink12', dots4: 'ink14', tubexxdim: 'tubexdim' };
export type TurnBackground = typeof TURN_BACKGROUNDS[number];
// A fresh install, or a saved value no option or RENAMED knows.
export const DEFAULT_TURN_BACKGROUND: TurnBackground = 'dimreplies';
export const SCAN_PITCH = 3;
const SCAN_TEXT = 0.62;
export const scanRow = (y: number, pitch = SCAN_PITCH) => y % pitch === pitch - 1;
// The standard 8x8 ordered-dither (Bayer) matrix, built from the 4x4 one: entry
// 4 * BAYER4[y & 3][x & 3] + [[0, 2], [3, 1]][(y >> 2) & 1][(x >> 2) & 1]. Because the 2x2 term is
// below 4, BAYER8 < 4k lights exactly the pixels BAYER4 < k does: whole counts of 16 keep their
// 4x4 patterns, and half counts (2.5 of 16 = 10 of 64) add every other 4x4 block's next pixel.
const BAYER4 = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];
export const BAYER8 = Array.from({ length: 8 }, (_, y) => Array.from({ length: 8 }, (_, x) =>
  4 * BAYER4[y & 3][x & 3] + [[0, 2], [3, 1]][(y >> 2) & 1][(x >> 2) & 1]));
// k of 16 pixels lit (k a multiple of 1/4), spread as evenly as the grid allows.
export const dither = (k: number) => {
  const of64 = Math.round(k * 4);
  return (x: number, y: number) => BAYER8[y & 7][x & 7] < of64;
};
// Tube variants: scanline pitch and the lit fraction (of 16) of the band's rows between the
// scanlines. 2026-11-29: half of 1.0.112's 8, 4, 16.
const TUBES: Partial<Record<TurnBackground, { pitch: number; fill: number }>> = {
  tubedim: { pitch: 3, fill: 4 }, tubexdim: { pitch: 3, fill: 2 },
  tube: { pitch: 3, fill: 8 },
};
export function parseTurnBackground(value: string | null | undefined): TurnBackground {
  return TURN_BACKGROUNDS.find(option => option === value) ?? (value ? RENAMED[value] : undefined) ?? DEFAULT_TURN_BACKGROUND;
}
export function turnBackgroundLabel(option: TurnBackground): string {
  if (option === 'none') return t('backgroundNone');
  // The lit fraction of the band (Tube: of its rows between the scanlines), 2026-11-29 halves.
  if (option === 'ink58') return t('backgroundInk', '5/16');
  if (option === 'ink12') return t('backgroundInk', '1/4');
  if (option === 'ink14') return t('backgroundInk', '1/8');
  if (option === 'lines3') return t('backgroundLines', '1/6');
  if (option === 'lines4') return t('backgroundLines', '1/8');
  if (option === 'dots3') return t('backgroundDots', '1/6');
  if (option === 'dots14') return t('backgroundDots', '1/8');
  if (option === 'dots18') return t('backgroundDots', '1/16');
  if (option === 'tubedim') return t('backgroundTubeBand', '1/4');
  if (option === 'tubexdim') return t('backgroundTubeBand', '1/8');
  if (option === 'tube') return t('backgroundTubeBand', '1/2');
  if (option === 'frame') return t('backgroundFrame');
  if (option === 'bar') return t('backgroundBar');
  if (option === 'underline') return t('backgroundUnderline');
  if (option === 'dimreplies') return t('backgroundDimReplies');
  return t('backgroundInk', option);
}
// A tube band: dark on its scanline rows, `fill` of 16 lit elsewhere.
export const tubeLit = ({ pitch, fill }: { pitch: number; fill: number }) => (x: number, y: number) => !scanRow(y, pitch) && dither(fill)(x, y);
// Which pixels of a band a background lights, in absolute screen coordinates so the pattern
// stays continuous across rows and fonts with odd line heights.
// 2026-11-29: each half of its 1.0.112 pattern (comment above TURN_BACKGROUNDS).
// A dotted line on row y: every other pixel, the n-th line of the pitch shifted by n's parity.
const dotted = (pitch: number) => (x: number, y: number) => y % pitch === 0 && (x & 1) === ((y / pitch) & 1);
const TURN_PATTERNS: Record<Exclude<TurnBackground, MarkBackground>, (x: number, y: number) => boolean> = {
  ink58: dither(5),
  ink12: dither(4),
  ink14: dither(2),
  lines3: dotted(3),
  lines4: dotted(4),
  dots3: dither(2.5),
  // 1.0.112's lattice (steps (2, 0) and (1, 2)) turned 45 degrees and scaled by sqrt(2): steps (2, 2)
  // and (-1, 3), one pixel in each row at x = 5y mod 8.
  dots14: (x, y) => ((x + 3 * y) & 7) === 0,
  dots18: dither(1),
  tubedim: tubeLit(TUBES.tubedim!),
  tubexdim: tubeLit(TUBES.tubexdim!),
  tube: tubeLit(TUBES.tube!),
};
// The panel is 4-bit: 16 steps, numbered 0 through 15. Full white is 15, which is
// what the app drew before this control. An 8-bit image byte of n*17 lands on step n
// whether the glasses keep the high nibble or scale 0..255 onto 0..15.
export const INK_MAX = 15;
export function inkByte(level = INK_MAX): number {
  const n = Math.max(0, Math.min(INK_MAX, Math.round(level)));
  return n * 17;
}
// Extra dimming 14 used to funnel visible detail into panel level 1, which appears patchy on G2.
// Give the deepest setting peaks of L3 for strokes and L2 for stronger edges. Drop pixels that
// would land below L2 so dim halos do not turn into solid fill. Join the original curve at L6.
const outputInk = Array.from({ length: INK_MAX }, (_, level) => {
  const peak = level === 0 ? 0 : level <= 3 ? level + 2 : level < 6 ? 5 + (level - 3) / 5 : level;
  return Array.from({ length: 256 }, (_, byte) => {
    const scaled = Math.round(Math.round(byte / 17) * peak / INK_MAX);
    return scaled < 2 ? 0 : inkByte(scaled);
  });
});
export function scaleGlassPixel(byte: number, level: number): number {
  return level === INK_MAX ? byte : outputInk[level][byte];
}
export function scaleGlassPixels(pixels: number[], level: number): number[] {
  if (level === INK_MAX) return pixels;
  const lookup = outputInk[level];
  return pixels.map(byte => lookup[byte]);
}
// Native text has five steps, 0..4 (SDK textColor). Any visible panel step stays visible.
export function nativeTextColor(level = INK_MAX): number {
  const n = Math.max(0, Math.min(INK_MAX, Math.round(level)));
  return n <= 0 ? 0 : Math.ceil(n * 4 / INK_MAX);
}
export function parseInk(value: unknown): number {
  if (value == null || value === '') return INK_MAX;
  const n = Number(value);
  // 0 would draw nothing. A blank or a saved 0 stays at full white.
  return Number.isInteger(n) && n >= 1 && n <= INK_MAX ? n : INK_MAX;
}
export const SCREEN = { width: 576, height: 288 };
export const FINE_TILES = [0, 1, 2, 3].map(i => ({ xPosition: (i % 2) * 288, yPosition: Math.floor(i / 2) * 144, width: 288, height: 144 }));

// Layout in whole cells: a 1px frame, chat rows from y4, a divider, then one
// status row at the bottom. Chat and status share every whole cell that fits
// inside the frame (574px). A 7px cell fills it exactly (82 columns); 5px and
// 6px cells leave less than one cell, centred.
const TOP = 4, FRAME = 1;
const INNER = SCREEN.width - 2 * FRAME;
// A proportional font's text keeps 2 px from the frame on each side (glyphs with no left bearing
// would touch it), the margin most monospace fonts get from centring their cells.
const PROP_MARGIN = 2;
export function fineLayout(font: FineFont) {
  const cell = unitOf(font), line = fontHeight(font);
  const statusY = SCREEN.height - FRAME - 2 - line;
  const dividerY = statusY - 3;
  const rows = Math.floor((dividerY - 2 - TOP) / line);
  const columns = isProportional(font) ? INNER - 2 * PROP_MARGIN : Math.floor(INNER / cell);
  const textWidth = columns * cell;
  const textX = FRAME + Math.floor((INNER - textWidth) / 2);
  return { cell, line, rows, columns, textWidth, textX, statusY, dividerY };
}

// Monospace glyphs: one row value per cell row, bit (cell width - 1) of the row = leftmost pixel
// (one byte a row up to 8 px, two bytes beyond).
const parsed = new Map<FineFont, Map<number, number[]>>();
function glyph(font: FineFont, code: number): number[] | undefined {
  if (isProportional(font)) return undefined;
  let table = parsed.get(font);
  if (!table) {
    table = new Map();
    const digits = unitOf(font) > 8 ? 4 : 2;
    for (const entry of TABLES[font].glyphs.split(';')) {
      const [hex, rows] = entry.split(':');
      table.set(parseInt(hex, 16), Array.from({ length: rows.length / digits }, (_, i) => parseInt(rows.slice(i * digits, i * digits + digits), 16)));
    }
    parsed.set(font, table);
  }
  return table.get(code);
}

// Proportional glyphs: the pen moves `adv` px; the ink box is w x h with its bottom-left corner
// (xo, yo) from the pen position on the baseline, as in the BDF. Rows are whole bytes, high bit of
// the first byte = leftmost pixel (at most 32 px wide, so `>>>` reads them as unsigned).
type PropGlyph = { adv: number; w: number; h: number; xo: number; yo: number; rows: number[] };
const propParsed = new Map<FineFont, Map<number, PropGlyph>>();
function propGlyph(font: FineFont, code: number): PropGlyph | undefined {
  if (!isProportional(font)) return undefined;
  let table = propParsed.get(font);
  if (!table) {
    table = new Map();
    for (const entry of TABLES[font].glyphs.split(';')) {
      const [hex, rest] = entry.split(':');
      const [adv, w, h, xo, yo, rows] = rest.split(',');
      const digits = 2 * Math.ceil(Number(w) / 8);
      table.set(parseInt(hex, 16), { adv: Number(adv), w: Number(w), h: Number(h), xo: Number(xo), yo: Number(yo),
        rows: Array.from({ length: Number(h) }, (_, i) => parseInt(rows.slice(i * digits, i * digits + digits), 16)) });
    }
    propParsed.set(font, table);
  }
  return table.get(code);
}
// Box drawing, Braille and characters the font lacks take the width of a figure in a proportional
// font (its digits share one advance), so box-drawn tables join up and line up.
const figureWidth = (font: FineFont) => propGlyph(font, 0x30)?.adv ?? 8;
// One pixel of blank in a proportional font: pads a Markdown table cell or a replaced marker to an
// exact pixel width (fineBlank).
const HAIR_SPACE = 0x200a;

// Every small font shares a 12x12 CJK table with Hong Kong glyph forms, Big5
// level 1, common Cantonese and the existing JIS level 1 and kana coverage, plus
// (2026-11-30) the KS X 1001 Hangul syllables, the Hangul Compatibility Jamo and the
// GB2312 Hanzi (Simplified forms where zh_HK did not already have the character).
// Most shapes use 11 ink columns. Rows are 16-bit, bit 15 = leftmost pixel.
const WIDE = CJK_12;
let wideParsed: Map<number, number[]> | null = null;
function wideGlyph(code: number): number[] | undefined {
  if (!wideParsed) {
    wideParsed = new Map();
    for (const entry of WIDE.glyphs.split(';')) {
      const [hex, rows] = entry.split(':');
      wideParsed.set(parseInt(hex, 16), Array.from({ length: rows.length / 4 }, (_, i) => parseInt(rows.slice(i * 4, i * 4 + 4), 16)));
    }
  }
  return wideParsed.get(code);
}

// Two cells for East Asian wide/fullwidth characters and emoji; zero for
// combining marks and joiners; one otherwise. In a font whose two cells are narrower than the
// 12 px CJK glyph (Scientifica 5x11: 10 px), a wide character takes three cells, else its strokes
// run into the next character (seen on the 2026-11-27 store screenshot).
const wideCells = (font?: FineFont) => (font && 2 * unitOf(font) < WIDE.width ? 3 : 2);
// A proportional font gives a wide character the 12 px glyph and one pixel of space.
const PROP_WIDE = WIDE.width + 1;
// Hangul: leading jamo U+1100-115F and U+A960-A97F (Extended-A), compatibility jamo U+3131-318E
// (inside U+2E80-A4CF) and the syllables U+AC00-D7A3 are wide, as Unicode's East Asian Width has
// them. The conjoining vowels and final consonants (U+1160-11FF, U+D7B0-D7FF) are not.
const isWide = (c: number) => (c >= 0x1100 && c <= 0x115f) || (c >= 0x2e80 && c <= 0xa4cf) || (c >= 0xa960 && c <= 0xa97f) || (c >= 0xac00 && c <= 0xd7a3) ||
  (c >= 0xf900 && c <= 0xfaff) || (c >= 0xfe30 && c <= 0xfe4f) || (c >= 0xff00 && c <= 0xff60) ||
  (c >= 0xffe0 && c <= 0xffe6) || (c >= 0x1f300 && c <= 0x1faff) || (c >= 0x20000 && c <= 0x3fffd);
// Light, heavy, double and rounded box drawing share one single-pixel line style.
const BOX: Record<string, string> = {};
for (const [chars, arms] of [
  ['─━═╌╍┄┅┈┉', 'lr'], ['│┃║╎╏┆┇┊┋', 'ud'], ['┌┏╔╭┍┎╒╓', 'dr'], ['┐┓╗╮┑┒╕╖', 'dl'], ['└┗╚╰┕┖╘╙', 'ur'], ['┘┛╝╯┙┚╛╜', 'ul'],
  ['├┣╠┝┞┟┠┡┢╞╟', 'udr'], ['┤┫╣┥┦┧┨┩┪╡╢', 'udl'], ['┬┳╦┭┮┯┰┱┲╤╥', 'dlr'], ['┴┻╩┵┶┷┸┹┺╧╨', 'ulr'],
  ['┼╋╬┽┾┿╀╁╂╃╄╅╆╇╈╉╊╪╫', 'udlr'], ['╴', 'l'], ['╶', 'r'], ['╵', 'u'], ['╷', 'd'], ['▶►', 'lr>'],
] as const) for (const c of chars) BOX[c] = arms;

// Width of one character in layout units (unitOf): monospace cells, or a proportional font's pixels.
export function cellWidth(ch: string, font?: FineFont): number {
  const c = ch.codePointAt(0) || 0;
  if (/\p{Mn}|\p{Me}|‍|️/u.test(ch)) return 0;
  const prop = font !== undefined && isProportional(font);
  if (isWide(c)) return prop ? PROP_WIDE : wideCells(font);
  if (!prop) return 1;
  if (c === HAIR_SPACE) return 1;
  return propGlyph(font, c)?.adv ?? figureWidth(font);
}
// The characters of `text` that `font` cannot draw from its own tables, the shared CJK table, box
// drawing or Braille: Surface.text draws those with the phone's fallback font instead (2026-11-30;
// the same branches in the same order). Each character once, in order.
export function missingGlyphs(text: string, font: FineFont): string[] {
  const missing: string[] = [];
  for (const c of text) {
    const code = c.codePointAt(0) || 0;
    if (cellWidth(c, font) === 0 || !c.trim()) continue;
    if (propGlyph(font, code) || glyph(font, code) || (isWide(code) && wideGlyph(code)) || BOX[c] || (code >= 0x2800 && code <= 0x28ff)) continue;
    if (!missing.includes(c)) missing.push(c);
  }
  return missing;
}
// Without a font, wide characters count two cells (labels and status rows); pass the font where
// text is drawn in it so wrapping and table padding match what text() draws (a proportional font
// needs it: its units are pixels).
export const fineCells = (text: string, font?: FineFont) => { let n = 0; for (const ch of text) n += cellWidth(ch, font); return n; };
// Width in pixels for the reader's word wrap (readerPages measures in pixels).
export const fineMeasure = (font: FineFont) => (text: string) => fineCells(text, font) * unitOf(font);
// Blank space exactly `units` wide: spaces in a monospace font; in a proportional one as many
// spaces as fit, then one hair space (U+200A, 1 px, drawn as nothing) per remaining pixel.
export function fineBlank(units: number, font?: FineFont): string {
  if (units <= 0) return '';
  if (!font || !isProportional(font)) return ' '.repeat(units);
  const space = cellWidth(' ', font), n = Math.floor(units / space);
  return ' '.repeat(n) + String.fromCodePoint(HAIR_SPACE).repeat(units - n * space);
}
// The ink columns of a character relative to its pen position, [first, last]; null when blank or
// not in the font's table.
export function inkSpan(font: FineFont, ch: string): [number, number] | null {
  const code = ch.codePointAt(0) || 0;
  let lo = Infinity, hi = -Infinity;
  const g = propGlyph(font, code);
  if (g) {
    const bits = 8 * Math.ceil(g.w / 8);
    for (const row of g.rows) for (let x = 0; x < g.w; x++) if ((row >>> (bits - 1 - x)) & 1) { lo = Math.min(lo, g.xo + x); hi = Math.max(hi, g.xo + x); }
  } else {
    const rows = glyph(font, code);
    if (!rows) return null;
    const cw = unitOf(font), high = cw > 8 ? 0x8000 : 0x80;
    for (const row of rows) for (let x = 0; x < cw; x++) if (row & (high >> x)) { lo = Math.min(lo, x); hi = Math.max(hi, x); }
  }
  return lo <= hi ? [lo, hi] : null;
}

// Exported for pages drawn as one picture outside this file (the Markets company view, app/src/markets-company-glasses.ts).
export class Surface {
  readonly pixels = new Uint8ClampedArray(SCREEN.width * SCREEN.height);
  private canvas: CanvasRenderingContext2D | null = null;
  private canvasUsed = false;
  // font is switchable so one screen can compare several fonts.
  constructor(public font: FineFont, readonly ink = inkByte()) {}
  set(x: number, y: number, level?: number) {
    const v = level ?? this.ink;
    if (x >= 0 && y >= 0 && x < SCREEN.width && y < SCREEN.height) this.pixels[y * SCREEN.width + x] = v;
  }
  rect(x: number, y: number, w: number, h: number, level = this.ink) {
    const left = Math.max(0, x), right = Math.min(SCREEN.width, x + w);
    if (right <= left) return;
    const bottom = Math.min(SCREEN.height, y + h);
    for (let row = Math.max(0, y); row < bottom; row++) {
      const start = row * SCREEN.width;
      this.pixels.fill(level, start + left, start + right);
    }
  }
  // CRT scanlines: in every scanline row of the rectangle, lit pixels drop to 62 % of their level,
  // rounded to a panel step and never below Ink 1, so letters stay readable.
  scanlines(x: number, y: number, w: number, h: number, pitch = SCAN_PITCH) {
    const right = Math.min(SCREEN.width, x + w), bottom = Math.min(SCREEN.height, y + h);
    for (let row = Math.max(0, y); row < bottom; row++) {
      if (!scanRow(row, pitch)) continue;
      for (let col = Math.max(0, x); col < right; col++) {
        const i = row * SCREEN.width + col, v = this.pixels[i];
        if (v > 0) this.pixels[i] = Math.max(inkByte(1), Math.round(v * SCAN_TEXT / 17) * 17);
      }
    }
  }
  // A rectangle that lights only the pixels the pattern selects (absolute coordinates).
  pattern(x: number, y: number, w: number, h: number, level: number, lit: (x: number, y: number) => boolean) {
    const right = Math.min(SCREEN.width, x + w), bottom = Math.min(SCREEN.height, y + h);
    for (let row = Math.max(0, y); row < bottom; row++)
      for (let col = Math.max(0, x); col < right; col++) if (lit(col, row)) this.pixels[row * SCREEN.width + col] = level;
  }
  frame() {
    this.rect(0, 0, SCREEN.width, FRAME); this.rect(0, SCREEN.height - FRAME, SCREEN.width, FRAME);
    this.rect(0, 0, FRAME, SCREEN.height); this.rect(SCREEN.width - FRAME, 0, FRAME, SCREEN.height);
  }
  // Draw text from (x, y) in whole cells; stops at maxCells. Returns cells used. `level` lets one
  // row be dimmer than the rest (Dim replies); it defaults to the screen's ink.
  text(text: string, x: number, y: number, maxCells: number, level = this.ink): number {
    const cw = unitOf(this.font), ch = TABLES[this.font].height, ascent = TABLES[this.font].ascent;
    let col = 0;
    for (const c of text) {
      const cells = cellWidth(c, this.font);
      if (cells === 0) continue;
      if (col + cells > maxCells) break;
      const px = x + col * cw, code = c.codePointAt(0) || 0;
      const prop = propGlyph(this.font, code);
      const bitmap = prop ? undefined : glyph(this.font, code);
      const wide = !prop && !bitmap && isWide(code) ? wideGlyph(code) : undefined;
      if (prop) {
        // From the pen position on the baseline: an accent above the ascent draws over the line
        // above, as X11 draws these fonts (the glyphs stay as their BDF has them).
        const bits = 8 * Math.ceil(prop.w / 8), top = y + ascent - prop.yo - prop.h;
        for (let gy = 0; gy < prop.h; gy++) for (let gx = 0; gx < prop.w; gx++)
          if ((prop.rows[gy] >>> (bits - 1 - gx)) & 1) this.set(px + prop.xo + gx, top + gy, level);
      } else if (bitmap) {
        const high = cw > 8 ? 0x8000 : 0x80;
        for (let gy = 0; gy < bitmap.length; gy++) for (let gx = 0; gx < cw; gx++) if (bitmap[gy] & (high >> gx)) this.set(px + gx, y + gy, level);
      } else if (wide) {
        // Baseline-aligned to this font; centred in its box (two or three cells, or 13 px in a
        // proportional font; 11 used columns).
        const dy = ascent - WIDE.ascent, dx = Math.max(0, (cells * cw - 11) >> 1);
        for (let gy = 0; gy < wide.length; gy++) for (let gx = 0; gx < 16; gx++) if (wide[gy] & (0x8000 >> gx)) this.set(px + dx + gx, y + dy + gy, level);
      } else if (BOX[c]) {
        this.box(BOX[c], px, y, cells * cw, ch);
      } else if (code >= 0x2800 && code <= 0x28ff) {
        this.braille(code - 0x2800, px, y, cells * cw, ch);
      } else if (c.trim()) {
        const ctx = this.ctx();
        ctx.font = `${ch - 2}px monospace`;
        ctx.fillText(c, px, y + ch - Math.ceil(ch / 5), cells * cw);
        this.canvasUsed = true;
      }
      col += cells;
    }
    return col;
  }
  // Box drawing from the cell centre to its edges: 'udlr' = up, down, left, right.
  private box(arms: string, x: number, y: number, cw: number, ch: number) {
    const cx = x + Math.floor((cw - 1) / 2), cy = y + Math.floor((ch - 1) / 2);
    if (arms.includes('u')) this.rect(cx, y, 1, cy - y + 1);
    if (arms.includes('d')) this.rect(cx, cy, 1, y + ch - cy);
    if (arms.includes('l')) this.rect(x, cy, cx - x + 1, 1);
    if (arms.includes('r')) this.rect(cx, cy, x + cw - cx, 1);
    if (arms.includes('>')) for (let i = 0; i < 3; i++) this.rect(x + cw - 2 - i, cy - i, 1, 2 * i + 1);
  }
  // Braille cells as 2x4 single-pixel dots centred in the cell (dot numbering 1-8).
  private braille(bits: number, x: number, y: number, cw: number, ch: number) {
    const dx = [Math.floor(cw / 2) - 2, Math.floor(cw / 2) + 1];
    const step = Math.max(2, Math.floor((ch - 2) / 4));
    const top = y + Math.floor((ch - step * 3 - 1) / 2);
    [[0, 0, 0], [1, 0, 1], [2, 0, 2], [3, 1, 0], [4, 1, 1], [5, 1, 2], [6, 0, 3], [7, 1, 3]].forEach(([bit, col, row]) => {
      if (bits & (1 << bit)) this.set(x + dx[col], top + row * step);
    });
  }
  private ctx() {
    if (this.canvas) return this.canvas;
    const c = document.createElement('canvas');
    c.width = SCREEN.width; c.height = SCREEN.height;
    this.canvas = c.getContext('2d', { willReadFrequently: true })!;
    this.canvas.fillStyle = '#000'; this.canvas.fillRect(0, 0, SCREEN.width, SCREEN.height);
    this.canvas.fillStyle = '#fff'; this.canvas.textBaseline = 'alphabetic';
    return this.canvas;
  }
  // Fallback glyphs (drawn on the canvas) into the pixels: on/off at half coverage, like every other
  // pixel here.
  applyFallback() {
    if (!this.canvasUsed) return;
    const data = this.ctx().getImageData(0, 0, SCREEN.width, SCREEN.height).data;
    for (let i = 0; i < this.pixels.length; i++) if (data[i * 4] >= 128) this.pixels[i] = this.ink;
    this.canvasUsed = false;
  }
  tiles(): number[][] {
    this.applyFallback();
    return FINE_TILES.map(tile => {
      const out = new Array<number>(tile.width * tile.height);
      for (let y = 0; y < tile.height; y++) for (let x = 0; x < tile.width; x++)
        out[y * tile.width + x] = this.pixels[(tile.yPosition + y) * SCREEN.width + tile.xPosition + x];
      return out;
    });
  }
}

// One full screen: frame, chat rows (already wrapped to fineLayout().columns),
// divider and the status row (left text, right text right-aligned).
// Thinking indicator for tile modes (native text keeps the Braille spinner): a
// scanner light sweeping across SCANNER_SEGMENTS segments and back, with a tail in
// three dimmer greys. One step per frame; a full sweep there and back is 14 frames.
export const SCANNER_SEGMENTS = 8;
const SCANNER_SEGMENT = 5, SCANNER_GAP = 1, SCANNER_LEVELS = [255, 176, 112, 64];
export const SCANNER_WIDTH = SCANNER_SEGMENTS * (SCANNER_SEGMENT + SCANNER_GAP) - SCANNER_GAP;
// Units the scanner takes in the status row: its width rounded up to whole units, then a space.
export const scannerCells = (font: FineFont) => Math.ceil(SCANNER_WIDTH / unitOf(font)) + fineCells(' ', font);
export function scannerLevels(frame: number): number[] {
  const period = 2 * (SCANNER_SEGMENTS - 1);
  const step = ((frame % period) + period) % period;
  const forward = step < SCANNER_SEGMENTS - 1 || step === period;
  const head = step < SCANNER_SEGMENTS ? step : period - step;
  // The tail trails behind the direction of travel.
  return Array.from({ length: SCANNER_SEGMENTS }, (_, i) => {
    const behind = forward ? head - i : i - head;
    return behind >= 0 && behind < SCANNER_LEVELS.length ? SCANNER_LEVELS[behind] : 0;
  });
}

export type FineStatus = { left: string; right: string; model?: string; scanner?: number };
// region: the text block the rows sit in (the comparison screen indents it past the labels).
function drawTurnRows(s: Surface, page: ReaderPage, top: number, background: TurnBackground,
  region: { textX: number; textWidth: number; columns: number; line?: number } = fineLayout(s.font), halo = false) {
  const { rows } = fineLayout(s.font);
  const line = region.line ?? fontHeight(s.font);
  const { textX, textWidth, columns } = region;
  const cell = unitOf(s.font);
  const lines = page.text.split('\n').slice(0, rows);
  // Keep at least one ink step between the letters and the background at low brightness.
  const want = background === 'frame' ? 2 : background === 'bar' ? BAR_INK : background === 'underline' ? UNDERLINE_INK : 1;
  const ink = Math.max(0, Math.min(inkByte(want), s.ink - inkByte(1)));
  // Left bar: the '/' that opens a turn of yours gives way to the bar, and to blank exactly as wide
  // (a proportional font's space is not the width of its '/').
  const slash = fineCells('/', s.font);
  const shown = background === 'bar' && ink > 0
    ? lines.map((row, r) => page.userTurns[r] && row.startsWith('/') ? fineBlank(slash, s.font) + row.slice(1) : row) : lines;
  if (background === 'frame' && ink > 0) {
    // One outline per run of your messages: a row is inside when it is yours, or blank between two
    // rows of yours. Sides on every inside row, top where the run starts, bottom where it ends.
    const user = (r: number) => !!page.userTurns[r];
    const blank = (r: number) => !lines[r]?.trim();
    const framed = lines.map((_, r) => {
      if (user(r)) return true;
      if (!blank(r)) return false;
      let above = r - 1, below = r + 1;
      while (above >= 0 && blank(above) && !user(above)) above--;
      while (below < lines.length && blank(below) && !user(below)) below++;
      return above >= 0 && below < lines.length && user(above) && user(below);
    });
    framed.forEach((inside, r) => {
      if (!inside) return;
      const y = top + r * line;
      s.rect(textX, y, 1, line, ink);
      s.rect(textX + textWidth - 1, y, 1, line, ink);
      if (!framed[r - 1]) s.rect(textX, y, textWidth, 1, ink);
      if (r === lines.length - 1 || !framed[r + 1]) s.rect(textX, y + line - 1, textWidth, 1, ink);
    });
  } else if (background === 'bar' && ink > 0) {
    const mark = slash * cell, width = Math.max(2, mark - 2), x = textX + ((mark - width) >> 1);
    lines.forEach((_, r) => { if (page.userTurns[r]) s.rect(x, top + r * line, width, line, ink); });
  } else if (!MARKS.includes(background) && ink > 0) {
    lines.forEach((_, r) => {
      if (page.userTurns[r]) s.pattern(textX, top + r * line, textWidth, line, ink, TURN_PATTERNS[background as Exclude<TurnBackground, MarkBackground>]);
    });
  }
  // Dim replies: every row that is not yours at 55 %, rounded to a panel step, never below Ink 1.
  const dim = Math.max(inkByte(1), Math.round(s.ink * DIM_REPLIES / 17) * 17);
  shown.forEach((row, r) => {
    const cells = s.text(row, textX, top + r * line, columns, background === 'dimreplies' && !page.userTurns[r] ? dim : s.ink);
    if (background === 'underline' && ink > 0 && page.userTurns[r] && row.trim()) {
      // Under the letters only: from the first to the last non-space character of the row.
      const start = fineCells(row.slice(0, row.length - row.trimStart().length), s.font);
      const trail = fineCells(row.slice(row.trimEnd().length), s.font);
      s.rect(textX + start * cell, top + r * line + line - 1, Math.max(0, cells - start - trail) * cell, 1, ink);
    }
  });
  // Halo: background pixels within HALO_RADIUS of a letter go dark. A letter pixel is brighter than
  // the background level, which is always at least one step below the text; cleared pixels are 0,
  // so clearing one never makes another look like a letter.
  if (halo && !MARKS.includes(background) && ink > 0) {
    const { pixels } = s, W = SCREEN.width, R = HALO_RADIUS;
    lines.forEach((_, r) => {
      if (!page.userTurns[r]) return;
      const y0 = top + r * line, y1 = Math.min(SCREEN.height, y0 + line);
      for (let y = y0; y < y1; y++) for (let x = textX; x < textX + textWidth; x++) {
        if (pixels[y * W + x] !== ink) continue;
        let touches = false;
        for (let dy = -R; dy <= R && !touches; dy++) for (let dx = -R; dx <= R; dx++) {
          const nx = x + dx, ny = y + dy;
          if ((dx || dy) && nx >= 0 && ny >= 0 && nx < W && ny < SCREEN.height && pixels[ny * W + nx] > ink) { touches = true; break; }
        }
        if (touches) pixels[y * W + x] = 0;
      }
    });
  }
  // Tube dim, x dim, xx dim: the scanlines cross the letters of your turns too. (Tube scans the whole screen
  // afterwards, in renderFineScreen and the comparison.)
  const tube = TUBES[background];
  if (tube && (background !== 'tube' || region.line !== undefined)) {
    lines.forEach((_, r) => { if (page.userTurns[r]) s.scanlines(textX, top + r * line, textWidth, line, tube.pitch); });
  }
}

/** One fixed heading painted with the same band, marks and halo as a Reader turn. */
export function drawTickerHeading(s: Surface, title: string, counter: string, x: number, y: number,
  width: number, background: TurnBackground, halo: boolean, line = fontHeight(s.font)) {
  const columns = Math.floor(width / unitOf(s.font));
  // Dim replies highlights by contrast. Give the fixed heading the faint Ink band.
  const style = background === 'dimreplies' ? 'ink58' : background;
  const right = fineCells(counter, s.font);
  const limit = Math.max(0, columns - (right ? right + 2 : 0) - Number(style === 'bar') * fineCells('/', s.font));
  let left = '';
  for (const ch of title) {
    if (fineCells(left + ch, s.font) > limit) break;
    left += ch;
  }
  const label = (style === 'bar' ? '/' : '') + left;
  const text = counter ? label + fineBlank(columns - fineCells(label, s.font) - right, s.font) + counter : label;
  drawTurnRows(s, { text, userTurns: [1], firstLine: 0, lastLine: 0 }, y, style,
    { textX: x, textWidth: width, columns, line }, halo);
}

// Find marks (2026-12-02; Eugene: "The searched term is not highlighted or boxed or shown in anyway. Should we add
// highlighting or underline or boxing? ... I want to make sure the search highlighting works with that" (the turn
// backgrounds)). Every match on the page in reverse video: a lit box over the matched characters' cells, the
// letters cut out dark. Underline and frame are turn backgrounds already, so they would be ambiguous; a box at a
// mid level is brighter than every band (Ink 1) and the dimmed replies, yet not full white (Eugene, 2026-11-27:
// highlights that "aren't too bright and you can still see the text"). Drawn last, after the halo and the Tube
// scanlines, so neither darkens the box. row: the page's row; start/end: offsets into that row's text.
export const FIND_MARK_INK = 8;
export type FindMark = { row: number; start: number; end: number };
// Each mark's box on the reader screen, with the matched text it covers (cut to the row's columns).
export function findMarkBoxes(page: ReaderPage, font: FineFont, marks: readonly FindMark[]) {
  const { line, rows, textX, columns } = fineLayout(font);
  const cell = unitOf(font);
  const lines = page.text.split('\n').slice(0, rows);
  return marks.flatMap(({ row, start, end }) => {
    const text = lines[row];
    if (text === undefined || end <= start) return [];
    const before = fineCells(text.slice(0, start), font);
    if (before >= columns) return [];
    const cells = Math.min(fineCells(text.slice(start, end), font), columns - before);
    return [{ x: textX + before * cell, y: TOP + row * line, width: cells * cell, height: line, text: text.slice(start, end), cells }];
  });
}
function drawFindMarks(s: Surface, page: ReaderPage, marks: readonly FindMark[], bodyTop = TOP) {
  if (!marks.length) return;
  // A canvas-drawn glyph is copied into the pixels first, so it cannot light a cut-out letter afterwards.
  s.applyFallback();
  const level = Math.min(inkByte(FIND_MARK_INK), s.ink);
  for (const { x, y: markY, width, height, text, cells } of findMarkBoxes(page, s.font, marks)) {
    const y = markY + bodyTop - TOP;
    // The matched letters alone, where they stand: their pixels are the ones cut out of the box.
    const mask = new Surface(s.font, 255);
    mask.text(text, x, y, cells);
    mask.applyFallback();
    for (let py = Math.max(0, y); py < Math.min(SCREEN.height, y + height); py++) {
      for (let px = Math.max(0, x); px < Math.min(SCREEN.width, x + width); px++) {
        const i = py * SCREEN.width + px;
        s.pixels[i] = mask.pixels[i] ? 0 : level;
      }
    }
  }
}

// background: the reader passes its choice (DEFAULT_TURN_BACKGROUND, Dim replies, when none is
// saved). Without one the renderer draws none: Dim replies on a page with no turns of yours would
// dim every row. (Until 1.0.112 the default was Lines 1/3, which draws nothing on such a page either.)
// marks: the find marks on this page (drawFindMarks above); none when Find is off.
export function renderFineScreen(page: ReaderPage, font: FineFont, status: FineStatus, level = INK_MAX, background: TurnBackground = 'none', halo = false,
  marks: readonly FindMark[] = []): number[][] {
  const s = new Surface(font, inkByte(level));
  const { line, columns, textX, textWidth, statusY, dividerY } = fineLayout(font);
  s.frame();
  const bodyTop = page.continuation ? TOP + line : TOP;
  if (page.continuation) s.text(page.continuation, textX, TOP, columns, inkByte(Math.max(1, Math.round(level * DIM_REPLIES))));
  drawTurnRows(s, page, bodyTop, background, undefined, halo);
  s.rect(textX, dividerY, textWidth, 1);
  const rightCells = Math.min(fineCells(status.right, font), columns);
  s.text(status.right, textX + (columns - rightCells) * unitOf(font), statusY, rightCells);
  const leftCells = Math.max(0, columns - rightCells - fineCells(' ', font));
  if (status.scanner === undefined) s.text(status.left, textX, statusY, leftCells);
  else {
    // 'Opus5.5 [scanner] Thinking...': the model stays put, the light sweeps.
    const cw = unitOf(font);
    const modelCells = status.model ? s.text(`${status.model} `, textX, statusY, leftCells) : 0;
    const x0 = textX + modelCells * cw, barCells = scannerCells(font);
    const h = Math.max(3, Math.floor(line / 3)), y0 = statusY + Math.floor((line - h) / 2);
    scannerLevels(status.scanner).forEach((step, i) => { if (step) s.rect(x0 + i * (SCANNER_SEGMENT + SCANNER_GAP), y0, SCANNER_SEGMENT, h, Math.round(step * s.ink / 255)); });
    s.text(status.left, x0 + barCells * cw, statusY, Math.max(0, leftCells - modelCells - barCells));
  }
  if (background === 'tube') s.scanlines(0, 0, SCREEN.width, SCREEN.height);
  drawFindMarks(s, page, marks, bodyTop);
  return s.tiles();
}

// Font comparison: every small font on one screen, one line each, drawn in that font: its name and cell, a
// sample sentence, look-alike characters, brackets and operators, box drawing
// and a Braille spinner frame.
export const FONT_SAMPLE = 'Quick brown fox 0O1lI| {}[] -> != ─┼─ ⠋';
export const FONT_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ abcdefghijklmnopqrstuvwxyz 0123456789';
// Japanese mode shows kana, kanji and full-width punctuation on the second line instead.
export const FONT_SAMPLE_JA = 'あいうえお アイウエオ 日本語の表示、漢字。「東雲」 ABC abc 0123';
// The sample in the interface language (2026-11-30): the language's own letters, then the same
// look-alikes, brackets, box drawing and Braille as English. Every glyph is in every reader font's
// table except Cronyx 17, which has printable ASCII only (its row draws the accents with the phone's
// fallback font). No Œ œ Ÿ, curly quotes or dashes: Sony 8x16 and Scientifica lack them. Chinese and
// Korean draw from the shared 12x12 CJK table; the Simplified and Korean sentences are the ones the
// glyph worker checked in every reader font when it added those glyphs (1.0.117).
const FONT_SAMPLE_TAIL = ' 0O1lI| {}[] -> != ─┼─ ⠋';
export const FONT_SAMPLES: Readonly<Partial<Record<Lang, string>>> = {
  ja: FONT_SAMPLE_JA,
  'zh-Hant': '繁體中文的顯示，漢字。「臺灣」 ABC abc 0123',
  'zh-Hans': '我们明天去哪里吃饭？记得带伞，天气预报说会下雨。',
  ko: '내일 회의는 오후 3시예요. 늦지 마세요 ㅋㅋ',
  fr: `Ça va ? Déjà Noël !${FONT_SAMPLE_TAIL}`,
  de: `Schöne Grüße, Bär${FONT_SAMPLE_TAIL}`,
  it: `Perché è già lì?${FONT_SAMPLE_TAIL}`,
  es: `¿Qué pasó? ¡Mañana!${FONT_SAMPLE_TAIL}`,
};
// selected: the row marked '>' (Eugene, 2026-11-27: choose directly on the comparison pages).
// nativeRow: leave the top NATIVE_COMPARE_ROW px free for Native text, which the glasses draw in
// their own font in a text container above these tiles (the tiles cannot draw that font).
// Eugene, 2026-11-29: "narrow [the gap] between native text and the first font in the list so that
// the gap between the two rows is the same as the other gaps". Native's letters end at y 23
// (NATIVE_LETTER_ROWS, measured in the official simulator's capture
// store/screenshots/native/18-compare-fonts.png). Measured between the letters of two rows (name and
// "Quick brown fox"), the pixel fonts sit 3-10 px apart on page 1 (median 7.5) and 4-5 px on page 2
// (median 5); with 30 px here Native's gap was 14 and 12 px. 23 makes it 7 and 5. The glasses' text
// container for Native (y 2-29) is transparent, so it may reach over the first row's top.
export const NATIVE_COMPARE_ROW = 23;
export const NATIVE_LETTER_ROWS: [number, number] = [8, 23];
// The bottom row of Compare fonts ('Swipe to choose, ...' and the page number) and its rule: Terminus
// 6x12 (Eugene, 2026-11-29: Scientifica 5x11 "looks too small compared to the rest").
export const COMPARE_BACK_FONT: FineFont = 'terminus';
// The sample sentence every row of Compare fonts shows.
export const fontSample = () => FONT_SAMPLES[getLang()] ?? FONT_SAMPLE;
// Native text: the glasses' own proportional font, measured on the official simulator's native
// renderer (2026-11-28, store/screenshots/native/05-coding-native.png and 18-compare-fonts.png):
// lines 27 px apart, capitals 16 px tall, x-height 11 px, 21 px from ascender to descender; letters
// 4-17 px wide, 9.8 px on average for a-z (GLASS_ADVANCE in text.ts). Labelled like the pixel fonts'
// cells: about 10 px per letter, 27 px per line. 'Font: Native ~10x27' is 175 px wide in the glasses
// menu; 'Font: Native text ~10x27' (213 px) would pass the ~210 px a menu row shows.
export const NATIVE_SIZE = '~10x27';
// Largest first, as Compare fonts lists them under Native text (Eugene, 2026-11-27).
export const FONTS_BY_SIZE: FineFont[] = [...FINE_FONTS].reverse();
// Compare fonts holds more fonts than one screen (22 since 2026-11-29): they go on pages, every
// page under the Native row (the reference stays on screen) and above the rule and the back row.
// The back row is drawn in COMPARE_BACK_FONT 8 px under the last row's gap, its line ending at
// least 2 px above the frame (Terminus's descenders reach its line's last row).
const COMPARE_GAP = 2;
const compareTop = (nativeRow: boolean) => TOP + (nativeRow ? NATIVE_COMPARE_ROW : 0);
const COMPARE_BOTTOM = SCREEN.height - FRAME - 2 - 8 - TABLES[COMPARE_BACK_FONT].height;
export function fontComparisonPages(nativeRow = true): FineFont[][] {
  const pages: FineFont[][] = [[]];
  let y = compareTop(nativeRow);
  for (const font of FONTS_BY_SIZE) {
    const step = fontHeight(font) + COMPARE_GAP;
    if (y + step > COMPARE_BOTTOM && pages[pages.length - 1].length) { pages.push([]); y = compareTop(nativeRow); }
    pages[pages.length - 1].push(font);
    y += step;
  }
  return pages;
}
// Where the glasses draw Native's row in Compare fonts (FINE_NATIVE_ROW in main.ts): '>' from x 4,
// the label from x 14 (store screenshot 18-compare-fonts: ink at 4-10 and from 14). The app passes
// the positions it computes; these are the same numbers.
export const COMPARE_MARKER_X = 4, COMPARE_LABEL_X = 14;
// Each font's label starts its ink at labelX, Native's left edge (Eugene, 2026-11-29: "the font
// names are not left aligned, make them all left aligned with native"); its '>' starts where
// Native's does, or further left when that would come within 3 px of the label (as Native's does).
export function compareLabel(font: FineFont, labelX = COMPARE_LABEL_X, markerX = COMPARE_MARKER_X) {
  const label = fineLabel(font);
  const labelAt = labelX - (inkSpan(font, label[0])?.[0] ?? 0);
  const [markLeft, markRight] = inkSpan(font, '>') ?? [0, 0];
  // Never on the frame: a wide '>' (Charter's is 11 px) starts at x 2 and comes closer to its label.
  const markerAt = Math.max(FRAME + 1 - markLeft, Math.min(markerX - markLeft, labelX - 4 - markRight));
  return { label, labelAt, markerAt, end: labelAt + fineCells(label, font) * unitOf(font) };
}
// sampleX: where every row's sample sentence starts, so "Quick" lines up down the page (Eugene,
// 2026-11-28); the app passes the x where the glasses draw Native text's sentence. The sentence never
// starts left of the end of any row's label plus two spaces, on any page, so it stays put from page
// to page. The app moves Native's sentence right until it starts there too (main.ts, compareGap).
export const compareSampleStart = (labelX = COMPARE_LABEL_X, markerX = COMPARE_MARKER_X) =>
  Math.max(...FONTS_BY_SIZE.map(font => compareLabel(font, labelX, markerX).end + fineCells('  ', font) * unitOf(font)));
export function renderFontComparison(level = INK_MAX, selected = -1, nativeRow = false, sampleX = 0,
  labelX = COMPARE_LABEL_X, markerX = COMPARE_MARKER_X): number[][] {
  const s = new Surface(FINE_FONTS[0], inkByte(level));
  s.frame();
  const pages = fontComparisonPages(nativeRow);
  // The page with the marked font; Native (selected -1) and anything else show the first.
  const page = Math.max(0, pages.findIndex(fonts => fonts.includes(FONTS_BY_SIZE[selected])));
  const x0 = Math.max(compareSampleStart(labelX, markerX), sampleX);
  let y = compareTop(nativeRow);
  for (const font of pages[page]) {
    s.font = font;
    const layout = fineLayout(font);
    const { label, labelAt, markerAt } = compareLabel(font, labelX, markerX);
    if (font === FONTS_BY_SIZE[selected]) s.text('>', markerAt, y, Infinity);
    s.text(label, labelAt, y, Infinity);
    // The sentence's first ink at x0, as the label's (Pixellari's 'Q' starts 2 px into its advance).
    const sample = fontSample(), sampleAt = x0 - (inkSpan(font, sample[0])?.[0] ?? 0);
    s.text(sample, sampleAt, y, Math.max(0, Math.floor((layout.textX + layout.textWidth - sampleAt) / unitOf(font))));
    y += fontHeight(font) + COMPARE_GAP;
  }
  s.font = COMPARE_BACK_FONT;
  const back = fineLayout(s.font), unit = unitOf(s.font);
  s.rect(back.textX, y + 2, back.textWidth, 1);
  // 'Swipe to choose, ...' with its first ink where the font names' is (labelX, Eugene 2026-11-29:
  // "make the 'swipe' left aligned with the font names") and, when there is more than one page, the
  // page number on the right.
  const where = pages.length > 1 ? `${page + 1}/${pages.length}` : '';
  const whereX = back.textX + (back.columns - fineCells(where, s.font)) * unit;
  const message = t('compareBack');
  const messageX = labelX - (inkSpan(s.font, message[0])?.[0] ?? 0);
  s.text(message, messageX, y + 8, Math.max(0, Math.floor((whereX - messageX) / unit) - 1));
  s.text(where, whereX, y + 8, fineCells(where, s.font));
  return s.tiles();
}

// A page of text with only the frame: no divider and no status row (the AI Readout page; its
// caption goes in the bottom-right corner like a picture's, Eugene 2026-11-27).
export function renderTextPage(page: ReaderPage, font: FineFont, level = INK_MAX): number[][] {
  const s = new Surface(font, inkByte(level));
  s.frame();
  drawTurnRows(s, page, TOP, 'none');
  return s.tiles();
}

// ---- Module lists and pickers in a pixel font (Eugene, 2026-11-30: "the main menu also gets the
// same option of fonts as the sessions themselves, not just the Native font") ----
// The list uses the reader's four 288x144 tiles over one blank text container that takes the swipes.
// A tile is sent again only when its pixels change, so a cursor move costs as many tile uploads as
// tiles it touches. Rows are laid out outwards from the screen's middle line (y 144, where the top
// tiles end and the bottom tiles begin): as many whole rows as fit above it, the same number below.
// No row crosses y 144, so a row's '>' lies in one tile: a move within a half sends one tile, a move
// across the middle sends two (the row left and the row reached). Only '>' and the busy rows' moving
// dot change on a move or an animation frame, and both are in the gutter (x < 288): only the two left
// tiles ever change then. (1.0.10 drew the session list as four tiles and sent all four, one after
// the other, on every move; Eugene rejected it as too slow. docs/books-rendering-investigation.md.)
const LIST_MARGIN = 2; // at least 2 px above the first row and below the last
// A row of a module list (SessionColumns' fields) or of a picker (`title` only).
// rightFit: the parts of a '[repo/worktree/Agent]' right label (session-list.ts RightFit); the label is
// fitted again in this font's widths, within the native right column's room (RIGHT_LABEL_ROOM), so a
// narrow pixel font shows more of the worktree's name than native text can.
export type FineListRow = { title: string; marker?: string; right?: string; busy?: boolean; heading?: boolean;
  preserveSuffix?: boolean; titleSuffix?: string; rightFit?: { parts: string[]; keep: string } };
// session-list.ts RIGHT_ROOM: the native right column (248 px) less nativeRight's 6 px slack.
export const RIGHT_LABEL_ROOM = 242;
// head: row 0 of a module list ('[Coding]' left, 'HUD Desk 1.0.x' centred, the count right).
// items: a picker (Filter by Agent, Workspace, Label, Network): each row is one text after the
// cursor, with no marker or right column, as the native picker shows it.
export type FineList = { head?: { button: string; title: string; count: string }; rows: FineListRow[]; items?: boolean };
export function fineListLayout(font: FineFont) {
  const line = fontHeight(font);
  const perHalf = Math.floor((SCREEN.height / 2 - LIST_MARGIN) / line);
  const { textX, textWidth } = fineLayout(font);
  // One gutter cell: a monospace cell, or the widest gutter character of a proportional font, so
  // '>' and every mark sit in a column of their own.
  const cell = isProportional(font) ? Math.max(...[...'>/-?*0'].map(c => cellWidth(c, font))) : unitOf(font);
  const space = fineMeasure(font)(' ');
  const markerX = textX + cell;
  return {
    line, rows: 2 * perHalf, top: SCREEN.height / 2 - perHalf * line, cell, space, cursorX: textX, markerX,
    // Module rows: titles after the cursor cell, the mark cell and one cell of space (the moving dot
    // runs over the mark cell and half the next). Picker rows: '> [x] Name', as the native picker.
    titleX: markerX + 2 * cell, itemX: markerX + space,
    // Right column: the last ink column of every right label is right - 1.
    right: textX + textWidth,
  };
}
// '…' where the font has it; three dots where it does not (Sony 8x16, Cronyx 17).
const ellipsisFor = (font: FineFont) => missingGlyphs('…', font).length ? '...' : '…';
// A row title cut to `maxWidth` pixels with '…', keeping a ' · handle' suffix (Coding rows; unless
// preserveSuffix is false) and `keep` (a Chat row's '{3}') whole, as session-list.ts menuTitle does
// for native text. No byte limit: that is a native text container's, not a pixel font's.
export function fineListTitle(text: string, maxWidth: number, font: FineFont, preserveSuffix = true, keep = ''): string {
  const unit = unitOf(font);
  const width = (value: string) => fineCells(value, font) * unit;
  const cut = preserveSuffix ? text.lastIndexOf(' · ') : -1;
  const suffix = (cut > 0 ? text.slice(cut) : '') + keep;
  const head = cut > 0 ? text.slice(0, cut) : text;
  if (width(head + suffix) <= maxWidth) return head + suffix;
  const dots = ellipsisFor(font);
  const room = maxWidth - width(dots + suffix);
  // Whole code points from the start while they fit (one pass: prefix widths add up).
  const chars = Array.from(head);
  let used = 0, n = 0;
  while (n < chars.length && used + cellWidth(chars[n], font) * unit <= room) used += cellWidth(chars[n++], font) * unit;
  return chars.slice(0, Math.max(1, n)).join('').trimEnd() + dots + suffix;
}
// The ink rows of a character relative to its row's top, [first, last]; null when blank or missing.
function inkRows(font: FineFont, ch: string): [number, number] | null {
  const code = ch.codePointAt(0) || 0;
  const g = propGlyph(font, code);
  const rows = g ? g.rows : glyph(font, code);
  if (!rows) return null;
  const first = rows.findIndex(row => row !== 0);
  if (first < 0) return null;
  const last = rows.length - 1 - [...rows].reverse().findIndex(row => row !== 0);
  const top = g ? TABLES[font].ascent - g.yo - g.h : 0;
  return [top + first, top + last];
}
// Draw `text` so that its last ink column is `right - 1` (the advance when the last character has no
// ink in the table). Returns the x where the text starts.
function drawRight(s: Surface, text: string, right: number, y: number): number {
  const unit = unitOf(s.font), chars = Array.from(text);
  const last = chars[chars.length - 1] ?? '';
  const width = fineCells(text, s.font) * unit;
  const span = last ? inkSpan(s.font, last) : null;
  const x = span ? right - 1 - span[1] - (width - cellWidth(last, s.font) * unit) : right - width;
  s.text(text, x, y, Infinity);
  return x;
}
// The busy row's moving dot (native text moves '·' through three cells): a 2x2 square on the
// minus sign's row, stepping over the mark cell and half the next in three frames.
export function fineListDot(font: FineFont, frame: number) {
  const L = fineListLayout(font), size = 2;
  const travel = Math.max(0, Math.round(1.5 * L.cell) - size);
  const step = [0, Math.round(travel / 2), travel][((frame % 3) + 3) % 3];
  const [first, last] = inkRows(font, '-') ?? [L.line >> 1, L.line >> 1];
  return { x: L.markerX + step, y: Math.round((first + last) / 2 - (size - 1) / 2), size };
}
// Everything that stays put while the cursor moves and the dots step: row 0, the rows' marks (not the
// busy rows' dots), titles and right labels. main.ts keeps it per screen and draws the cursor and dots
// over a copy (fineListTiles), so a move does not draw every row's text again.
export function fineListBase(list: FineList, font: FineFont, level = INK_MAX): Uint8ClampedArray {
  const s = new Surface(font, inkByte(level));
  const L = fineListLayout(font), unit = unitOf(font);
  const width = (text: string) => fineCells(text, font) * unit;
  const cells = (px: number) => Math.max(0, Math.floor(px / unit));
  let first = 0;
  if (list.head) {
    const { button, title, count } = list.head, y = L.top;
    s.text(button, L.titleX, y, cells(L.right - L.titleX));
    const countX = count ? drawRight(s, count, L.right, y) : L.right;
    // The version centred on the screen; moved right of the button, and left out rather than drawn
    // over the count when the row is too full (a long translated module name and count).
    const gap = 2 * L.space;
    const x = Math.max(Math.round((SCREEN.width - width(title)) / 2), L.titleX + width(button) + gap);
    if (x + width(title) + gap <= countX) s.text(title, x, y, Infinity);
    first = 1;
  }
  list.rows.forEach((row, i) => {
    const at = first + i;
    if (at >= L.rows) return; // page sizes follow fineListLayout().rows; never draw past the last row
    const y = L.top + at * L.line;
    // Section headings and paging cues ('v more below') flush left, with no cursor column.
    if (row.heading) { s.text(fineListTitle(row.title, L.right - L.cursorX, font, false), L.cursorX, y, cells(L.right - L.cursorX)); return; }
    if (list.items) { s.text(fineListTitle(row.title, L.right - L.itemX, font, false), L.itemX, y, cells(L.right - L.itemX)); return; }
    if (row.marker && !row.busy) s.text(row.marker, L.markerX + ((L.cell - width(row.marker)) >> 1), y, Infinity);
    const right = row.rightFit ? fitLabel(row.rightFit.parts, row.rightFit.keep, text => width(text) <= RIGHT_LABEL_ROOM) : row.right;
    const labelX = right ? drawRight(s, right, L.right, y) : L.right;
    const room = labelX - (right ? 2 * L.space : 0) - L.titleX;
    s.text(fineListTitle(row.title, room, font, row.preserveSuffix, row.titleSuffix), L.titleX, y, cells(room));
  });
  s.applyFallback();
  return s.pixels;
}
// The list screen: `base` (fineListBase of the same list) with the '>' on screen row `selected`
// (row 0 is the head when there is one) and the dot of every busy row at animation `frame`.
export function fineListTiles(list: FineList, font: FineFont, level: number, selected: number, frame = 0,
  base: Uint8ClampedArray = fineListBase(list, font, level)): number[][] {
  const s = new Surface(font, inkByte(level));
  s.pixels.set(base);
  const L = fineListLayout(font), first = list.head ? 1 : 0;
  const rowY = (at: number) => L.top + at * L.line;
  if (selected >= 0 && selected < L.rows && !list.rows[selected - first]?.heading) {
    s.text('>', L.cursorX + ((L.cell - fineCells('>', font) * unitOf(font)) >> 1), rowY(selected), Infinity);
  }
  if (!list.items) {
    const dot = fineListDot(font, frame);
    list.rows.forEach((row, i) => {
      if (row.busy && !row.heading && first + i < L.rows) s.rect(dot.x, rowY(first + i) + dot.y, dot.size, dot.size);
    });
  }
  return s.tiles();
}

// A caption in the bottom-right corner of a picture (2026-11-27: the viewer's view and position,
// "Zoom 2/4 · 1/3"), on a black box so it reads over any picture.
export function captionTiles(tiles: number[][], caption: string, font: FineFont, level = INK_MAX): number[][] {
  const s = new Surface(font, inkByte(level));
  FINE_TILES.forEach((tile, i) => {
    for (let y = 0; y < tile.height; y++) for (let x = 0; x < tile.width; x++)
      s.pixels[(tile.yPosition + y) * SCREEN.width + tile.xPosition + x] = tiles[i][y * tile.width + x];
  });
  const cw = unitOf(font), ch = fontHeight(font);
  const cells = Math.min(fineCells(caption, font), Math.floor((SCREEN.width - 8) / cw));
  // Inside the 1px frame, so a text page's border stays whole (Eugene, 2026-11-27).
  const w = cells * cw + 6, h = ch + 3, x = SCREEN.width - FRAME - w, y = SCREEN.height - FRAME - h;
  s.rect(x, y, w, h, 0);
  s.text(caption, x + 3, y + 2, cells);
  return s.tiles();
}

// AI Labels (Eugene, 2026-11-27): the local AI's reading of a chart drawn back onto the chart in
// Scientifica 5x11. The bridge sends the picture with the original words cleared and, per label,
// its text, role, alignment and anchor in screen pixels: x is the left edge, the centre or the right
// edge as `align` says; y is the vertical centre of the printed line.
export type ChartLabel = { text: string; role: string; align: 'left' | 'center' | 'right'; x: number; y: number };
// Scientifica 5x11 for every label, whatever the reader's own font (Eugene's choice for AI Labels).
export type PlacedLabel = ChartLabel & { left: number; top: number; width: number };
export const LABEL_FONT: FineFont = 'scientifica';
// Who wins where two labels would overlap (Eugene's order: title > annotations > axis titles >
// legend > ticks; subtitles with the title, sources and data labels before the ticks).
const LABEL_PRIORITY: Record<string, number> = {
  title: 0, subtitle: 1, annotation: 2, 'axis-title': 3, legend: 4, source: 5, 'data-label': 6, 'x-tick': 7, 'y-tick': 7, other: 8,
};
// The label's box with its 1px halo, for overlap tests: [x0, y0, x1, y1) in screen pixels.
// Row 0 of a Scientifica cell is never inked, so the box starts at row 1 (the halo of row 2's caps)
// and ends below the last row (the halo of descenders).
const labelBox = (l: PlacedLabel): [number, number, number, number] =>
  [l.left - 1, l.top + 1, l.left + l.width + 1, l.top + TABLES[LABEL_FONT].height + 1];
const overlaps = (a: number[], b: number[], gap = 0) => a[0] < b[2] + gap && b[0] < a[2] + gap && a[1] < b[3] && b[1] < a[3];

// Where each label goes, or not at all: labels wider than the screen are left out (never cut, so a
// number is never shown in part); notes close to a tick row step away from it; ticks that would
// collide are thinned; then labels are placed by priority, and a label that would cover one already
// placed moves up to 3px or is left out.
export function placeLabels(labels: ChartLabel[]): PlacedLabel[] {
  const cw = unitOf(LABEL_FONT), { ascent } = TABLES[LABEL_FONT];
  const sized: PlacedLabel[] = [];
  for (const label of labels) {
    const width = fineCells(label.text, LABEL_FONT) * cw;
    if (!width || width > SCREEN.width - 2 * FRAME - 2) continue;
    const anchor = label.align === 'left' ? label.x : label.align === 'right' ? label.x - width : Math.round(label.x - width / 2);
    // Centre the capital height (rows 2..ascent-1) on y; keep the cell on the screen.
    const left = Math.max(FRAME + 1, Math.min(SCREEN.width - FRAME - 1 - width, anchor));
    const top = Math.max(0, Math.min(SCREEN.height - TABLES[LABEL_FONT].height, Math.round(label.y - (ascent + 1) / 2)));
    sized.push({ ...label, left, top, width });
  }
  const isTick = (l: ChartLabel) => l.role === 'x-tick' || l.role === 'y-tick';
  const fits = (l: PlacedLabel) => l.top >= 0 && l.top + TABLES[LABEL_FONT].height <= SCREEN.height;
  // Make room for ticks: an axis title or note printed close under a row of ticks (closer than the
  // 11px cell) moves up to 4px away from them when that clears every tick (the month-and-year title
  // under the dates of a real chart covered three of them).
  const ticksAll = sized.filter(isTick);
  const others = sized.filter(l => !isTick(l)).map(l => {
    const hit = ticksAll.filter(t => overlaps(labelBox(t), labelBox(l)));
    if (!hit.length) return l;
    const away = l.top >= hit[0].top ? 1 : -1;
    for (let d = 1; d <= 4; d++) {
      const moved = { ...l, top: l.top + away * d };
      if (fits(moved) && !ticksAll.some(t => overlaps(labelBox(t), labelBox(moved)))) return moved;
    }
    return l;
  });
  // Thin a run of ticks (sorted along its axis): keep each tick that clears the ones kept so far;
  // the last tick (often the full end date) wins over the one before it when only that one blocks it.
  const thin = (ticks: PlacedLabel[]) => {
    const kept: PlacedLabel[] = [];
    for (const t of ticks) if (!kept.some(k => overlaps(labelBox(k), labelBox(t), 2))) kept.push(t);
    const last = ticks[ticks.length - 1];
    if (last && !kept.includes(last)) {
      const blocking = kept.filter(k => overlaps(labelBox(k), labelBox(last), 2));
      if (blocking.length === 1 && blocking[0] !== kept[0]) kept.splice(kept.indexOf(blocking[0]), 1, last);
    }
    return kept;
  };
  const xTicks = thin(sized.filter(l => l.role === 'x-tick').sort((a, b) => a.left - b.left));
  const yTicks = thin(sized.filter(l => l.role === 'y-tick').sort((a, b) => a.top - b.top));
  const candidates = others.concat(xTicks, yTicks)
    .map((label, order) => ({ label, order }))
    .sort((a, b) => (LABEL_PRIORITY[a.label.role] ?? 8) - (LABEL_PRIORITY[b.label.role] ?? 8) || a.order - b.order);
  const placed: PlacedLabel[] = [];
  const free = (label: PlacedLabel) => !placed.some(p => overlaps(labelBox(p), labelBox(label)));
  for (const { label } of candidates) {
    if (free(label)) { placed.push(label); continue; }
    // A line of a note stacked closer than 11px under the one above (two lines 28px apart at 0.4x)
    // moves down or up by up to 3px rather than being left out. Ticks stay on their tick.
    if (isTick(label)) continue;
    const moved = [1, -1, 2, -2, 3, -3].map(dy => ({ ...label, top: label.top + dy })).find(l => fits(l) && free(l));
    if (moved) placed.push(moved);
  }
  return placed;
}

// The picture (screen bytes, 576x288) with the labels: each letter in `ink`, and every pixel next
// to a letter in `background` (a 1px halo), so gridlines and series lines under a label do not
// touch its letters. Bytes are already scaled to the reader's brightness.
export function labelTiles(picture: ArrayLike<number>, labels: ChartLabel[], ink: number, background: number): number[][] {
  const mask = new Surface(LABEL_FONT, 255);
  for (const label of placeLabels(labels)) mask.text(label.text, label.left, label.top, Infinity);
  mask.applyFallback();
  const s = new Surface(LABEL_FONT, ink);
  for (let i = 0; i < s.pixels.length; i++) s.pixels[i] = picture[i];
  const { width, height } = SCREEN;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    if (!mask.pixels[y * width + x]) continue;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) s.set(x + dx, y + dy, background);
  }
  for (let i = 0; i < s.pixels.length; i++) if (mask.pixels[i]) s.pixels[i] = ink;
  return s.tiles();
}

// Usage page drawn as bars (Eugene, 2026-11-27: "fix the usage bars as drawing code"). Title on the
// left and the reset mode on the right over a thin rule; per provider a name row, then one row per
// window: label, an outlined bar (dotted track, solid fill for the used share), the percent and the
// reset time. A provider with no windows shows `none` under its name.
export type UsageBar = { label: string; percent: number; reset: string };
export type UsageGroup = { name: string; bars: UsageBar[] };
export type UsagePage = { title: string; reset: string; groups: UsageGroup[]; note: string; none: string };
export const usagePercent = (value: number) => `${Math.round(Math.min(100, Math.max(0, value)) * 10) / 10}%`;
export function renderUsagePage(page: UsagePage, readerFont: FineFont, level = INK_MAX): number[][] {
  const bottom = SCREEN.height - FRAME - 2;
  const bars = page.groups.reduce((count, group) => count + group.bars.length, 0);
  const rows = 1 + page.groups.length + bars + page.groups.filter(group => !group.bars.length).length + Number(!!page.note);
  const fits = (font: FineFont, barGap: number, groupGap: number) =>
    TOP + 4 + rows * fontHeight(font) + bars * barGap + page.groups.length * groupGap <= bottom;
  // Columns of label, bar, percent and reset time: in a monospace font (gridFont).
  const preferred = gridFont(readerFont);
  const compact = !fits(preferred, 5, 4);
  const barGap = compact ? 2 : 5, groupGap = compact ? 2 : 4;
  const font = compact ? fitting(readerFont, font => fits(font, barGap, groupGap)) : preferred;
  const s = new Surface(font, inkByte(level));
  s.frame();
  const cw = unitOf(font), ch = fontHeight(font);
  const { columns, textX } = fineLayout(font);
  const dim = Math.max(inkByte(1), Math.round(s.ink * 0.3 / 17) * 17);
  let y = TOP;
  const resetCells = Math.max(0, Math.min(fineCells(page.reset, font), columns - fineCells(page.title, font) - 1));
  s.text(page.title, textX, y, columns - resetCells - 1);
  s.text(page.reset, textX + (columns - resetCells) * cw, y, resetCells);
  y += ch + 1;
  s.rect(textX, y, columns * cw, 1, dim);
  y += 3;
  // Columns: one-cell indent, label, bar, percent ('100%' right-aligned in 6 cells), reset time.
  const labelCells = Math.max(2, ...page.groups.flatMap(g => g.bars.map(b => fineCells(b.label, font)))) + 1;
  const pctCells = 5;
  const available = columns - 1 - labelCells - pctCells;
  const resetNeeded = Math.max(0, ...page.groups.flatMap(g => g.bars.map(b => fineCells(b.reset, font))));
  const barCells = Math.max(10, Math.min(Math.floor(available * 0.55), available - 1 - resetNeeded));
  const resetX = textX + (1 + labelCells + barCells + pctCells + 1) * cw;
  const resetRoom = Math.max(0, columns - (1 + labelCells + barCells + pctCells + 1));
  // Keep the bar rows distinct even when the two Antigravity pools need compact spacing.
  const row = (draw: () => void, step = ch) => { if (y + ch > bottom) return false; draw(); y += step; return true; };
  for (const group of page.groups) {
    if (!row(() => s.text(group.name, textX, y, columns))) break;
    if (!group.bars.length && !row(() => s.text(page.none, textX + cw, y, columns - 1))) break;
    for (const bar of group.bars) {
      const drawn = row(() => {
        s.text(bar.label, textX + cw, y, labelCells - 1);
        // The bar: 1px outline, a dotted track (every other pixel at the rule level) and the used
        // share filled solid, one pixel inside the outline.
        const bx = textX + (1 + labelCells) * cw, bw = barCells * cw - cw, by = y + 1, bh = Math.max(6, ch - 1);
        s.rect(bx, by, bw, 1); s.rect(bx, by + bh - 1, bw, 1); s.rect(bx, by, 1, bh); s.rect(bx + bw - 1, by, 1, bh);
        s.pattern(bx + 2, by + 2, bw - 4, bh - 4, dim, (px, py) => (px + py) % 2 === 0);
        const fill = Math.round((bw - 4) * Math.min(100, Math.max(0, bar.percent)) / 100);
        if (fill > 0) s.rect(bx + 2, by + 2, fill, bh - 4);
        const pct = usagePercent(bar.percent);
        const pc = Math.min(fineCells(pct, font), pctCells);
        s.text(pct, textX + (1 + labelCells + barCells + pctCells - pc) * cw, y, pc);
        s.text(bar.reset, resetX, y, resetRoom);
      }, ch + barGap);
      if (!drawn) break;
    }
    y += groupGap;
  }
  if (page.note) row(() => s.text(page.note, textX, y, columns));
  return s.tiles();
}

// The keys page (Eugene, 2026-11-27: "can you fit everything there? If not make it rendered image
// page"): every key in two columns in the pixel font, a heading row per group ('# Group') with a
// thin rule under it, then 'action<TAB>keys' rows with the keys at the right of the column. A sub-label ('## Go
// to', the voice page since 2026-12-18) is a dimmer line with no rule. A heading or sub-label never ends a column.
// Screens with a fixed number of rows draw in the reader's font when it fits, else in the largest
// smaller font that does (the Keys page needs lines of at most 14 px, so UW ttyp0 8x15 shows it
// in Misc Fixed 7x14). These screens are laid out in columns of cells
// (keys right-aligned, bars, label columns), so they draw in monospace fonts only: a proportional
// reader font starts from the largest monospace font no taller than it (UW ttyp0 8x15 for all 15).
const MONO_BY_SIZE = FONTS_BY_SIZE.filter(font => !isProportional(font));
export function fitting(font: FineFont, fits: (font: FineFont) => boolean): FineFont {
  const start = isProportional(font) ? MONO_BY_SIZE.findIndex(f => TABLES[f].height <= TABLES[font].height) : MONO_BY_SIZE.indexOf(font);
  return MONO_BY_SIZE.slice(Math.max(0, start)).find(fits) ?? MONO_BY_SIZE[MONO_BY_SIZE.length - 1];
}
// The monospace font a grid screen (Usage) draws in for this reader font.
export const gridFont = (font: FineFont) => fitting(font, () => true);
const keysPerColumn = (font: FineFont) => Math.floor((SCREEN.height - TOP - 4) / fontHeight(font));
// Leave the last slot empty when a heading needs to carry its first action into the next column.
const keysColumnBreak = (rows: readonly string[], capacity: number) => {
  let at = capacity;
  // Back off over a trailing heading and sub-label ('# A', '## B' at the column's foot move to the next column).
  while (at > 1 && /^##? /.test(rows[at - 1] ?? '')) at--;
  return at;
};
export const keysPageFont = (rows: readonly string[], font: FineFont) => fitting(font, f => {
  const capacity = keysPerColumn(f);
  const afterFirst = rows.slice(keysColumnBreak(rows, capacity));
  return afterFirst.length <= keysColumnBreak(afterFirst, capacity);
});
export function renderKeysPage(rows: string[], readerFont: FineFont, level = INK_MAX): number[][] {
  const font = keysPageFont(rows, readerFont);
  const s = new Surface(font, inkByte(level));
  s.frame();
  const cw = unitOf(font), ch = fontHeight(font);
  const { columns, textX } = fineLayout(font);
  const colCells = Math.floor((columns - 2) / 2);
  const perColumn = keysPerColumn(font);
  const columnBreak = keysColumnBreak(rows, perColumn);
  const rule = Math.max(inkByte(1), Math.round(s.ink * 0.3 / 17) * 17);
  for (const [i, line] of rows.entries()) {
    const sub = line.startsWith('## ');
    const heading = !sub && line.startsWith('# ');
    const col = i < columnBreak ? 0 : 1;
    const row = col === 0 ? i : i - columnBreak;
    if (row >= perColumn || ((heading || sub) && row === perColumn - 1)) break;
    const x = textX + col * (colCells + 2) * cw, y = TOP + row * ch;
    if (sub) {
      // Dimmer than the rows (60% ink), so it reads as a label of the group, not a command.
      s.text(line.slice(3), x, y, colCells, Math.max(inkByte(1), Math.round(s.ink * 0.6 / 17) * 17));
    } else if (heading) {
      s.text(line.slice(2), x, y, colCells);
      s.rect(x, y + ch - 1, colCells * cw, 1, rule);
    } else {
      const [action, keys = ''] = line.split('\t');
      const keyCells = Math.min(fineCells(keys), colCells);
      s.text(action, x, y, Math.max(0, colCells - keyCells - 1));
      s.text(keys, x + (colCells - keyCells) * cw, y, keyCells);
    }
  }
  return s.tiles();
}

// One row per option: its label on the left and the sample turn to the right, so every option
// fits the screen in every font (Departure 7x14 included). The gap between rows is 2px when it
// fits and shrinks (to 0 at worst) as the list grows; the back row below needs line + 10px.
export const BACKGROUND_GAP = 2;
const backgroundRoom = (font: FineFont) => {
  const line = fontHeight(font);
  const count = TURN_BACKGROUNDS.length + 1; // the Halo row, then every option
  return { count, room: SCREEN.height - 1 - TOP - count * line - 8 - line };
};
export const backgroundComparisonFont = (font: FineFont) => fitting(font, f => backgroundRoom(f).room >= 0);
export function backgroundGap(font: FineFont): number {
  const { count, room } = backgroundRoom(font);
  return Math.max(0, Math.min(BACKGROUND_GAP, Math.floor(room / count)));
}
export function backgroundComparisonLayout(font: FineFont) {
  const cell = unitOf(font);
  const { columns, textX, textWidth } = fineLayout(font);
  // One cell for the '>' of the selected row, the label, one cell of space.
  const labelCells = Math.max(...TURN_BACKGROUNDS.map(option => fineCells(turnBackgroundLabel(option), font))) + 2;
  // The Halo row's label runs across the sample column; only the option labels set the width.
  return { labelCells, sample: { textX: textX + labelCells * cell, textWidth: textWidth - labelCells * cell, columns: columns - labelCells } };
}
export function renderBackgroundComparison(readerFont: FineFont, level = INK_MAX, halo = false, selected = -1): number[][] {
  const font = backgroundComparisonFont(readerFont);
  const s = new Surface(font, inkByte(level));
  const { line, columns, textX, textWidth, rows } = fineLayout(font);
  const { labelCells, sample: region } = backgroundComparisonLayout(font);
  const [page] = readerPages(t('backgroundSample'), fineMeasure(font), region.textWidth, rows, Infinity);
  // The user's turn only: its first row. Dim replies shows the reply row, which it dims.
  const rowsOf = page.text.split('\n');
  const sample = { ...page, text: rowsOf[0], userTurns: page.userTurns.slice(0, 1) };
  const reply = { ...page, text: rowsOf.find((row, i) => i > 0 && row.trim()) ?? rowsOf[0], userTurns: [0] };
  const gap = backgroundGap(font);
  s.frame();
  let y = TOP;
  // Row 0: the Halo switch (a click toggles it on this page); rows 1.. the options.
  s.text(`${selected === 0 ? '>' : ' '}${t('backgroundHalo', t(halo ? 'backgroundHaloOn' : 'backgroundHaloOff'))}`, textX, y, columns);
  y += line + gap;
  for (const [i, option] of TURN_BACKGROUNDS.entries()) {
    s.text(`${i + 1 === selected ? '>' : ' '}${turnBackgroundLabel(option)}`, textX, y, labelCells);
    drawTurnRows(s, option === 'dimreplies' ? reply : sample, y, option, region, halo);
    if (option === 'tube') s.scanlines(region.textX, y, region.textWidth, line);
    y += line + gap;
  }
  s.rect(textX, y + 2, textWidth, 1);
  s.text(t('compareBack'), textX, y + 8, columns);
  return s.tiles();
}

// ---- Markdown tables ----
// A table is a run of '| ... |' rows whose second row is the '|---|:--:|' rule; that rule's colons
// set each column's alignment. Role prefixes ('> ', '/ ', two-space continuation) are kept.
// Anything else passes through unchanged.
type Align = 'left' | 'right' | 'center';
type MarkdownTable = { lines: string[]; prefixes: string[]; rows: string[][]; count: number; align: Align[] };
const TABLE_PREFIX = /^(?:[/>] | {2})/;
const sum = (values: readonly number[]) => values.reduce((n, v) => n + v, 0);

// Calls `layout` for every table of `text`. It returns one line for each line of the table, so the
// text keeps its line count: Chat's voice-note and PDF line indexes and the Reader's saved positions
// count the text's own lines (text.ts ROW_BREAK and NO_ROWS carry the extra rows inside a line).
function eachMarkdownTable(text: string, layout: (table: MarkdownTable) => string[]): string {
  const lines = text.split('\n');
  const prefix = (line: string) => TABLE_PREFIX.exec(line)?.[0] ?? '';
  const body = (line: string) => line.slice(prefix(line).length).trim();
  const isRow = (line: string) => /^\|.*\|$/.test(body(line));
  const out: string[] = [];
  for (let i = 0; i < lines.length;) {
    if (!isRow(lines[i])) { out.push(lines[i++]); continue; }
    let j = i;
    while (j < lines.length && isRow(lines[j])) j++;
    const block = lines.slice(i, j);
    const rows = block.map(line => body(line).slice(1, -1).split('|').map(cell => cell.trim()));
    i = j;
    if (block.length < 2 || !rows[1].every(cell => /^:?-+:?$/.test(cell))) { out.push(...block); continue; }
    const count = Math.max(...rows.map(row => row.length));
    const align = Array.from({ length: count }, (_, c): Align => {
      const rule = rows[1][c] ?? '';
      return rule.endsWith(':') ? (rule.startsWith(':') ? 'center' : 'right') : 'left';
    });
    out.push(...layout({ lines: block, prefixes: block.map(prefix), rows, count, align }));
  }
  return out.join('\n');
}

// A table that fits is padded so its columns line up in the small-text fonts (native text is
// proportional and cannot be padded to the pixel). In a proportional pixel font the padding is
// exact too: spaces, then 1 px hair spaces (fineBlank). Unchanged since 1.0.104.
function alignedRows({ prefixes, rows, count, align }: MarkdownTable, font?: FineFont): string[] {
  const dash = fineCells('-', font);
  const widths = Array.from({ length: count }, (_, c) =>
    Math.max(3 * dash, ...rows.filter((_, r) => r !== 1).map(row => fineCells(row[c] ?? '', font))));
  const blank = (units: number) => fineBlank(units, font);
  const pad = (cell: string, width: number, how: string) => {
    const gap = width - fineCells(cell, font);
    return how === 'right' ? blank(gap) + cell : how === 'center'
      ? blank(gap >> 1) + cell + blank(gap - (gap >> 1)) : cell + blank(gap);
  };
  // The rule row: as many dashes as fit the column, the rest blank.
  const rule = (width: number) => '-'.repeat(Math.floor(width / dash)) + blank(width % dash);
  return rows.map((cells, r) => {
    const row = r === 1 ? widths.map(rule) : widths.map((w, c) => pad(cells[c] ?? '', w, align[c]));
    return `${prefixes[r]}| ${row.join(' | ')} |`;
  });
}
// Every table padded, however wide (the layout before 2026-11-30; tests and previews compare with it).
export const alignMarkdownTables = (text: string, font?: FineFont) => eachMarkdownTable(text, table => alignedRows(table, font));

// ---- Tables fitted to the page (Eugene, 2026-11-30) ----
// "when I converted wills chat ... even when I used scientifica which is the smallest font the asci
// key tables still overflow". A Marker conversion of a slide deck had tables wider than the page in
// every font. Every table is fitted when the page is laid out, in the current font; the stored text
// is unchanged, so a font change fits it again. In order:
//  1. it fits: unchanged (pixel fonts: aligned as before; native text: as written);
//  2. '| a | b |' rows with each cell wrapped in its column: every column gets at least its longest
//     word (at most TABLE_WORD_CAP figures wide, so one long URL or number cannot take the page),
//     a column whose longest cell is no wider than that cap gets all of it when the rest still fit,
//     and the width left over is shared in proportion to the text each column still has to wrap;
//  3. the same with tight pipes, 'a|b' (fit.tight; a table of numbers, whose words cannot wrap, often
//     fits only so: '| ' and ' | ' take 3 units a column, '|' one);
//  4. one block per row: 'Header: value' rows, wrapped with a hanging indent under the value, a rule
//     (native text: a blank row) between blocks; the header and rule lines draw nothing.
export const TABLE_WORD_CAP = 12;
// Block labels line up when the widest 'Header: ' takes at most this share of the row.
const LABEL_SHARE = 0.4;

// How wide text is where the table is shown, and the width it must fit.
export type TableFit = {
  // Layout units: a monospace font's cells, else pixels (proportional pixel fonts, native text).
  width: (text: string) => number;
  // Blank `units` wide. Exact in a pixel font; native text has only its 5 px space, so the nearest
  // number of spaces: columns line up to within half a space, and never drift (rows pad to absolute
  // positions).
  blank: (units: number) => string;
  // A row's width in units, its role prefix included (the reader's wrap width).
  limit: number;
  // Units kept free for that rounding: one space in native text, none in a pixel font.
  slack: number;
  // The separator of the tight layout: '|' in a pixel font, whose glyph keeps 2-3 px from its
  // neighbours; ' |' in native text, whose '|' is 4 px wide (the space keeps a right-aligned
  // number off it).
  tight: string;
  // A pixel font: a table that fits is padded (alignedRows), and blocks are parted by a box-drawn
  // 1 px rule. Native text: a table that fits is shown as written (as before) and blocks are parted
  // by a blank row (the firmware font's box drawing is not verified).
  font?: FineFont;
};
export const pixelTableFit = (font: FineFont): TableFit => ({
  width: text => fineCells(text, font), blank: units => fineBlank(units, font), limit: fineLayout(font).columns, slack: 0, tight: '|', font,
});
export function nativeTableFit(measure: (text: string) => number, limit: number): TableFit {
  const space = measure(' ');
  return { width: measure, blank: units => ' '.repeat(Math.max(0, Math.round(units / space))), limit, slack: space, tight: ' |' };
}

export const fitMarkdownTables = (text: string, fit: TableFit) => eachMarkdownTable(text, table => fitTable(table, fit));

// A cell's text in fitted rows: '<br>' (Marker writes it for a line break inside a cell) starts a new
// row of the cell; runs of spaces close up. At least one part, maybe empty.
function cellParts(cell: string): string[] {
  const parts = cell.split(/<br\s*\/?>/i).map(part => part.replace(/\s+/g, ' ').trim()).filter(Boolean);
  return parts.length ? parts : [''];
}

// The rows of `text` within `width` units: words whole where they fit, a word wider than the column
// cut between characters. At least one row, maybe empty.
function wrapCell(text: string, width: number, w: (text: string) => number): string[] {
  const out: string[] = [];
  let row = '';
  for (const word of text.split(' ').filter(Boolean)) {
    const joined = row ? `${row} ${word}` : word;
    if (w(joined) <= width) { row = joined; continue; }
    if (row) out.push(row);
    row = '';
    for (const ch of word) {
      if (row && w(row + ch) > width) { out.push(row); row = ''; }
      row += ch;
    }
  }
  out.push(row);
  return out;
}

// Widths from `base` up to `full`: the room left is shared in proportion to `demand` (the text each
// column still has to wrap), a column never past its widest line; whole units, the last ones one at
// a time to the column with the most text left.
function shareWidths(base: readonly number[], full: readonly number[], demand: readonly number[], avail: number): number[] {
  const widths = [...base];
  const weight = (c: number) => Math.max(1, demand[c]);
  let room = avail - sum(widths);
  while (room > 0) {
    const open = widths.map((_, c) => c).filter(c => widths[c] < full[c]);
    if (!open.length) break;
    const total = sum(open.map(weight));
    let given = 0;
    for (const c of open) {
      const add = Math.min(Math.floor(room * weight(c) / total), full[c] - widths[c]);
      widths[c] += add;
      given += add;
    }
    if (!given) {
      const c = open.reduce((a, b) => weight(b) > weight(a) ? b : a);
      given = Math.min(1, full[c] - widths[c], room);
      widths[c] += given;
    }
    room -= given;
  }
  return widths;
}

function fitTable(table: MarkdownTable, fit: TableFit): string[] {
  const { lines, prefixes, rows, count } = table;
  const { width: w, limit } = fit;
  const columns = Array.from({ length: count }, (_, c) => c);
  const left = Math.max(...prefixes.map(w));
  const dash = w('-');
  const pipes = { start: w('| '), between: w(' | '), end: w(' |') };
  // 1. It fits. The widths alignedRows pads to: the longest cell, at least three dashes.
  const content = rows.filter((_, r) => r !== 1);
  const natural = columns.map(c => Math.max(3 * dash, ...content.map(row => w(row[c] ?? ''))));
  if (fit.font) {
    if (left + pipes.start + sum(natural) + (count - 1) * pipes.between + pipes.end <= limit) return alignedRows(table, fit.font);
  } else if (lines.every(line => w(line) <= limit)) return lines;
  const parts = rows.map(row => columns.map(c => cellParts(row[c] ?? '')));
  const bodyParts = parts.filter((_, r) => r !== 1);
  const room = limit - fit.slack - left;
  const cap = TABLE_WORD_CAP * w('0');
  // full: the column's widest line; word: its widest word, capped; whole: all of a short column.
  const widest = (c: number, of: (part: string) => number[]) => Math.max(dash, ...bodyParts.flatMap(row => row[c].flatMap(of)));
  const full = columns.map(c => widest(c, part => [w(part)]));
  const word = columns.map(c => Math.min(cap, widest(c, part => part.split(' ').map(w))));
  const whole = columns.map(c => full[c] <= cap ? full[c] : word[c]);
  const styles: Separators[] = [{ start: '| ', between: ' | ', end: ' |' }, { start: '', between: fit.tight, end: '' }];
  for (const sep of styles) {
    const avail = room - w(sep.start) - (count - 1) * w(sep.between) - w(sep.end);
    const base = sum(whole) <= avail ? whole : sum(word) <= avail ? word : null;
    if (!base) continue;
    const demand = columns.map(c => sum(bodyParts.map(row => Math.max(0, Math.max(...row[c].map(w)) - base[c]))));
    return gridRows(table, fit, parts, shareWidths(base, full, demand, avail), sep, left);
  }
  return blockRows(table, fit, parts, left, room);
}

type Separators = { start: string; between: string; end: string };
// 2 and 3: a table row is one line; its screen rows are joined by ROW_BREAK. Every row pads to the
// columns' absolute positions, so native text's rounded spaces never add up along a row.
function gridRows(table: MarkdownTable, fit: TableFit, parts: string[][][], widths: number[], sep: Separators, left: number): string[] {
  const { width: w, blank } = fit;
  const x: number[] = []; // where each column's text starts
  let at = left + w(sep.start);
  for (const width of widths) { x.push(at); at += width + w(sep.between); }
  const dash = w('-');
  return table.rows.map((_, r) => {
    const cells = r === 1 ? widths.map(width => ['-'.repeat(Math.max(1, Math.floor(width / dash)))])
      : widths.map((width, c) => parts[r][c].flatMap(part => wrapCell(part, width, w)));
    const height = Math.max(...cells.map(rows => rows.length));
    const segments: string[] = [];
    for (let k = 0; k < height; k++) {
      // The first row keeps the line's role prefix; the rows under it start blank as wide.
      let row = k ? blank(w(table.prefixes[r])) : table.prefixes[r];
      const padTo = (target: number) => { row += blank(target - w(row)); };
      padTo(left);
      row += sep.start;
      widths.forEach((width, c) => {
        if (c) { padTo(x[c - 1] + widths[c - 1]); row += sep.between; }
        const text = cells[c][k] ?? '';
        const free = width - w(text);
        const how = r === 1 ? 'left' : table.align[c];
        padTo(x[c] + (how === 'right' ? free : how === 'center' ? Math.floor(free / 2) : 0));
        row += text;
      });
      if (sep.end) { padTo(x[x.length - 1] + widths[widths.length - 1]); row += sep.end; }
      segments.push(sep.end ? row : row.trimEnd());
    }
    return segments.join(ROW_BREAK);
  });
}

// 4: one block per table row. 'Header: value', the values lined up when the labels are short
// (LABEL_SHARE), else each under its own label's end; a label wider than that share takes rows of
// its own and its value goes under it, two spaces in. An empty header cell (a row-title column)
// shows its value alone at the left; an empty value is left out.
function blockRows(table: MarkdownTable, fit: TableFit, parts: string[][][], left: number, room: number): string[] {
  const { width: w, blank } = fit;
  const labels = parts[0].map(cell => { const name = cell.filter(Boolean).join(' '); return name ? `${name}: ` : ''; });
  const hangCap = Math.floor(room * LABEL_SHARE);
  const widestLabel = Math.max(0, ...labels.map(w));
  const rule = fit.font ? '─'.repeat(Math.max(1, Math.floor(room / w('─')))) : '';
  return table.rows.map((_, r) => {
    const prefix = table.prefixes[r];
    // The header and rule lines draw nothing: their names head every block. A role marker ('/ ', '> ')
    // keeps a row (the rule) so the turn still starts on this line.
    if (r < 2) return /^[/>] /.test(prefix) ? prefix + rule : NO_ROWS;
    const segments: string[] = [];
    const start = () => segments.length ? blank(w(prefix)) : prefix;
    const put = (text: string, indent: number, label = '') => {
      let row = start();
      row += blank(left - w(row)) + label;
      row += blank(left + indent - w(row)) + text;
      segments.push(row);
    };
    if (r > 2) put(rule, 0);
    parts[r].forEach((cell, c) => {
      const values = cell.filter(Boolean);
      if (!values.length) return;
      let label = labels[c];
      let hang = !label ? 0 : widestLabel <= hangCap ? widestLabel : w(label) <= hangCap ? w(label) : -1;
      if (hang < 0) {
        for (const row of wrapCell(label.trim(), room, w)) put(row, 0);
        label = '';
        hang = w('  ');
      }
      values.flatMap(value => wrapCell(value, room - hang, w)).forEach((text, k) => put(text, hang, k ? '' : label));
    });
    // A row with no values at all: one blank row.
    if (!segments.length) segments.push(prefix);
    return segments.join(ROW_BREAK);
  });
}
