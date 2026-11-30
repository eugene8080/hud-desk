// Font ladder review page (run by hand): pixel fonts that step from Scientifica 5x11 up to the
// glasses' native text (~10x27), one pixel of capital height at a time, drawn at their own pixel
// grid next to captures of the native renderer.
//
//   node scripts/font-ladder.mjs   ->   .local/font-ladder/font-ladder.html (self-contained)
//
// Eugene, 2026-11-28: 'I want some pixel fonts with character width and character height to fill
// the gap all the way from Scientifica to the native even text ... pixel by pixel ... and the total
// character width should also be relatively smooth going up as well.'
//
// Inputs (downloaded release files, unpacked under .local/font-ladder/dl/; nothing is executed):
//   ucs/            Misc Fixed 6x10 ... 10x20  (public domain)  .local/ucs-fonts/ucs-fonts.tar.gz,
//                   Markus Kuhn's ucs-fonts (https://www.cl.cam.ac.uk/~mgk25/ucs-fonts.html)
//   terminus/x/terminus-font-4.49.1/ter-uNNn.bdf  Terminus 4.49.1 (SIL OFL 1.1, Dimitar Zhekov),
//                   https://sourceforge.net/projects/terminus-font/files/terminus-font-4.49/
//   ttyp0/x/uw-ttyp0-2.1/  UW ttyp0 2.1 (ttyp0 License: MIT-style, rename if modified; Uwe
//                   Waldmann), https://people.mpi-inf.mpg.de/~uwe/misc/uw-ttyp0/
//   spleen/x/spleen-2.1.0/ Spleen 2.1.0 (BSD-2-Clause, Frederic Cambus), github.com/fcambus/spleen
//   tamzen/         Tamzen (Tamsyn licence: free use, Scott Fial / Suraj Kurapati),
//                   github.com/sunaku/tamzen-font (bdf/)
//   sony/           Sony 8x16 and 12x24 (Sony X11 licence: permissive with notice),
//                   gitlab.freedesktop.org/xorg/font/sony-misc
//   .local/fonts/gohufont-uni-14.bdf  GohuFont 14 (WTFPL)
// Fonts already in the app come from app/src/fonts/glyphs.ts. The native captures are the store
// screenshots of the official simulator's native renderer (store/screenshots/05-coding-native.png, 26-compare-fonts.png).
//
// Metrics are counted on the bitmaps: cap height = rows of ink in 'H', x-height = 'x', span = top
// of 'd' (or 'H') to the bottom of 'g', advance = the font's single ASCII cell width.
import vm from 'node:vm';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const LOCAL = path.join(REPO, '.local');
const DL = path.join(LOCAL, 'font-ladder', 'dl');
const OUT = path.join(LOCAL, 'font-ladder', 'font-ladder.html');

// ---- Readers -----------------------------------------------------------------------------------
// Every font comes out as { width, height, ascent, glyphs: Map<code, rows[]> }: rows run top to
// bottom over the whole cell, bit (width-1) = the leftmost pixel. Only printable ASCII is kept.

// Place one BDF bitmap (BBX w h xoff yoff, rows packed to whole bytes) into a cell whose baseline
// is `ascent` rows from the top. Pixels outside the cell are counted, not drawn.
function placeGlyph(cell, { w, h, xo, yo, rows, adv }, ascent, stats) {
  const top = ascent - (yo + h);              // cell row of the bitmap's first row
  const byteBits = Math.ceil(w / 8) * 8;
  rows.forEach((value, r) => {
    const y = top + r;
    const bits = value >> (byteBits - w);     // the glyph's own w pixels, left-aligned
    for (let b = 0; b < w; b++) {
      if (!(bits & (1 << (w - 1 - b)))) continue;
      const x = xo + b;
      if (y < 0 || y >= cell.length || x < 0 || x >= adv) { stats.clipped++; continue; }
      cell[y] |= 1 << (adv - 1 - x);
    }
  });
}

// Generic BDF parse: glyph records keyed by ENCODING (or by name when byName is set).
function parseBdf(file, { byName = false } = {}) {
  const lines = readFileSync(file, 'latin1').split(/\r?\n/);
  const prop = key => {
    const line = lines.find(l => l.startsWith(key + ' '));
    return line === undefined ? undefined : parseInt(line.split(/\s+/)[1], 10);
  };
  const records = new Map();
  for (let i = 0; i < lines.length; i++) {
    if (!lines[i].startsWith('STARTCHAR')) continue;
    const name = lines[i].split(/\s+/)[1];
    const g = { name, code: undefined, adv: undefined, w: 0, h: 0, xo: 0, yo: 0, rows: [] };
    for (i++; i < lines.length && !lines[i].startsWith('ENDCHAR'); i++) {
      const p = lines[i].trim().split(/\s+/);
      if (p[0] === 'ENCODING') g.code = parseInt(p[1], 10);
      else if (p[0] === 'DWIDTH') g.adv = parseInt(p[1], 10);
      else if (p[0] === 'BBX') [g.w, g.h, g.xo, g.yo] = p.slice(1, 5).map(Number);
      else if (p[0] === 'BITMAP') {
        // A row is w pixels padded to whole bytes; some fonts pad further (Bitstream Charter writes
        // 8 px rows as 16 bits, '3c00'), so drop the extra low-order bytes. Until 2026-11-29 they were
        // kept, which drew 11 of Charter's ASCII glyphs wrong on this page.
        const bytes = Math.ceil(g.w / 8);
        for (i++; i < lines.length && !lines[i].startsWith('ENDCHAR'); i++) {
          const hex = lines[i].trim(), extra = Math.max(0, hex.length / 2 - bytes);
          g.rows.push(parseInt(hex.slice(0, hex.length - 2 * extra), 16));
        }
        break;
      }
    }
    records.set(byName ? name : g.code, g);
  }
  return { ascent: prop('FONT_ASCENT'), descent: prop('FONT_DESCENT'), records };
}

// Build the cell font from records already keyed by Unicode code point.
function cellFont(records, ascent, descent, label) {
  const height = ascent + descent;
  const glyphs = new Map();
  const advances = new Set();
  const stats = { clipped: 0 };
  for (const [code, g] of records) {
    if (code === undefined || code < 0x20 || code > 0x7e) continue;
    if (g.adv === undefined) throw new Error(`${label}: glyph ${code} has no DWIDTH`);
    advances.add(g.adv);
    const cell = new Array(height).fill(0);
    placeGlyph(cell, g, ascent, stats);
    glyphs.set(code, cell);
  }
  // A monospace font has one advance for every ASCII glyph; anything else is not a cell font.
  if (advances.size !== 1) throw new Error(`${label}: not monospaced in ASCII (advances ${[...advances].join(',')})`);
  return { width: [...advances][0], height, ascent, glyphs, clipped: stats.clipped };
}

function readBdf(file, label) {
  const { ascent, descent, records } = parseBdf(file);
  if (ascent === undefined || descent === undefined) throw new Error(`${file}: no FONT_ASCENT/FONT_DESCENT`);
  return cellFont(records, ascent, descent, label);
}

// A proportional BDF (2026-11-29, Eugene: 'non-mono spaced pixel fonts ... not as wide'): every
// printable ASCII glyph keeps its own advance (DWIDTH) and ink box (BBX), drawn from the pen
// position on the baseline. `leading` adds blank rows under the font's ascent + descent when the
// font itself sets lines too tight to read (none is added unless an entry says so).
function readPropBdf(file, label, { leading = 0 } = {}) {
  const { ascent, descent, records } = parseBdf(file);
  if (ascent === undefined || descent === undefined) throw new Error(`${file}: no FONT_ASCENT/FONT_DESCENT`);
  const recs = new Map();
  for (const [code, g] of records) {
    if (code === undefined || code < 0x20 || code > 0x7e) continue;
    if (g.adv === undefined) throw new Error(`${label}: glyph ${code} has no DWIDTH`);
    recs.set(code, { adv: g.adv, w: g.w, h: g.h, xo: g.xo, yo: g.yo, rows: g.rows.map(v => v >> (Math.ceil(g.w / 8) * 8 - g.w)) });
  }
  for (const ch of 'HxdgM ?') if (!recs.has(ch.codePointAt(0))) throw new Error(`${label}: no glyph ${JSON.stringify(ch)}`);
  return { prop: true, height: ascent + descent + leading, ascent, recs, clipped: 0 };
}

// Cell fonts in the same glyph-record form (advance = cell width, box = whole cell), so metrics,
// widths and drawing have one code path for both kinds.
function asRecords(font) {
  if (font.prop) return font;
  const recs = new Map();
  for (const [code, rows] of font.glyphs) recs.set(code, { adv: font.width, w: font.width, h: font.height, xo: 0, yo: font.ascent - font.height, rows });
  return { ...font, prop: false, recs };
}

// UW ttyp0 keeps glyphs under its own names (bdf/t0-NN.bdf) and maps them to Unicode in
// mgl/unicode.mgl ('PUT <name> 0xCODE'). An odd size is generated from the next even size with
// the bottom row of every glyph removed (the archive's bin/mkshallow), then the odd size's own
// file replaces the glyphs it redesigns. This does the same in JS; the archive's Perl is not run.
function readTtyp0(size, label) {
  const dir = path.join(DL, 'ttyp0', 'x', 'uw-ttyp0-2.1');
  const toCode = new Map();
  for (const line of readFileSync(path.join(dir, 'mgl', 'unicode.mgl'), 'latin1').split(/\r?\n/)) {
    const m = /^PUT\s+(\S+)\s+0x([0-9A-Fa-f]+)\s*$/.exec(line); // unconditional mappings only
    if (m && !toCode.has(m[1])) toCode.set(m[1], parseInt(m[2], 16));
  }
  const even = size % 2 ? size + 1 : size;
  const base = parseBdf(path.join(dir, 'bdf', `t0-${even}.bdf`), { byName: true });
  let { ascent, descent } = base;
  const byName = new Map(base.records);
  if (size !== even) {
    descent -= 1;
    // mkshallow: drop each glyph's last bitmap row; the remaining rows keep their positions.
    for (const [name, g] of byName) if (g.yo < 0) byName.set(name, { ...g, h: g.h - 1, yo: g.yo + 1, rows: g.rows.slice(0, -1) });
    for (const [name, g] of parseBdf(path.join(dir, 'bdf', `t0-${size}.bdf`), { byName: true }).records) byName.set(name, g);
  }
  const byCode = new Map();
  for (const [name, g] of byName) { const code = toCode.get(name); if (code !== undefined && !byCode.has(code)) byCode.set(code, g); }
  return cellFont(byCode, ascent, descent, label);
}

// The app's own tables: 'code:rows' entries, one hex byte per row up to 8 px wide, two bytes
// (bit 15 = left) for wider cells. TypeScript is transpiled in memory (no build step).
async function appTables() {
  const ts = (await import(new URL(`file:///${path.join(REPO, 'app/node_modules/typescript/lib/typescript.js').replace(/\\/g, '/')}`))).default;
  const js = ts.transpileModule(readFileSync(path.join(REPO, 'app/src/fonts/glyphs.ts'), 'utf8'),
    { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const exports = {};
  vm.runInNewContext(js, { exports });
  const convert = t => {
    const digits = t.width > 8 ? 4 : 2, bits = t.width > 8 ? 16 : 8;
    const glyphs = new Map();
    for (const entry of t.glyphs.split(';')) {
      const [hex, rows] = entry.split(':');
      const code = parseInt(hex, 16);
      if (!(code >= 0x20 && code <= 0x7e)) continue;
      const cell = [];
      for (let i = 0; i < rows.length; i += digits) cell.push(parseInt(rows.slice(i, i + digits), 16) >> (bits - t.width));
      while (cell.length < t.height) cell.push(0);
      glyphs.set(code, cell);
    }
    return { width: t.width, height: t.height, ascent: t.ascent, glyphs, clipped: 0 };
  };
  return {
    scientifica: convert(exports.SCIENTIFICA), gohu: convert(exports.GOHU), terminus: convert(exports.TERMINUS),
    fixed: convert(exports.FIXED), departure: convert(exports.DEPARTURE_MONO),
    fixed14: convert(exports.FIXED14), ttyp15: convert(exports.TTYP0_15), ttyp17: convert(exports.TTYP0_17),
  };
}

// ---- Metrics -----------------------------------------------------------------------------------
// Ink box of one glyph in line coordinates (row 0 = top of the line, the baseline `ascent` rows down).
function inkBox(font, ch) {
  const g = font.recs.get(ch.codePointAt(0));
  if (!g) throw new Error(`no glyph ${ch}`);
  const top0 = font.ascent - (g.yo + g.h);
  let top = -1, bottom = -1, left = g.w, right = -1;
  g.rows.forEach((r, y) => {
    if (!r) return;
    if (top < 0) top = top0 + y;
    bottom = top0 + y;
    for (let b = 0; b < g.w; b++) if (r & (1 << (g.w - 1 - b))) { left = Math.min(left, b); right = Math.max(right, b); }
  });
  return { top, bottom, height: bottom - top + 1, width: right - left + 1 };
}
const advanceOf = (font, ch) => (font.recs.get(ch.codePointAt(0)) ?? font.recs.get(63)).adv;
const widthOf = (font, text) => [...text].reduce((sum, ch) => sum + advanceOf(font, ch), 0);
const AZ = 'abcdefghijklmnopqrstuvwxyz';
// Stroke widths (2026-11-29, Eugene: 'I only want thin, single pixel thick fonts'). stem: per letter of
// H I l n h d i u, the median width of the leftmost ink run over its rows (crossbars, serifs and
// shoulders are a minority of rows), the widest letter's. bar: the longest vertical ink run down the
// middle ink column of E, F and H (their horizontal bars). 1 and 1 = single-pixel thin.
const runsOf = bits => { const out = []; let n = 0; for (const b of [...bits, 0]) { if (b) n++; else if (n) { out.push(n); n = 0; } } return out; };
const bitsOf = (g, r) => Array.from({ length: g.w }, (_, b) => (r >> (g.w - 1 - b)) & 1);
function strokes(font) {
  let stem = 0, bar = 0;
  for (const ch of 'HIlnhdiu') {
    const g = font.recs.get(ch.codePointAt(0));
    const firsts = g.rows.map(r => bitsOf(g, r)).filter(b => b.includes(1)).map(b => runsOf(b.slice(b.indexOf(1)))[0]).sort((a, b) => a - b);
    if (firsts.length) stem = Math.max(stem, firsts[firsts.length >> 1]);
  }
  for (const ch of 'EFH') {
    const g = font.recs.get(ch.codePointAt(0)), rows = g.rows.map(r => bitsOf(g, r)).filter(b => b.includes(1));
    const left = Math.min(...rows.map(b => b.indexOf(1))), right = Math.max(...rows.map(b => b.lastIndexOf(1)));
    bar = Math.max(bar, ...runsOf(rows.map(b => b[(left + right) >> 1])));
  }
  return { stem, bar };
}
function metrics(font) {
  const H = inkBox(font, 'H'), x = inkBox(font, 'x'), d = inkBox(font, 'd'), g = inkBox(font, 'g'), M = inkBox(font, 'M');
  const advances = [...font.recs.values()].map(r => r.adv);
  return {
    cap: H.height, xh: x.height, span: g.bottom - Math.min(d.top, H.top) + 1, desc: g.bottom - H.bottom, mInk: M.width,
    minAdv: Math.min(...advances.filter(a => a > 0)), maxAdv: Math.max(...advances),
    azAvg: widthOf(font, AZ) / AZ.length, ...strokes(font),
  };
}
// The reader layout of app/src/fine-text.ts fineLayout(): 1 px frame, rows from y 4, divider,
// one status row. Cell fonts: columns = whole cells inside the frame (574 px). Proportional fonts
// would wrap by pixel width over the same 574 px; their characters a line is 574 / the average
// advance over the page text (spaces and punctuation included), like native's.
function layout(font, textAvg) {
  const statusY = 288 - 1 - 2 - font.height, dividerY = statusY - 3;
  return { rows: Math.floor((dividerY - 2 - 4) / font.height), columns: Math.floor(574 / (font.prop ? textAvg : font.width)) };
}

// ---- Native captures ---------------------------------------------------------------------------
function decodePng(file) {
  const config = JSON.parse(readFileSync(path.join(REPO, 'bridge/config.local.json'), 'utf8'));
  const ffmpeg = config.ffmpegPath || config.beeper?.ffmpegPath;
  if (!ffmpeg) throw new Error('bridge/config.local.json has no ffmpegPath');
  const rgba = execFileSync(ffmpeg, ['-v', 'error', '-i', file, '-f', 'rawvideo', '-pix_fmt', 'rgba', '-'], { maxBuffer: 1 << 24 });
  if (rgba.length !== 576 * 288 * 4) throw new Error(`${file}: expected a 576x288 picture`);
  return rgba;
}
// Glyph spans (runs of columns with ink) in rows y0..y1 of an opaque green-on-black capture.
function spans(rgba, y0, y1) {
  const lit = x => { for (let y = y0; y <= y1; y++) if (rgba[(y * 576 + x) * 4 + 1] > 96) return true; return false; };
  const out = [];
  // Columns 0 and 575 are the screen's 1 px frame, not text.
  for (let x = 1, start = -1; x <= 575; x++) {
    const on = x < 575 && lit(x);
    if (on && start < 0) start = x;
    if (!on && start >= 0) { out.push([start, x - 1]); start = -1; }
  }
  return out;
}
function rowsWithInk(rgba, x0, x1, y0, y1) {
  let top = 999, bottom = -1;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (rgba[(y * 576 + x) * 4 + 1] > 96) { top = Math.min(top, y); bottom = Math.max(bottom, y); }
  return { top, bottom };
}
// The ink colour of the captures (the most common lit pixel), so the drawn fonts match them.
function inkColour(rgba) {
  const counts = new Map();
  for (let i = 0; i < rgba.length; i += 4) if (rgba[i + 1] > 200) { const k = `${rgba[i]},${rgba[i + 1]},${rgba[i + 2]}`; counts.set(k, (counts.get(k) ?? 0) + 1); }
  return [...counts].sort((a, b) => b[1] - a[1])[0][0];
}

// ---- Fonts on the page -------------------------------------------------------------------------
const app = await appTables();
const T = n => path.join(DL, 'terminus', 'x', 'terminus-font-4.49.1', `ter-u${n}n.bdf`);
const U = s => path.join(DL, 'ucs', `${s}.bdf`);
// status: 'app' = in HUD Desk now; 'removed' = was in the app, removed by Eugene (date); 'new'.
// 2026-11-29 (Eugene: 'add steps 4,5,6. 7 to 10 are too wide'): steps 4-6 shipped in beta 1.0.103;
// the monospace steps 7-10 (Terminus 10x18 ... 12x24) moved to the alternates, and the ladder goes
// on above UW ttyp0 9x17 with proportional pixel fonts no wider and no taller than native.
const LADDER = [
  { id: 'sci5x11', name: 'Scientifica 5x11', font: app.scientifica, status: 'app', licence: 'OFL 1.1' },
  { id: 'ter6x12', name: 'Terminus 6x12', font: app.terminus, status: 'app', licence: 'OFL 1.1' },
  { id: 'fix6x13', name: 'Misc Fixed 6x13', font: app.fixed, status: 'app', licence: 'public domain' },
  { id: 'fix7x14', name: 'Misc Fixed 7x14', font: app.fixed14, status: 'app 1.0.103', licence: 'public domain' },
  { id: 'tt8x15', name: 'UW ttyp0 8x15', font: app.ttyp15, status: 'app 1.0.103', licence: 'ttyp0 (MIT-style)' },
];
const P = (...parts) => path.join(DL, 'prop', ...parts);
// Proportional candidates above UW ttyp0 9x17 (filled from the 2026-11-29 search). Each one is kept
// only if it does not overshoot native: capitals <= native's, average advance over the page text <=
// native's, line <= 27 px. The others are listed under 'Measured, overshoot native'.
// pick: the suggested next step for its capital height (sans and 1 px stems like the app's fonts,
// where one exists). Sources: X.Org releases (www.x.org/releases/individual/font/<package>.tar.xz),
// Galmuri v2.40.4 (github.com/quiple/galmuri releases), Pixellari (its GitHub repository; the TTF
// drawn at its 16 px grid by scripts/pixel-font-to-bdf.py).
const X = pkg => `X.Org ${pkg}, www.x.org/releases/individual/font/${pkg}.tar.xz`;
const ADOBE = 'X11 Adobe/DEC licence (use, copy, modify, distribute with the notice)';
const ADOBE_TM = 'The name is a Linotype trademark: in the app it would need another name.';
const BH = 'B&H/Sun Lucida notice (royalty-free use in software)';
const BH_TM = '"Lucida" may name the font only if unmodified; the notice goes in the documentation.';
const xa = (dpi, file) => P(`font-adobe-${dpi}dpi`, `font-adobe-${dpi}dpi-1.0.4`, file);
const xb = (dpi, file) => P(`font-bh-${dpi}dpi`, `font-bh-${dpi}dpi-1.0.4`, file);
const xs = (dpi, file) => P(`font-bitstream-${dpi}dpi`, `font-bitstream-${dpi}dpi-1.0.4`, file);
const xu = (dpi, file) => P(`font-adobe-utopia-${dpi}dpi`, `font-adobe-utopia-${dpi}dpi-1.0.5`, file);
const xc = file => P('font-cronyx-cyrillic', 'font-cronyx-cyrillic-1.0.4', file);
const PROPORTIONAL = [
  // Sans
  { id: 'helv17', name: 'Helvetica 17px', family: 'Adobe Helvetica (X11 bitmaps)', font: readPropBdf(xa(100, 'helvR12.bdf'), 'helvR12'), pick: true,
    licence: ADOBE, licenceNote: ADOBE_TM, source: X('font-adobe-100dpi-1.0.4'), note: 'helvR12 at 100 dpi. 1 px stems. Narrow for its height.' },
  { id: 'helv18', name: 'Helvetica 18px', family: 'Adobe Helvetica (X11 bitmaps)', font: readPropBdf(xa(75, 'helvR18.bdf'), 'helvR18 75'),
    licence: ADOBE, licenceNote: ADOBE_TM, source: X('font-adobe-75dpi-1.0.4'), note: 'helvR18 at 75 dpi. 2 px stems (bolder).' },
  { id: 'helv20', name: 'Helvetica 20px', family: 'Adobe Helvetica (X11 bitmaps)', font: readPropBdf(xa(100, 'helvR14.bdf'), 'helvR14'),
    licence: ADOBE, licenceNote: ADOBE_TM, source: X('font-adobe-100dpi-1.0.4'), note: 'helvR14 at 100 dpi. 2 px stems (bolder).' },
  { id: 'helv24', name: 'Helvetica 24px', family: 'Adobe Helvetica (X11 bitmaps)', font: readPropBdf(xa(75, 'helvR24.bdf'), 'helvR24 75'),
    licence: ADOBE, licenceNote: ADOBE_TM, source: X('font-adobe-75dpi-1.0.4'), note: 'helvR24 at 75 dpi, the next Helvetica size up.' },
  { id: 'cronyx17', name: 'Cronyx Helvetica 17px', family: 'Cronyx Helvetica (X11 Cyrillic bitmaps)', font: readPropBdf(xc('crox3h.bdf'), 'crox3h'),
    licence: 'Cronyx permissive licence (keep the copyright and terms)', licenceNote: 'Helvetica name: rename in the app. ASCII and KOI8-R only.', source: X('font-cronyx-cyrillic-1.0.4'), note: 'crox3h. 1 px stems; narrower than Adobe Helvetica 17px.' },
  { id: 'cronyx20', name: 'Cronyx Helvetica 20px', family: 'Cronyx Helvetica (X11 Cyrillic bitmaps)', font: readPropBdf(xc('crox4h.bdf'), 'crox4h'),
    licence: 'Cronyx permissive licence (keep the copyright and terms)', licenceNote: 'Helvetica name: rename in the app.', source: X('font-cronyx-cyrillic-1.0.4'), note: 'crox4h. 2 px stems.' },
  { id: 'lusans17', name: 'Lucida Sans 17px', family: 'B&H Lucida Sans (X11 bitmaps)', font: readPropBdf(xb(100, 'luRS12.bdf'), 'luRS12'),
    licence: BH, licenceNote: BH_TM, source: X('font-bh-100dpi-1.0.4'), note: 'luRS12 at 100 dpi. 2 px stems.' },
  { id: 'lusans18', name: 'Lucida Sans 18px', family: 'B&H Lucida Sans (X11 bitmaps)', font: readPropBdf(xb(75, 'luRS18.bdf'), 'luRS18 75'),
    licence: BH, licenceNote: BH_TM, source: X('font-bh-75dpi-1.0.4'), note: 'luRS18 at 75 dpi.' },
  { id: 'galmuri14', name: 'Galmuri14', family: 'Galmuri 2.40.4 (Lee Minseo)', font: readPropBdf(P('galmuri', 'Galmuri14.bdf'), 'Galmuri14'), pick: true,
    licence: 'OFL 1.1, no Reserved Font Name', licenceNote: 'Its README says the Latin-1 glyphs are not the author\'s own work (inspired by the Nintendo DS font).',
    source: 'github.com/quiple/galmuri releases, Galmuri-v2.40.4.zip', note: '15 px grid (100 units a pixel), 1 px stems. Korean pixel font with a full Latin set.' },
  { id: 'pixellari', name: 'Pixellari 16px', family: 'Pixellari (Zacchary Dempsey-Plante)', font: readPropBdf(P('pixellari', 'Pixellari-16.bdf'), 'Pixellari'),
    licence: 'OFL 1.1', source: 'Pixellari repository on GitHub (TTF drawn at its 16 px grid)', note: 'Capitals 11 like UW ttyp0 9x17, but proportional and much narrower. 1 px stems; line 16 is tight.' },
  // Serif (no sans font has 13 px capitals and a width within native)
  { id: 'lubright17', name: 'Lucida Bright 17px', family: 'B&H Lucida Bright (X11 bitmaps)', font: readPropBdf(xb(100, 'lubR12.bdf'), 'lubR12'), pick: true,
    licence: BH, licenceNote: BH_TM, source: X('font-bh-100dpi-1.0.4'), note: 'lubR12 at 100 dpi. Serif, 1 px stems. The only 1 px-stem font found with 13 px capitals.' },
  { id: 'lubright18', name: 'Lucida Bright 18px', family: 'B&H Lucida Bright (X11 bitmaps)', font: readPropBdf(xb(75, 'lubR18.bdf'), 'lubR18 75'),
    licence: BH, licenceNote: BH_TM, source: X('font-bh-75dpi-1.0.4'), note: 'lubR18 at 75 dpi.' },
  { id: 'times18', name: 'Times 18px', family: 'Adobe Times (X11 bitmaps)', font: readPropBdf(xa(75, 'timR18.bdf'), 'timR18 75'),
    licence: ADOBE, licenceNote: ADOBE_TM, source: X('font-adobe-75dpi-1.0.4'), note: 'timR18 at 75 dpi. The narrowest serif.' },
  { id: 'times20', name: 'Times 20px', family: 'Adobe Times (X11 bitmaps)', font: readPropBdf(xa(100, 'timR14.bdf'), 'timR14'),
    licence: ADOBE, licenceNote: ADOBE_TM, source: X('font-adobe-100dpi-1.0.4'), note: 'timR14 at 100 dpi.' },
  { id: 'ncs17', name: 'New Century Schoolbook 17px', family: 'Adobe New Century Schoolbook (X11 bitmaps)', font: readPropBdf(xa(100, 'ncenR12.bdf'), 'ncenR12'),
    licence: ADOBE, licenceNote: ADOBE_TM, source: X('font-adobe-100dpi-1.0.4'), note: 'ncenR12 at 100 dpi.' },
  { id: 'ncs18', name: 'New Century Schoolbook 18px', family: 'Adobe New Century Schoolbook (X11 bitmaps)', font: readPropBdf(xa(75, 'ncenR18.bdf'), 'ncenR18 75'),
    licence: ADOBE, licenceNote: ADOBE_TM, source: X('font-adobe-75dpi-1.0.4'), note: 'ncenR18 at 75 dpi.' },
  { id: 'charter19', name: 'Charter 19px', family: 'Bitstream Charter (X11 bitmaps)', font: readPropBdf(xs(75, 'charR18.bdf'), 'charR18 75'),
    licence: 'Bitstream X11 licence (use, copy, modify, distribute with the notice)', licenceNote: '"Charter" is a Bitstream trademark.', source: X('font-bitstream-75dpi-1.0.4'), note: 'charR18 at 75 dpi. A serif designed for low-resolution output.' },
  { id: 'utopia17', name: 'Utopia 17px', family: 'Adobe Utopia (X11 bitmaps)', font: readPropBdf(xu(100, 'UTRG__12.bdf'), 'UTRG12'),
    licence: 'Adobe Utopia licence (use, reproduce, display, distribute)', licenceNote: 'No explicit right to modify; notice and trademark line required.', source: X('font-adobe-utopia-100dpi-1.0.5'), note: 'UTRG__12 at 100 dpi.' },
  // 2026-11-29 thin survey ('are there more options single pixel thick?'): single-pixel fonts within
  // native that were not on the page, all on trial in beta 1.0.105. Roboto Mono (from Eugene's Garmin
  // watch faces' repository) and Wine's MS Sans Serif 20 px strike were drawn into BDFs by
  // scripts/pixel-font-to-bdf.py (see scripts/build-prop-fonts.py for the commands).
  { id: 'helv14', name: 'Helvetica 14px', family: 'Adobe Helvetica (X11 bitmaps)', font: readPropBdf(xa(100, 'helvR10.bdf'), 'helvR10'),
    licence: ADOBE, licenceNote: ADOBE_TM, source: X('font-adobe-100dpi-1.0.4'), note: 'helvR10 at 100 dpi: Helvetica 17px a size smaller.' },
  { id: 'galmuri11', name: 'Galmuri11', family: 'Galmuri 2.40.4 (Lee Minseo)', font: readPropBdf(P('galmuri', 'Galmuri11.bdf'), 'Galmuri11'),
    licence: 'OFL 1.1, no Reserved Font Name', source: 'github.com/quiple/galmuri releases, Galmuri-v2.40.4.zip', note: 'Galmuri14 a size smaller.' },
  { id: 'ark16', name: 'Ark Pixel 16', family: 'Ark Pixel Font 16px proportional latin (TakWolf)', font: readPropBdf(P('ark-pixel-16px', 'ark-pixel-16px-proportional-latin.bdf'), 'Ark Pixel 16'),
    licence: 'OFL 1.1', source: 'github.com/TakWolf/ark-pixel-font releases (16px proportional BDF)', note: 'By the designer of Fusion Pixel, the app\'s CJK font. Airy line (22).' },
  { id: 'roboto14', name: 'Roboto Mono 14', family: 'Roboto Mono (Garmin watch faces repository)', font: readPropBdf(path.join(REPO, '.local', 'fonts-prop', 'RobotoMono-14.bdf'), 'Roboto Mono 14'),
    licence: 'OFL 1.1', source: 'claude-usage-widget garmin/faces/grid/tools/RobotoMono-VariableFont_wght.ttf at its ExtraLight weight (200), drawn at 14 px in an 8 px cell, 2 px stems drawn 1 px (pixel-font-to-bdf.py --cell 8 --weight 200 --thin)', note: 'Monospace outline font. Beta 1.0.109 (Eugene: "roboto mono is not adhering to single pixel thickness"): Regular drew 26 ASCII glyphs with 2 px diagonals or corners; ExtraLight leaves 2 px only where strokes meet (M N V W ^ v w y). % and @ touch the next cell.' },
  { id: 'blex14', name: 'Blex Mono 14', family: 'IBM Plex Mono at weight 250, thinned (Garmin grid face typeface)', font: readPropBdf(path.join(REPO, '.local', 'fonts-prop', 'BlexMono-14.bdf'), 'Blex Mono 14'),
    licence: 'OFL 1.1 (Reserved Font Name "Plex": a converted version is not called Plex)', source: 'IBM Plex Mono Var 1.000 (GitHub IBM/plex, @ibm/plex-mono-variable@1.0.0) at weight 250 (between ExtraLight and Light), drawn at 14 px in an 8 px cell with 2 px stems made 1 px, each glyph on the rows and with the stroke ends of FreeType\'s anti-aliased drawing (pixel-font-to-bdf.py --cell 8 --weight 250 --thin --restore)', note: 'Beta 1.0.106 (Eugene: "what happened to IBM Plex mono, can you add it?"). Capitals 10. Beta 1.0.107: the 2 px -> 1 px step no longer cuts strokes (it had broken M W w x; Eugene: "the lines are not continuous"); where two 1 px strokes meet, the run stays 2 px. Beta 1.0.110 (Eugene: "The IBM Plex copy has non-single pixel thickness"): drawn from ExtraLight; Regular had 2 px dots, corners and diagonal steps in 31 ASCII glyphs. Beta 1.0.112 (Eugene: "blex is now missing pixels, in particular at the top and the bottom of characters"): ExtraLight\'s 1-bit drawing had cut stroke ends off in 146 of the 366 app glyphs (tops of b h n p u N, m\'s bottom row, T\'s bar 5 px of 8) and drawn 67 a row too high; now weight 250, rows and stroke ends restored from the anti-aliased drawing. 2 px only where strokes meet (* 4 < M N W w).' },
  { id: 'mssans20', name: 'MS Sans Serif 20', family: 'MS Sans Serif replacement (Wine)', font: readPropBdf(path.join(REPO, '.local', 'fonts-prop', 'MSSansSerif-20.bdf'), 'MS Sans Serif 20'),
    licence: 'GNU LGPL 2.1 or later', licenceNote: 'Keeping it means shipping the LGPL text and pointing to Wine\'s source.', source: 'Wine, fonts/ms_sans_serif.sfd (its 20 px bitmap strike)', note: 'The Windows UI font (14 pt at 96 dpi).' },
];
const TOO_WIDE = 'too wide (Eugene, 2026-11-29)';
const ALTERNATES = [
  { id: 'ter10x18', name: 'Terminus 10x18', font: readBdf(T(18), 'ter 18'), status: TOO_WIDE, licence: 'OFL 1.1', note: 'Was step 7. Capitals 12 in a 10 px cell: 57 characters a line.' },
  { id: 'ter10x20', name: 'Terminus 10x20', font: readBdf(T(20), 'ter 20'), status: TOO_WIDE, licence: 'OFL 1.1', note: 'Was step 8. Capitals 13, 10 px cell.' },
  { id: 'ter11x22', name: 'Terminus 11x22', font: readBdf(T(22), 'ter 22'), status: TOO_WIDE, licence: 'OFL 1.1', note: 'Was step 9. Capitals 14, 11 px cell.' },
  { id: 'ter12x24', name: 'Terminus 12x24', font: readBdf(T(24), 'ter 24'), status: TOO_WIDE, licence: 'OFL 1.1', note: 'Was step 10. Capitals 15, 12 px cell: 47 characters a line.' },
  { id: 'tt9x17', name: 'UW ttyp0 9x17', font: app.ttyp17, status: 'removed 1.0.104 (too wide, Eugene)', licence: 'ttyp0 (MIT-style)', note: 'Was step 6 (1.0.103). Capitals 11 in a 9 px cell: 109 % of native.' },
  { id: 'gohu6x11', name: 'GohuFont 6x11', font: app.gohu, status: 'app', licence: 'WTFPL', note: 'In the app. Capitals 8 like Terminus 6x12, but x-height 5.' },
  { id: 'dep7x14', name: 'Departure 7x14', font: app.departure, status: 'app', licence: 'OFL 1.1', note: 'In the app. A 7 px cell, but capitals only 8 px (the size of Terminus 6x12).' },
  { id: 'fix7x13', name: 'Misc Fixed 7x13', font: readBdf(U('7x13'), '7x13'), status: 'new', licence: 'public domain', note: 'Capitals 9 like 6x13, one pixel wider.' },
  { id: 'tt7x13', name: 'UW ttyp0 7x13', font: readTtyp0(13, 'ttyp0 13'), status: 'new', licence: 'ttyp0 (MIT-style)', note: 'Capitals 9, x-height 7 (taller lowercase than Misc Fixed 7x13).' },
  { id: 'fix8x13', name: 'Misc Fixed 8x13', font: readBdf(U('8x13'), '8x13'), status: 'removed 2026-11-12', licence: 'public domain', note: 'Capitals 9 in an 8 px cell: wide and short.' },
  { id: 'ter8x14', name: 'Terminus 8x14', font: readBdf(T(14), 'ter 14'), status: 'removed 2026-11-12', licence: 'OFL 1.1', note: 'Same letters as ttyp0 8x15 in size (capitals 10, x 7); one row less space.' },
  { id: 'ter8x16', name: 'Terminus 8x16', font: readBdf(T(16), 'ter 16'), status: 'removed 2026-11-12', licence: 'OFL 1.1', note: 'Capitals 10, x 7, the classic console size. Could replace ttyp0 8x15.' },
  { id: 'spl8x16', name: 'Spleen 8x16', font: readBdf(path.join(DL, 'spleen', 'x', 'spleen-2.1.0', 'spleen-8x16.bdf'), 'spleen 8x16'), status: 'removed 2026-11-09', licence: 'BSD-2', note: 'Capitals 10; rounder letters.' },
  { id: 'fix9x15', name: 'Misc Fixed 9x15', font: readBdf(U('9x15'), '9x15'), status: 'removed 2026-11-26', licence: 'public domain', note: 'Capitals 10 in a 9 px cell (wide for its height).' },
  { id: 'tt9x18', name: 'UW ttyp0 9x18', font: readTtyp0(18, 'ttyp0 18'), status: 'new', licence: 'ttyp0 (MIT-style)', note: 'ttyp0 9x17 with one more row of line space.' },
  { id: 'fix10x20', name: 'Misc Fixed 10x20', font: readBdf(U('10x20'), '10x20'), status: 'removed 2026-11-12', licence: 'public domain', note: 'Capitals 13 like Terminus 10x20, x-height 8, thinner strokes.' },
  { id: 'sony8x16', name: 'Sony 8x16', font: readBdf(path.join(DL, 'sony', '8x16.bdf'), 'sony 8x16'), status: 'new', licence: 'Sony X11 (permissive)', note: 'Condensed: capitals 13 in an 8 px cell, almost no line space.' },
  { id: 'tt11x22', name: 'UW ttyp0 11x22', font: readTtyp0(22, 'ttyp0 22'), status: 'new', licence: 'ttyp0 (MIT-style)', note: 'Capitals 13 in an 11 px cell.' },
  { id: 'spl12x24', name: 'Spleen 12x24', font: readBdf(path.join(DL, 'spleen', 'x', 'spleen-2.1.0', 'spleen-12x24.bdf'), 'spleen 12x24'), status: 'new', licence: 'BSD-2', note: 'Capitals 15, x 11, like Terminus 12x24; rounder.' },
];
for (const entry of [...LADDER, ...PROPORTIONAL, ...ALTERNATES]) {
  if (entry.font.clipped) throw new Error(`${entry.name}: ${entry.font.clipped} pixels outside the cell`);
  entry.font = asRecords(entry.font);
  entry.m = metrics(entry.font);
}

// ---- Native measurements -----------------------------------------------------------------------
const GLASS_ADVANCE = (() => {
  const src = readFileSync(path.join(REPO, 'app/src/text.ts'), 'utf8');
  const m = /const GLASS_ADVANCE = (\[[^\]]+\]);/.exec(src);
  if (!m) throw new Error('GLASS_ADVANCE not found in app/src/text.ts');
  return JSON.parse(m[1]);
})();
const nativeWidth = s => [...s].reduce((sum, ch) => sum + (GLASS_ADVANCE[ch.codePointAt(0) - 32] ?? 21), 0);

const shot18 = path.join(REPO, 'store/screenshots/26-compare-fonts.png');
const shot05 = path.join(REPO, 'store/screenshots/05-coding-native.png');
const px18 = decodePng(shot18);
const row0 = spans(px18, 1, 29);   // the Native row of Compare fonts (container y 2..30)
// Spans: '>' N a t i v e '~' 1 0 x 2 7 Q u i c k ... ; 'i' is one span (dot and stem share columns).
const word = { x0: row0[1][0], x1: row0[6][1] };                      // "Native"
const N = rowsWithInk(px18, row0[1][0], row0[1][1], 1, 29);           // cap top and baseline
const sentenceX0 = row0[13][0];                                       // 'Q' of "Quick"
const SAMPLE = 'Quick brown fox 0O1lI| {}[] -> !=';
const sentence = { x0: sentenceX0, x1: Math.min(575, sentenceX0 + nativeWidth(SAMPLE) + 1) };
const nativeRow = rowsWithInk(px18, sentence.x0, sentence.x1, 1, 29);
// avgText (average advance over ordinary text, spaces and punctuation included) and columns (the
// characters a 574 px line holds at that average) are set from the page text below.
const native = { cap: N.bottom - N.top + 1, xh: 11, lineH: 27, adv: '4-17 (a-z 9.8)', rows: 9, avgText: 0, columns: 0 };
const ink = inkColour(px18);

// ---- Page text: the store fixture's dense reply, then the native capture's page ------------------
const preview = readFileSync(path.join(REPO, 'scripts/store-preview.mjs'), 'utf8');
// Each constant is one expression ending at the first line that ends with ';' (the fixture's own
// fictional strings, already shown in the store screenshots), evaluated in an empty context.
const literal = name => {
  const m = new RegExp(`^const ${name} = ([\\s\\S]*?);\\r?$`, 'm').exec(preview);
  if (!m) throw new Error(`${name} not found in scripts/store-preview.mjs`);
  const value = vm.runInNewContext(m[1]);
  if (typeof value !== 'string') throw new Error(`${name} is not a string`);
  return value;
};
// The ladder fonts are read for ASCII only, so the dense reply's Japanese/Cantonese team messages,
// their header and their indented English lines are left out ('?' boxes would only add noise).
const asciiOnly = text => {
  const lines = text.split('\n');
  const kept = [];
  for (let i = 0; i < lines.length; i++) {
    if (/[^\x20-\x7e]/.test(lines[i])) { if (/^\s{4}\(/.test(lines[i + 1] ?? '')) i++; continue; }
    if (/^\s*Messages from the team/.test(lines[i])) continue;
    kept.push(lines[i]);
  }
  return kept.join('\n');
};
const pageText = asciiOnly([literal('denseText'), literal('nativeText')].join('\n'));

// Width over ordinary text: the page text's words joined by single spaces (indents and line breaks
// are layout, not text), for native and every font alike.
const flatText = pageText.split(/\s+/).filter(Boolean).join(' ');
const textLength = [...flatText].length;
native.avgText = nativeWidth(flatText) / textLength;
native.columns = Math.floor(574 / native.avgText);
for (const entry of [...LADDER, ...PROPORTIONAL, ...ALTERNATES]) {
  entry.m.textAvg = widthOf(entry.font, flatText) / textLength;
  entry.l = layout(entry.font, entry.m.textAvg);
}
// Overshoot: taller capitals, a wider average or a taller line than native.
const overshoots = e => [e.m.cap > native.cap && `capitals ${e.m.cap} > ${native.cap}`,
  e.m.textAvg > native.avgText && `average ${e.m.textAvg.toFixed(2)} px > ${native.avgText.toFixed(2)}`,
  e.font.height > native.lineH && `line ${e.font.height} > ${native.lineH}`].filter(Boolean);
const byCap = (a, b) => a.m.cap - b.m.cap || a.m.textAvg - b.m.textAvg;
const PROP_KEPT = PROPORTIONAL.filter(e => !overshoots(e).length).sort(byCap);
const PROP_OVER = PROPORTIONAL.filter(e => overshoots(e).length).sort(byCap).map(e => ({ ...e, note: `${overshoots(e).join('; ')}. ${e.note ?? ''}` }));

// ---- HTML --------------------------------------------------------------------------------------
// Glyphs travel as 'advance,w,h,xoff,yoff,row.row...' (rows in hex, bit w-1 = left pixel), the same
// for cell and proportional fonts.
const pack = entry => ({
  id: entry.id, name: entry.name, prop: entry.font.prop, h: entry.font.height, a: entry.font.ascent,
  g: Object.fromEntries([...entry.font.recs].map(([code, r]) => [code, [r.adv, r.w, r.h, r.xo, r.yo, r.rows.map(v => v.toString(16)).join('.')].join(',')])),
});
const row = (e, step) => ({
  step, id: e.id, name: e.name, prop: e.font.prop,
  cell: e.font.prop ? `line ${e.font.height}` : `${e.font.width}x${e.font.height}`,
  adv: e.font.prop ? `${e.m.minAdv}-${e.m.maxAdv} (a-z ${e.m.azAvg.toFixed(1)})` : String(e.font.width),
  avg: e.m.textAvg, pct: Math.round(e.m.textAvg / native.avgText * 100),
  cap: e.m.cap, xh: e.m.xh, span: e.m.span, mInk: e.m.mInk, stem: e.m.stem, bar: e.m.bar, cols: e.l.columns, rows: e.l.rows,
  status: e.status ?? 'new', licence: e.licence, note: e.note ?? '',
});
// Eugene, 2026-11-29: 'add the rest of your fonts, I will decide on the next turn' put every kept
// proportional font in beta 1.0.104; then 'keep galmuri14, helvetica 17, cronyx17 ... I only want
// thin, single pixel thick fonts' (1.0.105; app/src/fonts/proportional.ts, scripts/build-prop-fonts.py).
// The ladder is the app's fonts now: the monospace steps, then the proportional ones (and Sony 8x16)
// by capitals and width. Everything else proportional within native goes in section 5.
const KEPT = new Set(['galmuri14', 'helv17', 'cronyx17']);
const TRIAL = new Set(['helv14', 'galmuri11', 'ark16', 'roboto14', 'mssans20', 'sony8x16', 'blex14']);
for (const e of [...PROPORTIONAL, ...ALTERNATES]) {
  if (KEPT.has(e.id)) e.status = 'app 1.0.104, kept';
  else if (TRIAL.has(e.id)) e.status = e.id === 'blex14' ? 'trial 1.0.106' : 'trial 1.0.105';
  else if (PROP_KEPT.includes(e)) e.status ??= 'removed 1.0.105 (thin only)';
}
const IN_APP = [...PROP_KEPT, ...ALTERNATES].filter(e => KEPT.has(e.id) || TRIAL.has(e.id)).sort(byCap);
const OTHERS = PROP_KEPT.filter(e => !KEPT.has(e.id) && !TRIAL.has(e.id));
const ladderRows = [...LADDER.map((e, i) => row(e, i + 1)), ...IN_APP.map((e, i) => row(e, LADDER.length + i + 1))];
const data = {
  ink, sample: SAMPLE, pageText,
  fonts: [...LADDER, ...PROPORTIONAL, ...ALTERNATES].map(pack),
  ladder: ladderRows,
  others: OTHERS.map(e => row(e, '')),
  propOver: PROP_OVER.map(e => row(e, '')),
  alternates: ALTERNATES.filter(e => !TRIAL.has(e.id)).map(e => row(e, '')),
  native: { ...native, word, wordBase: N.bottom, sentence, sentenceTop: nativeRow.top, sentenceBottom: nativeRow.bottom },
  shots: {
    compare: `data:image/png;base64,${readFileSync(shot18).toString('base64')}`,
    page: `data:image/png;base64,${readFileSync(shot05).toString('base64')}`,
  },
};
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const propSources = [...new Map(PROPORTIONAL.map(e => [e.source, e])).values()]
  .map(e => `  <li>${esc(e.family ?? e.name)}: ${esc(e.licence)}. ${esc(e.source)}${e.licenceNote ? ` <span class="dim">${esc(e.licenceNote)}</span>` : ''}</li>`).join('\n');
const generated = new Date().toISOString().slice(0, 10);
const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<title>HUD Desk font ladder: Scientifica 5x11 to Native ~10x27</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>
  :root { --ink: rgb(${ink}); --bg: #0b0d0c; --panel: #121614; --line: #26302b; --text: #d6dfd9; --dim: #8a978f; }
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--bg); color: var(--text); font: 14px/1.5 ui-monospace, Consolas, "Cascadia Mono", monospace; }
  main { max-width: 1500px; margin: 0 auto; padding: 24px 28px 80px; }
  h1 { font-size: 20px; margin: 0 0 4px; color: #fff; }
  h2 { font-size: 16px; margin: 40px 0 8px; color: #fff; border-bottom: 1px solid var(--line); padding-bottom: 6px; }
  p, li { color: var(--text); max-width: 110ch; }
  .dim { color: var(--dim); }
  table { border-collapse: collapse; margin: 8px 0; }
  th, td { padding: 3px 10px; border-bottom: 1px solid var(--line); text-align: right; white-space: nowrap; }
  th { color: var(--dim); font-weight: normal; }
  td.l, th.l { text-align: left; }
  td.note { white-space: normal; min-width: 30ch; max-width: 60ch; }
  tr.native td { color: var(--ink); }
  tr.app td.status { color: var(--ink); }
  tr.prop td:first-child { border-left: 2px solid var(--ink); }
  .bar { display: inline-block; height: 9px; background: var(--ink); opacity: .75; vertical-align: middle; }
  canvas { image-rendering: pixelated; image-rendering: crisp-edges; display: block; background: #000; }
  .controls { position: sticky; top: 0; z-index: 2; background: var(--bg); padding: 8px 0; border-bottom: 1px solid var(--line); display: flex; gap: 18px; align-items: center; flex-wrap: wrap; }
  .controls button { background: var(--panel); color: var(--text); border: 1px solid var(--line); padding: 3px 10px; font: inherit; cursor: pointer; }
  .controls button.on { border-color: var(--ink); color: var(--ink); }
  .controls input { background: #000; color: var(--ink); border: 1px solid var(--line); font: inherit; padding: 3px 8px; width: 44ch; }
  .stairs { display: flex; flex-wrap: wrap; gap: 14px 10px; align-items: flex-end; }
  .stairs figure, .pages figure { margin: 0; }
  figcaption { font-size: 12px; color: var(--dim); margin-top: 4px; line-height: 1.35; }
  figcaption b { color: var(--text); font-weight: normal; }
  .lines { display: grid; grid-template-columns: max-content 1fr; gap: 6px 14px; align-items: center; }
  .lines .name { color: var(--dim); text-align: right; }
  .lines .name b { color: var(--text); font-weight: normal; }
  .pages { display: grid; grid-template-columns: repeat(auto-fill, minmax(var(--pagew, 576px), 1fr)); gap: 22px 18px; }
</style></head>
<body><main>
<h1>Font ladder: Scientifica 5x11 &rarr; Native ~10x27</h1>
<p class="dim">Generated ${generated} by scripts/font-ladder.mjs. Every font is drawn from its own bitmap at its own pixel grid (no scaling, no smoothing) in the colour of the glasses captures. Native rows are cropped from the official simulator's native renderer (store/screenshots/26-compare-fonts.png and 05-coding-native.png).</p>

<div class="controls">
  <span>Zoom</span><span id="zoom"></span>
  <label>Sample <input id="sample" spellcheck="false"></label>
  <span class="dim">Zoom 1x = glasses pixels; 2x or 3x is closer to how big the lenses look.</span>
</div>

<h2>1. Ladder: the pixel fonts in HUD Desk (beta 1.0.105)</h2>
<p>Steps 1-5 are the monospace fonts (4-5 since beta 1.0.103; UW ttyp0 9x17, step 6 in 1.0.103, was too wide and is in Alternates). From step 6 on (marked at the left edge) the fonts are proportional, like native, and all single-pixel thin: the three kept from the 1.0.104 trial (Galmuri14, Helvetica 17px, Cronyx Helvetica 17px) and, on trial since 1.0.105, the thin ones found when asked for more (status "trial"; Sony 8x16 among them is monospace). Every font listed here is within native: capitals no taller, average advance over ordinary text no wider (spaces and punctuation included), line no taller than 27 px. <b>avg</b> is that average in pixels, <b>vs native</b> the same as a percentage of native's, <b>stem</b> and <b>bar</b> the stroke widths in pixels (1 and 1 = single-pixel; greyed when wider), <b>chars</b> the characters a 574 px line holds at that average.</p>
<div id="ladderTable"></div>
<p class="dim">Native averages <span id="nativeAvg"></span>. The monospace steps 7-10 offered on 2026-11-28 (Terminus 10x18 to 12x24) are in Alternates: a cell must fit M and W, so they held 57 to 47 characters a line.</p>
<p class="dim">In the app, a proportional font would wrap by pixel width (the reader already measures native text that way). What it cannot do is line up Markdown tables and code by padding with spaces: those would need the monospace fonts (or drawing tables by measured column widths).</p>

<h2>2. Letter size step by step</h2>
<p>The word "Native" in each ladder font, every canvas aligned on its baseline, the native renderer's own word last.</p>
<div class="stairs" id="stairs"></div>

<h2>3. Sample sentence</h2>
<p>The Compare fonts sentence in each ladder font; native is cropped from the simulator capture. Type in the Sample box to change the pixel-font rows (native stays the captured sentence).</p>
<div class="lines" id="lines"></div>

<h2>4. Reader page</h2>
<p>A full 576x288 page per font, laid out like the HUD Desk reader (frame, rows from y 4, divider, status row) and filled from the end of the same reply, so every page ends with the lines of the native page (last). Proportional pages wrap by pixel width with hanging indents.</p>
<div class="pages" id="pages"></div>

<h2>5. Other proportional fonts within native</h2>
<p>Also no taller and no wider than native, not in the app: on trial in 1.0.104 and removed in 1.0.105 (Eugene: "I only want thin, single pixel thick fonts"; see the stem and bar columns: Lucida Bright 17px is the one thin font among them, a serif). Their reader pages are under the table.</p>
<div id="otherTable"></div>
<div class="lines" id="otherLines"></div>
<details><summary>Reader pages</summary><div class="pages" id="otherPages"></div></details>

<h2>6. Proportional fonts that overshoot native</h2>
<p>Measured the same way, left out for the reason given.</p>
<div id="overTable"></div>
<div class="lines" id="overLines"></div>

<h2>7. Monospace alternates</h2>
<p>Other monospace fonts measured for the same steps, with the reason each is not in the ladder.</p>
<div id="altTable"></div>
<div class="lines" id="altLines"></div>

<h2>8. Sources and licences</h2>
<ul>
  <li>Misc Fixed 6x13, 7x13, 7x14, 8x13, 9x15, 10x20: public domain. Markus Kuhn's ucs-fonts (cl.cam.ac.uk/~mgk25/ucs-fonts.html), the X11 "fixed" fonts.</li>
  <li>Terminus 4.49.1 (ter-u14n ... ter-u24n): SIL OFL 1.1, Dimitar Zhekov; "Terminus" is a Reserved Font Name. sourceforge.net/projects/terminus-font.</li>
  <li>UW ttyp0 2.1 (t0-13 ... t0-22): ttyp0 License (MIT-style; a modified font must be renamed, without "UW"), Uwe Waldmann. people.mpi-inf.mpg.de/~uwe/misc/uw-ttyp0. The 13/15/17 sizes are built the way its Makefile builds them (scripts/build-fine-fonts.py, ttyp0_lines).</li>
  <li>Spleen 2.1.0: BSD-2-Clause, Frederic Cambus. github.com/fcambus/spleen.</li>
  <li>Sony 8x16: Sony X11 licence (use, copy, modify, distribute with the notice). gitlab.freedesktop.org/xorg/font/sony-misc.</li>
  <li>In the app already: Scientifica (OFL 1.1), GohuFont (WTFPL), Departure Mono (OFL 1.1), Terminus 6x12, Misc Fixed 6x13 and 7x14, UW ttyp0 8x15, Galmuri14, Helvetica 17 and Cronyx 17, and on trial the six in section 1 (UW ttyp0 9x17 removed in 1.0.104).</li>
${propSources}
</ul>
<p class="dim">Measured on the bitmaps: capitals = rows of ink in H; x-height = rows in x; span = top of d (or H) to the bottom of g; M ink = columns of ink in M; avg = total advance of the page text's words joined by single spaces, divided by its characters. Outline pixel fonts were drawn at their pixel grid by FreeType in monochrome mode (scripts/pixel-font-to-bdf.py). Native: capitals and x-height from the simulator capture, widths from GLASS_ADVANCE in app/src/text.ts.</p>
</main>
<script>
const DATA = ${JSON.stringify(data)};
const INK = DATA.ink.split(',').map(Number);
// Each glyph: { d: advance, w, h, x: xoff, y: yoff, r: rows } (BDF conventions, y up from the baseline).
const fonts = Object.fromEntries(DATA.fonts.map(f => [f.id, { ...f, g: Object.fromEntries(Object.entries(f.g).map(([c, v]) => {
  const [d, w, h, x, y, rows] = v.split(',');
  return [c, { d: +d, w: +w, h: +h, x: +x, y: +y, r: rows ? rows.split('.').map(r => parseInt(r, 16)) : [] }];
})) }]));
let zoom = 2;
const glyph = (f, ch) => f.g[ch.codePointAt(0)] ?? f.g[63];
const measure = (f, text) => { let w = 0; for (const ch of text) w += glyph(f, ch).d; return w; };

// Draw text into an RGBA buffer (bw wide) with the pen at x on the line whose top is y; stops
// before a character that would pass maxX. Characters the font lacks draw as its '?' so a gap is
// never mistaken for a space. Returns the pen position after the last character.
function drawText(buf, bw, f, text, x, y, maxX = Infinity) {
  const bh = buf.length / 4 / bw;
  for (const ch of text) {
    const g = glyph(f, ch);
    if (x + g.d > maxX) break;
    const top = y + f.a - (g.y + g.h);
    g.r.forEach((bits, r) => {
      const py = top + r;
      for (let b = 0; b < g.w; b++) if (bits & (1 << (g.w - 1 - b))) {
        const px = x + g.x + b;
        if (px >= 0 && px < bw && py >= 0 && py < bh) { const i = (py * bw + px) * 4; buf[i] = INK[0]; buf[i + 1] = INK[1]; buf[i + 2] = INK[2]; buf[i + 3] = 255; }
      }
    });
    x += g.d;
  }
  return x;
}
function rect(buf, bw, x, y, w, h) {
  for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) { const i = (yy * bw + xx) * 4; buf[i] = INK[0]; buf[i + 1] = INK[1]; buf[i + 2] = INK[2]; buf[i + 3] = 255; }
}
function canvasOf(w, h, paint) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h; c.dataset.w = w; c.dataset.h = h;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(w, h);
  for (let i = 3; i < img.data.length; i += 4) img.data[i] = 255; // opaque black
  paint(img.data, w, ctx);
  ctx.putImageData(img, 0, 0);
  return c;
}
function scale(c) { c.style.width = c.dataset.w * zoom + 'px'; c.style.height = c.dataset.h * zoom + 'px'; }
function scaleAll() {
  document.querySelectorAll('canvas[data-w]').forEach(scale);
  document.documentElement.style.setProperty('--pagew', 576 * zoom + 'px');
}
const shot = src => new Promise(ok => { const im = new Image(); im.onload = () => ok(im); im.src = src; });

// 1. Tables, with bars for capitals and average advance so the steps show at a glance.
function table(rows, { withNative = false, withNote = false } = {}) {
  const n = DATA.native;
  const bars = (cap, avg) => '<td class="l"><span class="bar" style="width:' + cap * 6 + 'px" title="capitals"></span><br><span class="bar" style="width:' + (avg * 6).toFixed(0) + 'px;opacity:.4" title="average advance"></span></td>';
  const head = '<tr><th>step</th><th class="l">font</th><th>cell / line</th><th>capitals</th><th>x-height</th><th>span</th><th>advance</th><th>avg</th><th>vs native</th><th>M ink</th><th>stem</th><th>bar</th><th>chars</th><th>rows</th><th class="l"></th><th class="l">status</th><th class="l">licence</th>' + (withNote ? '<th class="l">note</th>' : '') + '</tr>';
  const body = rows.map(r => '<tr class="' + (r.status.startsWith('app') ? 'app ' : '') + (r.prop ? 'prop' : '') + '"><td>' + r.step + '</td><td class="l">' + r.name + '</td><td>' + r.cell + '</td><td>' + r.cap + '</td><td>' + r.xh + '</td><td>' + r.span + '</td><td>' + r.adv + '</td><td>' + r.avg.toFixed(2) + '</td><td>' + r.pct + '%</td><td>' + r.mInk + '</td><td' + (r.stem > 1 ? ' class="dim"' : '') + '>' + r.stem + '</td><td' + (r.bar > 1 ? ' class="dim"' : '') + '>' + r.bar + '</td><td>' + (r.prop ? '~' : '') + r.cols + '</td><td>' + r.rows + '</td>'
    + bars(r.cap, r.avg) + '<td class="l status">' + r.status + '</td><td class="l">' + r.licence + '</td>' + (withNote ? '<td class="l dim note">' + r.note + '</td>' : '') + '</tr>').join('');
  const nat = withNative ? '<tr class="native"><td>' + (rows.length + 1) + '</td><td class="l">Native</td><td>~10x27</td><td>' + n.cap + '</td><td>' + n.xh + '</td><td>21</td><td>' + n.adv + '</td><td>' + n.avgText.toFixed(2) + '</td><td>100%</td><td>16</td><td>-</td><td>-</td><td>~' + n.columns + '</td><td>' + n.rows + '</td>'
    + bars(n.cap, n.avgText) + '<td class="l">glasses</td><td class="l">-</td>' + (withNote ? '<td></td>' : '') + '</tr>' : '';
  return '<table>' + head + body + nat + '</table>';
}
document.getElementById('ladderTable').innerHTML = table(DATA.ladder, { withNative: true, withNote: true });
document.getElementById('otherTable').innerHTML = table(DATA.others, { withNote: true });
document.getElementById('overTable').innerHTML = DATA.propOver.length ? table(DATA.propOver, { withNote: true }) : '<p class="dim">None.</p>';
document.getElementById('altTable').innerHTML = table(DATA.alternates, { withNote: true });
document.getElementById('nativeAvg').textContent = DATA.native.avgText.toFixed(2) + ' px a character over the same text (about ' + DATA.native.columns + ' characters a line)';

// 2. Staircase: "Native" per font at a fixed 5x with a pixel grid, baselines aligned.
async function stairs() {
  const Z = 5, el = document.getElementById('stairs');
  const n = DATA.native, im = await shot(DATA.shots.compare);
  const above = Math.max(n.wordBase - 1, ...DATA.ladder.map(r => fonts[r.id].a)) + 1; // rows above baseline (+1 margin)
  const below = Math.max(6, ...DATA.ladder.map(r => fonts[r.id].h - fonts[r.id].a)) + 1;
  const H = above + below;
  const grid = (ctx, w) => { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w * Z, H * Z); ctx.fillStyle = '#1b231e'; for (let x = 0; x <= w; x++) ctx.fillRect(x * Z, 0, 1, H * Z); for (let y = 0; y <= H; y++) ctx.fillRect(0, y * Z, w * Z, 1); ctx.fillStyle = '#3b4a40'; ctx.fillRect(0, above * Z, w * Z, 1); };
  const figure = (c, caption) => { const f = document.createElement('figure'); f.append(c); const cap = document.createElement('figcaption'); cap.innerHTML = caption; f.append(cap); el.append(f); };
  for (const r of DATA.ladder) {
    const f = fonts[r.id], w = measure(f, 'Native') + 2;
    const c = document.createElement('canvas'); c.width = w * Z; c.height = H * Z;
    const ctx = c.getContext('2d'); grid(ctx, w);
    ctx.fillStyle = 'rgb(' + DATA.ink + ')';
    let x = 1;
    for (const ch of 'Native') {
      const g = glyph(f, ch), top = above - (g.y + g.h);
      g.r.forEach((bits, ry) => { for (let b = 0; b < g.w; b++) if (bits & (1 << (g.w - 1 - b))) ctx.fillRect((x + g.x + b) * Z + 1, (top + ry) * Z + 1, Z - 1, Z - 1); });
      x += g.d;
    }
    figure(c, '<b>' + r.step + '. ' + r.name + '</b><br>cap ' + r.cap + ' &middot; x ' + r.xh + ' &middot; avg ' + r.avg.toFixed(1));
  }
  // Native: copy the captured word pixel by pixel onto the same grid.
  const tmp = document.createElement('canvas'); tmp.width = 576; tmp.height = 288;
  const tctx = tmp.getContext('2d'); tctx.drawImage(im, 0, 0);
  const px = tctx.getImageData(0, 0, 576, 288).data;
  const w = n.word.x1 - n.word.x0 + 3;
  const c = document.createElement('canvas'); c.width = w * Z; c.height = H * Z;
  const ctx = c.getContext('2d'); grid(ctx, w);
  for (let y = 1; y < 30; y++) for (let x = n.word.x0; x <= n.word.x1; x++) { // row 0 is the frame
    const i = (y * 576 + x) * 4;
    if (px[i + 1] > 40) { ctx.fillStyle = 'rgb(' + px[i] + ',' + px[i + 1] + ',' + px[i + 2] + ')'; ctx.fillRect((x - n.word.x0 + 1) * Z + 1, (above - (n.wordBase + 1) + y) * Z + 1, Z - 1, Z - 1); }
  }
  figure(c, '<b>Native (simulator)</b><br>cap ' + n.cap + ' &middot; x ' + n.xh + ' &middot; avg ' + n.avgText.toFixed(1));
}

// 3. Sentences.
function sentences(target, rows) {
  const el = document.getElementById(target);
  el.innerHTML = '';
  const text = document.getElementById('sample').value;
  for (const r of rows) {
    const f = fonts[r.id];
    const c = canvasOf(Math.min(measure(f, text), 574) + 4, f.h + 2, (buf, bw) => drawText(buf, bw, f, text, 2, 1, 576));
    scale(c);
    const name = document.createElement('div'); name.className = 'name'; name.innerHTML = '<b>' + (r.step ? r.step + '. ' : '') + r.name + '</b><br>' + r.cell + ', cap ' + r.cap;
    el.append(name, c);
  }
  return el;
}
async function nativeSentence(el) {
  const n = DATA.native, im = await shot(DATA.shots.compare);
  const w = n.sentence.x1 - n.sentence.x0 + 3, h = 29; // rows 1..29: row 0 is the screen frame
  const c = document.createElement('canvas'); c.width = w; c.height = h; c.dataset.w = w; c.dataset.h = h;
  c.getContext('2d').drawImage(im, n.sentence.x0 - 1, 1, w, h, 0, 0, w, h);
  scale(c);
  const name = document.createElement('div'); name.className = 'name'; name.innerHTML = '<b>Native</b><br>~10x27, cap ' + n.cap + ' (capture)';
  el.append(name, c);
}

// 4. Reader pages, filled from the end of the reply with hanging indents like the HUD Desk reader.
// Wrapping is by pixel width for both kinds (for a cell font that is the same as by columns).
function wrap(f, text, width) {
  const out = [];
  for (const line of text.split('\\n')) {
    const lead = /^(\\s*(?:[>/] |[-*] |\\d+\\. )?\\s*)/.exec(line)[1];
    const indent = measure(f, lead);
    let rest = line, first = true;
    while (measure(f, rest) > (first ? width : width - indent)) {
      const avail = first ? width : width - indent;
      let cut = -1;
      for (let i = rest.indexOf(' ', first ? lead.length : 0); i > 0; i = rest.indexOf(' ', i + 1)) {
        if (measure(f, rest.slice(0, i)) <= avail) cut = i; else break;
      }
      if (cut <= 0) { cut = 1; while (cut < rest.length && measure(f, rest.slice(0, cut + 1)) <= avail) cut++; }
      out.push({ text: rest.slice(0, cut).trimEnd(), indent: first ? 0 : indent });
      rest = rest.slice(cut).trimStart();
      first = false;
    }
    out.push({ text: rest, indent: first ? 0 : indent });
  }
  return out;
}
function page(f) {
  const statusY = 288 - 1 - 2 - f.h, dividerY = statusY - 3;
  const rows = Math.floor((dividerY - 2 - 4) / f.h);
  // Cell fonts: whole cells, centred inside the frame (fineLayout). Proportional: 1 px margins.
  const cell = f.prop ? 0 : glyph(f, 'M').d;
  const textW = f.prop ? 572 : Math.floor(574 / cell) * cell, textX = f.prop ? 2 : 1 + Math.floor((574 - textW) / 2);
  const lines = wrap(f, DATA.pageText, textW).slice(-rows);
  return canvasOf(576, 288, (buf, bw) => {
    rect(buf, bw, 0, 0, 576, 1); rect(buf, bw, 0, 287, 576, 1); rect(buf, bw, 0, 0, 1, 288); rect(buf, bw, 575, 0, 1, 288);
    lines.forEach((l, i) => drawText(buf, bw, f, l.text, textX + l.indent, 4 + i * f.h, textX + textW));
    rect(buf, bw, textX, dividerY, textW, 1);
    const right = '1m23s [Tap&Hold] Pg2/2', rightX = textX + textW - measure(f, right);
    drawText(buf, bw, f, 'Composer 2.5 * Computing...', textX, statusY, rightX - glyph(f, ' ').d);
    drawText(buf, bw, f, right, rightX, statusY);
  });
}
function pageFigures(el, rows) {
  for (const r of rows) {
    const fig = document.createElement('figure'), c = page(fonts[r.id]); scale(c); fig.append(c);
    const cap = document.createElement('figcaption'); cap.innerHTML = '<b>' + (r.step ? r.step + '. ' : '') + r.name + '</b> &middot; ' + (r.prop ? 'about ' : '') + r.cols + ' characters x ' + r.rows + ' rows'; fig.append(cap); el.append(fig);
  }
}
async function pages() {
  pageFigures(document.getElementById('otherPages'), DATA.others);
  const el = document.getElementById('pages');
  for (const r of DATA.ladder) {
    const fig = document.createElement('figure'), c = page(fonts[r.id]); scale(c); fig.append(c);
    const cap = document.createElement('figcaption'); cap.innerHTML = '<b>' + r.step + '. ' + r.name + '</b> &middot; ' + (r.prop ? 'about ' : '') + r.cols + ' characters x ' + r.rows + ' rows'; fig.append(cap); el.append(fig);
  }
  const im = await shot(DATA.shots.page);
  const c = document.createElement('canvas'); c.width = 576; c.height = 288; c.dataset.w = 576; c.dataset.h = 288;
  c.getContext('2d').drawImage(im, 0, 0); scale(c);
  const fig = document.createElement('figure'); fig.append(c);
  const cap = document.createElement('figcaption'); cap.innerHTML = '<b>Native (simulator capture)</b> &middot; about ' + DATA.native.columns + ' characters x 9 rows'; fig.append(cap); el.append(fig);
}

// Controls.
const zoomEl = document.getElementById('zoom');
for (const z of [1, 2, 3, 4]) {
  const b = document.createElement('button'); b.textContent = z + 'x'; if (z === zoom) b.className = 'on';
  b.onclick = () => { zoom = z; zoomEl.querySelectorAll('button').forEach(x => x.className = x === b ? 'on' : ''); scaleAll(); };
  zoomEl.append(b);
}
const sample = document.getElementById('sample');
sample.value = DATA.sample;
async function drawSentences() {
  const el = sentences('lines', DATA.ladder); await nativeSentence(el);
  sentences('otherLines', DATA.others); sentences('overLines', DATA.propOver); sentences('altLines', DATA.alternates);
}
sample.oninput = drawSentences;
stairs(); drawSentences(); pages().then(scaleAll);
</script>
</body></html>
`;
mkdirSync(path.dirname(OUT), { recursive: true });
writeFileSync(OUT, html, 'utf8');
// Console summary (the same figures the page shows).
console.log(`wrote ${OUT} (${(html.length / 1024).toFixed(0)} KB); ink ${ink}; native cap ${native.cap}, avg ${native.avgText.toFixed(2)} px, ~${native.columns} chars`);
const line = r => `${String(r.step).padStart(4)}  ${r.name.padEnd(24)} ${r.cell.padEnd(8)} ${String(r.cap).padStart(3)} ${String(r.xh).padStart(3)} ${r.avg.toFixed(2).padStart(6)} ${String(r.pct).padStart(4)}% ${String(r.stem).padStart(4)} ${String(r.bar).padStart(3)} ${String(r.cols).padStart(5)} ${String(r.rows).padStart(4)}  ${r.status}`;
console.log('step  font                     cell     cap   x    avg  vs nat stem bar chars rows  status');
for (const r of data.ladder) console.log(line(r));
console.log('other fonts within native:'); for (const r of data.others) console.log(line(r));
if (data.propOver.length) { console.log('overshoot native:'); for (const r of data.propOver) console.log(line(r), '|', r.note); }
