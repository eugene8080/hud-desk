// Offline Ed25519 entitlement verification for premium HUD styles (docs/premium-licence.md).
// Format: "HUD1-" + base64url([uint16be payloadLen][UTF-8 JSON payload][64-byte Ed25519 signature])
// Signature covers UTF-8("HUD1\0") || payloadBytes.
// Verification uses Web Crypto Ed25519 when available and falls back to a self-contained RFC 8032
// Ed25519 + RFC 6234 SHA-512 verifier for older iOS/Android WebViews. Failure never breaks the free app.

export const LICENCE_PREFIX = 'HUD1-';
export const LICENCE_VERSION = 1;
export const LICENCE_PRODUCT = 'hud-desk-styles';
export const HUD_LICENCE_KEY = 'hud-licence';
export const HUD_LICENCE_PICKS_KEY = 'hud-licence-picks';

// Provider-agnostic checkout URL (empty until a payment provider is chosen; UI hides Buy while empty).
export const PREMIUM_BUY_URL = '';

// Copy/config pricing (USD, one-time purchase).
export const PREMIUM_DEFAULT_PRICE = '$4.99';
export const PREMIUM_PACK_PRICES: Readonly<Record<number, string>> = {
  5: '$15',
  10: '$35',
};
export const PREMIUM_STYLE_PRICES: Readonly<Record<string, string>> = {
  'sodium-haze': '$7.99',
};

export function premiumStylePrice(styleId: string): string {
  return PREMIUM_STYLE_PRICES[styleId] ?? PREMIUM_DEFAULT_PRICE;
}

export type PublicKeyEntry = {
  kid: string;
  /** 32-byte raw Ed25519 public key encoded as unpadded base64url (43 chars). */
  publicKey: string;
  retired?: boolean;
};

// Public verification keys only. Private signing keys NEVER enter this repository.
// Generated via `node scripts/licence-keygen.mjs init`; rotate by adding a new `kid` entry.
export const LICENCE_PUBLIC_KEYS: readonly PublicKeyEntry[] = [
  { kid: 'k1', publicKey: 'sorEuuHrRqzVAuK3W2K95OZRq4ft0w9uvxjG_AGrPVU' },
];

export type LicencePayload = {
  v: 1;
  kid: string;
  id: string;
  prod: string;
  iat: string;
  exp?: string;
  styles?: string[];
  pack?: string;
  count?: number;
};

export type LicenceErrorCode =
  | 'empty'
  | 'format'
  | 'version'
  | 'product'
  | 'key_id'
  | 'signature'
  | 'expired'
  | 'payload'
  | 'unavailable';

export type LicenceResult =
  | {
      ok: true;
      payload: LicencePayload;
      shortId: string;
      mode: 'styles' | 'pack';
      unlockedStyles: string[];
      packCount: number;
      picks: string[];
    }
  | {
      ok: false;
      error: LicenceErrorCode;
    };

export type VerifyLicenceOptions = {
  keys?: readonly PublicKeyEntry[];
  now?: number;
  installedPremiumIds?: readonly string[];
  picks?: readonly string[];
  verifier?: 'auto' | 'webcrypto' | 'pure';
};

const SIG_DOMAIN = new Uint8Array([0x48, 0x55, 0x44, 0x31, 0x00]); // "HUD1\0"
const MAX_PAYLOAD_BYTES = 4096;
const ED25519_SIG_BYTES = 64;
const ED25519_PUB_BYTES = 32;
const SLUG_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;
const ENTITLEMENT_ID_RE = /^[A-Za-z0-9_-]{4,64}$/;
const DATE_ONLY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const UTC_TS_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?Z$/;

// ---- Base64url & UTF-8 (no dependency on atob/btoa/TextDecoder) ----------------------------------------

const B64U_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const B64U_DEC = new Int8Array(128).fill(-1);
for (let i = 0; i < B64U_CHARS.length; i++) B64U_DEC[B64U_CHARS.charCodeAt(i)] = i;

export function base64UrlEncode(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const b1 = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const b2 = i + 2 < bytes.length ? bytes[i + 2] : 0;
    out += B64U_CHARS[b0 >> 2];
    out += B64U_CHARS[((b0 & 3) << 4) | (b1 >> 4)];
    if (i + 1 < bytes.length) out += B64U_CHARS[((b1 & 15) << 2) | (b2 >> 6)];
    if (i + 2 < bytes.length) out += B64U_CHARS[b2 & 63];
  }
  return out;
}

export function base64UrlDecode(text: string): Uint8Array | null {
  if (!text || text.length % 4 === 1) return null;
  const outLen = Math.floor((text.length * 3) / 4);
  const out = new Uint8Array(outLen);
  let pos = 0;
  for (let i = 0; i < text.length; i += 4) {
    const rem = Math.min(4, text.length - i);
    const c0 = text.charCodeAt(i);
    const c1 = text.charCodeAt(i + 1);
    const c2 = rem > 2 ? text.charCodeAt(i + 2) : 0;
    const c3 = rem > 3 ? text.charCodeAt(i + 3) : 0;
    if (c0 >= 128 || c1 >= 128 || c2 >= 128 || c3 >= 128) return null;
    const v0 = B64U_DEC[c0];
    const v1 = B64U_DEC[c1];
    const v2 = rem > 2 ? B64U_DEC[c2] : 0;
    const v3 = rem > 3 ? B64U_DEC[c3] : 0;
    if (v0 < 0 || v1 < 0 || (rem > 2 && v2 < 0) || (rem > 3 && v3 < 0)) return null;
    // Reject non-canonical trailing bits.
    if (rem === 2 && (v1 & 0x0f) !== 0) return null;
    if (rem === 3 && (v2 & 0x03) !== 0) return null;
    out[pos++] = (v0 << 2) | (v1 >> 4);
    if (rem > 2) out[pos++] = ((v1 & 0x0f) << 4) | (v2 >> 2);
    if (rem > 3) out[pos++] = ((v2 & 0x03) << 6) | v3;
  }
  return out;
}

function utf8Decode(bytes: Uint8Array): string | null {
  if (typeof TextDecoder !== 'undefined') {
    try {
      return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch {
      return null;
    }
  }
  let out = '';
  for (let i = 0; i < bytes.length;) {
    const b0 = bytes[i++];
    if (b0 < 0x80) {
      out += String.fromCharCode(b0);
    } else if ((b0 & 0xe0) === 0xc0) {
      if (i >= bytes.length) return null;
      const b1 = bytes[i++];
      if ((b1 & 0xc0) !== 0x80) return null;
      const cp = ((b0 & 0x1f) << 6) | (b1 & 0x3f);
      if (cp < 0x80) return null;
      out += String.fromCharCode(cp);
    } else if ((b0 & 0xf0) === 0xe0) {
      if (i + 1 >= bytes.length) return null;
      const b1 = bytes[i++], b2 = bytes[i++];
      if ((b1 & 0xc0) !== 0x80 || (b2 & 0xc0) !== 0x80) return null;
      const cp = ((b0 & 0x0f) << 12) | ((b1 & 0x3f) << 6) | (b2 & 0x3f);
      if (cp < 0x800 || (cp >= 0xd800 && cp <= 0xdfff)) return null;
      out += String.fromCharCode(cp);
    } else if ((b0 & 0xf8) === 0xf0) {
      if (i + 2 >= bytes.length) return null;
      const b1 = bytes[i++], b2 = bytes[i++], b3 = bytes[i++];
      if ((b1 & 0xc0) !== 0x80 || (b2 & 0xc0) !== 0x80 || (b3 & 0xc0) !== 0x80) return null;
      const cp = ((b0 & 0x07) << 18) | ((b1 & 0x3f) << 12) | ((b2 & 0x3f) << 6) | (b3 & 0x3f);
      if (cp < 0x10000 || cp > 0x10ffff) return null;
      out += String.fromCodePoint(cp);
    } else {
      return null;
    }
  }
  return out;
}

export function signingMessage(payloadBytes: Uint8Array): Uint8Array {
  const out = new Uint8Array(SIG_DOMAIN.length + payloadBytes.length);
  out.set(SIG_DOMAIN, 0);
  out.set(payloadBytes, SIG_DOMAIN.length);
  return out;
}

export function encodeLicenceToken(payloadBytes: Uint8Array, signature: Uint8Array): string {
  if (payloadBytes.length < 1 || payloadBytes.length > MAX_PAYLOAD_BYTES) {
    throw new Error('Licence payload size out of range');
  }
  if (signature.length !== ED25519_SIG_BYTES) {
    throw new Error('Ed25519 signature must be 64 bytes');
  }
  const framed = new Uint8Array(2 + payloadBytes.length + ED25519_SIG_BYTES);
  framed[0] = (payloadBytes.length >> 8) & 0xff;
  framed[1] = payloadBytes.length & 0xff;
  framed.set(payloadBytes, 2);
  framed.set(signature, 2 + payloadBytes.length);
  return LICENCE_PREFIX + base64UrlEncode(framed);
}

// ---- Pure-JS SHA-512 (RFC 6234) fallback ---------------------------------------------------------------

const MASK64 = 0xffffffffffffffffn;
const SHA512_IV: readonly bigint[] = [
  0x6a09e667f3bcc908n, 0xbb67ae8584caa73bn, 0x3c6ef372fe94f82bn, 0xa54ff53a5f1d36f1n,
  0x510e527fade682d1n, 0x9b05688c2b3e6c1fn, 0x1f83d9abfb41bd6bn, 0x5be0cd19137e2179n,
];
const SHA512_K: readonly bigint[] = [
  0x428a2f98d728ae22n, 0x7137449123ef65cdn, 0xb5c0fbcfec4d3b2fn, 0xe9b5dba58189dbbcn,
  0x3956c25bf348b538n, 0x59f111f1b605d019n, 0x923f82a4af194f9bn, 0xab1c5ed5da6d8118n,
  0xd807aa98a3030242n, 0x12835b0145706fben, 0x243185be4ee4b28cn, 0x550c7dc3d5ffb4e2n,
  0x72be5d74f27b896fn, 0x80deb1fe3b1696b1n, 0x9bdc06a725c71235n, 0xc19bf174cf692694n,
  0xe49b69c19ef14ad2n, 0xefbe4786384f25e3n, 0x0fc19dc68b8cd5b5n, 0x240ca1cc77ac9c65n,
  0x2de92c6f592b0275n, 0x4a7484aa6ea6e483n, 0x5cb0a9dcbd41fbd4n, 0x76f988da831153b5n,
  0x983e5152ee66dfabn, 0xa831c66d2db43210n, 0xb00327c898fb213fn, 0xbf597fc7beef0ee4n,
  0xc6e00bf33da88fc2n, 0xd5a79147930aa725n, 0x06ca6351e003826fn, 0x142929670a0e6e70n,
  0x27b70a8546d22ffcn, 0x2e1b21385c26c926n, 0x4d2c6dfc5ac42aedn, 0x53380d139d95b3dfn,
  0x650a73548baf63den, 0x766a0abb3c77b2a8n, 0x81c2c92e47edaee6n, 0x92722c851482353bn,
  0xa2bfe8a14cf10364n, 0xa81a664bbc423001n, 0xc24b8b70d0f89791n, 0xc76c51a30654be30n,
  0xd192e819d6ef5218n, 0xd69906245565a910n, 0xf40e35855771202an, 0x106aa07032bbd1b8n,
  0x19a4c116b8d2d0c8n, 0x1e376c085141ab53n, 0x2748774cdf8eeb99n, 0x34b0bcb5e19b48a8n,
  0x391c0cb3c5c95a63n, 0x4ed8aa4ae3418acbn, 0x5b9cca4f7763e373n, 0x682e6ff3d6b2b8a3n,
  0x748f82ee5defb2fcn, 0x78a5636f43172f60n, 0x84c87814a1f0ab72n, 0x8cc702081a6439ecn,
  0x90befffa23631e28n, 0xa4506cebde82bde9n, 0xbef9a3f7b2c67915n, 0xc67178f2e372532bn,
  0xca273eceea26619cn, 0xd186b8c721c0c207n, 0xeada7dd6cde0eb1en, 0xf57d4f7fee6ed178n,
  0x06f067aa72176fban, 0x0a637dc5a2c898a6n, 0x113f9804bef90daen, 0x1b710b35131c471bn,
  0x28db77f523047d84n, 0x32caab7b40c72493n, 0x3c9ebe0a15c9bebcn, 0x431d67c49c100d4cn,
  0x4cc5d4becb3e42b6n, 0x597f299cfc657e2an, 0x5fcb6fab3ad6faecn, 0x6c44198c4a475817n,
];

const rotr64 = (x: bigint, n: bigint) => ((x >> n) | ((x << (64n - n)) & MASK64)) & MASK64;

function sha512Pure(input: Uint8Array): Uint8Array {
  const bitLen = BigInt(input.length) * 8n;
  const padLen = ((112 - ((input.length + 1) % 128)) + 128) % 128;
  const padded = new Uint8Array(input.length + 1 + padLen + 16);
  padded.set(input, 0);
  padded[input.length] = 0x80;
  for (let i = 0; i < 8; i++) {
    padded[padded.length - 1 - i] = Number((bitLen >> BigInt(i * 8)) & 0xffn);
  }
  let [h0, h1, h2, h3, h4, h5, h6, h7] = SHA512_IV;
  const w = new Array<bigint>(80);
  for (let off = 0; off < padded.length; off += 128) {
    for (let i = 0; i < 16; i++) {
      let word = 0n;
      const base = off + i * 8;
      for (let b = 0; b < 8; b++) word = (word << 8n) | BigInt(padded[base + b]);
      w[i] = word;
    }
    for (let i = 16; i < 80; i++) {
      const s0 = rotr64(w[i - 15], 1n) ^ rotr64(w[i - 15], 8n) ^ (w[i - 15] >> 7n);
      const s1 = rotr64(w[i - 2], 19n) ^ rotr64(w[i - 2], 61n) ^ (w[i - 2] >> 6n);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) & MASK64;
    }
    let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
    for (let i = 0; i < 80; i++) {
      const S1 = rotr64(e, 14n) ^ rotr64(e, 18n) ^ rotr64(e, 41n);
      const ch = (e & f) ^ ((~e & MASK64) & g);
      const t1 = (h + S1 + ch + SHA512_K[i] + w[i]) & MASK64;
      const S0 = rotr64(a, 28n) ^ rotr64(a, 34n) ^ rotr64(a, 39n);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (S0 + maj) & MASK64;
      h = g; g = f; f = e; e = (d + t1) & MASK64;
      d = c; c = b; b = a; a = (t1 + t2) & MASK64;
    }
    h0 = (h0 + a) & MASK64; h1 = (h1 + b) & MASK64; h2 = (h2 + c) & MASK64; h3 = (h3 + d) & MASK64;
    h4 = (h4 + e) & MASK64; h5 = (h5 + f) & MASK64; h6 = (h6 + g) & MASK64; h7 = (h7 + h) & MASK64;
  }
  const out = new Uint8Array(64);
  const hs = [h0, h1, h2, h3, h4, h5, h6, h7];
  for (let i = 0; i < 8; i++) {
    for (let b = 0; b < 8; b++) out[i * 8 + (7 - b)] = Number((hs[i] >> BigInt(b * 8)) & 0xffn);
  }
  return out;
}

async function sha512(input: Uint8Array): Promise<Uint8Array> {
  const subtle = (globalThis as { crypto?: { subtle?: SubtleCrypto } }).crypto?.subtle;
  if (subtle && typeof subtle.digest === 'function') {
    try {
      const copy = new Uint8Array(input.length);
      copy.set(input);
      const digest = await subtle.digest('SHA-512', copy);
      return new Uint8Array(digest);
    } catch {
      // Fall through to pure-JS SHA-512.
    }
  }
  return sha512Pure(input);
}

// ---- Pure-JS RFC 8032 Ed25519 signature verification ---------------------------------------------------

const ED_P = (1n << 255n) - 19n;
const ED_L = (1n << 252n) + 27742317777372353535851937790883648493n;
const ED_D = 37095705934669439343138083508754565189542113879843219016388785533085940283555n;
const ED_D2 = (2n * ED_D) % ED_P;
const ED_I = 19681161376707505956807079304988542015446066515923890162744021073123829784752n; // sqrt(-1) mod p
const ED_BX = 15112221349535400772501151409588531511454012693041857206046113283949847762202n;
const ED_BY = 46316835694926478169428394003475163141307993866256225615783033603165251855960n;

type ExtPoint = { X: bigint; Y: bigint; Z: bigint; T: bigint };
const ED_ZERO: ExtPoint = { X: 0n, Y: 1n, Z: 1n, T: 0n };
const ED_BASE: ExtPoint = { X: ED_BX, Y: ED_BY, Z: 1n, T: (ED_BX * ED_BY) % ED_P };

const modP = (n: bigint) => {
  const r = n % ED_P;
  return r >= 0n ? r : r + ED_P;
};

function powMod(base: bigint, exp: bigint, mod: bigint): bigint {
  let result = 1n;
  let b = base % mod;
  if (b < 0n) b += mod;
  let e = exp;
  while (e > 0n) {
    if (e & 1n) result = (result * b) % mod;
    b = (b * b) % mod;
    e >>= 1n;
  }
  return result;
}

function leToBigInt(bytes: Uint8Array): bigint {
  let n = 0n;
  for (let i = bytes.length - 1; i >= 0; i--) n = (n << 8n) | BigInt(bytes[i]);
  return n;
}

function decodePoint(bytes: Uint8Array): ExtPoint | null {
  if (bytes.length !== 32) return null;
  const sign = (bytes[31] & 0x80) >> 7;
  const y = leToBigInt(bytes) & ((1n << 255n) - 1n);
  if (y >= ED_P) return null; // Reject non-canonical y encodings.
  const y2 = (y * y) % ED_P;
  const u = modP(y2 - 1n);
  const v = modP(ED_D * y2 + 1n);
  const v3 = (v * v * v) % ED_P;
  const v7 = (v3 * v3 * v) % ED_P;
  // x = u * v^3 * (u * v^7)^((p - 5) / 8) mod p
  let x = (u * v3 % ED_P) * powMod((u * v7) % ED_P, (ED_P - 5n) / 8n, ED_P) % ED_P;
  const vx2 = (v * ((x * x) % ED_P)) % ED_P;
  if (vx2 !== u) {
    if (vx2 === modP(-u)) x = (x * ED_I) % ED_P;
    else return null;
  }
  if (x === 0n && sign === 1) return null; // RFC 8032 §5.1.3 strict check.
  if (Number(x & 1n) !== sign) x = modP(-x);
  return { X: x, Y: y, Z: 1n, T: (x * y) % ED_P };
}

function pointAdd(p1: ExtPoint, p2: ExtPoint): ExtPoint {
  const A = modP((p1.Y - p1.X) * (p2.Y - p2.X));
  const B = modP((p1.Y + p1.X) * (p2.Y + p2.X));
  const C = modP(p1.T * ED_D2 * p2.T);
  const D = modP(2n * p1.Z * p2.Z);
  const E = modP(B - A);
  const F = modP(D - C);
  const G = modP(D + C);
  const H = modP(B + A);
  return {
    X: (E * F) % ED_P,
    Y: (G * H) % ED_P,
    Z: (F * G) % ED_P,
    T: (E * H) % ED_P,
  };
}

function pointDouble(p: ExtPoint): ExtPoint {
  const A = (p.X * p.X) % ED_P;
  const B = (p.Y * p.Y) % ED_P;
  const C = (2n * p.Z * p.Z) % ED_P;
  const H = (A + B) % ED_P;
  const xy = (p.X + p.Y) % ED_P;
  const E = modP(H - (xy * xy) % ED_P);
  const G = modP(A - B);
  const F = modP(C + G);
  return {
    X: (E * F) % ED_P,
    Y: (G * H) % ED_P,
    Z: (F * G) % ED_P,
    T: (E * H) % ED_P,
  };
}

function scalarMul(point: ExtPoint, scalar: bigint): ExtPoint {
  let acc = ED_ZERO;
  let cur = point;
  let k = scalar;
  while (k > 0n) {
    if (k & 1n) acc = pointAdd(acc, cur);
    cur = pointDouble(cur);
    k >>= 1n;
  }
  return acc;
}

function pointEqual(p1: ExtPoint, p2: ExtPoint): boolean {
  return modP(p1.X * p2.Z - p2.X * p1.Z) === 0n && modP(p1.Y * p2.Z - p2.Y * p1.Z) === 0n;
}

export async function verifyEd25519Pure(signature: Uint8Array, message: Uint8Array, publicKey: Uint8Array): Promise<boolean> {
  if (signature.length !== ED25519_SIG_BYTES || publicKey.length !== ED25519_PUB_BYTES) return false;
  const rBytes = signature.subarray(0, 32);
  const sBytes = signature.subarray(32, 64);
  const s = leToBigInt(sBytes);
  if (s >= ED_L) return false; // Reject non-canonical scalar S.
  const A = decodePoint(publicKey);
  const R = decodePoint(rBytes);
  if (!A || !R) return false;
  const hashInput = new Uint8Array(64 + message.length);
  hashInput.set(rBytes, 0);
  hashInput.set(publicKey, 32);
  hashInput.set(message, 64);
  const h = await sha512(hashInput);
  const k = leToBigInt(h) % ED_L;
  const lhs = scalarMul(ED_BASE, s);
  const rhs = pointAdd(R, scalarMul(A, k));
  return pointEqual(lhs, rhs);
}

export async function verifyEd25519WebCrypto(signature: Uint8Array, message: Uint8Array, publicKey: Uint8Array): Promise<boolean | null> {
  const subtle = (globalThis as { crypto?: { subtle?: SubtleCrypto } }).crypto?.subtle;
  if (!subtle || typeof subtle.importKey !== 'function' || typeof subtle.verify !== 'function') return null;
  try {
    const pubCopy = new Uint8Array(publicKey.length);
    pubCopy.set(publicKey);
    const sigCopy = new Uint8Array(signature.length);
    sigCopy.set(signature);
    const msgCopy = new Uint8Array(message.length);
    msgCopy.set(message);
    const key = await subtle.importKey('raw', pubCopy, { name: 'Ed25519' }, false, ['verify']);
    return await subtle.verify('Ed25519', key, sigCopy, msgCopy);
  } catch {
    // WebView/runtime lacks Web Crypto Ed25519 support; caller falls back to pure JS.
    return null;
  }
}

export async function verifyEd25519(
  signature: Uint8Array,
  message: Uint8Array,
  publicKey: Uint8Array,
  mode: 'auto' | 'webcrypto' | 'pure' = 'auto',
): Promise<boolean> {
  if (signature.length !== ED25519_SIG_BYTES || publicKey.length !== ED25519_PUB_BYTES) return false;
  if (mode === 'pure') return verifyEd25519Pure(signature, message, publicKey);
  const web = await verifyEd25519WebCrypto(signature, message, publicKey);
  if (web !== null) return web;
  if (mode === 'webcrypto') return false;
  return verifyEd25519Pure(signature, message, publicKey);
}

// ---- Payload validation & pack picks -------------------------------------------------------------------

function parseUtcDate(value: string, endOfDay: boolean): number {
  const dateOnly = DATE_ONLY_RE.exec(value);
  if (dateOnly) {
    const [, y, m, d] = dateOnly;
    const ms = Date.parse(endOfDay ? `${y}-${m}-${d}T23:59:59.999Z` : `${y}-${m}-${d}T00:00:00.000Z`);
    if (!Number.isFinite(ms)) return Number.NaN;
    const check = new Date(ms);
    if (check.getUTCFullYear() !== Number(y) || check.getUTCMonth() + 1 !== Number(m) || check.getUTCDate() !== Number(d)) {
      return Number.NaN;
    }
    return ms;
  }
  const full = UTC_TS_RE.exec(value);
  if (!full) return Number.NaN;
  const [, y, m, d] = full;
  const ms = Date.parse(value);
  if (!Number.isFinite(ms)) return Number.NaN;
  const check = new Date(ms);
  if (check.getUTCFullYear() !== Number(y) || check.getUTCMonth() + 1 !== Number(m) || check.getUTCDate() !== Number(d)) {
    return Number.NaN;
  }
  return ms;
}

export function parseLicencePicks(raw: string | null | undefined): string[] {
  if (!raw || typeof raw !== 'string') return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    const out: string[] = [];
    for (const item of parsed) {
      if (typeof item === 'string' && SLUG_RE.test(item) && !seen.has(item)) {
        seen.add(item);
        out.push(item);
      }
    }
    return out;
  } catch {
    return [];
  }
}

export function serializeLicencePicks(picks: readonly string[]): string {
  const clean = [...new Set(picks.filter(id => typeof id === 'string' && SLUG_RE.test(id)))];
  return clean.length ? JSON.stringify(clean) : '';
}

export function sanitizePackPicks(
  picks: readonly string[],
  maxCount: number,
  installedPremiumIds?: readonly string[],
): string[] {
  const allowed = installedPremiumIds ? new Set(installedPremiumIds) : null;
  const seen = new Set<string>();
  const out: string[] = [];
  for (const id of picks) {
    if (out.length >= maxCount) break;
    if (typeof id !== 'string' || !SLUG_RE.test(id) || seen.has(id)) continue;
    if (allowed && !allowed.has(id)) continue;
    seen.add(id);
    out.push(id);
  }
  return out;
}

export function togglePackPick(
  picks: readonly string[],
  styleId: string,
  maxCount: number,
  installedPremiumIds?: readonly string[],
): { ok: boolean; picks: string[]; reason?: 'limit' | 'unknown' } {
  if (!SLUG_RE.test(styleId) || (installedPremiumIds && !installedPremiumIds.includes(styleId))) {
    return { ok: false, picks: sanitizePackPicks(picks, maxCount, installedPremiumIds), reason: 'unknown' };
  }
  const current = sanitizePackPicks(picks, maxCount, installedPremiumIds);
  if (current.includes(styleId)) {
    return { ok: true, picks: current.filter(id => id !== styleId) };
  }
  if (current.length >= maxCount) {
    return { ok: false, picks: current, reason: 'limit' };
  }
  return { ok: true, picks: [...current, styleId] };
}

export function parseLicenceToken(raw: string):
  | { ok: true; payloadBytes: Uint8Array; signature: Uint8Array; payload: LicencePayload }
  | { ok: false; error: LicenceErrorCode } {
  if (typeof raw !== 'string') return { ok: false, error: 'empty' };
  const cleaned = raw.replace(/\s+/g, '');
  if (!cleaned) return { ok: false, error: 'empty' };
  if (!cleaned.startsWith(LICENCE_PREFIX)) return { ok: false, error: 'format' };
  const body = base64UrlDecode(cleaned.slice(LICENCE_PREFIX.length));
  if (!body || body.length < 2 + 2 + ED25519_SIG_BYTES) return { ok: false, error: 'format' };
  const payloadLen = (body[0] << 8) | body[1];
  if (payloadLen < 2 || payloadLen > MAX_PAYLOAD_BYTES || body.length !== 2 + payloadLen + ED25519_SIG_BYTES) {
    return { ok: false, error: 'format' };
  }
  const payloadBytes = body.subarray(2, 2 + payloadLen);
  const signature = body.subarray(2 + payloadLen);
  const text = utf8Decode(payloadBytes);
  if (!text) return { ok: false, error: 'format' };
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, error: 'format' };
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return { ok: false, error: 'format' };
  const p = parsed as Record<string, unknown>;
  if (p.v !== LICENCE_VERSION) return { ok: false, error: 'version' };
  if (p.prod !== LICENCE_PRODUCT) return { ok: false, error: 'product' };
  if (typeof p.kid !== 'string' || !p.kid || p.kid.length > 32) return { ok: false, error: 'payload' };
  if (typeof p.id !== 'string' || !ENTITLEMENT_ID_RE.test(p.id)) return { ok: false, error: 'payload' };
  if (typeof p.iat !== 'string' || !Number.isFinite(parseUtcDate(p.iat, false))) return { ok: false, error: 'payload' };
  if (p.exp !== undefined && (typeof p.exp !== 'string' || !Number.isFinite(parseUtcDate(p.exp, true)))) {
    return { ok: false, error: 'payload' };
  }
  if (p.pack !== undefined && (typeof p.pack !== 'string' || !SLUG_RE.test(p.pack))) {
    return { ok: false, error: 'payload' };
  }
  const hasStyles = p.styles !== undefined;
  const hasCount = p.count !== undefined;
  if (hasStyles === hasCount) return { ok: false, error: 'payload' };
  let styles: string[] | undefined;
  let count: number | undefined;
  if (hasStyles) {
    if (!Array.isArray(p.styles) || p.styles.length === 0 || p.styles.length > 64) return { ok: false, error: 'payload' };
    const seen = new Set<string>();
    styles = [];
    for (const item of p.styles) {
      if (typeof item !== 'string' || !SLUG_RE.test(item)) return { ok: false, error: 'payload' };
      if (!seen.has(item)) {
        seen.add(item);
        styles.push(item);
      }
    }
  } else {
    if (typeof p.count !== 'number' || !Number.isInteger(p.count) || p.count < 1 || p.count > 100) {
      return { ok: false, error: 'payload' };
    }
    count = p.count;
  }
  const payload: LicencePayload = {
    v: 1,
    kid: p.kid,
    id: p.id,
    prod: LICENCE_PRODUCT,
    iat: p.iat,
    ...(p.exp !== undefined && { exp: p.exp }),
    ...(p.pack !== undefined && { pack: p.pack }),
    ...(styles !== undefined && { styles }),
    ...(count !== undefined && { count }),
  };
  return { ok: true, payloadBytes, signature, payload };
}

export async function verifyLicence(raw: string, opts: VerifyLicenceOptions = {}): Promise<LicenceResult> {
  try {
    const parsed = parseLicenceToken(raw);
    if (!parsed.ok) return parsed;
    const { payloadBytes, signature, payload } = parsed;
    const keys = opts.keys ?? LICENCE_PUBLIC_KEYS;
    const entry = keys.find(k => k.kid === payload.kid && !k.retired);
    if (!entry) return { ok: false, error: 'key_id' };
    const pubKey = base64UrlDecode(entry.publicKey);
    if (!pubKey || pubKey.length !== ED25519_PUB_BYTES) return { ok: false, error: 'key_id' };
    const valid = await verifyEd25519(signature, signingMessage(payloadBytes), pubKey, opts.verifier ?? 'auto');
    if (!valid) return { ok: false, error: 'signature' };
    const now = opts.now ?? Date.now();
    if (payload.exp !== undefined) {
      const expMs = parseUtcDate(payload.exp, true);
      if (!Number.isFinite(expMs) || now > expMs) return { ok: false, error: 'expired' };
    }
    const shortId = payload.id.slice(0, 8).toUpperCase();
    if (payload.styles) {
      const installed = opts.installedPremiumIds ? new Set(opts.installedPremiumIds) : null;
      const unlockedStyles = installed ? payload.styles.filter(id => installed.has(id)) : [...payload.styles];
      return {
        ok: true,
        payload,
        shortId,
        mode: 'styles',
        unlockedStyles,
        packCount: 0,
        picks: [],
      };
    }
    const packCount = payload.count ?? 0;
    const picks = sanitizePackPicks(opts.picks ?? [], packCount, opts.installedPremiumIds);
    return {
      ok: true,
      payload,
      shortId,
      mode: 'pack',
      unlockedStyles: picks,
      packCount,
      picks,
    };
  } catch {
    return { ok: false, error: 'unavailable' };
  }
}
