import assert from 'node:assert/strict';
import test from 'node:test';
import { formatEvenHubPageContainerValidationError, validateEvenHubPageContainer } from '../app/node_modules/@evenrealities/even_hub_sdk/dist/index.js';
import { appLoader } from './app-loader.mjs';

class Payload {
  constructor(fields) { Object.assign(this, fields); }
}
const sdk = {
  ImageContainerProperty: Payload, ImageRawDataUpdate: Payload, ImageRawDataUpdateResult: { success: 'success' },
  RebuildPageContainer: Payload, TextContainerProperty: Payload, TextContainerUpgrade: Payload,
};
const stubs = { '@evenrealities/even_hub_sdk': sdk };
const { g2LevelProbe, measureG2Updates, speedImagePlacement, speedWireframe } = appLoader({ stubs })('g2-speed-test');

test('measures serial acknowledged frames, including a final update that crosses the deadline', async () => {
  let time = 0;
  let pending = 0;
  const result = await measureG2Updates(async index => {
    assert.equal(++pending, 1);
    assert.equal(time, index * 1300);
    await Promise.resolve();
    time += 1300;
    pending--;
  }, new AbortController().signal, 5000, () => time);
  assert.equal(result.frames, 4);
  assert.equal(result.elapsedMs, 5200);
  assert.equal(result.meanUpdateMs, 1300);
  assert.equal(result.fps, 4000 / 5200);
});

test('does not count a rejected frame and stops cleanly on cancellation', async () => {
  let time = 0;
  const stop = new AbortController();
  const failed = await measureG2Updates(async frame => {
    time += 100;
    if (frame === 1) throw new Error('send failed');
  }, stop.signal, 5000, () => time);
  assert.equal(failed.frames, 1);
  assert.equal(failed.fps, 5);
  assert.equal(failed.meanUpdateMs, 100);
  assert.match(failed.error, /send failed/);
  const empty = await measureG2Updates(async () => { throw new Error('first call refused'); }, stop.signal, 5000, () => time);
  assert.equal(empty.fps, 0);
  assert.equal(empty.meanUpdateMs, null);
  const partial = await measureG2Updates(async frame => {
    assert.equal(frame, 0);
    time += 100;
    stop.abort();
  }, stop.signal, 5000, () => time);
  assert.equal(partial.frames, 1);
});

test('bitmap fixtures keep the same sparse artwork and move only the native container', () => {
  const small = speedWireframe([64, 64], 9);
  const large = speedWireframe([288, 144], 9);
  assert.notDeepEqual(small, speedWireframe([64, 64], 10));
  assert.ok(small.filter(Boolean).length < small.length / 10);
  for (let y = 0; y < 64; y++) {
    const offset = (y + 40) * 288 + 112;
    assert.deepEqual(large.slice(offset, offset + 64), small.slice(y * 64, (y + 1) * 64));
  }
  const center = speedImagePlacement([288, 144], 'center');
  const corner = speedImagePlacement([288, 144], 'corner');
  assert.deepEqual([center.xPosition, center.yPosition], [144, 72]);
  assert.deepEqual([corner.xPosition, corner.yPosition], [8, 42]);
});

test('mounts the ten timed cases and leaves the panel level check open at the end', async () => {
  let time = 0;
  const { runG2SpeedTest } = appLoader({ stubs, globals: { performance: { now: () => time } } })('g2-speed-test');
  const pages = [];
  const advance = () => { time += 2500; return true; };
  let status, output;
  await runG2SpeedTest({
    async rebuildPageContainer(page) { pages.push({ page, imageWrites: 0, textWrites: 0 }); return true; },
    async updateImageRawData() { pages.at(-1).imageWrites++; advance(); return 'success'; },
    async textContainerUpgrade() { pages.at(-1).textWrites++; return advance(); },
  }, new AbortController().signal, (message, results) => { status = message; output = results; });
  assert.equal(pages.length, 11);
  for (const { page, imageWrites, textWrites } of pages.slice(0, 8)) {
    assert.equal(page.imageObject.length, 1);
    assert.equal(imageWrites, 3);
    assert.equal(textWrites, 0);
  }
  assert.deepEqual([pages[8].imageWrites, pages[8].textWrites], [0, 2]);
  const overlay = pages[9];
  assert.deepEqual([overlay.imageWrites, overlay.textWrites], [1, 2]);
  const caption = overlay.page.textObject.find(slot => slot.containerName === 'speed-text');
  assert.ok(caption.zOrderIndex > overlay.page.imageObject[0].zOrderIndex);
  assert.equal(pages[10].page.containerTotalNum, 12);
  const validation = validateEvenHubPageContainer(pages[10].page);
  assert.ok(validation.valid, formatEvenHubPageContainerValidationError(validation));
  assert.equal(pages[10].imageWrites, 4);
  assert.deepEqual(Array.from(pages[10].page.textObject.filter(slot => slot.containerName.startsWith('probe-label')), slot => slot.content),
    ['L1', 'L2', 'L3', 'L4']);
  assert.match(status, /^Complete\. Compare L1–L4/);
  assert.equal(output.split('\n').length, 10);
  assert.match(output, /288x144 corner  0.4 fps, 2500.0 ms\/update/);
});

test('the panel columns send identical geometry at raw levels L1 to L4', () => {
  const columns = g2LevelProbe();
  const mask = Array.from(columns[0].data, Boolean);
  for (const [index, { image, data, level }] of columns.entries()) {
    const { width, height } = image;
    const at = (x, y) => data[y * width + x];
    assert.equal(level, index + 1);
    assert.equal(data.length, width * height);
    assert.deepEqual(new Set(data), new Set([0, 17 * level]));
    assert.deepEqual(Array.from(data, Boolean), mask);
    assert.ok(data.slice(0, 30 * width).some(Boolean), 'sample text is drawn in the same bitmap');
    for (let x = 8; x < 116; x++) {
      assert.equal(at(x, 33), 0);
      assert.equal(at(x, 34), 17 * level);
      assert.equal(at(x, 35), 0);
      assert.equal(at(x, 46), 17 * level);
      assert.equal(at(x, 47), 17 * level);
      assert.equal(at(x, 48), 0);
    }
  }
});

test('keeps other cases measurable after an image page or seed frame is rejected', async () => {
  let time = 0;
  let page = 0;
  let report;
  const { runG2SpeedTest } = appLoader({ stubs, globals: { performance: { now: () => time } } })('g2-speed-test');
  await runG2SpeedTest({
    async rebuildPageContainer() { return ++page !== 1; },
    async updateImageRawData() { time += 5000; return page === 2 ? 'sendFailed' : 'success'; },
    async textContainerUpgrade() { time += 5000; return true; },
  }, new AbortController().signal, (_, results) => { report = results; });
  assert.equal(page, 11);
  assert.match(report, /64x64 center .*\(Page setup rejected\)/);
  assert.match(report, /64x64 corner .*\(Image update rejected \(sendFailed\)\)/);
  assert.match(report, /Native text  0.2 fps, 5000.0 ms\/update, 1 accepted/);
});
