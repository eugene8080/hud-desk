// HD Mono, the phone page's font (app/src/fonts/hd-mono.woff2), read for the tests: its characters
// (the cmap) and its name records, decoded with the same WOFF2 reader that checks the build
// (scripts/build-hd-mono.mjs). Not a test file itself (no .test.mjs).
import { readFileSync } from 'node:fs';
import { decodeWoff2 } from '../scripts/build-hd-mono.mjs';

export const HD_MONO_PATH = new URL('../app/src/fonts/hd-mono.woff2', import.meta.url);
export const hdMonoBytes = () => readFileSync(HD_MONO_PATH);

export function hdMonoTables() {
  return Object.fromEntries(decodeWoff2(hdMonoBytes()).map(t => [t.tag, t.data]));
}

// The characters the font has: cmap format 4 (BMP) and 12 (all planes), glyph 0 excluded.
export function hdMonoChars() {
  const cmap = hdMonoTables().cmap;
  const chars = new Set();
  const count = cmap.readUInt16BE(2);
  for (let i = 0; i < count; i++) {
    const offset = cmap.readUInt32BE(4 + 8 * i + 4);
    const format = cmap.readUInt16BE(offset);
    if (format === 4) {
      const segX2 = cmap.readUInt16BE(offset + 6), seg = segX2 / 2;
      const ends = offset + 14, starts = ends + segX2 + 2, deltas = starts + segX2, ranges = deltas + segX2;
      for (let s = 0; s < seg; s++) {
        const end = cmap.readUInt16BE(ends + 2 * s), start = cmap.readUInt16BE(starts + 2 * s);
        const delta = cmap.readInt16BE(deltas + 2 * s), rangeOffset = cmap.readUInt16BE(ranges + 2 * s);
        for (let c = start; c <= end && c !== 0xffff; c++) {
          let glyph;
          if (rangeOffset === 0) glyph = (c + delta) & 0xffff;
          else {
            const at = ranges + 2 * s + rangeOffset + 2 * (c - start);
            glyph = cmap.readUInt16BE(at);
            if (glyph !== 0) glyph = (glyph + delta) & 0xffff;
          }
          if (glyph !== 0) chars.add(c);
        }
      }
    } else if (format === 12) {
      const groups = cmap.readUInt32BE(offset + 12);
      for (let g = 0; g < groups; g++) {
        const at = offset + 16 + 12 * g;
        for (let c = cmap.readUInt32BE(at); c <= cmap.readUInt32BE(at + 4); c++) chars.add(c);
      }
    }
  }
  return chars;
}

// Name records (Windows platform, UTF-16BE) as [nameID, text].
export function hdMonoNames() {
  const name = hdMonoTables().name;
  const count = name.readUInt16BE(2), storage = name.readUInt16BE(4);
  const out = [];
  for (let i = 0; i < count; i++) {
    const at = 6 + 12 * i;
    const platform = name.readUInt16BE(at), nameId = name.readUInt16BE(at + 6);
    const length = name.readUInt16BE(at + 8), offset = name.readUInt16BE(at + 10);
    if (platform !== 3) continue;
    const bytes = name.subarray(storage + offset, storage + offset + length);
    let text = '';
    for (let j = 0; j + 1 < bytes.length; j += 2) text += String.fromCharCode(bytes.readUInt16BE(j));
    out.push([nameId, text]);
  }
  return out;
}

// Width of a text as the phone page draws it in HD Mono: 0.6 em for every character the font has (all
// of its glyphs advance 600 of 1000 units, bold too); CJK, kana and Hangul fall back to the phone's
// font, one em each; anything else falls back to Roboto (the advance table the header test uses), or
// one em when unknown (errs long).
export function monoWidth(text, px, chars, roboto) {
  let width = 0;
  for (const ch of text) {
    const code = ch.codePointAt(0);
    if (chars.has(code)) width += 0.6 * px;
    else if (/[ᄀ-ᇿ⺀-鿿가-힯豈-﫿＀-￯]/u.test(ch)) width += px;
    else width += (roboto?.regular?.[code.toString(16)] ?? 1) * px;
  }
  return width;
}
