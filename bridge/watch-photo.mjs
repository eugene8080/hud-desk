// HUD Watch chat photos (2026-12-08; docs/watch-api.md 'POST /api/watch/chat/photo'). Garmin's own WhatsApp app
// shows 'Photo - Select to view' and opens the picture; HUD Watch showed '[photo]' and nothing more.
// Connect IQ's Communications.makeImageRequest (SDK 9.3) cannot send an Authorization header. So the watch first
// asks POST /api/watch/chat/photo with its key; the bridge prepares the JPEG there and answers a one-time link,
// /api/watch/img/<token>, which the phone then fetches with no header.
//
// - Conversion: ffmpeg as bridge/image.mjs uses it: stdin only (the pipe protocol), the image demuxer whitelist
//   (plus webp_anim, so an animated WebP sticker gives its first frame where ffmpeg has that demuxer), one frame,
//   a pixel limit, a time limit per process and a limit on what it writes. The untrusted bytes are decoded ONCE,
//   to RGBA at most 454 x 454; every JPEG attempt after that encodes those raw pixels (format whitelist rawvideo).
// - Output: a baseline JPEG that fits in 454 x 454, aspect kept, never enlarged, at most PHOTO_BYTES. The JPEG
//   quality steps down first, then the size. Transparent pixels (stickers) are drawn over black, the watch's
//   background. Every APPn and COM segment is removed and one plain JFIF APP0 is written, so no EXIF, GPS or
//   encoder comment leaves the bridge. ffmpeg applies a JPEG's EXIF orientation while decoding where it supports
//   it (FFmpeg 9.1 does), so the picture arrives upright and nothing in the output can rotate it again.
// - Links: 128 random bits (base64url), bound to one prepared JPEG, valid 60 s, at most 3 fetches, kept in memory
//   only (gone after a bridge restart), at most 8 live (the oldest is dropped).
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { IMAGE_FORMATS, MAX_IMAGE_BYTES } from './image.mjs';
import { WatchError } from './watch-audio.mjs';

export const PHOTO_SIDE = 454;
export const PHOTO_BYTES = 60 * 1024;
export const PHOTO_PATH = '/api/watch/img/';
export const PHOTO_LINK_MS = 60_000;
export const PHOTO_LINK_USES = 3;
export const PHOTO_LINKS = 8;
// 16 random bytes in base64url: 22 characters, no padding.
const TOKEN = /^[A-Za-z0-9_-]{22}$/;
// A decompression bomb (a small PNG that declares 20,000 x 20,000) stops in the decoder. 100 MP is above any phone
// camera that chat apps pass on whole (a 48 MP photo is 8064 x 6048); the 25 MB input limit comes first for photos.
const MAX_PIXELS = 100_000_000;
const DECODE_FORMATS = `${IMAGE_FORMATS},webp_anim`;
// ffmpeg's mjpeg -q:v: 2 is the best quality, 31 the worst. A phone photo at 454 px fits at 2 (about 30 KB); random
// noise needs about 23. Sizes are tried only when the worst quality is still too large.
const QUALITIES = [2, 4, 7, 11, 16, 23, 31];
const SCALES = [1, 0.75, 0.5, 0.35];
const DECODE_MS = 20_000;
const ENCODE_MS = 10_000;
// The most a 454 x 454 encode can write is far below this; past it the process is stopped.
const MAX_JPEG_OUTPUT = 2 * 1024 * 1024;
// APP0 'JFIF\0', version 1.01, no density units, 1:1 aspect, no thumbnail.
const JFIF = Buffer.from([0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00]);

const failed = () => new WatchError('image-failed', 502);
const unavailable = () => new WatchError('images-unavailable', 503);

// One ffmpeg process: `input` on stdin, stdout kept up to `limit` bytes, `ms` to finish. Neither ffmpeg's messages
// nor its output reach the log. A process that cannot start is 503 images-unavailable; anything else that fails (a
// refused format, corrupt data, a limit) is 502 image-failed.
function run(ffmpeg, args, input, limit, ms) {
  return new Promise((resolve, reject) => {
    let child;
    try {
      child = spawn(ffmpeg, ['-nostdin', '-loglevel', 'error', ...args],
        { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'], signal: AbortSignal.timeout(ms) });
    } catch {
      reject(unavailable());
      return;
    }
    const chunks = [];
    let size = 0;
    let failedToStart = false;
    // ENOENT and friends arrive here; an AbortError is the time limit, which ends in 'close' with no exit code.
    child.on('error', error => { failedToStart = error.name !== 'AbortError'; });
    // A decoder that refuses the input closes stdin early; that is reported by the exit code, not here.
    child.stdin.on('error', () => {});
    child.stdout.on('data', chunk => {
      size += chunk.length;
      if (size > limit) child.kill();
      else chunks.push(chunk);
    });
    child.on('close', code => {
      if (failedToStart) reject(unavailable());
      else if (code !== 0 || size === 0 || size > limit) reject(failed());
      else resolve(Buffer.concat(chunks, size));
    });
    child.stdin.end(input);
  });
}

// PAM from ffmpeg: "P7\nWIDTH w\nHEIGHT h\nDEPTH 4\nMAXVAL 255\nTUPLTYPE RGB_ALPHA\nENDHDR\n", then w*h*4 bytes.
export function parsePam(buffer, side = PHOTO_SIDE) {
  const head = buffer.subarray(0, 160).toString('latin1');
  const end = head.indexOf('ENDHDR\n');
  if (!head.startsWith('P7\n') || end < 0) throw failed();
  const fields = Object.fromEntries(head.slice(3, end).split('\n').filter(Boolean).map(line => line.split(' ', 2)));
  const width = Number(fields.WIDTH), height = Number(fields.HEIGHT);
  if (fields.DEPTH !== '4' || fields.MAXVAL !== '255' || !Number.isInteger(width) || !Number.isInteger(height) ||
      width < 1 || height < 1 || width > side || height > side) throw failed();
  const start = end + 'ENDHDR\n'.length;
  const pixels = buffer.subarray(start, start + width * height * 4);
  if (pixels.length !== width * height * 4) throw failed();
  return { width, height, pixels };
}

// RGBA -> RGB drawn over black: each colour times its alpha. Opaque pixels keep their colour exactly.
export function overBlack(rgba) {
  const rgb = Buffer.alloc(rgba.length / 4 * 3);
  for (let i = 0, j = 0; i < rgba.length; i += 4, j += 3) {
    const alpha = rgba[i + 3];
    rgb[j] = Math.round(rgba[i] * alpha / 255);
    rgb[j + 1] = Math.round(rgba[i + 1] * alpha / 255);
    rgb[j + 2] = Math.round(rgba[i + 2] * alpha / 255);
  }
  return rgb;
}

// Keep SOI, the tables, the frame header and the scan; drop APP0-APP15 and COM; write one plain JFIF APP0 first.
// The input is ffmpeg's own baseline JPEG (one scan), so everything from SOS on is entropy-coded data and EOI.
export function cleanJpeg(jpeg) {
  if (jpeg.length < 4 || jpeg[0] !== 0xff || jpeg[1] !== 0xd8) throw failed();
  const parts = [jpeg.subarray(0, 2), JFIF];
  let i = 2;
  while (i + 4 <= jpeg.length) {
    if (jpeg[i] !== 0xff) throw failed();
    const marker = jpeg[i + 1];
    // A run of 0xFF before a marker is fill (ITU T.81 B.1.1.2).
    if (marker === 0xff) { i++; continue; }
    const length = jpeg.readUInt16BE(i + 2);
    if (length < 2 || i + 2 + length > jpeg.length) throw failed();
    if (marker === 0xda) {
      parts.push(jpeg.subarray(i));
      return Buffer.concat(parts);
    }
    const metadata = (marker >= 0xe0 && marker <= 0xef) || marker === 0xfe;
    if (!metadata) parts.push(jpeg.subarray(i, i + 2 + length));
    i += 2 + length;
  }
  throw failed();
}

// One JPEG of the decoded picture at width x height (area scaling when smaller) and ffmpeg quality q.
async function encode(ffmpeg, picture, width, height, quality) {
  const scale = width === picture.width && height === picture.height ? [] : ['-vf', `scale=${width}:${height}:flags=area`];
  const jpeg = await run(ffmpeg, [
    '-protocol_whitelist', 'pipe', '-format_whitelist', 'rawvideo',
    '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-video_size', `${picture.width}x${picture.height}`, '-i', 'pipe:0',
    '-frames:v', '1', ...scale,
    // yuvj420p: full-range 4:2:0, the usual baseline photo JPEG. bitexact: no encoder version comment.
    '-pix_fmt', 'yuvj420p', '-q:v', String(quality), '-map_metadata', '-1', '-flags', '+bitexact',
    '-f', 'image2pipe', '-c:v', 'mjpeg', 'pipe:1',
  ], picture.rgb, MAX_JPEG_OUTPUT, ENCODE_MS);
  return cleanJpeg(jpeg);
}

// A picture's bytes (any format the decoder takes) -> { jpeg, w, h } within side x side and maxBytes.
export async function watchJpeg(ffmpeg, bytes, { side = PHOTO_SIDE, maxBytes = PHOTO_BYTES } = {}) {
  if (!ffmpeg) throw unavailable();
  if (!Buffer.isBuffer(bytes) || !bytes.length || bytes.length > MAX_IMAGE_BYTES) throw failed();
  // min(side, iw) x min(side, ih) with force_original_aspect_ratio=decrease: the largest size that fits the box
  // and keeps the aspect, and never above the original. -frames:v 1: a GIF or an animated WebP gives its first frame.
  const decoded = parsePam(await run(ffmpeg, [
    '-max_pixels', String(MAX_PIXELS), '-protocol_whitelist', 'pipe', '-format_whitelist', DECODE_FORMATS,
    '-i', 'pipe:0', '-frames:v', '1',
    '-vf', `scale=w='min(${side},iw)':h='min(${side},ih)':force_original_aspect_ratio=decrease:flags=area,format=rgba`,
    '-f', 'image2pipe', '-c:v', 'pam', 'pipe:1',
  ], bytes, side * side * 4 + 256, DECODE_MS), side);
  const picture = { width: decoded.width, height: decoded.height, rgb: overBlack(decoded.pixels) };
  for (const scale of SCALES) {
    const w = Math.max(1, Math.round(picture.width * scale)), h = Math.max(1, Math.round(picture.height * scale));
    for (const quality of QUALITIES) {
      const jpeg = await encode(ffmpeg, picture, w, h, quality);
      if (jpeg.length <= maxBytes) return { jpeg, w, h };
    }
  }
  throw failed();
}

// The prepared photos and their one-time links. ffmpeg: () => its path or null (read per request, as the watch's
// dictation does). convert(ffmpegPath, bytes) replaces watchJpeg in tests. now: the watch's clock.
export function createWatchPhotos({ ffmpeg = () => null, now = Date.now, convert = watchJpeg, random = () => randomBytes(16) } = {}) {
  const live = new Map(); // token -> { jpeg, at, left }, oldest first
  let queue = Promise.resolve();
  // Set while the public image listener is running (bridge/watch-public-img.mjs); cleared when it stops.
  let publicOrigin = null;
  const prune = () => {
    const time = now();
    for (const [token, entry] of live) if (time - entry.at >= PHOTO_LINK_MS) live.delete(token);
  };
  return {
    available: () => Boolean(ffmpeg()),
    // One conversion at a time: several photo requests at once must not start a set of ffmpeg processes each.
    prepare(bytes) {
      const job = queue.then(() => convert(ffmpeg(), bytes));
      queue = job.catch(() => {});
      return job;
    },
    // A new link for one prepared JPEG.
    issue(jpeg) {
      prune();
      const token = random().toString('base64url');
      live.set(token, { jpeg, at: now(), left: PHOTO_LINK_USES });
      while (live.size > PHOTO_LINKS) live.delete(live.keys().next().value);
      return token;
    },
    // The JPEG for a link, counting one fetch; null when the token is malformed, unknown, expired or used up.
    take(token) {
      if (typeof token !== 'string' || !TOKEN.test(token)) return null;
      prune();
      const entry = live.get(token);
      if (!entry) return null;
      entry.left--;
      if (entry.left <= 0) live.delete(token);
      return entry.jpeg;
    },
    // HEAD of a live link: the same JPEG without spending a fetch (null when take would also be null).
    peek(token) {
      if (typeof token !== 'string' || !TOKEN.test(token)) return null;
      prune();
      return live.get(token)?.jpeg ?? null;
    },
    // Absolute origin for POST /api/watch/chat/photo when the public image listener is up (null = path only).
    get publicOrigin() {
      return publicOrigin;
    },
    setPublicOrigin(origin) {
      publicOrigin = typeof origin === 'string' && origin ? origin : null;
    },
    get size() {
      prune();
      return live.size;
    },
  };
}
