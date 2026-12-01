// HD Mono, step 2: the TTF from scripts/build-hd-mono.py -> WOFF2 for the app (app/src/fonts/hd-mono.woff2).
//
// This PC's Python has no brotli module (fontTools needs it to write WOFF2), and nothing is downloaded
// for it: Node's built-in zlib has Brotli, and WOFF2 (W3C, 2018) is a small container around one Brotli
// stream. The glyf and loca tables use the format's "null transform" (transform version 3), which the
// spec allows: every table is stored as it is, and the file is a little larger than with the glyf
// transform. After writing, the script decodes its own output and checks that every table comes back
// byte for byte, so a mistake in the container cannot ship. Browsers are the final check (the phone
// page loads it with FontFace in tests run by hand; see the commit notes).
//
//   node scripts/build-hd-mono.mjs <hd-mono.ttf> [app/src/fonts/hd-mono.woff2]
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import zlib from 'node:zlib';

// The 63 table tags WOFF2 stores as a 6-bit index (spec, Table 1), in their order.
const KNOWN = ['cmap', 'head', 'hhea', 'hmtx', 'maxp', 'name', 'OS/2', 'post', 'cvt ', 'fpgm', 'glyf', 'loca', 'prep',
  'CFF ', 'VORG', 'EBDT', 'EBLC', 'gasp', 'hdmx', 'kern', 'LTSH', 'PCLT', 'VDMX', 'vhea', 'vmtx', 'BASE', 'GDEF', 'GPOS',
  'GSUB', 'EBSC', 'JSTF', 'MATH', 'CBDT', 'CBLC', 'COLR', 'CPAL', 'SVG ', 'sbix', 'acnt', 'avar', 'bdat', 'bloc', 'bsln',
  'cvar', 'fdsc', 'feat', 'fmtx', 'fvar', 'gvar', 'hsty', 'just', 'lcar', 'mort', 'morx', 'opbd', 'prop', 'trak', 'Zapf',
  'Silf', 'Glat', 'Gloc', 'Feat', 'Sill'];
const pad4 = n => (n + 3) & ~3;

// UIntBase128: 7 bits a byte, most significant first, the high bit set on all but the last byte.
function base128(value) {
  const out = [];
  do { out.unshift(value & 0x7f); value = Math.floor(value / 128); } while (value > 0);
  for (let i = 0; i < out.length - 1; i++) out[i] |= 0x80;
  if (out.length > 5) throw new Error('UIntBase128 longer than 5 bytes');
  return out;
}
function readBase128(buf, at) {
  let value = 0;
  for (let i = 0; i < 5; i++) {
    const byte = buf[at + i];
    if (i === 0 && byte === 0x80) throw new Error('UIntBase128 with a leading zero');
    value = value * 128 + (byte & 0x7f);
    if (!(byte & 0x80)) return [value, at + i + 1];
  }
  throw new Error('UIntBase128 longer than 5 bytes');
}

function readSfnt(buf) {
  const flavor = buf.readUInt32BE(0), count = buf.readUInt16BE(4);
  const tables = [];
  for (let i = 0; i < count; i++) {
    const at = 12 + 16 * i;
    const tag = buf.toString('latin1', at, at + 4);
    const offset = buf.readUInt32BE(at + 8), length = buf.readUInt32BE(at + 12);
    tables.push({ tag, data: buf.subarray(offset, offset + length) });
  }
  // The directory order is the stream order; tags sorted, as in the sfnt (glyf before loca).
  tables.sort((a, b) => (a.tag < b.tag ? -1 : a.tag > b.tag ? 1 : 0));
  return { flavor, tables };
}

export function encodeWoff2(ttf) {
  const { flavor, tables } = readSfnt(ttf);
  const directory = [];
  for (const { tag, data } of tables) {
    const index = KNOWN.indexOf(tag);
    // glyf and loca: transform version 3 = null transform; every other table: version 0 = null transform.
    const version = tag === 'glyf' || tag === 'loca' ? 3 : 0;
    directory.push((index < 0 ? 63 : index) | (version << 6));
    if (index < 0) directory.push(...Buffer.from(tag, 'latin1'));
    directory.push(...base128(data.length));
  }
  // One Brotli stream: the tables in directory order, unpadded.
  const raw = Buffer.concat(tables.map(t => t.data));
  const stream = zlib.brotliCompressSync(raw, { params: {
    [zlib.constants.BROTLI_PARAM_QUALITY]: 11,
    [zlib.constants.BROTLI_PARAM_MODE]: zlib.constants.BROTLI_MODE_FONT,
    [zlib.constants.BROTLI_PARAM_SIZE_HINT]: raw.length,
  } });
  const sfntSize = 12 + 16 * tables.length + tables.reduce((sum, t) => sum + pad4(t.data.length), 0);
  const length = pad4(48 + directory.length + stream.length);
  const out = Buffer.alloc(length);
  out.write('wOF2', 0, 'latin1');
  out.writeUInt32BE(flavor, 4);
  out.writeUInt32BE(length, 8);
  out.writeUInt16BE(tables.length, 12);
  out.writeUInt16BE(0, 14);
  out.writeUInt32BE(sfntSize, 16);
  out.writeUInt32BE(stream.length, 20);
  out.writeUInt16BE(1, 24); // majorVersion of this WOFF file
  out.writeUInt16BE(0, 26); // minorVersion
  // metaOffset, metaLength, metaOrigLength, privOffset, privLength: none (bytes 28-47 stay zero).
  Buffer.from(directory).copy(out, 48);
  stream.copy(out, 48 + directory.length);
  return out;
}

// Reads a WOFF2 this script writes (null transforms only) back into its tables.
export function decodeWoff2(woff) {
  if (woff.toString('latin1', 0, 4) !== 'wOF2') throw new Error('not WOFF2');
  const count = woff.readUInt16BE(12), compressed = woff.readUInt32BE(20);
  let at = 48;
  const entries = [];
  for (let i = 0; i < count; i++) {
    const flags = woff[at++];
    let tag = KNOWN[flags & 63];
    if ((flags & 63) === 63) { tag = woff.toString('latin1', at, at + 4); at += 4; }
    const version = flags >> 6;
    const nullTransform = tag === 'glyf' || tag === 'loca' ? version === 3 : version === 0;
    if (!nullTransform) throw new Error(`${tag}: transformed tables are not supported here`);
    let length;
    [length, at] = readBase128(woff, at);
    entries.push({ tag, length });
  }
  const raw = zlib.brotliDecompressSync(woff.subarray(at, at + compressed));
  let offset = 0;
  return entries.map(({ tag, length }) => { const data = raw.subarray(offset, offset + length); offset += length; return { tag, data }; });
}

// Run as a script (not when the tests import decodeWoff2).
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const [source, target = 'app/src/fonts/hd-mono.woff2'] = process.argv.slice(2);
  if (!source) { console.error('usage: node scripts/build-hd-mono.mjs <hd-mono.ttf> [out.woff2]'); process.exit(2); }
  const ttf = readFileSync(source);
  const woff = encodeWoff2(ttf);
  // Round trip: every table must come back exactly as it went in.
  const original = readSfnt(ttf).tables;
  const decoded = decodeWoff2(woff);
  if (decoded.length !== original.length) throw new Error('table count differs after decoding');
  decoded.forEach((t, i) => {
    if (t.tag !== original[i].tag || !t.data.equals(original[i].data)) throw new Error(`${t.tag} differs after decoding`);
  });
  writeFileSync(target, woff);
  console.log(`${target}: ${woff.length.toLocaleString('en')} B from ${ttf.length.toLocaleString('en')} B TTF, ${decoded.length} tables, round trip exact`);
}
