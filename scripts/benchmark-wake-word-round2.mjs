// Replay Windows SAPI speech through the private wake and ordinary speech HTTP endpoints.
// Generated audio and per-run JSON stay in .local. No live pairing or cloud provider is used.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { mkdir, mkdtemp, readFile, rm, rmdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { setTimeout as wait } from 'node:timers/promises';
import { createBridge } from '../bridge/server.mjs';
import { stopWhisper, warmWhisper } from '../bridge/whisper.mjs';
import { appLoader } from '../tests/app-loader.mjs';

const { matchWakeCommand } = appLoader()('wake-word');
const root = resolve('.local/wake-word');
const numbersOnly = process.argv.includes('--numbered');
const captions = process.argv.includes('--captions');
const phrases = ['open coding', 'open email', 'open messaging', 'open reader', 'open ai chat', 'open markets',
  'back to hud', 'next page', 'previous page', 'new chat', 'refresh', 'select two'];
const token = randomBytes(32).toString('hex');
const bytesPerMs = 32;
await mkdir(root, { recursive: true });

const options = {
  token, mailConfig: null, beeperConfig: null, readerConfig: { enabled: false },
  privateHosts: ['127.0.0.1'], localAgentsConfig: { enabled: false }, widgetConfig: { enabled: false },
  aiOptions: { calendar: null }, localCloudOptions: { dir: join(root, 'benchmark-speech') },
  orcaClient: { listThreads: async () => [] },
};
const old = await mkdtemp(join(tmpdir(), 'hud-wake-baseline-'));
for (const file of ['wake-word.mjs', 'wake-word.py']) {
  await writeFile(join(old, file), execFileSync('git', ['show', `${captions ? '8028193' : 'd5dcd69'}:bridge/${file}`]));
}
const { createWakeWord: previousDetector } = await import(pathToFileURL(join(old, 'wake-word.mjs')).href);
const baseline = createBridge({ ...options, wakeWordFactory: () => previousDetector({ folder: root }) });
const updated = createBridge(options);
for (const server of [baseline, updated]) {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
}

async function request(server, path, pcm) {
  const response = await fetch(`http://127.0.0.1:${server.address().port}${path}`, {
    method: 'POST', body: pcm, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/octet-stream' },
    signal: AbortSignal.timeout(10000),
  });
  assert.ok(response.ok, `${path}: ${response.status} ${response.ok ? '' : await response.text()}`);
  return response.json();
}

async function clip(voice, rate, phrase) {
  const wave = await readFile(join(root, 'audio', `command-${voice}-${rate}-${phrase.replaceAll(' ', '-')}.wav`));
  let offset = 12;
  while (offset + 8 <= wave.length) {
    const size = wave.readUInt32LE(offset + 4);
    if (wave.toString('ascii', offset, offset + 4) === 'data') {
      // Use the last 20 ms of voiced samples as the fixture's speech-end reference.
      const pcm = wave.subarray(offset + 8, offset + 8 + size);
      let end = pcm.length;
      while (end >= 640) {
        let energy = 0;
        for (let i = end - 640; i < end; i += 2) energy += pcm.readInt16LE(i) ** 2;
        if (Math.sqrt(energy / 320) >= 90) break;
        end -= 640;
      }
      return { pcm, end };
    }
    offset += 8 + size + size % 2;
  }
  throw new Error('Missing WAV data');
}

async function measure(server, wake, command, phrase, faster) {
  const id = randomBytes(16).toString('hex');
  const send = (action, pcm = Buffer.alloc(0)) => request(server, `/api/wake-word?id=${id}&action=${action}`, pcm);
  const started = performance.now();
  await send('start');
  const listenSetup = performance.now() - started;
  try {
    const packet = faster || captions ? 5120 : 10240;
    const wakePcm = Buffer.concat([Buffer.alloc(16000), wake.pcm, Buffer.alloc(32000)]);
    const speechEnd = (16000 + wake.end) / bytesPerMs;
    let wakeDelay;
    for (let offset = 0; offset + packet <= wakePcm.length; offset += packet) {
      const t = performance.now();
      const { detected } = await send('score', wakePcm.subarray(offset, offset + packet));
      if (detected) { wakeDelay = (offset + packet) / bytesPerMs - speechEnd + performance.now() - t; break; }
    }
    assert.ok(wakeDelay !== undefined, `wake fixture failed for ${phrase}`);
    if (!faster && !captions) await send('stop');
    const commandPcm = Buffer.concat([Buffer.alloc(8000), command.pcm, Buffer.alloc(128000)]).subarray(0, 128000);
    const commandEnd = (8000 + command.end) / bytesPerMs;
    let capture = 4000;
    let toTranscribe = commandPcm;
    const captureStart = performance.now();
    const transcribe = pcm => request(server, '/api/transcribe?lang=en', pcm);
    let preview, nextCaption = 48000;
    const startPreview = size => {
      if (size < 8000 || preview?.pending || size === preview?.size) return;
      preview = { size, pending: true, result: transcribe(commandPcm.subarray(0, size)) };
      const started = preview;
      started.result = started.result.catch(() => undefined).finally(() => { started.pending = false; });
    };
    if (faster || captions) {
      for (let offset = 0; offset < commandPcm.length; offset += packet) {
        const filled = offset + packet;
        if (captions) await wait(Math.max(0, captureStart + filled / bytesPerMs - performance.now()));
        const { endBytes, previewBytes } = await send('capture', commandPcm.subarray(offset, filled));
        if (endBytes !== undefined) {
          capture = filled / bytesPerMs;
          toTranscribe = commandPcm.subarray(0, endBytes);
          break;
        }
        const snapshot = previewBytes ?? (filled >= nextCaption ? filled : undefined);
        if (captions && faster && snapshot !== undefined && !preview?.pending && snapshot !== preview?.size) {
          startPreview(snapshot);
          nextCaption = filled + 48000;
        }
      }
    }
    const t = performance.now();
    const interim = await preview?.result;
    const { text } = (preview?.size === toTranscribe.length ? interim : undefined) ?? await transcribe(toTranscribe);
    const transcription = performance.now() - t;
    const beforeMatch = performance.now();
    const matched = JSON.stringify(matchWakeCommand(text)) === JSON.stringify(matchWakeCommand(phrase));
    const match = performance.now() - beforeMatch;
    return { phrase, matched, listenSetup, wakeDelay, capture, speechEnd: commandEnd,
      endpoint: capture - commandEnd, transcription, match };
  } finally { await send('stop'); }
}

try {
  // Both versions begin with a warm recognizer so fixture results isolate capture and endpoint latency.
  await warmWhisper('local-cpu');
  const results = { before: [], after: [] };
  for (const phrase of captions ? ['refresh', 'open coding', 'open ai chat'] : numbersOnly ? ['select two'] : phrases) {
    for (const voice of [0, 1]) {
      for (const rate of captions ? [-2, 0, 2] : [-2, -1, 0, 1, 2]) {
        const wake = await clip(voice, rate, 'okay krakora');
        const command = await clip(voice, rate, phrase);
        // Each detector times out when its lease is idle. Alternate in the same order per clip.
        results.before.push(await measure(baseline, wake, command, phrase, false));
        results.after.push(await measure(updated, wake, command, phrase, true));
      }
    }
    const count = captions ? 6 : 10;
    console.log(`${phrase}: ${results.before.filter(row => row.phrase === phrase && row.matched).length}/${count} before, `
      + `${results.after.filter(row => row.phrase === phrase && row.matched).length}/${count} after`);
    await writeFile(join(root, captions ? 'round3-timing.json' : numbersOnly ? 'round2-number-timing.json' : 'round2-timing.json'), JSON.stringify(results, null, 2));
  }
} finally {
  await Promise.all([baseline, updated].map(server => new Promise(resolve => server.close(resolve))));
  stopWhisper();
  for (const file of ['wake-word.mjs', 'wake-word.py']) await rm(join(old, file), { force: true });
  await rmdir(old);
}
