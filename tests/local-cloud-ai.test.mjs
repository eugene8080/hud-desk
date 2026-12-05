// Local or cloud AI settings (2026-12-05). Fakes only: no audio, image, PDF or paid calls.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { mkdtempSync } from 'node:fs';
import {
  createLocalCloudAi, parseNvidiaSmi, whisperGpuFromHelp, GPU_THRESHOLDS,
  VOICE_GPU_MODEL_BYTES,
} from '../bridge/local-cloud-ai.mjs';
import { createLocalCloudDispatch } from '../bridge/local-cloud-dispatch.mjs';
import { AiError } from '../bridge/ai-engines.mjs';

const temp = () => mkdtempSync(join(tmpdir(), 'hud-local-cloud-'));

test('nvidia-smi fixtures parse; empty or missing means no GPU', () => {
  assert.deepEqual(parseNvidiaSmi('NVIDIA GeForce RTX 5090, 32607, 31931, 257'), {
    name: 'NVIDIA GeForce RTX 5090', memoryTotalMiB: 32607, memoryUsedMiB: 31931, memoryFreeMiB: 257,
  });
  assert.equal(parseNvidiaSmi(''), null);
  assert.equal(parseNvidiaSmi('not a gpu line'), null);
  assert.ok(GPU_THRESHOLDS.voiceGpu > 0 && GPU_THRESHOLDS.marker > 0 && GPU_THRESHOLDS.ollamaVision > 0);
});

test('whisper GPU support is detected from --help / -ng', () => {
  assert.equal(whisperGpuFromHelp('usage:\n  -ng, --no-gpu\n'), true);
  assert.equal(whisperGpuFromHelp('  --no-gpu disable GPU\n'), true);
  assert.equal(whisperGpuFromHelp('whisper-server options:\n  -m model\n'), false);
});

test('defaults match today; choices persist; unavailable refused; prefer sets all; mixed after a change', async () => {
  const dir = temp();
  let pdfEngine = 'local';
  const pdfOptions = ['local', 'text', 'ask', 'claude', 'codex'];
  const ai = createLocalCloudAi({
    dir,
    nvidiaSmi: async () => null,
    whisperHelp: async () => ' -ng, --no-gpu\n',
    credentials: async () => ({ gemini: 'fake-gemini', openrouter: '' }),
    agents: () => ({ claude: true, codex: false }),
    ollamaVision: async () => true,
    pdf: {
      get: async () => ({ pdfEngine, options: pdfOptions }),
      set: async value => { pdfEngine = value; return { pdfEngine, options: pdfOptions }; },
    },
  });
  const snap = await ai.snapshot();
  assert.equal(snap.prefer, 'local');
  assert.equal(snap.voice, 'local-cpu');
  assert.equal(snap.image, 'local');
  assert.equal(snap.pdf, 'local');
  assert.equal(snap.fallback, 'none');
  assert.equal(snap.gpu.found, false);

  await assert.rejects(ai.setChoice('voice', 'openrouter'), /engine not available|Add an OpenRouter/);
  assert.equal(await ai.choice('voice'), 'local-cpu');

  const afterGpu = await ai.setChoice('voice', 'local-gpu').catch(error => error);
  // GPU help is present but the larger model file is missing in the temp voice dir.
  assert.ok(afterGpu instanceof Error);

  const gemini = await ai.setChoice('voice', 'gemini');
  assert.equal(gemini.voice, 'gemini');
  assert.equal(gemini.prefer, 'mixed');

  const preferCloud = await ai.setPrefer('cloud');
  assert.equal(preferCloud.prefer, 'cloud');
  assert.equal(preferCloud.voice, 'gemini');
  assert.equal(preferCloud.image, 'gemini');
  assert.equal(preferCloud.pdf, 'claude');
  assert.equal(pdfEngine, 'claude');

  const preferLocal = await ai.setPrefer('local');
  assert.equal(preferLocal.prefer, 'local');
  assert.equal(preferLocal.voice, 'local-cpu');
  assert.equal(preferLocal.image, 'local');
  assert.equal(preferLocal.pdf, 'local');

  await ai.setChoice('image', 'claude');
  assert.equal((await ai.snapshot()).prefer, 'mixed');

  const saved = JSON.parse(readFileSync(join(dir, 'settings.json'), 'utf8'));
  assert.equal(saved.voice, 'local-cpu');
  assert.equal(saved.image, 'claude');
  assert.equal(saved.prefer, 'mixed');

  const again = createLocalCloudAi({
    dir,
    nvidiaSmi: async () => ({ name: 'Fake GPU', memoryTotalMiB: 8192, memoryUsedMiB: 1000, memoryFreeMiB: 7192 }),
    whisperHelp: async () => '',
    credentials: async () => ({}),
    agents: () => ({ claude: true, codex: true }),
    ollamaVision: async () => true,
    pdf: { get: async () => ({ pdfEngine, options: pdfOptions }), set: async v => { pdfEngine = v; } },
  });
  assert.equal((await again.snapshot()).image, 'claude');
  assert.equal((await again.snapshot()).gpu.found, true);
});

test('GPU warning when free memory is below the local thresholds', async () => {
  const ai = createLocalCloudAi({
    dir: temp(),
    nvidiaSmi: async () => ({ name: 'Fake GPU', memoryTotalMiB: 32607, memoryUsedMiB: 31931, memoryFreeMiB: 257 }),
    whisperHelp: async () => '',
    credentials: async () => ({}),
    ollamaVision: async () => true,
    pdf: { get: async () => ({ pdfEngine: 'local', options: ['local', 'text', 'ask'] }), set: async () => {} },
  });
  const gpu = (await ai.snapshot()).gpu;
  assert.match(gpu.warning, /Free GPU memory/);
  assert.ok(gpu.thresholds.ollamaVision >= 6144);
});

test('cloud voice failure surfaces; no silent local fallback', async () => {
  const calls = [];
  const dispatch = createLocalCloudDispatch({
    cloudProxy: false,
    credentials: async () => ({ gemini: 'k' }),
    gemini: async () => { throw new AiError('quota used up', 429); },
    router: async () => { throw new Error('should not call'); },
    proxyOptions: { routeFile: null },
    log: line => calls.push(line),
  });
  await assert.rejects(dispatch.transcribeCloud('gemini', Buffer.alloc(16000)), /quota used up/);
  assert.ok(calls.some(line => /task=voice choice=gemini failed/.test(line)));
});

test('cloud image dispatch reaches the chosen engine', async () => {
  const seen = [];
  const dispatch = createLocalCloudDispatch({
    cloudProxy: false,
    credentials: async () => ({ openrouter: 'k' }),
    gemini: async () => { throw new Error('no'); },
    router: async ({ body }) => { seen.push(body.model); return 'chart title\nseries A 12'; },
    proxyOptions: { routeFile: null },
  });
  const text = await dispatch.readImageCloud('openrouter', Buffer.from('fake-png'));
  assert.equal(text, 'chart title\nseries A 12');
  assert.deepEqual(seen, ['google/gemini-2.0-flash-001']);
});

test('POST routes validate prefer and task; download reports size without fetching when installed stubbed', async () => {
  const dir = temp();
  mkdirSync(dir, { recursive: true });
  const voiceDir = temp();
  writeFileSync(join(voiceDir, 'ggml-large-v3-turbo-q5_0.bin'), 'x');
  const ai = createLocalCloudAi({
    dir, voiceDir,
    nvidiaSmi: async () => null,
    whisperHelp: async () => ' -ng\n',
    credentials: async () => ({ gemini: 'k', openrouter: 'k' }),
    ollamaVision: async () => true,
    agents: () => ({ claude: true, codex: true }),
    pdf: {
      get: async () => ({ pdfEngine: 'ask', options: ['local', 'text', 'ask', 'claude', 'codex'] }),
      set: async value => ({ pdfEngine: value, options: ['local', 'text', 'ask', 'claude', 'codex'] }),
    },
  });
  const get = await ai.routes['GET /api/local-cloud-ai']();
  assert.equal(get.pdf, 'ask');
  await assert.rejects(ai.routes['POST /api/local-cloud-ai'](null, { prefer: 'mixed' }), /unknown setting/);
  const prefer = await ai.routes['POST /api/local-cloud-ai'](null, { prefer: 'cloud' });
  assert.equal(prefer.prefer, 'cloud');
  const download = await ai.routes['POST /api/local-cloud-ai'](null, { download: 'voice-gpu-model' });
  assert.equal(download.installed, true);
  assert.equal(download.bytes, VOICE_GPU_MODEL_BYTES);
});
