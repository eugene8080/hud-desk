// HUD Watch chat photos (2026-12-08; docs/watch-api.md 'POST /api/watch/chat/photo'). Garmin's own WhatsApp app
// shows 'Photo - Select to view' and opens the picture; HUD Watch showed '[photo]' and nothing more.
// Connect IQ's Communications.makeImageRequest (SDK 9.3) cannot send an Authorization header. So the watch first
// asks POST /api/watch/chat/photo with its key; the bridge prepares the JPEG there and answers a one-time link,
// /api/watch/img/<token>, for a header-free fetch. Clients that decode locally can ask for a PNG inline.
//
// - Conversion: ffmpeg as bridge/image.mjs uses it: stdin only (the pipe protocol), the image demuxer whitelist
//   (plus webp_anim, so an animated WebP sticker gives its first frame where ffmpeg has that demuxer), one frame,
//   a pixel limit, a time limit per process and a limit on what it writes. A first pass measures the picture
//   (measure(): its size after EXIF rotation, read from ffmpeg's own output). The untrusted bytes are then decoded
//   once more, cropped and scaled INSIDE ffmpeg, to RGBA at most 454 x 454, so a full-size frame never leaves the
//   process; every JPEG or PNG attempt after that encodes those raw pixels (format whitelist rawvideo).
// - Crop (2026-12-10, zoom on the watch): an optional rectangle in source pixels after EXIF rotation, clamped to the
//   picture (clampCrop). It reaches ffmpeg only as integers the bridge computed, never as text from the request.
// - Output: a baseline JPEG that fits in 454 x 454, aspect kept, never enlarged, at most PHOTO_BYTES. The JPEG
//   quality steps down first, then the size. Transparent pixels (stickers) are drawn over black, the watch's
//   background. Every APPn and COM segment is removed and one plain JFIF APP0 is written, so no EXIF, GPS or
//   encoder comment leaves the bridge. ffmpeg applies a JPEG's EXIF orientation while decoding where it supports
//   it (FFmpeg 9.1 does), so the picture arrives upright and nothing in the output can rotate it again.
// - Inline PNG: encode an indexed PNG from the same pixels. Try smaller palettes first, then shrink at 32 colours.
// - Links: 128 random bits (base64url), bound to one prepared JPEG, valid 60 s, at most 3 fetches, kept in memory
//   only (gone after a bridge restart), at most 8 live (the oldest is dropped).
// - Sources (2026-12-10): the downloaded picture of a message stays in memory for 5 minutes after its last use (at
//   most 4 pictures and 64 MB, least recently used out first), so zooming and panning do not ask Beeper again.
//   Never written to disk; gone after a restart. Its measured size is kept with it, so the measure pass runs once.
// - Prepared variants: up to four encoded photos per cached source, least recently used out first. Links are
//   still issued for each JPEG request and have their own lifetime.
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { IMAGE_FORMATS, MAX_IMAGE_BYTES } from './image.mjs';
import { WatchError } from './watch-audio.mjs';

export const PHOTO_SIDE = 454;
export const PHOTO_BYTES = 60 * 1024;
export const INLINE_PNG_BYTES = 24 * 1024;
export const PHOTO_PATH = '/api/watch/img/';
export const PHOTO_LINK_MS = 60_000;
export const PHOTO_LINK_USES = 3;
export const PHOTO_LINKS = 8;
export const SOURCE_CACHE_MS = 5 * 60_000;
export const SOURCE_CACHE_ENTRIES = 4;
export const SOURCE_CACHE_BYTES = 64 * 1024 * 1024;
const PREPARED_VARIANTS = 4;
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
const PNG_COLOURS = [256, 128, 64, 32];
const PNG_MIN_SIDE = 160;
const DECODE_MS = 20_000;
const ENCODE_MS = 10_000;
// The most a 454 x 454 encode can write is far below this; past it the process is stopped.
const MAX_ENCODE_OUTPUT = 2 * 1024 * 1024;
// The measure pass writes one grey row of width + height pixels. 1 M pixels is far above any real picture's
// width + height (a 100 MP picture is about 11,500 x 8,700); past it the process is stopped and the picture refused.
const MAX_MEASURE_ROW = 1024 * 1024;
// The measure graph. Both branches cut a 1-pixel line from the decoded frame (crop is zero-copy, so this graph
// never converts or copies the full frame): [r] is the top row (width pixels), set to 0; [c] is the left column
// (height pixels), turned on its side and set to 255. hstack joins them into one grey row of width + height pixels.
// The first 255 marks where the width ends. ffmpeg has already applied the EXIF rotation before this graph (it inserts the
// transpose filters between the decoder and the first filter), so these are the rotated width and height.
const MEASURE_GRAPH = '[0:v]split=2[a][b];' +
  '[a]crop=w=iw:h=1:x=0:y=0:exact=1,format=gray,lut=c0=0[r];' +
  '[b]crop=w=1:h=ih:x=0:y=0:exact=1,format=gray,transpose=1,lut=c0=255[c];' +
  '[r][c]hstack=inputs=2[m]';
// APP0 'JFIF\0', version 1.01, no density units, 1:1 aspect, no thumbnail.
const JFIF = Buffer.from([0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00]);

const failed = () => new WatchError('image-failed', 502);
const unavailable = () => new WatchError('images-unavailable', 503);
const badRequest = () => new WatchError('bad-request', 400);
// Every number that goes into an ffmpeg filter string passes this: a safe integer >= min, else the picture fails.
const filterInt = (value, min = 0) => {
  if (!Number.isSafeInteger(value) || value < min) throw failed();
  return String(value);
};
const validSize = size => Boolean(size) && Number.isSafeInteger(size.w) && Number.isSafeInteger(size.h) &&
  size.w >= 1 && size.h >= 1;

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

// The header of a PAM from ffmpeg: "P7\nWIDTH w\nHEIGHT h\nDEPTH d\nMAXVAL 255\nTUPLTYPE t\nENDHDR\n".
function pamHeader(buffer) {
  const head = buffer.subarray(0, 160).toString('latin1');
  const end = head.indexOf('ENDHDR\n');
  if (!head.startsWith('P7\n') || end < 0) throw failed();
  const fields = Object.fromEntries(head.slice(3, end).split('\n').filter(Boolean).map(line => line.split(' ', 2)));
  const width = Number(fields.WIDTH), height = Number(fields.HEIGHT);
  if (fields.MAXVAL !== '255' || !Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1) {
    throw failed();
  }
  return { width, height, depth: fields.DEPTH, start: end + 'ENDHDR\n'.length };
}

// PAM from ffmpeg: DEPTH 4 (RGB_ALPHA), then w*h*4 bytes, at most side x side.
export function parsePam(buffer, side = PHOTO_SIDE) {
  const { width, height, depth, start } = pamHeader(buffer);
  if (depth !== '4' || width > side || height > side) throw failed();
  const pixels = buffer.subarray(start, start + width * height * 4);
  if (pixels.length !== width * height * 4) throw failed();
  return { width, height, pixels };
}

// The measure pass's output (MEASURE_GRAPH): one grey row, `w` bytes of 0 then `h` bytes of 255, nothing else.
// Anything else (another shape, a mixed row, trailing bytes) refuses the picture rather than guess a size.
export function parseMeasure(buffer) {
  const { width, height, depth, start } = pamHeader(buffer);
  if (depth !== '1' || height !== 1 || width < 2 || buffer.length !== start + width) throw failed();
  const row = buffer.subarray(start);
  const w = row.indexOf(255);
  if (w < 1) throw failed();
  for (let i = 0; i < w; i++) if (row[i] !== 0) throw failed();
  for (let i = w; i < width; i++) if (row[i] !== 255) throw failed();
  return { w, h: width - w };
}

// An optional crop from the request: a plain object whose x, y, w and h are finite integers, w and h at least 1.
// Anything else is 400 bad-request. Negative x / y and a rectangle past the picture are allowed here; clampCrop cuts
// them to the picture once its size is known.
export function parseCrop(value) {
  if (value === null || typeof value !== 'object' || Array.isArray(value) ||
      Object.getPrototypeOf(value) !== Object.prototype) throw badRequest();
  const { x, y, w, h } = value;
  if (![x, y, w, h].every(Number.isInteger) || w < 1 || h < 1) throw badRequest();
  return { x, y, w, h };
}

// The part of the crop that lies inside a src.w x src.h picture; 400 bad-request when nothing is left. Integers in,
// integers out: an exact integer sum below 2^53 is exact in IEEE doubles, and every result is checked as a safe
// integer (a huge request value that slips past that check is refused, never passed on).
export function clampCrop(crop, src) {
  const { x, y, w, h } = parseCrop(crop);
  if (!validSize(src)) throw failed();
  const left = Math.max(0, x), top = Math.max(0, y);
  const right = Math.min(src.w, x + w), bottom = Math.min(src.h, y + h);
  const rect = { x: left, y: top, w: right - left, h: bottom - top };
  if (!Object.values(rect).every(Number.isSafeInteger) || rect.w < 1 || rect.h < 1) throw badRequest();
  return rect;
}

// The largest size within side x side with the aspect of w x h, never above w x h, never below 1 x 1. Computed here
// (not by ffmpeg's scale expressions) so a thin strip cannot round to 0 pixels and the bridge knows the frame size.
export function fitSize(w, h, side = PHOTO_SIDE) {
  const k = Math.min(1, side / w, side / h);
  return { w: Math.min(side, Math.max(1, Math.round(w * k))), h: Math.min(side, Math.max(1, Math.round(h * k))) };
}

// The decoder arguments both passes share: stdin only, the image demuxers, the pixel limit, the first frame.
const decodeInput = () => [
  '-max_pixels', String(MAX_PIXELS), '-protocol_whitelist', 'pipe', '-format_whitelist', DECODE_FORMATS,
  '-i', 'pipe:0', '-frames:v', '1',
];

// The picture's size in pixels after ffmpeg's EXIF rotation, from ffmpeg itself (no second parser of the file).
export async function measure(ffmpeg, bytes) {
  return parseMeasure(await run(ffmpeg, [
    ...decodeInput(), '-filter_complex', MEASURE_GRAPH, '-map', '[m]', '-f', 'image2pipe', '-c:v', 'pam', 'pipe:1',
  ], bytes, MAX_MEASURE_ROW + 256, DECODE_MS));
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

const rawInput = picture => [
  '-protocol_whitelist', 'pipe', '-format_whitelist', 'rawvideo',
  '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-video_size', `${picture.width}x${picture.height}`, '-i', 'pipe:0',
];
const areaScale = (w, h) => `scale=${filterInt(w, 1)}:${filterInt(h, 1)}:flags=area`;

// One JPEG of the decoded picture at width x height (area scaling when smaller) and ffmpeg quality q.
async function encodeJpeg(ffmpeg, picture, width, height, quality) {
  const scale = width === picture.width && height === picture.height ? [] : ['-vf', areaScale(width, height)];
  const jpeg = await run(ffmpeg, [
    ...rawInput(picture), '-frames:v', '1', ...scale,
    // yuvj420p: full-range 4:2:0, the usual baseline photo JPEG. bitexact: no encoder version comment.
    '-pix_fmt', 'yuvj420p', '-q:v', String(quality), '-map_metadata', '-1', '-flags', '+bitexact',
    '-f', 'image2pipe', '-c:v', 'mjpeg', 'pipe:1',
  ], picture.rgb, MAX_ENCODE_OUTPUT, ENCODE_MS);
  return cleanJpeg(jpeg);
}

async function encodePng(ffmpeg, picture, w, h, colours) {
  // Generate the palette from the scaled frame. Ordered dithering keeps patterns compressible in PNG.
  const scale = w === picture.width && h === picture.height ? '' : `${areaScale(w, h)},`;
  const graph = `[0:v]${scale}split[frame][palette];` +
    `[palette]palettegen=stats_mode=single:max_colors=${colours}:reserve_transparent=0[colors];` +
    '[frame][colors]paletteuse=dither=bayer:bayer_scale=3[out]';
  return run(ffmpeg, [
    ...rawInput(picture), '-filter_complex', graph, '-map', '[out]', '-frames:v', '1',
    '-pix_fmt', 'pal8', '-f', 'image2pipe', '-c:v', 'png', 'pipe:1',
  ], picture.rgb, MAX_ENCODE_OUTPUT, ENCODE_MS);
}

// Measure once per source, then decode and clamp/scale before pixels leave FFmpeg. Animated images give their first frame.
async function decodePicture(ffmpeg, bytes, { side, crop = null, src = null }) {
  if (!ffmpeg) throw unavailable();
  if (!Buffer.isBuffer(bytes) || !bytes.length || bytes.length > MAX_IMAGE_BYTES) throw failed();
  // A malformed crop is refused before ffmpeg runs; clamping needs the size, so an empty one is refused after.
  if (crop !== null) parseCrop(crop);
  const size = validSize(src) ? { w: src.w, h: src.h } : await measure(ffmpeg, bytes);
  const rect = crop === null ? { x: 0, y: 0, w: size.w, h: size.h } : clampCrop(crop, size);
  const out = fitSize(rect.w, rect.h, side);
  // crop runs on the decoded frame (zero-copy; exact=1 keeps odd offsets and sizes instead of rounding them to the
  // chroma grid), then scale shrinks only that region to the fitted size: the raw frame piped out is at most
  // side x side RGBA however large the source is. Every number here is an integer computed above.
  const whole = rect.x === 0 && rect.y === 0 && rect.w === size.w && rect.h === size.h;
  const cropFilter = `crop=w=${filterInt(rect.w, 1)}:h=${filterInt(rect.h, 1)}` +
    `:x=${filterInt(rect.x)}:y=${filterInt(rect.y)}:exact=1`;
  const filters = [
    ...(whole ? [] : [cropFilter]),
    `scale=w=${filterInt(out.w, 1)}:h=${filterInt(out.h, 1)}:flags=area`, 'format=rgba',
  ];
  const decoded = parsePam(await run(ffmpeg, [
    ...decodeInput(), '-vf', filters.join(','), '-f', 'image2pipe', '-c:v', 'pam', 'pipe:1',
  ], bytes, side * side * 4 + 256, DECODE_MS), side);
  // The frame must be the size computed above; a mismatch means the decode differs from the measure pass.
  if (decoded.width !== out.w || decoded.height !== out.h) throw failed();
  return {
    picture: { width: decoded.width, height: decoded.height, rgb: overBlack(decoded.pixels) },
    src: size, ...(crop !== null && { crop: rect }),
  };
}

export async function watchJpeg(ffmpeg, bytes, { side = PHOTO_SIDE, maxBytes = PHOTO_BYTES, crop, src } = {}) {
  const { picture, ...details } = await decodePicture(ffmpeg, bytes, { side, crop, src });
  for (const scale of SCALES) {
    const w = Math.max(1, Math.round(picture.width * scale)), h = Math.max(1, Math.round(picture.height * scale));
    for (const quality of QUALITIES) {
      const jpeg = await encodeJpeg(ffmpeg, picture, w, h, quality);
      if (jpeg.length <= maxBytes) return { jpeg, w, h, ...details };
    }
  }
  throw failed();
}

export async function watchPng(ffmpeg, bytes, { side = PHOTO_SIDE, maxBytes = INLINE_PNG_BYTES, crop, src } = {}) {
  const { picture, ...details } = await decodePicture(ffmpeg, bytes, { side, crop, src });
  const longSide = Math.max(picture.width, picture.height);
  const minSide = Math.min(PNG_MIN_SIDE, longSide);
  for (const colours of PNG_COLOURS) {
    const png = await encodePng(ffmpeg, picture, picture.width, picture.height, colours);
    if (png.length <= maxBytes) return { png, w: picture.width, h: picture.height, colours, ...details };
  }
  // At smaller sizes keep the 32-colour palette and include an attempt at exactly the minimum side.
  const colours = PNG_COLOURS.at(-1);
  for (let target = longSide; target > minSide;) {
    target = Math.max(minSide, Math.floor(target * 0.9));
    const { w, h } = fitSize(picture.width, picture.height, target);
    const png = await encodePng(ffmpeg, picture, w, h, colours);
    if (png.length <= maxBytes) return { png, w, h, colours, ...details };
  }
  throw failed();
}

// Downloaded pictures by key ([chat id, message id] in bridge/watch.mjs): kept until idleMs after the last get or set,
// at most `entries` and `maxBytes` of source bytes in total, least recently used out first. Memory only.
// createWatchPhotos().prepare fills in the measured size and the prepared variants on each kept entry.
export function createSourceCache({
  now = Date.now, idleMs = SOURCE_CACHE_MS, entries = SOURCE_CACHE_ENTRIES, maxBytes = SOURCE_CACHE_BYTES,
} = {}) {
  const items = new Map(); // key -> entry, least recently used first (a get moves it to the end)
  let total = 0;
  const remove = (key, expected) => {
    const item = items.get(key);
    if (!item || (expected && item !== expected)) return false;
    items.delete(key);
    total -= item.bytes.length;
    // An in-progress conversion may hold the entry after eviction. It cannot repopulate the cache.
    item.variants = null;
    return true;
  };
  const prune = () => {
    const time = now();
    for (const [key, item] of items) if (time - item.used >= idleMs) remove(key);
  };
  return {
    // The entry for key, marked as used now; null when absent or expired.
    get(key) {
      prune();
      const item = items.get(key);
      if (!item) return null;
      items.delete(key);
      item.used = now();
      items.set(key, item);
      return item;
    },
    // Keep bytes under key (replacing any older entry) and return the entry. A picture larger than the whole budget
    // is returned but not kept.
    set(key, bytes) {
      prune();
      remove(key);
      const item = { bytes, src: null, used: now(), variants: null };
      if (!Buffer.isBuffer(bytes) || bytes.length > maxBytes) return item;
      item.variants = new Map(); // variant key -> prepared photo, least recently used first
      items.set(key, item);
      total += bytes.length;
      while (items.size > entries || total > maxBytes) remove(items.keys().next().value);
      return item;
    },
    delete: remove,
    has(key) {
      prune();
      return items.has(key);
    },
    get size() {
      prune();
      return items.size;
    },
    get bytes() {
      prune();
      return total;
    },
  };
}

// The prepared photos, their one-time links and the downloaded sources. ffmpeg: () => its path or null (read per
// request, as the watch's dictation does). convert replaces watchJpeg in tests.
// now: the watch's clock (link lifetime and source cache).
export function createWatchPhotos({ ffmpeg = () => null, now = Date.now, convert, random = () => randomBytes(16) } = {}) {
  const live = new Map(); // token -> { jpeg, at, left }, oldest first
  const sources = createSourceCache({ now });
  let queue = Promise.resolve();
  // Set while the public image listener is running (bridge/watch-public-img.mjs); cleared when it stops.
  let publicOrigin = null;
  const prune = () => {
    const time = now();
    for (const [token, entry] of live) if (time - entry.at >= PHOTO_LINK_MS) live.delete(token);
  };
  return {
    available: () => Boolean(ffmpeg()),
    sources,
    // One conversion at a time: several photo requests at once must not start a set of ffmpeg processes each.
    // source: a sources entry (its measured size is kept on it) or plain bytes; crop: parseCrop's shape or null.
    async prepare(source, crop = null, options = {}, timing) {
      const entry = Buffer.isBuffer(source) ? { bytes: source, src: null } : source;
      const format = options.format === 'png' ? 'png' : 'jpeg';
      const { side = PHOTO_SIDE, maxBytes = format === 'png' ? INLINE_PNG_BYTES : PHOTO_BYTES } = options;
      const variantKey = () => {
        if (!entry.variants || (crop !== null && !validSize(entry.src))) return null;
        const rect = crop === null ? null : clampCrop(crop, entry.src);
        // An explicit whole-image crop has the same pixels as no crop, but returns crop metadata.
        return JSON.stringify([format, String(side), String(maxBytes), rect]);
      };
      const reuse = () => {
        const key = variantKey();
        const photo = entry.variants?.get(key);
        if (!photo) return null;
        entry.variants.delete(key);
        entry.variants.set(key, photo);
        if (timing) timing.cache = 'hit';
        return photo;
      };
      const cached = reuse();
      if (cached) return cached;
      const queued = performance.now();
      const job = queue.then(async () => {
        if (timing) timing.queue = Math.round(performance.now() - queued);
        // An earlier job may have filled this variant or measured the source while this one waited.
        const cached = reuse();
        if (cached) return cached;
        if (timing) timing.cache = 'miss';
        const encode = convert ?? (format === 'png' ? watchPng : watchJpeg);
        const started = performance.now();
        let photo;
        try { photo = await encode(ffmpeg(), entry.bytes, { ...options, crop, src: entry.src }); }
        finally { if (timing) timing.convert = Math.round(performance.now() - started); }
        if (!validSize(photo?.src)) return photo;
        entry.src = { w: photo.src.w, h: photo.src.h };
        const key = variantKey();
        if (key !== null) {
          entry.variants.set(key, photo);
          if (entry.variants.size > PREPARED_VARIANTS) entry.variants.delete(entry.variants.keys().next().value);
        }
        return photo;
      });
      // The queue only needs completion. Keep the encoded bytes on the source entry or issued link.
      queue = job.then(() => {}, () => {});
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
