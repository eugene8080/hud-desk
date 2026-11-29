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
// screenshots of the official simulator's native renderer (store/screenshots/05, 18).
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
        for (i++; i < lines.length && !lines[i].startsWith('ENDCHAR'); i++) g.rows.push(parseInt(lines[i].trim(), 16));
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
  };
}

// ---- Metrics -----------------------------------------------------------------------------------
function inkBox(font, ch) {
  const rows = font.glyphs.get(ch.codePointAt(0));
  if (!rows) throw new Error(`no glyph ${ch}`);
  let top = -1, bottom = -1, left = font.width, right = -1;
  rows.forEach((r, y) => {
    if (!r) return;
    if (top < 0) top = y;
    bottom = y;
    for (let b = 0; b < font.width; b++) if (r & (1 << (font.width - 1 - b))) { left = Math.min(left, b); right = Math.max(right, b); }
  });
  return { top, bottom, height: bottom - top + 1, width: right - left + 1 };
}
function metrics(font) {
  const H = inkBox(font, 'H'), x = inkBox(font, 'x'), d = inkBox(font, 'd'), g = inkBox(font, 'g'), M = inkBox(font, 'M');
  return { cap: H.height, xh: x.height, span: g.bottom - Math.min(d.top, H.top) + 1, desc: g.bottom - H.bottom, mInk: M.width };
}
// The reader layout of app/src/fine-text.ts fineLayout(): 1 px frame, rows from y 4, divider,
// one status row; columns = whole cells inside the frame (574 px).
function layout(font) {
  const statusY = 288 - 1 - 2 - font.height, dividerY = statusY - 3;
  return { rows: Math.floor((dividerY - 2 - 4) / font.height), columns: Math.floor(574 / font.width) };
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
const LADDER = [
  { id: 'sci5x11', name: 'Scientifica 5x11', font: app.scientifica, status: 'app', licence: 'OFL 1.1' },
  { id: 'ter6x12', name: 'Terminus 6x12', font: app.terminus, status: 'app', licence: 'OFL 1.1' },
  { id: 'fix6x13', name: 'Misc Fixed 6x13', font: app.fixed, status: 'app', licence: 'public domain' },
  { id: 'fix7x14', name: 'Misc Fixed 7x14', font: readBdf(U('7x14'), '7x14'), status: 'new', licence: 'public domain' },
  { id: 'tt8x15', name: 'UW ttyp0 8x15', font: readTtyp0(15, 'ttyp0 15'), status: 'new', licence: 'ttyp0 (MIT-style)' },
  { id: 'tt9x17', name: 'UW ttyp0 9x17', font: readTtyp0(17, 'ttyp0 17'), status: 'new', licence: 'ttyp0 (MIT-style)' },
  { id: 'ter10x18', name: 'Terminus 10x18', font: readBdf(T(18), 'ter 18'), status: 'new', licence: 'OFL 1.1' },
  { id: 'ter10x20', name: 'Terminus 10x20', font: readBdf(T(20), 'ter 20'), status: 'new', licence: 'OFL 1.1' },
  { id: 'ter11x22', name: 'Terminus 11x22', font: readBdf(T(22), 'ter 22'), status: 'new', licence: 'OFL 1.1' },
  { id: 'ter12x24', name: 'Terminus 12x24', font: readBdf(T(24), 'ter 24'), status: 'new', licence: 'OFL 1.1' },
];
const ALTERNATES = [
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
for (const entry of [...LADDER, ...ALTERNATES]) {
  if (entry.font.clipped) throw new Error(`${entry.name}: ${entry.font.clipped} pixels outside the cell`);
  entry.m = metrics(entry.font);
  entry.l = layout(entry.font);
}

// ---- Native measurements -----------------------------------------------------------------------
const GLASS_ADVANCE = (() => {
  const src = readFileSync(path.join(REPO, 'app/src/text.ts'), 'utf8');
  const m = /const GLASS_ADVANCE = (\[[^\]]+\]);/.exec(src);
  if (!m) throw new Error('GLASS_ADVANCE not found in app/src/text.ts');
  return JSON.parse(m[1]);
})();
const nativeWidth = s => [...s].reduce((sum, ch) => sum + (GLASS_ADVANCE[ch.codePointAt(0) - 32] ?? 21), 0);

const shot18 = path.join(REPO, 'store/screenshots/18-compare-fonts.png');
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
const NATIVE_TEXT = 'The sign-in flow now shares one session check. Changes ready for review: expired sessions show a clear message, existing sessions stay signed in.';
const native = {
  cap: N.bottom - N.top + 1, xh: 11, lineH: 27, adv: '4-17 (a-z 9.8)',
  // Average advance over ordinary text (spaces and punctuation included) and the characters per
  // 574 px line that gives.
  avgText: nativeWidth(NATIVE_TEXT) / NATIVE_TEXT.length,
  rows: 9,
};
native.columns = Math.floor(574 / native.avgText);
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

// ---- HTML --------------------------------------------------------------------------------------
const pack = entry => ({
  id: entry.id, name: entry.name, w: entry.font.width, h: entry.font.height, a: entry.font.ascent,
  g: Object.fromEntries([...entry.font.glyphs].map(([code, rows]) => [code, rows.map(r => r.toString(16)).join(',')])),
});
const row = (e, i) => ({
  step: i, id: e.id, name: e.name, cell: `${e.font.width}x${e.font.height}`, adv: e.font.width, pitch: e.font.height,
  cap: e.m.cap, xh: e.m.xh, span: e.m.span, mInk: e.m.mInk, cols: e.l.columns, rows: e.l.rows, status: e.status, licence: e.licence, note: e.note ?? '',
});
const data = {
  ink, sample: SAMPLE, pageText,
  fonts: [...LADDER, ...ALTERNATES].map(pack),
  ladder: LADDER.map((e, i) => row(e, i + 1)),
  alternates: ALTERNATES.map(e => row(e, '')),
  native: { ...native, word, wordBase: N.bottom, sentence, sentenceTop: nativeRow.top, sentenceBottom: nativeRow.bottom },
  shots: {
    compare: `data:image/png;base64,${readFileSync(shot18).toString('base64')}`,
    page: `data:image/png;base64,${readFileSync(shot05).toString('base64')}`,
  },
};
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
  tr.native td { color: var(--ink); }
  tr.app td.status { color: var(--ink); }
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
<p class="dim">Generated ${generated} by scripts/font-ladder.mjs. Every font is drawn from its own bitmap at its own pixel grid (no scaling, no smoothing) in the colour of the glasses captures. Native rows are cropped from the official simulator's native renderer (store/screenshots/18-compare-fonts.png and 05-coding-native.png).</p>

<div class="controls">
  <span>Zoom</span><span id="zoom"></span>
  <label>Sample <input id="sample" spellcheck="false"></label>
  <span class="dim">Zoom 1x = glasses pixels; 2x or 3x is closer to how big the lenses look.</span>
</div>

<h2>1. Suggested ladder</h2>
<p>One step = one more pixel of capital height (or, where no font exists at the next height, one more pixel of width at the same height). Advance is the cell width every character takes. Columns and rows are for the HUD Desk reader page (574 px inside the frame, one status row).</p>
<div id="ladderTable"></div>
<p class="dim">Native has no monospace twin: it is proportional (an i is 5 px, an M 16 px). Over ordinary text, spaces included, it averages <span id="nativeAvg"></span> px a character. A monospace font needs a cell wide enough for M and W, so at native's letter size (capitals 15-16) the cell is 12 px and a line holds fewer characters than native. UW ttyp0 9x17 is the last step narrower than native's average a-z letter (9.8 px); from Terminus 10x18 on, every line holds fewer characters than a native line.</p>

<h2>2. Letter size step by step</h2>
<p>The word "Native" in each ladder font, every canvas aligned on its baseline, the native renderer's own word last.</p>
<div class="stairs" id="stairs"></div>

<h2>3. Sample sentence</h2>
<p>The Compare fonts sentence in each ladder font; native is cropped from the simulator capture. Type in the Sample box to change the pixel-font rows (native stays the captured sentence).</p>
<div class="lines" id="lines"></div>

<h2>4. Reader page</h2>
<p>A full 576x288 page per font, laid out like the HUD Desk reader (frame, rows from y 4, divider, status row) and filled from the end of the same reply, so every page ends with the lines of the native page (last).</p>
<div class="pages" id="pages"></div>

<h2>5. Alternates</h2>
<p>Other fonts measured for the same steps, with the reason each is not in the ladder.</p>
<div id="altTable"></div>
<div class="lines" id="altLines"></div>

<h2>6. Sources and licences</h2>
<ul>
  <li>Misc Fixed 6x13, 7x13, 7x14, 8x13, 9x15, 10x20: public domain. Markus Kuhn's ucs-fonts (cl.cam.ac.uk/~mgk25/ucs-fonts.html), the X11 "fixed" fonts.</li>
  <li>Terminus 4.49.1 (ter-u14n ... ter-u24n): SIL OFL 1.1, Dimitar Zhekov; "Terminus" is a Reserved Font Name. sourceforge.net/projects/terminus-font.</li>
  <li>UW ttyp0 2.1 (t0-13 ... t0-22): ttyp0 License (MIT-style; a modified font must be renamed, without "UW"), Uwe Waldmann. people.mpi-inf.mpg.de/~uwe/misc/uw-ttyp0. The 13/15/17 sizes are built the way its Makefile builds them (next even size, bottom row removed, then its own redesigned glyphs).</li>
  <li>Spleen 2.1.0: BSD-2-Clause, Frederic Cambus. github.com/fcambus/spleen.</li>
  <li>Sony 8x16: Sony X11 licence (use, copy, modify, distribute with the notice). gitlab.freedesktop.org/xorg/font/sony-misc.</li>
  <li>In the app already: Scientifica (OFL 1.1), GohuFont (WTFPL), Departure Mono (OFL 1.1), Terminus 6x12, Misc Fixed 6x13.</li>
</ul>
<p class="dim">Measured on the bitmaps: capitals = rows of ink in H; x-height = rows in x; span = top of d (or H) to the bottom of g; M ink = columns of ink in M. Native: capitals and x-height from the simulator capture, widths from GLASS_ADVANCE in app/src/text.ts.</p>
</main>
<script>
const DATA = ${JSON.stringify(data)};
const INK = DATA.ink.split(',').map(Number);
const fonts = Object.fromEntries(DATA.fonts.map(f => [f.id, { ...f, g: Object.fromEntries(Object.entries(f.g).map(([c, rows]) => [c, rows.split(',').map(h => parseInt(h, 16))])) }]));
let zoom = 2;

// Draw text into an RGBA buffer (w x h) at x, y; returns the x after the last cell. Characters the
// font lacks draw as its '?' so a gap is never mistaken for a space.
function drawText(buf, bw, font, text, x, y, maxCols = Infinity) {
  let cols = 0;
  for (const ch of text) {
    if (cols++ >= maxCols) break;
    const rows = font.g[ch.codePointAt(0)] ?? font.g[63];
    if (rows) rows.forEach((bits, r) => {
      const py = y + r;
      for (let b = 0; b < font.w; b++) if (bits & (1 << (font.w - 1 - b))) {
        const px = x + b, i = (py * bw + px) * 4;
        if (px >= 0 && px < bw && py >= 0 && i + 3 < buf.length) { buf[i] = INK[0]; buf[i + 1] = INK[1]; buf[i + 2] = INK[2]; buf[i + 3] = 255; }
      }
    });
    x += font.w;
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

// 1. Ladder table, with bars for capitals and advance so the steps show at a glance.
function table(rows, withNative) {
  const n = DATA.native;
  const head = '<tr><th>step</th><th class="l">font</th><th>cell</th><th>capitals</th><th>x-height</th><th>span</th><th>advance</th><th>M ink</th><th>cols</th><th>rows</th><th class="l"></th><th class="l">status</th><th class="l">licence</th>' + (withNative ? '' : '<th class="l">note</th>') + '</tr>';
  const body = rows.map(r => '<tr class="' + (r.status === 'app' ? 'app' : '') + '"><td>' + r.step + '</td><td class="l">' + r.name + '</td><td>' + r.cell + '</td><td>' + r.cap + '</td><td>' + r.xh + '</td><td>' + r.span + '</td><td>' + r.adv + '</td><td>' + r.mInk + '</td><td>' + r.cols + '</td><td>' + r.rows + '</td>'
    + '<td class="l"><span class="bar" style="width:' + r.cap * 6 + 'px" title="capitals"></span><br><span class="bar" style="width:' + r.adv * 6 + 'px;opacity:.4" title="advance"></span></td>'
    + '<td class="l status">' + r.status + '</td><td class="l">' + r.licence + '</td>' + (withNative ? '' : '<td class="l dim">' + r.note + '</td>') + '</tr>').join('');
  const nat = withNative ? '<tr class="native"><td>' + (rows.length + 1) + '</td><td class="l">Native</td><td>~10x27</td><td>' + n.cap + '</td><td>' + n.xh + '</td><td>21</td><td>' + n.adv + '</td><td>16</td><td>~' + n.columns + '</td><td>' + n.rows + '</td>'
    + '<td class="l"><span class="bar" style="width:' + n.cap * 6 + 'px"></span><br><span class="bar" style="width:' + (n.avgText * 6).toFixed(0) + 'px;opacity:.4"></span></td><td class="l">glasses</td><td class="l">-</td></tr>' : '';
  return '<table>' + head + body + nat + '</table>';
}
document.getElementById('ladderTable').innerHTML = table(DATA.ladder, true);
document.getElementById('altTable').innerHTML = table(DATA.alternates, false);
document.getElementById('nativeAvg').textContent = DATA.native.avgText.toFixed(1) + ' (about ' + DATA.native.columns + ' characters a line)';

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
    const f = fonts[r.id], w = f.w * 6 + 2;
    const c = document.createElement('canvas'); c.width = w * Z; c.height = H * Z;
    const ctx = c.getContext('2d'); grid(ctx, w);
    ctx.fillStyle = 'rgb(' + DATA.ink + ')';
    let x = 1;
    for (const ch of 'Native') {
      const rows = f.g[ch.codePointAt(0)];
      rows.forEach((bits, ry) => { for (let b = 0; b < f.w; b++) if (bits & (1 << (f.w - 1 - b))) ctx.fillRect((x + b) * Z + 1, (above - f.a + ry) * Z + 1, Z - 1, Z - 1); });
      x += f.w;
    }
    figure(c, '<b>' + r.name + '</b><br>cap ' + r.cap + ' &middot; x ' + r.xh + ' &middot; adv ' + r.adv);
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
  figure(c, '<b>Native (simulator)</b><br>cap ' + n.cap + ' &middot; x ' + n.xh + ' &middot; adv ' + n.adv);
}

// 3. Sentences (ladder) and alternates.
function sentences(target, rows) {
  const el = document.getElementById(target);
  el.innerHTML = '';
  const text = document.getElementById('sample').value;
  for (const r of rows) {
    const f = fonts[r.id];
    const cols = Math.min([...text].length, Math.floor(574 / f.w));
    const c = canvasOf(cols * f.w + 4, f.h + 2, (buf, bw) => drawText(buf, bw, f, text, 2, 1));
    scale(c);
    const name = document.createElement('div'); name.className = 'name'; name.innerHTML = '<b>' + r.name + '</b><br>' + r.cell + ', cap ' + r.cap;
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
function wrap(text, cols) {
  const out = [];
  for (const line of text.split('\\n')) {
    const lead = /^(\\s*(?:[>/] |[-*] |\\d+\\. )?\\s*)/.exec(line)[1].length;
    let rest = line;
    while ([...rest].length > cols) {
      let cut = rest.lastIndexOf(' ', cols);
      if (cut <= lead) cut = cols;
      out.push(rest.slice(0, cut).trimEnd());
      rest = ' '.repeat(lead) + rest.slice(cut).trimStart();
    }
    out.push(rest);
  }
  return out;
}
function page(f) {
  const statusY = 288 - 1 - 2 - f.h, dividerY = statusY - 3;
  const rows = Math.floor((dividerY - 2 - 4) / f.h), cols = Math.floor(574 / f.w);
  const textW = cols * f.w, textX = 1 + Math.floor((574 - textW) / 2);
  const lines = wrap(DATA.pageText, cols).slice(-rows);
  return canvasOf(576, 288, (buf, bw) => {
    rect(buf, bw, 0, 0, 576, 1); rect(buf, bw, 0, 287, 576, 1); rect(buf, bw, 0, 0, 1, 288); rect(buf, bw, 575, 0, 1, 288);
    lines.forEach((l, i) => drawText(buf, bw, f, l, textX, 4 + i * f.h, cols));
    rect(buf, bw, textX, dividerY, textW, 1);
    const right = '1m23s [Tap&Hold] Pg2/2';
    drawText(buf, bw, f, 'Composer 2.5 * Computing...', textX, statusY, cols - right.length - 1);
    drawText(buf, bw, f, right, textX + (cols - right.length) * f.w, statusY);
  });
}
async function pages() {
  const el = document.getElementById('pages');
  for (const r of DATA.ladder) {
    const fig = document.createElement('figure'), c = page(fonts[r.id]); scale(c); fig.append(c);
    const cap = document.createElement('figcaption'); cap.innerHTML = '<b>' + r.step + '. ' + r.name + '</b> &middot; ' + r.cols + ' columns x ' + r.rows + ' rows'; fig.append(cap); el.append(fig);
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
async function drawSentences() { const el = sentences('lines', DATA.ladder); await nativeSentence(el); sentences('altLines', DATA.alternates); }
sample.oninput = drawSentences;
stairs(); drawSentences(); pages().then(scaleAll);
</script>
</body></html>
`;
mkdirSync(path.dirname(OUT), { recursive: true });
writeFileSync(OUT, html, 'utf8');
// Console summary as a padded table (the same figures the page shows).
console.log(`wrote ${OUT} (${(html.length / 1024).toFixed(0)} KB); ink ${ink}; native cap ${native.cap}, avg ${native.avgText.toFixed(2)} px, ~${native.columns} chars`);
console.log('step  font              cell   cap  x  span  adv  cols rows  status');
for (const r of data.ladder) console.log(`${String(r.step).padStart(4)}  ${r.name.padEnd(17)} ${r.cell.padEnd(6)} ${String(r.cap).padStart(3)} ${String(r.xh).padStart(2)} ${String(r.span).padStart(5)} ${String(r.adv).padStart(4)} ${String(r.cols).padStart(5)} ${String(r.rows).padStart(4)}  ${r.status}`);
