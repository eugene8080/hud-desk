import assert from 'node:assert/strict';
import test from 'node:test';
import { appLoader } from './app-loader.mjs';

const load = appLoader();
const { createGlassesTransport } = load('glasses-transport');
const { emptyMirror, mirrorBridge } = load('glasses-mirror');
const slot = (id, name, width, height) => ({ containerID: id, containerName: name, width, height });
const image = (container, length, shade = 34) => ({ ...container, imageData: Array(length).fill(shade) });

test('queued images keep the newest frame per container and cannot cross a page rebuild', async () => {
  const tile = slot(2, 'fine-0', 288, 144);
  const other = slot(3, 'fine-1', 288, 144);
  const imageObject = [tile, other];
  const state = emptyMirror();
  const started = Promise.withResolvers();
  const ack = Promise.withResolvers();
  const calls = [];
  const bridge = mirrorBridge({
    rebuildPageContainer: async () => { calls.push('rebuild'); return true; },
    updateImageRawData: async write => {
      calls.push(`${write.containerName} ${write.imageData[0]}`);
      if (calls.length === 2) { started.resolve(); await ack.promise; }
      return 'success';
    },
  }, state, () => {});
  const transport = createGlassesTransport(bridge, state);
  const rebuild = () => transport.rebuildPageContainer({ imageObject });
  const send = (container, shade) => transport.updateImageRawData(image(container, 288 * 144, shade));
  await rebuild();
  const first = send(tile, 34);
  await started.promise;
  const replaced = send(tile, 51);
  const latest = send(tile, 68);
  const nextPage = rebuild();
  const stale = send(other, 85);
  assert.equal(await replaced, undefined);
  assert.deepEqual(calls, ['rebuild', 'fine-0 34']);
  ack.resolve();
  assert.deepEqual(await Promise.all([first, latest, nextPage, stale]), ['success', 'success', true, undefined]);
  assert.deepEqual(calls, ['rebuild', 'fine-0 34', 'fine-0 68', 'rebuild']);
  assert.equal(await send(other, 102), 'success', 'same slot identifiers work again once the new page is mounted');
});

test('the SDK only receives payloads matching the mounted ID, name and raw pixel dimensions', async () => {
  const imageObject = [
    slot(2, 'sample-small', 64, 64), slot(3, 'sample-wide', 128, 64),
    slot(4, 'sample-medium', 192, 96), slot(5, 'sample-quadrant', 288, 144),
  ];
  const state = emptyMirror(), calls = [];
  const bridge = mirrorBridge({
    rebuildPageContainer: async () => true,
    updateImageRawData: async write => { calls.push(write); return 'success'; },
  }, state, () => {});
  const transport = createGlassesTransport(bridge, state);
  await transport.rebuildPageContainer({ imageObject });
  for (const container of imageObject) {
    const length = container.width * container.height;
    await assert.rejects(transport.updateImageRawData(image(container, length / 2)), /bytes for/);
    assert.equal(await transport.updateImageRawData(image({ ...container, containerID: 42 }, length)), undefined);
    assert.equal(await transport.updateImageRawData(image(container, length)), 'success');
  }
  assert.deepEqual(calls.map(write => write.imageData.length), [4_096, 8_192, 18_432, 41_472]);
});
