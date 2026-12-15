#!/usr/bin/env node
// Seller-side Ed25519 licence key tool for HUD Desk premium styles (docs/premium-licence.md).
// Stores private keys ONLY in the gitignored .local/licence/ folder and NEVER prints any private key.
//
// Usage:
//   node scripts/licence-keygen.mjs init [--kid k1] [--dir <path>] [--force]
//   node scripts/licence-keygen.mjs issue (--styles sodium-haze,smoked-twin | --pack 5) [--kid k1] [--exp YYYY-MM-DD] [--note "<text>"] [--dir <path>]
//   node scripts/licence-keygen.mjs verify <key> [--pub <base64url>] [--dir <path>] [--now <ISO>]

import { createPrivateKey, createPublicKey, generateKeyPairSync, randomBytes, sign, verify } from 'node:crypto';
import { appendFileSync, chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const DEFAULT_DIR = join(ROOT, '.local', 'licence');
const LICENCE_TS_PATH = join(ROOT, 'app', 'src', 'licence.ts');

export const LICENCE_PREFIX = 'HUD1-';
export const LICENCE_VERSION = 1;
export const LICENCE_PRODUCT = 'hud-desk-styles';
const SIG_DOMAIN = Buffer.from('HUD1\0', 'utf8');
const MAX_PAYLOAD_BYTES = 4096;
const ED25519_SIG_BYTES = 64;
const ED25519_PUB_BYTES = 32;
// ASN.1 SubjectPublicKeyInfo prefix for raw 32-byte Ed25519 public keys (RFC 8410).
const ED25519_SPKI_PREFIX = Buffer.from('302a300506032b6570032100', 'hex');
const SLUG_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;
const KID_RE = /^[a-zA-Z0-9_-]{1,32}$/;
const ENTITLEMENT_ID_RE = /^[A-Za-z0-9_-]{4,64}$/;
const DATE_ONLY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const UTC_TS_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?Z$/;

function parseUtcDate(value, endOfDay) {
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

export function rawPublicKeyFromSpki(spkiDer) {
  const buf = Buffer.from(spkiDer);
  if (buf.length !== ED25519_SPKI_PREFIX.length + ED25519_PUB_BYTES ||
      !buf.subarray(0, ED25519_SPKI_PREFIX.length).equals(ED25519_SPKI_PREFIX)) {
    throw new Error('Unexpected Ed25519 SPKI public key format');
  }
  return buf.subarray(ED25519_SPKI_PREFIX.length);
}

export function publicKeyObjectFromRaw(rawPubKey) {
  const buf = Buffer.from(rawPubKey);
  if (buf.length !== ED25519_PUB_BYTES) throw new Error('Ed25519 public key must be 32 bytes');
  return createPublicKey({
    key: Buffer.concat([ED25519_SPKI_PREFIX, buf]),
    format: 'der',
    type: 'spki',
  });
}

export function encodeToken(payloadObj, privateKey) {
  const payloadBytes = Buffer.from(JSON.stringify(payloadObj), 'utf8');
  if (payloadBytes.length < 2 || payloadBytes.length > MAX_PAYLOAD_BYTES) {
    throw new Error('Licence payload size out of range');
  }
  const msg = Buffer.concat([SIG_DOMAIN, payloadBytes]);
  const sig = sign(null, msg, privateKey);
  if (sig.length !== ED25519_SIG_BYTES) throw new Error('Unexpected signature length');
  const header = Buffer.alloc(2);
  header.writeUInt16BE(payloadBytes.length, 0);
  return LICENCE_PREFIX + Buffer.concat([header, payloadBytes, sig]).toString('base64url');
}

export function decodeToken(raw) {
  const cleaned = String(raw || '').replace(/\s+/g, '');
  if (!cleaned.startsWith(LICENCE_PREFIX)) throw new Error('Missing HUD1- prefix');
  const b64 = cleaned.slice(LICENCE_PREFIX.length);
  if (!/^[A-Za-z0-9_-]+$/.test(b64)) throw new Error('Invalid base64url characters');
  const framed = Buffer.from(b64, 'base64url');
  if (framed.toString('base64url') !== b64) throw new Error('Non-canonical base64url encoding');
  if (framed.length < 2 + 2 + ED25519_SIG_BYTES) throw new Error('Token too short');
  const payloadLen = framed.readUInt16BE(0);
  if (payloadLen < 2 || payloadLen > MAX_PAYLOAD_BYTES || framed.length !== 2 + payloadLen + ED25519_SIG_BYTES) {
    throw new Error('Invalid framed payload length');
  }
  const payloadBytes = framed.subarray(2, 2 + payloadLen);
  const signature = framed.subarray(2 + payloadLen);
  const payload = JSON.parse(payloadBytes.toString('utf8'));
  return { payloadBytes, signature, payload };
}

function readBundledPublicKeys() {
  if (!existsSync(LICENCE_TS_PATH)) return [];
  const src = readFileSync(LICENCE_TS_PATH, 'utf8');
  const out = [];
  for (const m of src.matchAll(/\{\s*kid:\s*'([^']+)'\s*,\s*publicKey:\s*'([^']+)'/g)) {
    out.push({ kid: m[1], publicKey: m[2] });
  }
  return out;
}

export function initKeypair({ dir = DEFAULT_DIR, kid = 'k1', force = false } = {}) {
  if (!KID_RE.test(kid)) throw new Error(`Invalid kid "${kid}"`);
  mkdirSync(dir, { recursive: true });
  const privPath = join(dir, `${kid}.private.pem`);
  const pubPath = join(dir, `${kid}.public.json`);
  if (!force && (existsSync(privPath) || existsSync(pubPath))) {
    throw new Error(`Key "${kid}" already exists in ${dir}. Pass --force to overwrite or choose another --kid.`);
  }
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  const privPem = privateKey.export({ format: 'pem', type: 'pkcs8' });
  const rawPub = rawPublicKeyFromSpki(publicKey.export({ format: 'der', type: 'spki' }));
  const publicKeyB64 = rawPub.toString('base64url');
  writeFileSync(privPath, privPem, { encoding: 'utf8', mode: 0o600 });
  try { chmodSync(privPath, 0o600); } catch { /* Windows ACLs ignore POSIX mode */ }
  const pubRecord = { kid, publicKey: publicKeyB64, createdAt: new Date().toISOString() };
  writeFileSync(pubPath, JSON.stringify(pubRecord, null, 2) + '\n', 'utf8');
  return { kid, publicKey: publicKeyB64, publicPath: pubPath };
}

export function issueKey({
  dir = DEFAULT_DIR,
  kid = 'k1',
  styles,
  pack,
  exp,
  id,
  note,
  now = new Date(),
} = {}) {
  if (!KID_RE.test(kid)) throw new Error(`Invalid kid "${kid}"`);
  const privPath = join(dir, `${kid}.private.pem`);
  if (!existsSync(privPath)) {
    throw new Error(`Private key for "${kid}" not found. Run "node scripts/licence-keygen.mjs init --kid ${kid}" first.`);
  }
  const hasStyles = Array.isArray(styles) && styles.length > 0;
  const hasPack = pack !== undefined && pack !== null && pack !== '';
  if (hasStyles === hasPack) {
    throw new Error('Specify exactly one of --styles <csv> or --pack <count>.');
  }
  let cleanStyles;
  let packName;
  let packCount;
  if (hasStyles) {
    cleanStyles = [...new Set(styles.map(s => s.trim()).filter(Boolean))];
    if (!cleanStyles.length) throw new Error('--styles must list at least one style id.');
    for (const s of cleanStyles) {
      if (!SLUG_RE.test(s)) throw new Error(`Invalid style id "${s}"`);
    }
    cleanStyles.sort();
  } else {
    const rawPack = String(pack).trim();
    const numMatch = /^(?:pack-)?(\d+)$/.exec(rawPack);
    if (!numMatch) throw new Error(`Invalid --pack value "${pack}" (expected e.g. 5 or 10).`);
    packCount = Number(numMatch[1]);
    if (!Number.isInteger(packCount) || packCount < 1 || packCount > 100) {
      throw new Error(`--pack count must be an integer 1..100 (got ${packCount}).`);
    }
    packName = `pack-${packCount}`;
  }
  const entitlementId = id ? String(id).trim() : randomBytes(8).toString('hex');
  if (!ENTITLEMENT_ID_RE.test(entitlementId)) throw new Error(`Invalid --id "${entitlementId}"`);
  if (exp !== undefined && !Number.isFinite(parseUtcDate(exp, true))) {
    throw new Error(`Invalid --exp UTC date/timestamp "${exp}"`);
  }
  const iat = now instanceof Date ? now.toISOString().replace(/\.\d{3}Z$/, 'Z') : String(now);
  if (!Number.isFinite(parseUtcDate(iat, false))) throw new Error(`Invalid iat "${iat}"`);
  const payload = {
    v: LICENCE_VERSION,
    kid,
    id: entitlementId,
    prod: LICENCE_PRODUCT,
    iat,
    ...(exp !== undefined && { exp }),
    ...(cleanStyles ? { styles: cleanStyles } : { pack: packName, count: packCount }),
  };
  const privateKey = createPrivateKey(readFileSync(privPath, 'utf8'));
  const token = encodeToken(payload, privateKey);
  const ledgerPath = join(dir, 'issued.jsonl');
  const ledgerRow = {
    issuedAt: iat,
    id: entitlementId,
    kid,
    ...(exp !== undefined && { exp }),
    ...(cleanStyles ? { styles: cleanStyles } : { pack: packName, count: packCount }),
    ...(note ? { note: String(note) } : {}),
  };
  appendFileSync(ledgerPath, JSON.stringify(ledgerRow) + '\n', 'utf8');
  return { token, payload };
}

export function verifyKey(token, { dir = DEFAULT_DIR, pub, now } = {}) {
  const { payloadBytes, signature, payload } = decodeToken(token);
  if (payload.v !== LICENCE_VERSION) return { ok: false, error: `Unsupported version: ${payload.v}`, payload };
  if (payload.prod !== LICENCE_PRODUCT) return { ok: false, error: `Unexpected product: ${payload.prod}`, payload };
  let pubB64 = pub;
  if (!pubB64) {
    const localPubPath = join(dir, `${payload.kid}.public.json`);
    if (existsSync(localPubPath)) {
      pubB64 = JSON.parse(readFileSync(localPubPath, 'utf8')).publicKey;
    } else {
      pubB64 = readBundledPublicKeys().find(entry => entry.kid === payload.kid)?.publicKey;
    }
  }
  if (!pubB64) return { ok: false, error: `Unknown key id: ${payload.kid}`, payload };
  const rawPub = Buffer.from(pubB64, 'base64url');
  if (rawPub.length !== ED25519_PUB_BYTES) return { ok: false, error: `Invalid public key for ${payload.kid}`, payload };
  const pubObj = publicKeyObjectFromRaw(rawPub);
  const validSig = verify(null, Buffer.concat([SIG_DOMAIN, payloadBytes]), pubObj, signature);
  if (!validSig) return { ok: false, error: 'Invalid Ed25519 signature', payload };
  const nowMs = now ? Date.parse(now) : Date.now();
  if (payload.exp !== undefined) {
    const expMs = parseUtcDate(payload.exp, true);
    if (!Number.isFinite(expMs) || nowMs > expMs) {
      return { ok: false, error: `Licence expired (${payload.exp})`, payload };
    }
  }
  return { ok: true, payload };
}

function parseArgs(argv) {
  const [cmd, ...rest] = argv;
  const flags = {};
  const positional = [];
  for (let i = 0; i < rest.length; i++) {
    const arg = rest[i];
    if (arg === '--force' || arg === '-h' || arg === '--help') {
      flags[arg.replace(/^-+/, '')] = true;
    } else if (arg.startsWith('--')) {
      const eq = arg.indexOf('=');
      if (eq > 0) {
        flags[arg.slice(2, eq)] = arg.slice(eq + 1);
      } else {
        const key = arg.slice(2);
        const val = rest[++i];
        if (val === undefined) throw new Error(`Missing value for --${key}`);
        flags[key] = val;
      }
    } else {
      positional.push(arg);
    }
  }
  return { cmd, flags, positional };
}

function usage() {
  console.log([
    'Usage:',
    '  node scripts/licence-keygen.mjs init [--kid k1] [--dir <path>] [--force]',
    '  node scripts/licence-keygen.mjs issue (--styles sodium-haze,smoked-twin | --pack 5) [--kid k1] [--exp YYYY-MM-DD] [--note "<text>"] [--dir <path>]',
    '  node scripts/licence-keygen.mjs verify <key> [--pub <base64url>] [--dir <path>] [--now <ISO>]',
  ].join('\n'));
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  try {
    const { cmd, flags, positional } = parseArgs(process.argv.slice(2));
    if (!cmd || flags.help || flags.h) {
      usage();
      process.exit(0);
    }
    const dir = flags.dir ? resolve(flags.dir) : DEFAULT_DIR;
    if (cmd === 'init') {
      const res = initKeypair({ dir, kid: flags.kid || 'k1', force: Boolean(flags.force) });
      console.log(`Initialized Ed25519 keypair (${res.kid}). Private key stored locally (never printed).`);
      console.log(`Public key (${res.kid}): ${res.publicKey}`);
      console.log(`Snippet for app/src/licence.ts:`);
      console.log(`  { kid: '${res.kid}', publicKey: '${res.publicKey}' },`);
    } else if (cmd === 'issue') {
      const styles = flags.styles ? flags.styles.split(',').map(s => s.trim()).filter(Boolean) : undefined;
      const res = issueKey({
        dir,
        kid: flags.kid || 'k1',
        styles,
        pack: flags.pack,
        exp: flags.exp,
        id: flags.id,
        note: flags.note,
      });
      console.log(res.token);
    } else if (cmd === 'verify') {
      const token = positional[0];
      if (!token) throw new Error('Missing <key> argument');
      const res = verifyKey(token, { dir, pub: flags.pub, now: flags.now });
      if (res.ok) {
        console.log(`VALID (${res.payload.id})`);
        console.log(JSON.stringify(res.payload, null, 2));
      } else {
        console.error(`INVALID: ${res.error}`);
        process.exit(1);
      }
    } else {
      throw new Error(`Unknown command "${cmd}"`);
    }
  } catch (err) {
    console.error(`Error: ${err.message}`);
    process.exit(1);
  }
}
