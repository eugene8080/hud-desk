// Embeds the HUD home editor's fonts into docs/hud-home/hud-home-editor.html: HUD Desk's own pixel
// fonts, and the outline fonts of the Garmin faces (subset by scripts/build-hud-home-vector-fonts.py
// into docs/hud-home/fonts/, SIL Open Font License, OFL texts beside them).
// Usage: node scripts/build-hud-home-fonts.mjs [--check]
//   --check  exit 1 if the page's HUD-FONTS block differs from what this script would write
//            (tests/hud-home-design.test.mjs runs the same comparison).
//
// Source of truth: the app's glyph tables (app/src/fonts/glyphs.ts, app/src/fonts/proportional.ts)
// and the app's font list (app/src/fine-text.ts CELL_TABLES, PROP_TABLES and NAMES), so the editor
// offers exactly the fonts the glasses' small-text pages draw, in the app's menu order.
// The glasses' native firmware font is not here: no glyph data for it exists outside the glasses,
// and the HUD home is one drawn image, which cannot use native text.
//
// Output: one block between the markers `/* BEGIN HUD-FONTS` and `/* END HUD-FONTS */` that
// defines `const HUD_FONTS = [...]`. Every font, cell or proportional, is written in the
// proportional entry format (advance, ink box, BDF offsets), so the renderer has one glyph path:
//   hex code ':' adv ',' w ',' h ',' xoff ',' yoff ',' rows
// rows: 2 hex digits per started 8 px of width, high bit = leftmost pixel; yoff is the ink box's
// bottom edge above the baseline (negative = below). Only the characters a HUD needs are kept
// (printable ASCII, degree sign, middle dot, ellipsis), which keeps the page small.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const PAGE = resolve('docs/hud-home/hud-home-editor.html');
const KEEP = new Set([...Array.from({ length: 0x7f - 0x20 }, (_, i) => 0x20 + i), 0xb0, 0xb7, 0x2026]);

/** Reads `export const NAME = { ..., glyphs: '...' }` tables from a generated font module. */
function readTables(file) {
  const src = readFileSync(resolve(file), 'utf8');
  const out = new Map();
  // Each table is one line: metadata keys, then the glyph string in single quotes.
  for (const m of src.matchAll(/^export const (\w+) = \{([^']*)glyphs: '([^']*)'/gm)) {
    const meta = {};
    for (const kv of m[2].matchAll(/(\w+):\s*([\w.-]+)/g)) meta[kv[1]] = kv[2] === 'true' ? true : Number(kv[2]);
    out.set(m[1], { ...meta, glyphs: m[3] });
  }
  if (!out.size) throw new Error(`no font tables found in ${file}`);
  return out;
}

/** Parses `const NAME = { key: VALUE, ... };` (one level, identifiers or strings) from fine-text.ts. */
function readObject(src, name) {
  const m = new RegExp(`const ${name}(?::[^=]*)? = \\{([\\s\\S]*?)\\};`).exec(src);
  if (!m) throw new Error(`${name} not found in app/src/fine-text.ts`);
  const o = {};
  // Strip line comments first: NAMES carries explanatory comments between its entries.
  const body = m[1].replace(/\/\/[^\n]*/g, '');
  for (const kv of body.matchAll(/(\w+):\s*(?:'([^']*)'|(\w+))/g)) o[kv[1]] = kv[2] ?? kv[3];
  return o;
}

function build() {
  const fine = readFileSync(resolve('app/src/fine-text.ts'), 'utf8');
  const cell = readObject(fine, 'CELL_TABLES');
  const prop = readObject(fine, 'PROP_TABLES');
  const names = readObject(fine, 'NAMES');
  const tables = new Map([...readTables('app/src/fonts/glyphs.ts'), ...readTables('app/src/fonts/proportional.ts')]);
  const fonts = [];
  for (const [id, exportName] of [...Object.entries(cell), ...Object.entries(prop)]) {
    const t = tables.get(exportName);
    if (!t) throw new Error(`font table ${exportName} (${id}) not found`);
    const isProp = !!t.prop;
    const entries = [];
    for (const e of t.glyphs.split(';')) {
      const [hex, rest] = e.split(':');
      const code = parseInt(hex, 16);
      if (!KEEP.has(code)) continue;
      if (isProp) { entries.push(`${hex}:${rest}`); continue; }
      // Cell font: the whole cell is the ink box. Its bottom row sits (height - ascent) rows below
      // the baseline, so yoff = ascent - height. Rows are one byte each (every cell font the app
      // uses is at most 8 px wide; a wider one would need two bytes and is refused below).
      if (t.width > 8) throw new Error(`${id}: cells wider than 8 px are not supported`);
      entries.push(`${hex}:${t.width},${t.width},${t.height},0,${t.ascent - t.height},${rest}`);
    }
    if (!entries.some((e) => e.startsWith('30:'))) throw new Error(`${id}: no digit zero`);
    // Monospace: every printable ASCII glyph has the advance of '0' (cell fonts always are).
    const adv = new Map(entries.map((e) => [parseInt(e.split(':')[0], 16), Number(e.split(':')[1].split(',')[0])]));
    let mono = true;
    for (let c = 0x21; c <= 0x7e; c++) if (adv.has(c) && adv.get(c) !== adv.get(0x30)) mono = false;
    // Menu label as the app writes it (fineMenuLabel): monospace fonts carry their cell.
    const base = names[id] || id;
    const name = mono ? `${base.replace(/ \d+$/, '')} ${adv.get(0x30)}x${t.height}` : base;
    fonts.push({ id, name, mono, height: t.height, ascent: t.ascent, glyphs: entries.join(';') });
  }
  const lines = fonts.map((f) => `  ${JSON.stringify(f)},`);
  // Outline fonts: the subset TrueType file as base64, plus the metrics the renderer measures with
  // (so widths are the same in the browser and in Node, where no font engine exists).
  const vdir = resolve('docs/hud-home/fonts');
  const metrics = JSON.parse(readFileSync(join(vdir, 'metrics.json'), 'utf8'));
  const vlines = Object.entries(metrics).map(([id, m]) => {
    if (!existsSync(join(vdir, `${id}-OFL.txt`))) throw new Error(`docs/hud-home/fonts/${id}-OFL.txt is missing: every embedded font needs its licence`);
    const data = readFileSync(join(vdir, `${id}.ttf`)).toString('base64');
    return `  ${JSON.stringify({ id, name: m.name, family: `HUDF-${id}`, upm: m.upm, cap: m.cap, asc: m.asc, desc: m.desc, axes: m.axes, adv: m.adv, data })},`;
  });
  return [
    '/* BEGIN HUD-FONTS (generated by scripts/build-hud-home-fonts.mjs; do not edit by hand) =====',
    '   HUD Desk\'s pixel fonts, the ones the glasses\' small-text pages use, in the app\'s menu order.',
    '   Source: app/src/fonts/glyphs.ts and app/src/fonts/proportional.ts (licences and notices:',
    '   app/src/fonts/*LICENSE*.txt, *OFL.txt, *COPYING.txt). Characters kept: printable ASCII,',
    '   degree sign, middle dot, ellipsis. Entry: hex code ":" adv,w,h,xoff,yoff,rows (BDF offsets',
    '   from the pen on the baseline; rows 2 hex digits per started 8 px, high bit = leftmost).',
    '   ========================================================================================= */',
    'const HUD_FONTS = [',
    ...lines,
    '];',
    '// Outline fonts (SIL Open Font License 1.1; docs/hud-home/fonts/*-OFL.txt): subset TrueType as base64.',
    '// Blex Mono is IBM Plex Mono subset and renamed, as the OFL requires for its Reserved Font Name "Plex".',
    'const HUD_VECTOR_FONTS = [',
    ...vlines,
    '];',
    '/* END HUD-FONTS */',
  ].join('\n');
}

const html = readFileSync(PAGE, 'utf8');
const a = html.indexOf('/* BEGIN HUD-FONTS');
const endMark = '/* END HUD-FONTS */';
const b = html.indexOf(endMark);
if (a < 0 || b < a) throw new Error('the page has no HUD-FONTS markers');
// Keep the page's own line endings (a Windows checkout has CRLF; the repository stores LF).
const block = build().replace(/\n/g, html.includes('\r\n') ? '\r\n' : '\n');
const next = html.slice(0, a) + block + html.slice(b + endMark.length);
if (process.argv.includes('--check')) {
  if (next !== html) { console.error('HUD-FONTS block is out of date: run node scripts/build-hud-home-fonts.mjs'); process.exit(1); }
  console.log('HUD-FONTS block is up to date');
} else {
  writeFileSync(PAGE, next);
  console.log(`wrote ${block.length} characters of font data into docs/hud-home/hud-home-editor.html`);
}
