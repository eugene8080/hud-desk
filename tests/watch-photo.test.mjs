// HUD Watch chat photos (bridge/watch-photo.mjs): the one-time links, the JPEG clean-up and the conversion limits.
// The HTTP routes are covered in tests/watch-api.test.mjs. Pictures are made here with ffmpeg's lavfi sources.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import { executable } from '../bridge/platform.mjs';
import {
  cleanJpeg, createWatchPhotos, overBlack, parsePam, PHOTO_LINK_MS, PHOTO_LINK_USES, PHOTO_LINKS, watchJpeg,
} from '../bridge/watch-photo.mjs';

const ffmpeg = process.env.WATCH_TEST_FFMPEG || executable('ffmpeg');
const TOKEN = /^[A-Za-z0-9_-]{22}$/;

async function rejectsWith(promise, code, status) {
  await assert.rejects(promise, error => error.code === code && error.status === status);
}

test('photo links are 128-bit base64url tokens, 3 fetches, 60 s, at most 8 live with the oldest dropped', () => {
  let time = 1_000;
  const photos = createWatchPhotos({ now: () => time });
  const jpeg = Buffer.from('fixture');
  const token = photos.issue(jpeg);
  assert.match(token, TOKEN);
  assert.equal(Buffer.from(token, 'base64url').length, 16);
  assert.equal(PHOTO_LINK_USES, 3);
  for (let i = 0; i < PHOTO_LINK_USES; i++) assert.equal(photos.take(token), jpeg);
  assert.equal(photos.take(token), null);

  const timed = photos.issue(jpeg);
  time += PHOTO_LINK_MS - 1;
  assert.equal(photos.take(timed), jpeg);
  time += 1;
  assert.equal(photos.take(timed), null);

  const tokens = Array.from({ length: PHOTO_LINKS + 1 }, (_, i) => photos.issue(Buffer.from('photo ' + i)));
  assert.equal(new Set(tokens).size, tokens.length);
  assert.equal(photos.size, PHOTO_LINKS);
  assert.equal(photos.take(tokens[0]), null);
  assert.deepEqual(photos.take(tokens.at(-1)), Buffer.from('photo ' + PHOTO_LINKS));
  for (const bad of [undefined, 42, '', 'A'.repeat(21), 'A'.repeat(23), 'A'.repeat(21) + '/', tokens[1] + '.jpg']) {
    assert.equal(photos.take(bad), null);
  }
  assert.deepEqual(photos.take(tokens[1]), Buffer.from('photo 1'));

  const peeked = photos.issue(jpeg);
  assert.equal(photos.peek(peeked), jpeg);
  assert.equal(photos.peek(peeked), jpeg);
  assert.equal(photos.take(peeked), jpeg);
  assert.equal(photos.peek('A'.repeat(22)), null);
  assert.equal(photos.publicOrigin, null);
  photos.setPublicOrigin('https://pc.example.ts.net:10000');
  assert.equal(photos.publicOrigin, 'https://pc.example.ts.net:10000');
  photos.setPublicOrigin(null);
  assert.equal(photos.publicOrigin, null);
});

test('photo conversions run one at a time', async () => {
  let running = 0, most = 0;
  const photos = createWatchPhotos({ ffmpeg: () => 'fixture-ffmpeg', async convert(path, bytes) {
    assert.equal(path, 'fixture-ffmpeg');
    running++;
    most = Math.max(most, running);
    await new Promise(resolve => setTimeout(resolve, 5));
    running--;
    if (bytes.toString() === 'bad') throw new Error('refused');
    return { jpeg: bytes, w: 1, h: 1 };
  } });
  const results = await Promise.allSettled(['a', 'bad', 'c'].map(name => photos.prepare(Buffer.from(name))));
  assert.deepEqual(results.map(result => result.status), ['fulfilled', 'rejected', 'fulfilled']);
  assert.equal(most, 1);
  assert.equal(photos.available(), true);
  assert.equal(createWatchPhotos().available(), false);
});

test('cleanJpeg drops APPn and COM segments and writes one plain JFIF APP0', () => {
  const segment = (marker, body) => {
    const head = Buffer.from([0xff, marker, 0, 0]);
    head.writeUInt16BE(body.length + 2, 2);
    return Buffer.concat([head, Buffer.from(body, 'latin1')]);
  };
  const tables = segment(0xdb, 'Q'.repeat(65));
  const frame = segment(0xc0, '\x08\x00\x02\x00\x03\x01\x01\x11\x00');
  const scan = Buffer.concat([segment(0xda, '\x01\x01\x00\x00\x3f\x00'), Buffer.from([0x12, 0x34, 0xff, 0xd9])]);
  const input = Buffer.concat([Buffer.from([0xff, 0xd8]), segment(0xe0, 'JFIF\0old'), segment(0xe1, 'Exif\0\0secret-place'),
    Buffer.from([0xff]), segment(0xfe, 'secret comment'), segment(0xed, 'Photoshop secret'), tables, frame, scan]);
  const output = cleanJpeg(input);
  assert.equal(output.readUInt16BE(0), 0xffd8);
  assert.equal(output.subarray(2, 4).toString('hex'), 'ffe0');
  assert.equal(output.subarray(6, 11).toString('latin1'), 'JFIF\0');
  assert.deepEqual(output.subarray(20), Buffer.concat([tables, frame, scan]));
  assert(!output.includes(Buffer.from('secret')));
  for (const bad of [Buffer.from('not a jpeg'), Buffer.from([0xff, 0xd8, 0xff, 0xdb, 0x00, 0x40]), Buffer.from([0xff, 0xd8, 0x00, 0x00, 0x00])]) {
    assert.throws(() => cleanJpeg(bad), error => error.code === 'image-failed' && error.status === 502);
  }
});

test('parsePam reads ffmpeg RGBA output and refuses anything else; overBlack multiplies by alpha', () => {
  const pam = (header, bytes) => Buffer.concat([Buffer.from(header, 'latin1'), Buffer.alloc(bytes, 7)]);
  const ok = parsePam(pam('P7\nWIDTH 3\nHEIGHT 2\nDEPTH 4\nMAXVAL 255\nTUPLTYPE RGB_ALPHA\nENDHDR\n', 24));
  assert.deepEqual([ok.width, ok.height, ok.pixels.length], [3, 2, 24]);
  for (const bad of [
    pam('P7\nWIDTH 3\nHEIGHT 2\nDEPTH 3\nMAXVAL 255\nTUPLTYPE RGB\nENDHDR\n', 18),
    pam('P7\nWIDTH 3\nHEIGHT 2\nDEPTH 4\nMAXVAL 255\nTUPLTYPE RGB_ALPHA\nENDHDR\n', 23),
    pam('P7\nWIDTH 455\nHEIGHT 1\nDEPTH 4\nMAXVAL 255\nTUPLTYPE RGB_ALPHA\nENDHDR\n', 455 * 4),
    pam('P6\n3 2\n255\n', 18),
  ]) assert.throws(() => parsePam(bad), error => error.code === 'image-failed');
  assert.deepEqual([...overBlack(Buffer.from([10, 20, 30, 255, 200, 100, 50, 0, 255, 255, 255, 128]))],
    [10, 20, 30, 0, 0, 0, 128, 128, 128]);
});

test('watchJpeg without ffmpeg, with a missing ffmpeg, or with no bytes refuses before decoding', async () => {
  await rejectsWith(watchJpeg(null, Buffer.from('x')), 'images-unavailable', 503);
  await rejectsWith(watchJpeg('Z:\\no-such-folder\\ffmpeg-missing.exe', Buffer.from('x')), 'images-unavailable', 503);
  await rejectsWith(watchJpeg('fixture-ffmpeg', Buffer.alloc(0)), 'image-failed', 502);
  await rejectsWith(watchJpeg('fixture-ffmpeg', 'not a buffer'), 'image-failed', 502);
});

test('watchJpeg lowers the quality, then the size, to fit the byte budget, and refuses junk',
  { skip: !ffmpeg && 'ffmpeg unavailable' }, async () => {
    const noise = spawnSync(ffmpeg, ['-nostdin', '-v', 'error', '-f', 'lavfi', '-i',
      "nullsrc=s=454x454,geq=r='random(1)*255':g='random(2)*255':b='random(3)*255'",
      '-frames:v', '1', '-c:v', 'png', '-f', 'image2pipe', 'pipe:1'], { windowsHide: true, maxBuffer: 16 * 1024 * 1024 });
    assert.equal(noise.status, 0, noise.stderr?.toString());
    // Random noise at 454 x 454 is about 39 KB even at the worst quality: 12 KB needs a smaller size.
    const shrunk = await watchJpeg(ffmpeg, noise.stdout, { maxBytes: 12_000 });
    assert(shrunk.w < 454, String(shrunk.w));
    assert.equal(shrunk.w, shrunk.h);
    assert(shrunk.jpeg.length <= 12_000);
    const full = await watchJpeg(ffmpeg, noise.stdout);
    assert.deepEqual([full.w, full.h], [454, 454]);
    assert(full.jpeg.length <= 60 * 1024);
    await rejectsWith(watchJpeg(ffmpeg, noise.stdout, { maxBytes: 200 }), 'image-failed', 502);
    await rejectsWith(watchJpeg(ffmpeg, Buffer.from('this is not a picture '.repeat(50))), 'image-failed', 502);
  });
