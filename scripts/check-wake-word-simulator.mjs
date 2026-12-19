// Use the official G2 simulator against the wake-word fixture in named Orca terminals.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import sharp from 'sharp';
import WebSocket from 'ws';

const sim = `http://127.0.0.1:${process.env.ORCA_GLASS_SIMULATOR_PORT ?? 9906}`;
const fixture = `http://127.0.0.1:${process.env.ORCA_GLASS_SIM_PORT ?? 8797}`;
const cdp = process.env.ORCA_GLASS_CDP_PORT ?? 9336;
const output = '.local/wake-word/simulator';
const baseline = process.env.ORCA_GLASS_WAKE_BASELINE === '1';
const captions = process.env.ORCA_GLASS_WAKE_CAPTIONS === '1';
const corners = process.env.ORCA_GLASS_WAKE_CORNERS;
const followUp = process.env.ORCA_GLASS_WAKE_FOLLOW_UP === '1';
const foreground = process.env.ORCA_GLASS_WAKE_FOREGROUND === '1';
const voiceIntent = process.env.ORCA_GLASS_VOICE_INTENT === '1';
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

const targets = await (await fetch(`http://127.0.0.1:${cdp}/json/list`)).json();
const page = targets.find(target => target.type === 'page' && !target.url.startsWith('http://tauri.localhost'));
assert.ok(page, 'fixture WebView');
const socket = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((resolve, reject) => { socket.once('open', resolve); socket.once('error', reject); });
let nextId = 0;
const pending = new Map();
socket.on('message', raw => {
  const message = JSON.parse(String(raw));
  if (pending.has(message.id)) { pending.get(message.id)(message); pending.delete(message.id); }
});
const call = (method, params = {}) => new Promise((resolve, reject) => {
  const id = ++nextId;
  pending.set(id, result => result.error ? reject(new Error(result.error.message)) : resolve(result.result));
  socket.send(JSON.stringify({ id, method, params }));
});
const evaluate = async expression => {
  const result = await call('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
  return result.result.value;
};

async function shot(name) {
  const response = await fetch(`${sim}/api/screenshot/glasses`);
  assert.ok(response.ok);
  const png = Buffer.from(await response.arrayBuffer());
  await writeFile(`${output}/${name}.png`, png);
  return png;
}
async function logs(from = -1) {
  const response = await fetch(`${sim}/api/console`);
  assert.ok(response.ok);
  return (await response.json()).entries.filter(entry => entry.id > from);
}
const mark = async () => (await logs()).at(-1)?.id ?? -1;
async function until(check, label) {
  for (let i = 0; i < 160; i++) {
    const result = await check();
    if (result) return result;
    await wait(75);
  }
  assert.fail(`Simulator did not show ${label}`);
}

function native(entries, prefix, method) {
  return entries.flatMap(entry => {
    if (!entry.message.startsWith(prefix)) return [];
    try {
      const payload = JSON.parse(entry.message.slice(prefix.length));
      return payload.method === method ? [{ ...payload, id: entry.id }] : [];
    } catch { return []; }
  });
}

async function trigger(command, longer, preview, follow = false) {
  const params = new URLSearchParams({ command });
  if (longer) params.set('long', '1');
  if (preview) params.set('preview', preview);
  if (follow) params.set('follow', '1');
  const response = await fetch(`${fixture}/__fixture/wake?${params}`, { method: 'POST' });
  assert.equal(response.status, 204);
}

await mkdir(output, { recursive: true });
await call('Emulation.setDeviceMetricsOverride', { width: 360, height: 760, deviceScaleFactor: 2, mobile: true });
await call('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }] });
const fixturePage = `${fixture}/?code=demo${followUp || voiceIntent ? '&followUp=1' : ''}${foreground ? '&declineExit=1' : ''}${voiceIntent ? '&voiceIntent=1' : ''}`;
if (page.url === fixturePage) await call('Page.reload');
else await call('Page.navigate', { url: fixturePage });
const listening = () => evaluate(`['Listening'${followUp ? ', /^Listening · /' : ''}].some(state => {
  const text = document.getElementById('wake-status')?.textContent ?? '';
  return typeof state === 'string' ? state === text : state.test(text);
})`);
await until(listening, 'listening');
const measurements = [];

async function command(phrase, { surface = 'native', screenshot, duringLoad, recover = false } = {}) {
  const since = await mark();
  await trigger(phrase, Boolean(screenshot));
  const wake = await until(async () => (await logs(since)).find(entry => entry.message.startsWith('Jarvis fixture wake ')), 'wake detection');
  const detectedAt = Number(wake.message.split(' ').at(-1));
  const images = entries => native(entries, 'Native done ', 'updateImageRawData');
  const headers = entries => native(entries, 'Native call ', 'rebuildPageContainer');
  const cue = await until(async () => {
    const changes = await logs(wake.id);
    if (baseline) {
      const opening = headers(changes).find(entry => JSON.stringify(entry.data).includes('Say a command'));
      return opening && native(changes.filter(entry => entry.id > opening.id), 'Native done ', 'rebuildPageContainer')[0];
    }
    if (surface === 'hud') return images(changes).filter(entry => entry.name.startsWith('fine-')).at(-1);
    const numbered = native(changes, 'Native call ', 'textContainerUpgrade').find(entry =>
      entry.data.containerName === 'body' && /^ \d+\. /m.test(entry.data.content));
    return numbered && native(changes.filter(entry => entry.id > numbered.id), 'Native done ', 'textContainerUpgrade')
      .find(entry => entry.name === 'body');
  }, 'numbered targets');
  if (!baseline && !duringLoad) assert.equal(headers((await logs(wake.id)).filter(entry => entry.id < cue.id)).length, 0, 'numbering uses the same page');
  if (recover) {
    await evaluate('window.fixtureDropWakeAudio()');
    await until(async () => (await logs(cue.id)).some(entry => entry.message.includes('no microphone audio, reopening')), 'silent microphone watchdog');
  }
  if (screenshot) await shot(screenshot);
  const final = await until(async () => (await logs(wake.id)).find(entry => entry.message.startsWith('Jarvis fixture transcript ') &&
    !JSON.parse(entry.message.slice('Jarvis fixture transcript '.length)).preview), 'final transcript');
  const finalAt = JSON.parse(final.message.slice('Jarvis fixture transcript '.length)).at;
  await until(listening, 'listening again');
  const changes = await logs(final.id);
  const rebuilds = headers(changes);
  if (!baseline) assert.equal(rebuilds.length, 1, `${phrase}: one direct rebuild after transcription`);
  const nativeDone = native(changes, 'Native done ', 'rebuildPageContainer');
  const target = nativeDone.at(-1);
  if (target) measurements.push({ phrase, cueMs: cue.at - detectedAt, pageMs: target.at - finalAt,
    rebuilds: rebuilds.length });
}

try {
  if (voiceIntent) {
    const menuFont = value => evaluate(`{
      const font = document.getElementById('menu-font');
      const option = [...font.options].find(option => ${value === 'native'
        ? "option.value === 'native'" : "/terminus/i.test(option.textContent) && option.value !== 'native'"});
      if (!option) throw new Error('Menu font missing');
      font.value = option.value;
      font.dispatchEvent(new Event('change'));
    }`);
    await menuFont('native');
    await wait(350);
    const prompt = async () => {
      const since = await mark();
      await trigger('Could you take me to my inbox or the document library?');
      const view = await until(async () => native(await logs(since), 'Native call ', 'rebuildPageContainer')
        .find(entry => JSON.stringify(entry.data).includes('Did you mean')), 'intent confirmation');
      const text = JSON.stringify(view.data);
      assert.match(text, /1\. Email/i);
      assert.match(text, /2\. Reader/i);
      await until(async () => native(await logs(view.id), 'Native done ', 'rebuildPageContainer').length, 'mounted confirmation');
      return since;
    };
    const confirm = async (by, target) => {
      const since = await prompt();
      await shot(`jarvis-intent-${by}`);
      if (by === 'ring') {
        const response = await fetch(`${sim}/api/input`, { method: 'POST', headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ action: 'click' }) });
        assert.ok(response.ok);
      } else await trigger('Two.', false, undefined, true);
      await until(async () => native(await logs(since), 'Native call ', 'rebuildPageContainer')
        .some(entry => entry.data.textObject?.some(item => item.containerName === 'head' && item.content.includes(target))),
        `confirmed ${target} via ${by}`);
      await until(listening, 'listening after selection');
    };
    await confirm('ring', '[Email');
    await confirm('voice', '[Reader');
    const settings = async () => await (await fetch(`${fixture}/api/markets/settings`)).json();
    const saveWatchlist = async watchlist => {
      const response = await fetch(`${fixture}/api/markets/settings`, {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ watchlist }),
      });
      assert.ok(response.ok);
    };
    const original = (await settings()).watchlist;
    const before = original.filter(symbol => symbol !== 'RLCD US Equity');
    await saveWatchlist(before);
    try {
      for (const [utterance, view] of [['Okay Krakora, bring me the stock chart for R L C D', 'chart'], ['Open the stock page for RLCD US Equity', 'page']]) {
        const since = await mark();
        await trigger(utterance);
        await until(async () => (await logs(since)).some(entry => entry.message === 'Jarvis fixture stock lookup ' + view), `stock ${view} lookup`);
        await until(async () => (await logs(since)).some(entry => /^Okay Krakora stock-lookup /.test(entry.message)), `stock ${view} completion`);
        assert.deepEqual((await settings()).watchlist, before);
        await shot(`jarvis-stock-${view}`);
        await until(listening, 'listening after stock lookup');
      }
    } finally {
      await saveWatchlist(original);
    }
    await menuFont('terminus');
    await wait(350);
    const coding = await mark();
    await trigger('Coding.');
    await until(async () => (await logs(coding)).some(entry => /^Okay Krakora coding /.test(entry.message)), 'Coding list');
    await until(listening, 'listening on Coding');
    const correction = await mark();
    await trigger('Number end.');
    await until(async () => native(await logs(correction), 'Native call ', 'rebuildPageContainer')
      .some(entry => /Did you mean.*1\. 10/.test(JSON.stringify(entry.data))), 'ten confirmation for number end');
    await shot('jarvis-number-ten');
    await trigger('Ten.', false, undefined, true);
    await until(async () => (await logs(correction)).some(entry => /^Okay Krakora select-10 /.test(entry.message)), 'spoken ten confirmation');
    await menuFont('native');
    console.log('Jarvis confirmed by ring and voice, opened two stock views without writing the watchlist, and asked before choosing 10 for “number end”.');
  } else if (foreground) {
    const system = type => evaluate(`window.dispatchEvent(new CustomEvent('evenHubEvent', {
      detail: { sysEvent: { eventType: ${type} } }
    }))`);
    const input = async action => {
      const result = await fetch(`${sim}/api/input`, {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action }),
      });
      assert.ok(result.ok, `simulator input: ${action}`);
    };
    const status = text => until(() => evaluate(`document.getElementById('wake-status')?.textContent === ${JSON.stringify(text)}`), text);
    const glassesBackground = 'Listening paused: glasses are showing another screen';
    await system(5);
    await status(glassesBackground);
    await input('click');
    await until(listening, 'listening after native click without FOREGROUND_ENTER');
    await command('Back to HUD.');
    const before = await mark();
    await input('double_click');
    const close = await until(async () => native(await logs(before), 'Native call ', 'shutDownPageContainer')[0],
      'HUD exit confirmation request');
    assert.equal(close.data.exitMode, 1);
    await status('Listening');
    await system(5);
    await status(glassesBackground);
    await input('down');
    await until(listening, 'listening on the next input after a declined HUD exit');

    await evaluate(`Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
      document.dispatchEvent(new Event('visibilitychange'));`);
    await status('Listening paused: the Even app is hidden on the phone');
    await evaluate(`delete document.visibilityState; document.dispatchEvent(new Event('visibilitychange'));`);
    await until(listening, 'listening after phone visibility returns');
    await evaluate("window.dispatchEvent(new Event('pagehide'))");
    await status('Listening paused: the HUD Desk page is hidden');
    await evaluate("window.dispatchEvent(new Event('pageshow'))");
    await until(listening, 'listening after pageshow');

    await system(7);
    await input('click');
    await status('Listening paused: HUD Desk closed on the glasses');
    console.log('Verified foreground recovery, HUD exit request, phone and page visibility, and system exit.');
  } else if (followUp) {
    await wait(1200);
    const wakeStart = await mark();
    await command('Coding.', { surface: 'hud' });
    const countdown = async after => until(async () => {
      const changes = await logs(after);
      const entry = native(changes, 'Native call ', 'textContainerUpgrade').find(entry =>
        entry.data.containerName === 'jarvis-caption' && /^\[Jarvis\] Listening · \d+s$/.test(entry.data.content));
      return entry && native(changes.filter(change => change.id > entry.id), 'Native done ', 'textContainerUpgrade').some(done =>
        done.name === 'jarvis-caption');
    }, 'painted follow-up countdown');
    await countdown(wakeStart);
    await shot('jarvis-follow-up-countdown');
    const flips = await mark();
    for (let i = 0; i < 10; i++) {
      const since = await mark();
      await trigger(i % 2 === 0 ? 'Next.' : 'Previous.', false, undefined, true);
      const rebuilt = await until(async () => native(await logs(since), 'Native call ', 'rebuildPageContainer')[0], 'hands-free page turn');
      await countdown(rebuilt.id);
      assert.equal(native(await logs(since), 'Native call ', 'rebuildPageContainer').length, 1, 'one direct page turn');
    }
    const afterFlips = await logs(flips);
    assert.equal(afterFlips.filter(entry => entry.message.startsWith('Jarvis fixture transcript ')).length, 10);
    assert.equal((await logs(wakeStart)).filter(entry => entry.message.startsWith('Jarvis fixture wake ')).length, 1);
    const stop = await mark();
    await trigger('Thanks.', false, undefined, true);
    await until(async () => (await logs(stop)).some(entry => entry.message.includes('Okay Krakora stop')), 'spoken end of follow-up');
    await until(() => evaluate("document.getElementById('wake-status')?.textContent === 'Listening'"), 'ordinary wake listening');
    console.log('Ten hands-free page turns used ten transcription requests and one initial wake.');
  } else if (corners) {
    const verifyCorner = async name => {
      const png = await shot(`jarvis-corner-${corners}-${name}`);
      const strip = await sharp(png).extract({ left: 566, top: 7, width: 4, height: 10 }).extractChannel('alpha').raw().toBuffer();
      assert.equal(strip.every(value => value >= 157), corners === 'before', `${name}: Jarvis overflow indicator`);
    };
    await wait(1200); // The fixture enables Jarvis after the HUD's initial render.
    await verifyCorner('hud');
    await command('Coding.', { surface: 'hud' });
    await wait(1200);
    await verifyCorner('list');
    if (corners !== 'before') {
      const since = await mark();
      const longCaption = 'Words that continue far beyond the width available in the Jarvis caption strip. '.repeat(6);
      await trigger(longCaption, false, longCaption);
      for (const [name, pattern] of [['long-caption', /Words.*…$/], ['final-caption', /Words.*… · Not a command$/]]) {
        const painting = await until(async () => native(await logs(since), 'Native call ', 'textContainerUpgrade').find(entry =>
          entry.data.containerName === 'jarvis-caption' && pattern.test(entry.data.content)), `clipped ${name}`);
        await until(async () => native(await logs(painting.id), 'Native done ', 'textContainerUpgrade').some(entry =>
          entry.name === 'jarvis-caption'), `painted ${name}`);
        await verifyCorner(name);
      }
      await until(listening, 'listening after long caption');
      await wait(1200);
    }
    await command('Select four.');
    await wait(1200);
    await verifyCorner('reader');
    if (corners !== 'before') {
      const since = await mark();
      await evaluate(`const toggle=document.getElementById('wake-word-enabled');toggle.checked=false;toggle.dispatchEvent(new Event('change'))`);
      const page = await until(async () => native(await logs(since), 'Native call ', 'rebuildPageContainer').at(-1), 'page rebuilt with Jarvis off');
      assert.ok(page.data.textObject.every(box => !box.containerName.startsWith('jarvis-')), 'no reserved overlays with Jarvis off');
    }
    console.log(`Verified simulator corners (${corners}).`);
  } else if (baseline) {
    for (let i = 0; i < 3; i++) {
      await command('Open Coding.');
      await command('Back to HUD.');
    }
  } else if (captions) {
    await command('Coding.', { surface: 'hud' });
    const since = await mark();
    await trigger('Page 9000.', false, 'page nine');
    const caption = async content => native(await logs(since), 'Native call ', 'textContainerUpgrade').find(entry =>
      entry.data.containerName === 'jarvis-caption' && entry.data.content.includes(content));
    const live = await until(() => caption('[Jarvis] page nine'), 'live Jarvis caption');
    const liveChanges = await logs(since);
    assert.ok(native(liveChanges, 'Native call ', 'textContainerUpgrade').some(entry =>
      entry.data.containerName === 'body' && /^ \d+\. /m.test(entry.data.content)), 'live caption shares the numbered page');
    assert.equal(native(liveChanges, 'Native call ', 'rebuildPageContainer').length, 0, 'interim text preserves the page');
    await until(async () => native(await logs(live.id), 'Native done ', 'textContainerUpgrade').some(entry =>
      entry.name === 'jarvis-caption'), 'painted interim caption');
    await shot('jarvis-live-transcript');
    const final = await until(() => caption('[Jarvis] Page 9000. · Page 5 (last page)'), 'clamped page confirmation');
    await until(async () => native(await logs(final.id), 'Native done ', 'textContainerUpgrade').some(entry =>
      entry.name === 'jarvis-caption'), 'painted final caption');
    await shot('jarvis-final-transcript');
    await until(listening, 'listening after page jump');
    assert.equal(native(await logs(since), 'Native call ', 'rebuildPageContainer').length, 1, 'direct jump only renders the destination');
    console.log('Verified live transcript, numbered rows and clamped page confirmation in the simulator.');
  } else {
    await command('Select one.', { surface: 'hud', screenshot: 'jarvis-numbered-hud', recover: true });
    await command('Next page.', { screenshot: 'jarvis-numbered-list' });
    await command('Previous page.');
    const start = await mark();
    const switching = evaluate("document.querySelector('#module-switch button[data-module=email]').click()");
    await until(async () => (await logs(start)).some(entry => entry.message.includes('"module":"Email","phase":"fetch start"')), 'delayed Email fetch');
    await switching;
    await command('Open Coding.', { duringLoad: true });
    for (let i = 0; i < 6; i++) {
      await command('Next page.');
      await command('Previous page.');
      await command('Back to HUD.');
      await command('Select one.', { surface: 'hud' });
      await command('Refresh.');
    }
    await evaluate(`if(document.getElementById('page-settings').hidden) document.getElementById('tab-settings').click();
      if(document.getElementById('set-wake-word-fold').hidden) document.getElementById('set-wake-word-toggle').click();
      document.querySelector('#wake-word-card details').open = true;
      document.getElementById('wake-word-card').scrollIntoView({block:'center',behavior:'instant'});`);
    await wait(350);
    assert.equal(await evaluate("document.querySelector('#wake-word-card #wake-battery-toggle') !== null && !document.getElementById('set-wake-word-fold').hidden"), true);
    const { data } = await call('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
    await writeFile(`${output}/jarvis-settings.png`, Buffer.from(data, 'base64'));
  }
  if (!foreground && !voiceIntent) await writeFile(`${output}/timing-${followUp ? 'follow-up' : corners ? `corners-${corners}` : captions ? 'captions' : baseline ? 'before' : 'after'}.json`, JSON.stringify(measurements, null, 2));
  if (!voiceIntent) console.log(`Verified ${measurements.length} commands through the simulator.`);
} finally { socket.close(); }
