import test from 'node:test';
import assert from 'node:assert/strict';
import * as sdk from '../app/node_modules/@evenrealities/even_hub_sdk/dist/index.js';
import { appLoader } from './app-loader.mjs';

const { RebuildPageContainer, TextContainerProperty, TextContainerUpgrade, ImageContainerProperty, ImageRawDataUpdate } = sdk;
const flush = () => new Promise(resolve => setImmediate(resolve));

function setup() {
  let now = 0;
  const timers = new Map();
  const load = appLoader({ stubs: { '@evenrealities/even_hub_sdk': sdk }, globals: {
    Uint8Array, ArrayBuffer, setTimeout(fn, delay) { timers.set(fn, now + delay); return fn; },
    clearTimeout(fn) { timers.delete(fn); },
  } });
  const { createScreenTimeout } = load('screen-timeout');
  const { emptyMirror } = load('glasses-mirror');
  const mirror = emptyMirror();
  const calls = [];
  const timeout = createScreenTimeout(mirror, () => {}, assert.fail);
  const bridge = timeout.attach({
    async rebuildPageContainer(page) { calls.push(['page', page]); return true; },
    async textContainerUpgrade(text) { calls.push(['text', text]); return true; },
    async updateImageRawData(image) { calls.push(['image', image]); return 'success'; },
    async audioControl(on) { calls.push(['mic', on]); return true; },
    async shutDownPageContainer() { assert.fail('the timeout must keep the app open'); },
  });
  const page = new RebuildPageContainer({ containerTotalNum: 2,
    textObject: [new TextContainerProperty({ containerID: 1, containerName: 'reader', width: 576, height: 288,
      xPosition: 0, yPosition: 0, content: 'Reader page 3 · selected 4', isEventCapture: 1, textColor: 4 })],
    imageObject: [new ImageContainerProperty({ containerID: 2, containerName: 'tile', xPosition: 0, yPosition: 0, width: 20, height: 20 })],
  });
  return {
    timeout, bridge, page, calls, mirror,
    async advance(ms) {
      now += ms;
      for (const [fn, due] of timers) if (due <= now) { timers.delete(fn); fn(); }
      await flush();
    },
  };
}

for (const [choice, ms] of Object.entries({ '30s': 30_000, '1m': 60_000, '10m': 600_000, '30m': 1_800_000, '1h': 3_600_000 })) {
  test(`${choice} blanks at its deadline and keeps event capture`, async () => {
    const { timeout, bridge, page, calls, advance } = setup();
    timeout.use(choice);
    await bridge.rebuildPageContainer(page);
    await advance(ms - 1);
    assert.equal(calls.length, 1);
    await advance(1);
    assert.equal(calls.length, 2);
    const blank = calls[1][1].textObject[0];
    assert.equal(blank.content.trim(), '');
    assert.equal(blank.textColor, 0);
    assert.equal(blank.isEventCapture, 1);
  });
}

test('activity resets the timeout while background writes continue without resetting it', async () => {
  const { timeout, bridge, page, calls, advance } = setup();
  timeout.use('30s');
  await bridge.rebuildPageContainer(page);
  assert.equal(timeout.consumeInput(), false, 'awake input acts normally');
  await advance(20_000);
  assert.equal(timeout.consumeInput(), false);
  await advance(29_999);
  const update = new TextContainerUpgrade({ containerID: 1, content: 'Background clock' });
  await bridge.textContainerUpgrade(update);
  await bridge.rebuildPageContainer(page);
  assert.equal(calls.length, 3);
  await advance(1);
  assert.equal(calls.at(-1)[1].textObject[0].containerName, 'sleep-input');
});

test('Never and invalid or absent preferences do not blank', async () => {
  for (const value of ['never', '', '4m', 'toString']) {
    const { timeout, bridge, page, calls, advance } = setup();
    timeout.use(value);
    await bridge.rebuildPageContainer(page);
    await advance(86_400_000);
    assert.equal(calls.length, 1, value);
  }
});

test('wake restores the virtual page with current data, keeps its identity, and consumes input during restoration', async () => {
  const { timeout, bridge, page, calls, mirror, advance } = setup();
  timeout.use('30s');
  await bridge.rebuildPageContainer(page);
  const mounted = mirror.items;
  await advance(30_000);
  const content = 'Reader page 3 · selected 4\n' + 'Latest text. '.repeat(85);
  assert.equal(await bridge.textContainerUpgrade(new TextContainerUpgrade({ containerID: 1, content })), true);
  const pixels = Array(400).fill(160);
  assert.equal(await bridge.updateImageRawData(new ImageRawDataUpdate({ containerID: 2, imageData: pixels })), 'success');
  await bridge.audioControl(true);
  assert.deepEqual(calls.map(([type]) => type), ['page', 'page', 'mic']);
  assert.equal(timeout.consumeInput(), true, 'the input that wakes is consumed');
  assert.equal(timeout.consumeInput(), true, 'input during restoration is also consumed');
  await flush();
  assert.equal(timeout.consumeInput(), false);
  assert.equal(mirror.items, mounted, 'application references to the logical page are preserved');
  assert.deepEqual(calls[3][1].toJson(), RebuildPageContainer.fromJson(page.toJson()).toJson(), 'restore keeps the original page definition');
  assert.equal(calls[4][1].content, content);
  assert.deepEqual(Array.from(calls[5][1].imageData), pixels);
});

test('saving and reopening restores the selected timeout', async () => {
  const values = new Map();
  const prefs = { get: async key => values.get(key) ?? '', set: async (key, value) => values.set(key, value) };
  const { timeout } = setup();
  await timeout.save(prefs, '10m');
  const reopened = setup();
  const select = { value: 'never' };
  await reopened.timeout.load(prefs, select);
  assert.equal(select.value, '10m');
  await reopened.bridge.rebuildPageContainer(reopened.page);
  await reopened.advance(599_999);
  assert.equal(reopened.calls.length, 1);
  await reopened.advance(1);
  assert.equal(reopened.calls.length, 2);
});
