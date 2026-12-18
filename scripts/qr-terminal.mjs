// A small QR code encoder for the terminal (no dependency, no network).
// Why it exists: `npm run pair` puts the pairing code on the PC clipboard, but the code has to reach the phone. A QR
// code on the PC screen lets the phone camera or Google Lens read the code and copy it (Eugene, 2026-12-18).
// Scope: byte mode only, error correction level M, versions 1-10 (up to 213 bytes). A pairing code is about 100-140
// bytes. A longer text makes encodeQr() throw; the caller then prints the code without a QR code.
// Checked against the Python `qrcode` library and OpenCV's decoder (tests/qr-terminal.test.mjs holds a fixed result).

// Per version, level M: [error-correction codewords per block, [[block count, data codewords per block], ...]].
const BLOCKS_M = [
  null,
  [10, [[1, 16]]], [16, [[1, 28]]], [26, [[1, 44]]], [18, [[2, 32]]], [24, [[2, 43]]],
  [16, [[4, 27]]], [18, [[4, 31]]], [22, [[2, 38], [2, 39]]], [22, [[3, 36], [2, 37]]], [26, [[4, 43], [1, 44]]],
];
// Centre coordinates of the alignment patterns (ISO 18004 table E.1).
const ALIGN = [null, [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];
export const MAX_VERSION = 10;

// Arithmetic in GF(256) with the QR polynomial x^8+x^4+x^3+x^2+1 (0x11d). Log tables make multiplication a lookup.
const EXP = new Uint8Array(512);
const LOG = new Uint8Array(256);
for (let i = 0, x = 1; i < 255; i++) {
  EXP[i] = x;
  LOG[x] = i;
  x <<= 1;
  if (x & 0x100) x ^= 0x11d;
}
for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
const mul = (a, b) => (a === 0 || b === 0 ? 0 : EXP[LOG[a] + LOG[b]]);

// Reed-Solomon: remainder of data(x) * x^degree divided by the generator polynomial.
function reedSolomon(data, degree) {
  let generator = [1];
  for (let i = 0; i < degree; i++) {
    const next = new Array(generator.length + 1).fill(0);
    generator.forEach((coefficient, j) => {
      next[j] ^= coefficient;
      next[j + 1] ^= mul(coefficient, EXP[i]);
    });
    generator = next;
  }
  const remainder = new Array(degree).fill(0);
  for (const byte of data) {
    const factor = byte ^ remainder.shift();
    remainder.push(0);
    for (let i = 0; i < degree; i++) remainder[i] ^= mul(generator[i + 1], factor);
  }
  return remainder;
}

function dataCapacity(version) {
  const [, groups] = BLOCKS_M[version];
  return groups.reduce((sum, [count, size]) => sum + count * size, 0);
}

// The data codewords: mode, length, bytes, terminator and the alternating pad bytes.
function dataCodewords(bytes, version) {
  const bits = [];
  const push = (value, length) => { for (let i = length - 1; i >= 0; i--) bits.push((value >> i) & 1); };
  push(0b0100, 4);
  push(bytes.length, version >= 10 ? 16 : 8);
  for (const byte of bytes) push(byte, 8);
  const capacityBits = dataCapacity(version) * 8;
  push(0, Math.min(4, capacityBits - bits.length));
  while (bits.length % 8) bits.push(0);
  const words = [];
  for (let i = 0; i < bits.length; i += 8) words.push(parseInt(bits.slice(i, i + 8).join(''), 2));
  for (let pad = 0xec; words.length < dataCapacity(version); pad ^= 0xec ^ 0x11) words.push(pad);
  return words;
}

// Split into blocks, add each block's error-correction words, then interleave data and error words.
function interleave(words, version) {
  const [ecLength, groups] = BLOCKS_M[version];
  const blocks = [];
  let offset = 0;
  for (const [count, size] of groups) {
    for (let i = 0; i < count; i++) {
      const data = words.slice(offset, offset + size);
      offset += size;
      blocks.push({ data, ec: reedSolomon(data, ecLength) });
    }
  }
  const out = [];
  const longest = Math.max(...blocks.map(b => b.data.length));
  for (let i = 0; i < longest; i++) for (const b of blocks) if (i < b.data.length) out.push(b.data[i]);
  for (let i = 0; i < ecLength; i++) for (const b of blocks) out.push(b.ec[i]);
  return out;
}

const bchRemainder = (value, generator, generatorBits) => {
  let v = value << (generatorBits - 1);
  for (let i = 31; i >= generatorBits - 1; i--) if ((v >> i) & 1) v ^= generator << (i - generatorBits + 1);
  return v;
};

function formatBits(mask) {
  const data = (0b00 << 3) | mask; // level M = 00
  return ((data << 10) | bchRemainder(data, 0x537, 11)) ^ 0x5412;
}

function versionBits(version) {
  return (version << 12) | bchRemainder(version, 0x1f25, 13);
}

const MASKS = [
  (r, c) => (r + c) % 2 === 0,
  r => r % 2 === 0,
  (r, c) => c % 3 === 0,
  (r, c) => (r + c) % 3 === 0,
  (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
  (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
  (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0,
  (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0,
];

// Builds the module matrix: function patterns first, then the data in the zigzag order, then the mask.
function build(codewords, version, mask) {
  const size = 17 + 4 * version;
  const modules = Array.from({ length: size }, () => new Array(size).fill(false));
  const reserved = Array.from({ length: size }, () => new Array(size).fill(false));
  const set = (r, c, dark) => {
    if (r < 0 || c < 0 || r >= size || c >= size) return;
    modules[r][c] = dark;
    reserved[r][c] = true;
  };
  const finder = (top, left) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const ring = Math.max(Math.abs(dr - 3), Math.abs(dc - 3));
        set(top + dr, left + dc, ring !== 4 && ring !== 2 && dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6);
      }
    }
  };
  finder(0, 0);
  finder(0, size - 7);
  finder(size - 7, 0);
  const centres = ALIGN[version];
  for (const r of centres) {
    for (const c of centres) {
      if ((r === 6 && c === 6) || (r === 6 && c === centres.at(-1)) || (r === centres.at(-1) && c === 6)) continue;
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) set(r + dr, c + dc, Math.max(Math.abs(dr), Math.abs(dc)) !== 1);
      }
    }
  }
  for (let i = 8; i < size - 8; i++) {
    set(6, i, i % 2 === 0);
    set(i, 6, i % 2 === 0);
  }
  // Reserve the format areas (written below) and the always-dark module.
  for (let i = 0; i < 9; i++) { if (i !== 6) { set(8, i, false); set(i, 8, false); } } // (6,8) and (8,6) are timing
  for (let i = 0; i < 8; i++) { set(8, size - 1 - i, false); set(size - 1 - i, 8, false); }
  set(size - 8, 8, true);
  if (version >= 7) {
    const bits = versionBits(version);
    for (let i = 0; i < 18; i++) {
      const dark = ((bits >> i) & 1) === 1;
      set(Math.floor(i / 3), size - 11 + (i % 3), dark);
      set(size - 11 + (i % 3), Math.floor(i / 3), dark);
    }
  }

  // Data bits go up and down two-column strips from the right edge; column 6 (timing) is skipped.
  const bits = [];
  for (const word of codewords) for (let i = 7; i >= 0; i--) bits.push((word >> i) & 1);
  let index = 0;
  for (let right = size - 1, upward = true; right >= 1; right -= 2, upward = !upward) {
    if (right === 6) right = 5;
    for (let step = 0; step < size; step++) {
      const r = upward ? size - 1 - step : step;
      for (const c of [right, right - 1]) {
        if (reserved[r][c]) continue;
        const bit = index < bits.length ? bits[index] === 1 : false; // remainder bits are 0
        index++;
        modules[r][c] = bit !== MASKS[mask](r, c);
      }
    }
  }

  const format = formatBits(mask);
  const formatBit = i => ((format >> i) & 1) === 1;
  for (let i = 0; i < 15; i++) {
    const dark = formatBit(i);
    // The same 15 bits go in two places (ISO 18004 section 7.9): one copy runs down column 8 and then along the
    // bottom-left finder, the other runs along row 8 and then across the top-right finder.
    const [r1, c1] = i < 6 ? [i, 8] : i < 8 ? [i + 1, 8] : [size - 15 + i, 8];
    const [r2, c2] = i < 8 ? [8, size - 1 - i] : i < 9 ? [8, 7] : [8, 14 - i];
    modules[r1][c1] = dark;
    modules[r2][c2] = dark;
  }
  return modules;
}

// ISO 18004 mask penalty: runs, 2x2 blocks, finder-like patterns, dark balance.
function penalty(m) {
  const n = m.length;
  let score = 0;
  const runScore = line => {
    let total = 0;
    let run = 1;
    for (let i = 1; i <= line.length; i++) {
      if (i < line.length && line[i] === line[i - 1]) run++;
      else { if (run >= 5) total += run - 2; run = 1; }
    }
    return total;
  };
  const pattern = [true, false, true, true, true, false, true];
  const finderScore = line => {
    let total = 0;
    for (let i = 0; i + 7 <= line.length; i++) {
      if (!pattern.every((v, k) => line[i + k] === v)) continue;
      const before = i >= 4 && line.slice(i - 4, i).every(v => !v);
      const after = i + 11 <= line.length && line.slice(i + 7, i + 11).every(v => !v);
      if (before || after) total += 40;
    }
    return total;
  };
  for (let i = 0; i < n; i++) {
    const row = m[i];
    const column = m.map(r => r[i]);
    score += runScore(row) + runScore(column) + finderScore(row) + finderScore(column);
  }
  for (let r = 0; r + 1 < n; r++) {
    for (let c = 0; c + 1 < n; c++) {
      if (m[r][c] === m[r][c + 1] && m[r][c] === m[r + 1][c] && m[r][c] === m[r + 1][c + 1]) score += 3;
    }
  }
  const dark = m.flat().filter(Boolean).length;
  score += Math.floor(Math.abs((dark * 100) / (n * n) - 50) / 5) * 10;
  return score;
}

// Returns a square array of booleans (true = dark module), without the quiet zone.
export function encodeQr(text) {
  if (typeof text !== 'string' || !text) throw new TypeError('encodeQr needs a non-empty string');
  const bytes = [...Buffer.from(text, 'utf8')];
  let version = 1;
  while (version <= MAX_VERSION) {
    const lengthBits = version >= 10 ? 16 : 8;
    if (4 + lengthBits + bytes.length * 8 <= dataCapacity(version) * 8) break;
    version++;
  }
  if (version > MAX_VERSION) throw new RangeError(`Text of ${bytes.length} bytes is too long for the built-in QR encoder`);
  const codewords = interleave(dataCodewords(bytes, version), version);
  let best = null;
  for (let mask = 0; mask < 8; mask++) {
    const modules = build(codewords, version, mask);
    const score = penalty(modules);
    if (!best || score < best.score) best = { score, modules };
  }
  return best.modules;
}

// Two matrix rows per text line with half-block glyphs. Black on white is set with ANSI colours, so it reads the same
// on a dark or a light terminal; the 4-module white border is the quiet zone scanners need.
export function renderQr(modules, { quiet = 4 } = {}) {
  const size = modules.length;
  const dark = (r, c) => r >= 0 && c >= 0 && r < size && c < size && modules[r][c];
  const lines = [];
  for (let r = -quiet; r < size + quiet; r += 2) {
    let line = '';
    for (let c = -quiet; c < size + quiet; c++) {
      const top = dark(r, c);
      const bottom = dark(r + 1, c);
      line += top && bottom ? '█' : top ? '▀' : bottom ? '▄' : ' ';
    }
    lines.push(`\x1b[30;47m${line}\x1b[0m`);
  }
  return lines.join('\n');
}
