// HUD Watch photo zoom (2026-12-10; bridge/watch-photo.mjs): the crop rules, the measure pass, the source cache and
// the cropped conversion. The HTTP route (POST /api/watch/chat/photo with crop) is covered in tests/watch-api.test.mjs.
// Every picture is generated here with ffmpeg's lavfi sources (no files, no network).
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import { executable } from '../bridge/platform.mjs';
import {
  clampCrop, createSourceCache, createWatchPhotos, fitSize, measure, parseCrop, parseMeasure, PHOTO_BYTES,
  SOURCE_CACHE_BYTES, SOURCE_CACHE_ENTRIES, SOURCE_CACHE_MS, watchJpeg,
} from '../bridge/watch-photo.mjs';

const ffmpeg = process.env.WATCH_TEST_FFMPEG || executable('ffmpeg');
const noFfmpeg = { skip: !ffmpeg && 'ffmpeg unavailable' };
const MB = 1024 * 1024;

const isCode = (code, status) => error => error.code === code && error.status === status;

test('parseCrop takes a plain object of four finite integers, w and h at least 1; anything else is 400', () => {
  assert.deepEqual(parseCrop({ x: -5, y: 7, w: 1, h: 2, extra: 'ignored' }), { x: -5, y: 7, w: 1, h: 2 });
  for (const bad of [
    null, undefined, [], [1, 2, 3, 4], 'x', 5, true, Object.create(null), {},
    { x: 0, y: 0, w: 10 }, { x: 0, y: 0, h: 10 }, { y: 0, w: 10, h: 10 },
    { x: 0.5, y: 0, w: 10, h: 10 }, { x: 0, y: '0', w: 10, h: 10 }, { x: 0, y: 0, w: 10, h: null },
    { x: Number.NaN, y: 0, w: 10, h: 10 }, { x: Infinity, y: 0, w: 10, h: 10 }, { x: 0, y: 0, w: -Infinity, h: 1 },
    { x: 0, y: 0, w: 0, h: 10 }, { x: 0, y: 0, w: 10, h: 0 }, { x: 0, y: 0, w: -3, h: 10 },
  ]) assert.throws(() => parseCrop(bad), isCode('bad-request', 400), JSON.stringify(bad) ?? String(bad));
});

test('clampCrop cuts the rectangle to the picture and refuses one with nothing left', () => {
  const src = { w: 400, h: 300 };
  assert.deepEqual(clampCrop({ x: 10, y: 20, w: 30, h: 40 }, src), { x: 10, y: 20, w: 30, h: 40 });
  // A negative x / y moves the left / top edge to 0; the right / bottom edge stays where the request put it.
  assert.deepEqual(clampCrop({ x: -50, y: -40, w: 250, h: 190 }, src), { x: 0, y: 0, w: 200, h: 150 });
  // Overshoot past the right and bottom edges.
  assert.deepEqual(clampCrop({ x: 300, y: 200, w: 500, h: 500 }, src), { x: 300, y: 200, w: 100, h: 100 });
  assert.deepEqual(clampCrop({ x: -1e300, y: -1e300, w: 1e301, h: 1e301 }, src), { x: 0, y: 0, w: 400, h: 300 });
  assert.deepEqual(clampCrop({ x: 399, y: 299, w: 5, h: 5 }, src), { x: 399, y: 299, w: 1, h: 1 });
  for (const empty of [
    { x: 400, y: 0, w: 10, h: 10 }, { x: 0, y: 300, w: 10, h: 10 }, { x: -20, y: 0, w: 20, h: 10 },
    { x: 0, y: -5, w: 10, h: 5 }, { x: 1e300, y: 0, w: 1, h: 1 }, { x: -1e300, y: 0, w: 1e300, h: 1 },
  ]) assert.throws(() => clampCrop(empty, src), isCode('bad-request', 400), JSON.stringify(empty));
  assert.throws(() => clampCrop({ x: 0, y: 0, w: 1.5, h: 1 }, src), isCode('bad-request', 400));
});

test('fitSize fits 454 x 454, keeps the aspect, never enlarges and never rounds a side to 0', () => {
  assert.deepEqual(fitSize(3000, 2000), { w: 454, h: 303 });
  assert.deepEqual(fitSize(4000, 3000), { w: 454, h: 341 });
  assert.deepEqual(fitSize(200, 200), { w: 200, h: 200 });
  assert.deepEqual(fitSize(100, 300), { w: 100, h: 300 });
  assert.deepEqual(fitSize(454, 454), { w: 454, h: 454 });
  assert.deepEqual(fitSize(4000, 3), { w: 454, h: 1 });
  assert.deepEqual(fitSize(1, 100_000), { w: 1, h: 454 });
});

test('parseMeasure reads the width + height row and refuses any other shape', () => {
  const pam = (width, height, depth, row) => Buffer.concat([
    Buffer.from(`P7\nWIDTH ${width}\nHEIGHT ${height}\nDEPTH ${depth}\nMAXVAL 255\nTUPLTYPE GRAYSCALE\nENDHDR\n`, 'latin1'),
    Buffer.from(row),
  ]);
  const row = (w, h) => [...Array(w).fill(0), ...Array(h).fill(255)];
  assert.deepEqual(parseMeasure(pam(7, 1, 1, row(4, 3))), { w: 4, h: 3 });
  assert.deepEqual(parseMeasure(pam(2, 1, 1, row(1, 1))), { w: 1, h: 1 });
  for (const bad of [
    pam(7, 1, 1, [0, 0, 255, 0, 255, 255, 255]), // mixed
    pam(7, 1, 1, row(7, 0)), // no height part
    pam(7, 1, 1, row(0, 7)), // no width part
    pam(7, 1, 1, [0, 0, 0, 0, 255, 255, 128]),
    pam(7, 1, 1, row(4, 2)), // short
    Buffer.concat([pam(7, 1, 1, row(4, 3)), Buffer.from([255])]), // trailing byte
    pam(7, 1, 4, row(4, 3)), // RGBA header
    pam(7, 2, 1, [...row(4, 3), ...row(4, 3)]), // two rows
    Buffer.from('not a pam'),
  ]) assert.throws(() => parseMeasure(bad), isCode('image-failed', 502));
});

test('the source cache keeps a picture 5 minutes after its last use, at most 4 and 64 MB, least recently used out first', () => {
  assert.equal(SOURCE_CACHE_MS, 5 * 60_000);
  assert.equal(SOURCE_CACHE_ENTRIES, 4);
  assert.equal(SOURCE_CACHE_BYTES, 64 * MB);
  let time = 1_000;
  const cache = createSourceCache({ now: () => time });
  const a = cache.set('a', Buffer.from('picture a'));
  assert.equal(a.src, null);
  assert.equal(cache.get('a'), a);
  // Each use restarts the 5 minutes.
  time += SOURCE_CACHE_MS - 1;
  assert.equal(cache.get('a'), a);
  time += SOURCE_CACHE_MS - 1;
  assert.equal(cache.get('a'), a);
  time += SOURCE_CACHE_MS;
  assert.equal(cache.get('a'), null);
  assert.deepEqual([cache.size, cache.bytes], [0, 0]);

  // At most 4: a get makes an entry the most recent, so the fifth set drops the least recently used one.
  for (const key of ['k1', 'k2', 'k3', 'k4']) cache.set(key, Buffer.from(key));
  assert(cache.get('k1'));
  cache.set('k5', Buffer.from('k5'));
  assert.equal(cache.size, 4);
  assert.equal(cache.has('k2'), false);
  for (const key of ['k1', 'k3', 'k4', 'k5']) assert.equal(cache.has(key), true, key);
  // set replaces an entry under the same key (and counts its bytes once); delete removes one.
  cache.set('k5', Buffer.from('k5 again'));
  assert.equal(cache.get('k5').bytes.toString(), 'k5 again');
  assert.equal(cache.bytes, ['k1', 'k3', 'k4', 'k5 again'].reduce((sum, text) => sum + text.length, 0));
  assert.equal(cache.delete('k3'), true);
  assert.equal(cache.delete('k3'), false);
  assert.equal(cache.size, 3);

  // At most 64 MB: three 25 MB pictures (the largest Beeper asset the bridge reads) keep the two most recent.
  const big = createSourceCache({ now: () => time });
  big.set('p1', Buffer.alloc(25 * MB));
  big.set('p2', Buffer.alloc(25 * MB));
  assert(big.get('p1'));
  big.set('p3', Buffer.alloc(25 * MB));
  assert.equal(big.has('p2'), false);
  assert.equal(big.has('p1') && big.has('p3'), true);
  assert.equal(big.bytes, 50 * MB);
  // A picture larger than the whole budget is handed back to the caller but not kept.
  const small = createSourceCache({ now: () => time, maxBytes: 10 });
  const tooLarge = small.set('x', Buffer.alloc(11));
  assert.equal(tooLarge.bytes.length, 11);
  assert.deepEqual([small.size, small.bytes, small.get('x')], [0, 0, null]);
});

test('prepare hands the crop and the kept size to the conversion and keeps the measured size on the entry', async () => {
  const seen = [];
  const photos = createWatchPhotos({ ffmpeg: () => 'fixture-ffmpeg', async convert(path, bytes, options) {
    assert.equal(path, 'fixture-ffmpeg');
    seen.push({ bytes: bytes.toString(), ...options });
    return { jpeg: bytes, w: 1, h: 1, src: { w: 40, h: 30 } };
  } });
  const entry = photos.sources.set('key', Buffer.from('picture'));
  // The second job is queued behind the first and reads the size the first one measured.
  await Promise.all([photos.prepare(entry), photos.prepare(entry, { x: 1, y: 2, w: 3, h: 4 })]);
  assert.deepEqual(seen, [
    { bytes: 'picture', crop: null, src: null },
    { bytes: 'picture', crop: { x: 1, y: 2, w: 3, h: 4 }, src: { w: 40, h: 30 } },
  ]);
  assert.deepEqual(entry.src, { w: 40, h: 30 });
  assert.equal(photos.sources.get('key'), entry);
});

// ---- With ffmpeg ----
function picture(source, args) {
  const result = spawnSync(ffmpeg, ['-nostdin', '-v', 'error', '-f', 'lavfi', '-i', source, ...args, 'pipe:1'],
    { windowsHide: true, maxBuffer: 64 * MB });
  assert.equal(result.status, 0, result.stderr?.toString());
  return result.stdout;
}

// 400 x 300: top-left red, top-right green, bottom-left blue, bottom-right white (200 x 150 each).
const QUADRANTS = 'color=c=red:s=200x150[a];color=c=lime:s=200x150[b];color=c=blue:s=200x150[c];' +
  'color=c=white:s=200x150[d];[a][b]hstack[top];[c][d]hstack[bottom];[top][bottom]vstack';
const RED = [255, 0, 0], GREEN = [0, 255, 0], BLUE = [0, 0, 255], WHITE = [255, 255, 255];

// An EXIF APP1 right after SOI with one Orientation entry (tag 0x0112, SHORT).
function withOrientation(jpeg, orientation) {
  const tiff = Buffer.alloc(8 + 2 + 12 + 4);
  tiff.write('II', 0, 'latin1');
  tiff.writeUInt16LE(42, 2);
  tiff.writeUInt32LE(8, 4);
  tiff.writeUInt16LE(1, 8);
  tiff.writeUInt16LE(0x0112, 10);
  tiff.writeUInt16LE(3, 12);
  tiff.writeUInt32LE(1, 14);
  tiff.writeUInt16LE(orientation, 18);
  const exif = Buffer.concat([Buffer.from('Exif\0\0', 'latin1'), tiff]);
  const head = Buffer.from([0xff, 0xe1, 0, 0]);
  head.writeUInt16BE(exif.length + 2, 2);
  return Buffer.concat([jpeg.subarray(0, 2), head, exif, jpeg.subarray(2)]);
}

// The JPEG's pixels as RGB, and a check that a point has a colour (JPEG noise allowed).
function decode(jpeg, w, h) {
  const result = spawnSync(ffmpeg, ['-nostdin', '-v', 'error', '-i', 'pipe:0', '-f', 'rawvideo', '-pix_fmt', 'rgb24', 'pipe:1'],
    { input: jpeg, windowsHide: true, maxBuffer: 16 * MB });
  assert.equal(result.status, 0, result.stderr?.toString());
  assert.equal(result.stdout.length, w * h * 3);
  return (x, y, colour, label) => {
    const at = (y * w + x) * 3;
    const got = [...result.stdout.subarray(at, at + 3)];
    assert(got.every((value, i) => Math.abs(value - colour[i]) <= 24), `${label} at ${x},${y}: ${got} vs ${colour}`);
  };
}

test('with ffmpeg: src on a whole picture, and a crop answers exactly that region', noFfmpeg, async () => {
  const quad = picture(QUADRANTS, ['-frames:v', '1', '-q:v', '2', '-f', 'mjpeg']);
  assert.deepEqual(await measure(ffmpeg, quad), { w: 400, h: 300 });
  const whole = await watchJpeg(ffmpeg, quad);
  assert.deepEqual([whole.w, whole.h, whole.src], [400, 300, { w: 400, h: 300 }]);
  assert.equal(Object.hasOwn(whole, 'crop'), false);
  // A 200 x 150 window over the centre: its own four quadrants, 100 x 75 each.
  const centre = await watchJpeg(ffmpeg, quad, { crop: { x: 100, y: 75, w: 200, h: 150 } });
  assert.deepEqual([centre.w, centre.h], [200, 150]);
  assert.deepEqual(centre.src, { w: 400, h: 300 });
  assert.deepEqual(centre.crop, { x: 100, y: 75, w: 200, h: 150 });
  assert(centre.jpeg.length <= PHOTO_BYTES);
  const at = decode(centre.jpeg, 200, 150);
  at(50, 37, RED, 'top-left');
  at(150, 37, GREEN, 'top-right');
  at(50, 112, BLUE, 'bottom-left');
  at(150, 112, WHITE, 'bottom-right');
  // A window wholly inside one quadrant.
  const green = await watchJpeg(ffmpeg, quad, { crop: { x: 230, y: 20, w: 150, h: 110 } });
  assert.deepEqual([green.w, green.h], [150, 110]);
  const inGreen = decode(green.jpeg, 150, 110);
  for (const [x, y] of [[4, 4], [145, 4], [75, 55], [4, 105], [145, 105]]) inGreen(x, y, GREEN, 'green crop');
});

test('with ffmpeg: a crop is clamped to the picture; nothing left is 400', noFfmpeg, async () => {
  const quad = picture(QUADRANTS, ['-frames:v', '1', '-q:v', '2', '-f', 'mjpeg']);
  const negative = await watchJpeg(ffmpeg, quad, { crop: { x: -50, y: -40, w: 250, h: 190 } });
  assert.deepEqual(negative.crop, { x: 0, y: 0, w: 200, h: 150 });
  assert.deepEqual([negative.w, negative.h], [200, 150]);
  const red = decode(negative.jpeg, 200, 150);
  for (const [x, y] of [[4, 4], [195, 4], [100, 75], [4, 145], [195, 145]]) red(x, y, RED, 'clamped top-left');
  const overshoot = await watchJpeg(ffmpeg, quad, { crop: { x: 300, y: 200, w: 500, h: 500 } });
  assert.deepEqual(overshoot.crop, { x: 300, y: 200, w: 100, h: 100 });
  assert.deepEqual([overshoot.w, overshoot.h], [100, 100]);
  decode(overshoot.jpeg, 100, 100)(50, 50, WHITE, 'clamped bottom-right');
  for (const crop of [{ x: 400, y: 0, w: 10, h: 10 }, { x: -20, y: 0, w: 20, h: 10 }, { x: 0, y: 300, w: 1, h: 1 }]) {
    await assert.rejects(watchJpeg(ffmpeg, quad, { crop }), isCode('bad-request', 400), JSON.stringify(crop));
  }
  await assert.rejects(watchJpeg(ffmpeg, quad, { crop: { x: 0, y: 0, w: 0, h: 1 } }), isCode('bad-request', 400));
  await assert.rejects(watchJpeg(ffmpeg, quad, { crop: 'x=0' }), isCode('bad-request', 400));
});

test('with ffmpeg: a crop is never enlarged, a large one fits 454 x 454, and a noisy one holds the 60 KB cap',
  noFfmpeg, async () => {
    // 3000 x 2000 blocky colour noise (the route test's large picture): over 60 KB at the best quality at 454 px.
    const noise = picture("nullsrc=s=600x400,geq=r='random(1)*255':g='random(2)*255':b='random(3)*255'," +
      'scale=3000x2000:flags=neighbor', ['-frames:v', '1', '-q:v', '4', '-f', 'mjpeg']);
    const first = await watchJpeg(ffmpeg, noise, { crop: { x: 1000, y: 700, w: 200, h: 200 } });
    assert.deepEqual([first.w, first.h, first.src], [200, 200, { w: 3000, h: 2000 }]);
    const src = first.src;
    const tall = await watchJpeg(ffmpeg, noise, { src, crop: { x: 0, y: 0, w: 100, h: 300 } });
    assert.deepEqual([tall.w, tall.h], [100, 300]);
    const large = await watchJpeg(ffmpeg, noise, { src, crop: { x: 500, y: 500, w: 1500, h: 1000 } });
    assert.deepEqual([large.w, large.h], [454, 303]);
    assert(large.jpeg.length <= PHOTO_BYTES, String(large.jpeg.length));
    // Pixel-level noise cropped at full size: the quality steps down until the JPEG fits.
    const grain = picture("nullsrc=s=1200x900,geq=r='random(1)*255':g='random(2)*255':b='random(3)*255'",
      ['-frames:v', '1', '-q:v', '2', '-f', 'mjpeg']);
    const dense = await watchJpeg(ffmpeg, grain, { crop: { x: 300, y: 200, w: 454, h: 454 } });
    assert(dense.w <= 454 && dense.h <= 454);
    assert(dense.jpeg.length <= PHOTO_BYTES, String(dense.jpeg.length));
    // A byte budget nothing fits is still image-failed, crop or not.
    await assert.rejects(watchJpeg(ffmpeg, grain, { crop: { x: 0, y: 0, w: 454, h: 454 }, maxBytes: 200 }),
      isCode('image-failed', 502));
  });

test('with ffmpeg: EXIF orientation 6 — src is the rotated size and a crop works in rotated pixels', noFfmpeg, async () => {
  const rotated = withOrientation(picture(QUADRANTS, ['-frames:v', '1', '-q:v', '2', '-f', 'mjpeg']), 6);
  // Orientation 6 turns the 400 x 300 picture 90 degrees clockwise: 300 x 400, with the old bottom-left (blue) at
  // the top-left, red top-right, white bottom-left and green bottom-right.
  assert.deepEqual(await measure(ffmpeg, rotated), { w: 300, h: 400 });
  const whole = await watchJpeg(ffmpeg, rotated);
  assert.deepEqual([whole.w, whole.h, whole.src], [300, 400, { w: 300, h: 400 }]);
  const at = decode(whole.jpeg, 300, 400);
  at(75, 100, BLUE, 'rotated top-left');
  at(225, 100, RED, 'rotated top-right');
  at(75, 300, WHITE, 'rotated bottom-left');
  at(225, 300, GREEN, 'rotated bottom-right');
  // The rotated top-left quarter.
  const quarter = await watchJpeg(ffmpeg, rotated, { crop: { x: 0, y: 0, w: 150, h: 200 } });
  assert.deepEqual([quarter.w, quarter.h, quarter.crop], [150, 200, { x: 0, y: 0, w: 150, h: 200 }]);
  const blue = decode(quarter.jpeg, 150, 200);
  for (const [x, y] of [[4, 4], [145, 4], [75, 100], [4, 195], [145, 195]]) blue(x, y, BLUE, 'rotated quarter');
});

test('with ffmpeg: a size passed in is used as given (no measure pass); junk is refused by the measure pass',
  noFfmpeg, async () => {
    const quad = picture(QUADRANTS, ['-frames:v', '1', '-q:v', '2', '-f', 'mjpeg']);
    // A cache entry's kept size skips the measure pass: a (deliberately wrong) 200 x 150 here is the whole picture,
    // so the 400 x 300 frame is scaled to 200 x 150 rather than measured.
    const kept = await watchJpeg(ffmpeg, quad, { src: { w: 200, h: 150 } });
    assert.deepEqual([kept.w, kept.h, kept.src], [200, 150, { w: 200, h: 150 }]);
    await assert.rejects(measure(ffmpeg, Buffer.from('this is not a picture '.repeat(50))), isCode('image-failed', 502));
    await assert.rejects(watchJpeg(ffmpeg, Buffer.from('this is not a picture '.repeat(50)), { crop: { x: 0, y: 0, w: 5, h: 5 } }),
      isCode('image-failed', 502));
  });
