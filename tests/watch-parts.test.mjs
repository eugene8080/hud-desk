import assert from 'node:assert/strict';
import test from 'node:test';
import { createWatch, handleWatch } from '../bridge/watch.mjs';
import { WatchError } from '../bridge/watch-audio.mjs';

const ID = 'fixture-upload';
const PATH = '/api/watch/transcribe';
const FIRST = Buffer.from('first-audio');
const SECOND = Buffer.from('second-audio');
const LAST = Buffer.from('last-audio');
const TOTAL = FIRST.length + SECOND.length + LAST.length;

function fixture({ decodeError, transcribeError } = {}) {
  let time = 1_000;
  const decoded = [], logs = [];
  const routes = createWatch({
    coding: {}, now: () => time,
    async decode(bytes, format) {
      decoded.push({ bytes, format });
      if (decodeError) throw decodeError;
      return Buffer.alloc(32_000);
    },
    async transcribe(_pcm, lang, timing) {
      if (transcribeError) throw transcribeError;
      timing.inference = 7;
      return { text: 'Fixture transcript', language: lang, engine: 'FunASR' };
    },
  });

  async function post(path, body, { headers = {}, chunked = false } = {}) {
    let data, reads = 0;
    const res = { statusCode: 0, setHeader() {} };
    const url = new URL('http://watch.example.test' + path);
    await handleWatch({
      method: 'POST', headers: { 'content-type': 'application/octet-stream',
        ...(!chunked && { 'content-length': String(body.length) }), ...headers },
    }, res, url, routes['POST ' + url.pathname], {
      authorized: () => true, privateHostAllowed: () => true,
      async raw(_req, limit) {
        reads++;
        if (body.length > limit) throw new Error('oversize fixture');
        return body;
      },
      send(response, status, payload) { response.statusCode = status; data = payload; },
      log: line => logs.push(line),
    });
    return { status: res.statusCode, data, reads };
  }

  return {
    post, decoded, logs,
    advance(ms) { time += ms; },
    part: (index, bytes, id = ID) => post(`${PATH}/part?upload=${id}&part=${index}`, bytes),
    finish: (total = TOTAL, id = ID, count = 3, opts) =>
      post(`${PATH}?fmt=ogg&lang=yue&upload=${id}&parts=${count}&total=${total}`, LAST, opts),
  };
}

function refused(response, status, error, bytes) {
  assert.equal(response.status, status);
  assert.deepEqual(response.data, { ok: false, error, ...(bytes !== undefined && { bytes }) });
}

test('watch joins out-of-order parts and replaces a retried part', async () => {
  const { part, finish, decoded, logs } = fixture();
  const retried = Buffer.from('replaced-draft');
  assert.deepEqual((await part(1, retried)).data, { ok: true, bytes: retried.length });
  assert.deepEqual((await part(0, FIRST)).data, { ok: true, bytes: retried.length + FIRST.length });
  assert.deepEqual((await part(1, SECOND)).data, { ok: true, bytes: TOTAL - LAST.length });
  assert.deepEqual(decoded, []);
  const response = await finish();
  assert.equal(response.status, 200);
  assert.deepEqual(response.data, { text: 'Fixture transcript', lang: 'yue', ms: 0, bytes: TOTAL, engine: 'FunASR' });
  assert.deepEqual(decoded, [{ bytes: Buffer.concat([FIRST, SECOND, LAST]), format: 'ogg' }]);
  const partLog = logs[2].replace(/ \d+ms$/, ' 0ms');
  const joinedLog = logs[3].replace(/ \d+ms decode=/, ' 0ms decode=');
  assert.equal(partLog, '[watch] /api/watch/transcribe/part 200 part=1 bytes=12 total=23 0ms');
  assert.equal(joinedLog,
    '[watch] /api/watch/transcribe 200 count=1 0ms decode=0ms workerStart=0ms inference=7ms bytes=33 parts=3 seconds=1.0 engine=FunASR');
  refused(await finish(), 409, 'upload-incomplete', 0);
  for (const secret of [ID, retried, FIRST, SECOND, LAST, 'Fixture transcript']) {
    assert(!logs.join('\n').includes(String(secret)));
  }
});

test('watch retains incomplete uploads for retry and reports the available joined length', async () => {
  const { part, finish, decoded } = fixture();
  refused(await finish(), 409, 'upload-incomplete', 0);
  await part(1, SECOND);
  refused(await finish(), 409, 'upload-incomplete', SECOND.length + LAST.length);
  await part(0, FIRST);
  refused(await finish(TOTAL + 1), 409, 'upload-incomplete', TOTAL);
  assert.deepEqual(decoded, []);
  assert.equal((await finish()).status, 200);
});

test('watch expires uploads exactly 120 seconds after their last stored part', async () => {
  const { part, finish, advance } = fixture();
  await part(0, FIRST);
  advance(119_999);
  await part(1, SECOND);
  advance(119_999);
  refused(await finish(TOTAL + 1), 409, 'upload-incomplete', TOTAL);
  advance(1);
  refused(await finish(), 409, 'upload-incomplete', 0);
});

test('watch evicts the least recently updated upload when opening a fifth', async () => {
  const { part, finish } = fixture();
  for (let i = 0; i < 4; i++) await part(0, FIRST, `fixture-${i}`);
  await part(0, FIRST, 'fixture-0');
  await part(0, FIRST, 'fixture-4');
  refused(await finish(FIRST.length + LAST.length, 'fixture-1', 2), 409, 'upload-incomplete', 0);
  for (const i of [0, 2, 3, 4]) {
    assert.equal((await finish(FIRST.length + LAST.length, `fixture-${i}`, 2)).status, 200);
  }
});

test('watch accepts exactly 1 MiB of stored parts and drops an upload over that limit', async () => {
  const { part, finish, logs } = fixture();
  const full = Buffer.alloc(65_536);
  for (let index = 0; index < 16; index++) {
    assert.deepEqual((await part(index, full)).data, { ok: true, bytes: (index + 1) * full.length });
  }
  refused(await part(16, FIRST), 413, 'too-large');
  assert.match(logs.at(-1), /^\[watch\] \/api\/watch\/transcribe\/part 413 part=16 bytes=11 total=0 \d+ms$/);
  refused(await finish(full.length + LAST.length, ID, 2), 409, 'upload-incomplete', 0);
});

test('watch validates part and final upload fields and bounds each stored body', async () => {
  const { post, part, decoded } = fixture();
  for (const query of [
    'upload=short&part=0', 'upload=bad%2Fupload&part=0', 'upload=fixture%0Aupload&part=0',
    `upload=${'a'.repeat(33)}&part=0`, 'part=0', `upload=${ID}`, `upload=${ID}&part=0&part=1`,
    ...['-1', '%2B1', '1.0', '64', '0%0A'].map(value => `upload=${ID}&part=${value}`),
  ]) refused(await post(`${PATH}/part?${query}`, FIRST), 400, 'bad-request');
  for (const query of [
    'parts=3&total=33', `upload=${ID}&total=33`, `upload=${ID}&parts=3`, 'upload=short&parts=3&total=33',
    ...['1', '65', '%2B3', '2.5'].map(value => `upload=${ID}&parts=${value}&total=33`),
    ...['0', '1048577', '1e2', '%2B33'].map(value => `upload=${ID}&parts=3&total=${value}`),
  ]) refused(await post(`${PATH}?fmt=ogg&${query}`, LAST), 400, 'bad-request');

  const path = `${PATH}/part?upload=${ID}&part=0`;
  refused(await part(0, Buffer.alloc(0)), 400, 'bad-request');
  const oversized = Buffer.alloc(65_537);
  const fixed = await part(0, oversized);
  refused(fixed, 413, 'too-large');
  assert.equal(fixed.reads, 0);
  refused(await post(path, oversized, { chunked: true }), 413, 'too-large');
  const wrongType = await post(path, FIRST, { headers: { 'content-type': 'audio/ogg' } });
  refused(wrongType, 415, 'bad-audio');
  assert.equal(wrongType.reads, 0);
  assert.deepEqual(decoded, []);
});

test('watch drops completed uploads on format, media type, duration or engine refusal', async () => {
  const bytes = FIRST.length + LAST.length;
  const goodQuery = `upload=${ID}&parts=2&total=${bytes}`;
  for (const [options, format, requestOptions, status, code] of [
    [{}, 'mp3', undefined, 415, 'bad-audio'],
    [{}, 'ogg', { headers: { 'content-type': 'audio/ogg' } }, 415, 'bad-audio'],
    [{ decodeError: new WatchError('too-large', 413) }, 'ogg', undefined, 413, 'too-large'],
    [{ transcribeError: new Error('Fixture failure') }, 'ogg', undefined, 503, 'voice-unavailable'],
  ]) {
    const { part, post, finish } = fixture(options);
    await part(0, FIRST);
    refused(await post(`${PATH}?fmt=${format}&${goodQuery}`, LAST, requestOptions), status, code, bytes);
    refused(await finish(bytes, ID, 2), 409, 'upload-incomplete', 0);
  }
});

test('watch logs the reason for an unexpected dictation failure', async () => {
  const { post, logs } = fixture({ decodeError: new Error('fixture failure') });
  refused(await post(`${PATH}?fmt=ogg`, FIRST), 500, 'internal', FIRST.length);
  assert.equal(logs[1], '[watch] /api/watch/transcribe 500 error=internal reason=fixture failure');
});
