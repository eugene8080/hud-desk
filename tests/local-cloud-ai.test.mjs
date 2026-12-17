// Local or cloud AI settings (2026-12-05). Fakes only: no audio, image, PDF or paid calls.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { mkdtempSync } from 'node:fs';
import {
  createLocalCloudAi, parseNvidiaSmi, whisperGpuFromHelp, GPU_THRESHOLDS,
  VOICE_GPU_MODEL, VOICE_GPU_MODEL_BYTES, VOICE_GPU_MODEL_DIR,
  VOICE_OPENROUTER_DEFAULT_MODEL, VOICE_OPENROUTER_DEFAULT_NAME,
  IMAGE_CHOICES, PREFER_PICK_ORDER, VOICE_CHOICES,
} from '../bridge/local-cloud-ai.mjs';
import { claudeImagePrompt, createLocalCloudDispatch, localCloudAgents } from '../bridge/local-cloud-dispatch.mjs';
import { AiError } from '../bridge/ai-engines.mjs';
import { isOpenRouterVoiceModel, openRouterCatalog } from '../bridge/openrouter-models.mjs';
import { claudeArgs, EngineError } from '../bridge/reader-engines.mjs';
import { cli } from '../bridge/local-agents.mjs';
import { createBridge } from '../bridge/server.mjs';
import { request } from 'node:http';
import { once } from 'node:events';
import { captureConsole, tempDir } from './reader-helpers.mjs';
import vm from 'node:vm';
import ts from '../app/node_modules/typescript/lib/typescript.js';
import { loadI18n } from './load-i18n.mjs';

const temp = () => mkdtempSync(join(tmpdir(), 'hud-local-cloud-'));

// Same source shape as AI Chat's modelForModality: no hard-coded production model IDs in dispatch.
const chatModel = {
  gemini: 'gemini-flash-lite-latest',
  openrouter: 'vendor/fixture-multimodal',
  claude: 'sonnet',
  codex: 'auto',
};
const allowCloud = async (engine, modality) => {
  const model = chatModel[engine];
  if (!model) return { model: null, supports: false, why: `no ${engine} model` };
  if ((engine === 'claude' || engine === 'codex') && modality !== 'image') {
    return { model, supports: false, why: `AI Chat's ${engine} model does not accept ${modality}.` };
  }
  return { model, supports: true, why: null };
};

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
    voiceDir: dir, // the temp dir: the real .local/voice may hold the larger model
    nvidiaSmi: async () => null,
    whisperHelp: async () => ' -ng, --no-gpu\n',
    credentials: async () => ({ gemini: 'fake-gemini', openrouter: '' }),
    agents: () => ({ claude: true, codex: false }),
    ollamaVision: async () => true,
    cloudModel: allowCloud,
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
  const geminiRow = gemini.rows.find(row => row.task === 'voice').choices.find(row => row.id === 'gemini');
  assert.equal(geminiRow.modelId, chatModel.gemini);

  const preferCloud = await ai.setPrefer('cloud');
  assert.equal(preferCloud.prefer, 'cloud');
  assert.equal(preferCloud.voice, 'gemini');
  assert.equal(preferCloud.image, 'claude');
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
    cloudModel: allowCloud,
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
    cloudModel: allowCloud,
    gemini: async () => { throw new AiError('quota used up', 429); },
    router: async () => { throw new Error('should not call'); },
    proxyOptions: { routeFile: null },
    log: line => calls.push(line),
  });
  await assert.rejects(dispatch.transcribeCloud('gemini', Buffer.alloc(16000)), /quota used up/);
  assert.ok(calls.some(line => /task=voice choice=gemini failed/.test(line)));
});

test('cloud image dispatch uses AI Chat model, not a hard-coded ID', async () => {
  const seen = [];
  let configured = chatModel.openrouter;
  const dispatch = createLocalCloudDispatch({
    cloudProxy: false,
    credentials: async () => ({ openrouter: 'k' }),
    cloudModel: async () => ({ model: configured, supports: true }),
    gemini: async () => { throw new Error('no'); },
    router: async ({ body }) => { seen.push(body.model); return 'chart title\nseries A 12'; },
    proxyOptions: { routeFile: null },
  });
  const selected = await dispatch.imageModel('openrouter');
  configured = 'fixture/next-model';
  const text = await dispatch.readImageCloud('openrouter', Buffer.from('fake-png'), selected);
  assert.equal(text, 'chart title\nseries A 12');
  assert.deepEqual(seen, [chatModel.openrouter]);
});

test('OpenRouter voice stays available when AI Chat is text-only; image still checks AI Chat model', async () => {
  const catalog = openRouterCatalog([
    { id: 'deepseek/deepseek-chat', name: 'DeepSeek Chat',
      architecture: { input_modalities: ['text'], output_modalities: ['text'] },
      pricing: { prompt: '0.00000025', completion: '0.000001' } },
    { id: VOICE_OPENROUTER_DEFAULT_MODEL, name: VOICE_OPENROUTER_DEFAULT_NAME,
      architecture: { input_modalities: ['text', 'image', 'audio'], output_modalities: ['text'] },
      pricing: { prompt: '0.0000003', audio: '0.0000003', completion: '0.0000025' } },
  ]);
  const ai = createLocalCloudAi({
    dir: temp(),
    nvidiaSmi: async () => null,
    whisperHelp: async () => '',
    credentials: async () => ({ openrouter: 'k' }),
    ollamaVision: async () => true,
    openRouterCatalog: async () => catalog,
    cloudModel: async (engine, modality) => {
      if (engine !== 'openrouter') return allowCloud(engine, modality);
      return {
        model: 'deepseek/deepseek-chat',
        supports: false,
        why: `AI Chat's OpenRouter model (deepseek/deepseek-chat) does not accept ${modality}.`,
      };
    },
    pdf: { get: async () => ({ pdfEngine: 'local', options: ['local'] }), set: async () => {} },
  });
  const snap = await ai.snapshot();
  const voice = snap.rows.find(row => row.task === 'voice').choices.find(row => row.id === 'openrouter');
  assert.equal(voice.available, true);
  assert.equal(voice.why, null);
  assert.equal(voice.modelId, VOICE_OPENROUTER_DEFAULT_MODEL);
  assert.equal(voice.defaultModelId, VOICE_OPENROUTER_DEFAULT_MODEL);

  const image = snap.rows.find(row => row.task === 'image').choices.find(row => row.id === 'openrouter');
  assert.equal(image.available, false);
  assert.match(image.why, /does not accept image/);
  assert.equal(image.modelId, 'deepseek/deepseek-chat');
  await assert.rejects(ai.setChoice('image', 'openrouter'), /does not accept image/);
});

test('Claude/Codex image env keeps process.env entries and adds the proxy', async () => {
  const dispatch = createLocalCloudDispatch({
    cloudProxy: 'http://127.0.0.1:9',
    credentials: async () => ({}),
    cloudModel: allowCloud,
    proxyOptions: { routeFile: null, reachable: async () => true },
  });
  const { env, proxy } = await dispatch.cloudEnv('claude');
  assert.equal(proxy.address, '127.0.0.1:9');
  // Windows process.env is case-insensitive on get; the spread keeps the real key (Path vs PATH).
  assert.equal(env.PATH ?? env.Path, process.env.PATH);
  assert.ok(Object.keys(env).length > Object.keys(process.env).length - 5);
  if (process.env.USERPROFILE) {
    assert.equal(env.USERPROFILE ?? env.UserProfile, process.env.USERPROFILE);
  }
  if (process.env.APPDATA) {
    assert.equal(env.APPDATA ?? env.AppData, process.env.APPDATA);
  }
  assert.equal(env.HTTPS_PROXY, 'http://127.0.0.1:9');
  assert.equal(env.https_proxy, 'http://127.0.0.1:9');
  assert.equal(env.HTTP_PROXY, 'http://127.0.0.1:9');
  assert.equal(env.http_proxy, 'http://127.0.0.1:9');
});

test('Codex image: AI Chat model auto omits --model; a set model is passed', async () => {
  const seen = [];
  async function runCodex(cloudModel) {
    seen.length = 0;
    const dispatch = createLocalCloudDispatch({
      cloudProxy: false,
      credentials: async () => ({}),
      cloudModel: async () => cloudModel,
      agents: () => ({
        claude: false, codex: true,
        claudeCommand: null,
        codexCommand: { file: 'codex', prefix: [] },
      }),
      run: async cmd => {
        seen.push(cmd.args);
        const out = cmd.args[cmd.args.indexOf('--output-last-message') + 1];
        writeFileSync(out, 'codex picture text');
        return '';
      },
      proxyOptions: { routeFile: null },
    });
    const text = await dispatch.readImageCloud('codex', Buffer.from('fake-png'));
    assert.equal(text, 'codex picture text');
    return seen[0];
  }
  const autoArgs = await runCodex({ model: 'auto', supports: true, why: null });
  assert.ok(!autoArgs.includes('--model'), autoArgs.join(' '));
  const setArgs = await runCodex({ model: 'gpt-5.4', supports: true, why: null });
  assert.ok(setArgs.includes('--model'));
  assert.equal(setArgs[setArgs.indexOf('--model') + 1], 'gpt-5.4');
});

// Beta 1.0.200 bug (fixed 2026-12-06): bridge/server.mjs passed cli()'s PATH STRING as claudeCommand/codexCommand,
// readImageCloud spawned command.file (undefined), and every Claude/Codex picture failed in about 10 ms. The fakes
// above already used { file, prefix }, so nothing caught it. These tests start from the REAL cli() with an explicit
// absolute command (an empty .exe-named file: cli() checks the path, not the content; nothing is spawned).
function fakeAgentFiles() {
  const folder = temp();
  const claude = join(folder, 'claude.exe');
  const codex = join(folder, 'codex.exe');
  writeFileSync(claude, '');
  writeFileSync(codex, '');
  return { folder, claude, codex, config: { claude: { command: claude }, codex: { command: codex } } };
}

test('localCloudAgents turns cli()\'s path string into { file, prefix: [] } for Claude and Codex', () => {
  const files = fakeAgentFiles();
  // The shape that broke 1.0.200: cli() answers a bare string, not a command object.
  assert.equal(cli({ agent: 'claude', command: files.claude }), files.claude);
  assert.deepEqual(localCloudAgents(files.config), {
    claude: true, codex: true,
    claudeCommand: { file: files.claude, prefix: [] },
    codexCommand: { file: files.codex, prefix: [] },
  });
  // A configured CLI that is not on disk: cli() answers null, the row is unavailable and nothing can spawn.
  const missing = join(files.folder, 'absent', 'claude.exe');
  assert.deepEqual(localCloudAgents({ claude: { command: missing }, codex: { command: missing } }), {
    claude: false, codex: false, claudeCommand: null, codexCommand: null,
  });
  // findCli is called once per agent with the configured command (undefined = search PATH, as cli() does).
  const asked = [];
  const found = localCloudAgents({ codex: { command: files.codex } }, {
    findCli: provider => { asked.push(provider); return provider.agent === 'codex' ? provider.command : null; },
  });
  assert.deepEqual(asked, [{ agent: 'claude', command: undefined }, { agent: 'codex', command: files.codex }]);
  assert.deepEqual(found, { claude: false, codex: true, claudeCommand: null, codexCommand: { file: files.codex, prefix: [] } });
});

test('Claude and Codex pictures spawn the file cli() found, with the Reader engines\' args', async () => {
  const files = fakeAgentFiles();
  const spawned = [];
  const logs = [];
  const dispatch = createLocalCloudDispatch({
    cloudProxy: false,
    credentials: async () => ({}),
    cloudModel: allowCloud,
    // The same builder bridge/server.mjs uses, over the real cli().
    agents: () => localCloudAgents(files.config),
    run: async (command, options) => {
      // The picture is written before the run and the folder is the run's working folder.
      assert.equal(readFileSync(join(options.cwd, 'picture.png'), 'utf8'), 'fake-png');
      spawned.push({ file: command.file, args: command.args, name: options.name, input: options.input });
      if (options.name === 'Codex') {
        writeFileSync(command.args[command.args.indexOf('--output-last-message') + 1], 'codex picture text');
        return '';
      }
      return 'claude picture text\n';
    },
    proxyOptions: { routeFile: null },
    log: line => logs.push(line),
  });
  assert.equal(await dispatch.readImageCloud('claude', Buffer.from('fake-png')), 'claude picture text');
  assert.equal(await dispatch.readImageCloud('codex', Buffer.from('fake-png')), 'codex picture text');
  const [claude, codex] = spawned;
  assert.equal(claude.file, files.claude);
  assert.equal(claude.name, 'Claude');
  assert.deepEqual(claude.args, claudeArgs({ model: chatModel.claude }));
  assert.equal(claude.input, claudeImagePrompt());
  assert.equal(codex.file, files.codex);
  assert.equal(codex.name, 'Codex');
  assert.equal(codex.args[0], 'exec');
  // AI Chat's Codex model is 'auto' in these fixtures: no --model, the CLI picks.
  assert.ok(!codex.args.includes('--model'), codex.args.join(' '));
  assert.match(codex.args[codex.args.indexOf('--image') + 1], /picture\.png$/);
  assert.deepEqual(codex.args.slice(-2), ['--', '-']);
  assert.ok(logs.some(line => /task=image choice=claude duration=/.test(line)), logs.join('\n'));
  assert.ok(logs.some(line => /task=image choice=codex duration=/.test(line)), logs.join('\n'));
});

test('a picture command in the wrong shape fails as unavailable and says why; nothing spawns', async () => {
  const files = fakeAgentFiles();
  const logs = [];
  let runs = 0;
  const dispatch = createLocalCloudDispatch({
    cloudProxy: false,
    credentials: async () => ({}),
    cloudModel: allowCloud,
    // The 1.0.200 shape: cli()'s bare string passed through as the command.
    agents: () => ({ claude: true, codex: true, claudeCommand: files.claude, codexCommand: files.codex }),
    run: async () => { runs++; return 'unexpected'; },
    proxyOptions: { routeFile: null },
    log: line => logs.push(line),
  });
  for (const choice of ['claude', 'codex']) {
    await assert.rejects(dispatch.readImageCloud(choice, Buffer.from('fake-png')), /engine unavailable/);
    assert.ok(logs.some(line => line.includes(`task=image choice=${choice} command is not { file, prefix }`)), logs.join('\n'));
    assert.ok(logs.some(line => new RegExp(`task=image choice=${choice} failed duration=\\d+ms reason=engine unavailable`).test(line)),
      logs.join('\n'));
  }
  assert.equal(runs, 0);
});

test('a CLI that does not start logs its fixed reason, not just a duration', async () => {
  const files = fakeAgentFiles();
  const logs = [];
  const dispatch = createLocalCloudDispatch({
    cloudProxy: false,
    credentials: async () => ({}),
    cloudModel: allowCloud,
    agents: () => localCloudAgents(files.config),
    // runProcess's own rejection when spawn throws (bridge/reader-engines.mjs).
    run: async (_command, { name }) => { throw new EngineError(`${name} did not start`); },
    proxyOptions: { routeFile: null },
    log: line => logs.push(line),
  });
  await assert.rejects(dispatch.readImageCloud('claude', Buffer.from('fake-png')), /engine failed/);
  assert.ok(logs.some(line => /task=image choice=claude failed duration=\d+ms reason=Claude did not start$/.test(line)), logs.join('\n'));
});

// Display order (2026-12-06, Eugene: Google's engines grouped at the bottom): Gemini is each row's last cloud choice.
function orderFixture({ keys = { gemini: 'k', openrouter: 'k' }, agents = { claude: true, codex: true },
  vision = true, pdfOptions = ['local', 'text', 'ask', 'claude', 'codex'] } = {}) {
  const voiceDir = temp();
  let pdfEngine = 'local';
  writeFileSync(join(voiceDir, VOICE_GPU_MODEL), 'x');
  return createLocalCloudAi({
    dir: temp(), voiceDir,
    nvidiaSmi: async () => null,
    whisperHelp: async () => ' -ng\n',
    credentials: async () => keys,
    agents: () => agents,
    ollamaVision: async () => vision,
    cloudModel: allowCloud,
    pdf: { get: async () => ({ pdfEngine, options: pdfOptions }), set: async value => { pdfEngine = value; } },
  });
}

test('Local or cloud AI rows list Gemini last; stored ids and validation lists unchanged', async () => {
  const snap = await orderFixture().snapshot();
  const ids = task => snap.rows.find(row => row.task === task).choices.map(row => row.id);
  assert.deepEqual(ids('voice'), ['local-cpu', 'local-gpu', 'openrouter', 'gemini']);
  assert.deepEqual(ids('image'), ['local', 'openrouter', 'claude', 'codex', 'gemini']);
  // The rows send every accepted id, in the same order as the validation lists.
  assert.deepEqual(ids('voice'), [...VOICE_CHOICES]);
  assert.deepEqual(ids('image'), [...IMAGE_CHOICES]);
  // The pick order names every id once.
  assert.deepEqual([...PREFER_PICK_ORDER.voice].sort(), [...VOICE_CHOICES].sort());
  assert.deepEqual([...PREFER_PICK_ORDER.image].sort(), [...IMAGE_CHOICES].sort());
});

test('Prefer cloud tries OpenRouter for voice and Claude for pictures, with Gemini last', async () => {
  let snap = await orderFixture().setPrefer('cloud');
  assert.equal(snap.voice, 'openrouter');
  assert.equal(snap.image, 'claude');
  snap = await orderFixture({ agents: { codex: true } }).setPrefer('cloud');
  assert.equal(snap.image, 'codex');
  snap = await orderFixture({ agents: {} }).setPrefer('cloud');
  assert.equal(snap.image, 'openrouter');
  snap = await orderFixture({ agents: {}, keys: { gemini: 'k' } }).setPrefer('cloud');
  assert.equal(snap.voice, 'gemini');
  assert.equal(snap.image, 'gemini');
  snap = await orderFixture({ agents: {}, keys: {} }).setPrefer('cloud');
  assert.equal(snap.voice, 'local-cpu');
  assert.equal(snap.image, 'local');
});

test('Prefer local uses Ollama vision when available, then the same picture order as Prefer cloud', async () => {
  assert.equal((await orderFixture().setPrefer('local')).image, 'local');
  assert.equal((await orderFixture({ vision: false }).setPrefer('local')).image, 'claude');
  assert.equal((await orderFixture({ vision: false, agents: { codex: true } }).setPrefer('local')).image, 'codex');
  assert.equal((await orderFixture({ vision: false, agents: {} }).setPrefer('local')).image, 'openrouter');
  assert.equal((await orderFixture({ vision: false, agents: {}, keys: { gemini: 'k' } }).setPrefer('local')).image, 'gemini');
});

test('Prefer cloud uses the PDF display order, Claude then Codex', async () => {
  assert.equal((await orderFixture().setPrefer('cloud')).pdf, 'claude');
  assert.equal((await orderFixture({ pdfOptions: ['local', 'codex'] }).setPrefer('cloud')).pdf, 'codex');
  assert.equal((await orderFixture({ pdfOptions: ['local'] }).setPrefer('cloud')).pdf, 'local');
});

test('Claude picture prompt names picture.png; Read is allowed under dontAsk + safe-mode', () => {
  assert.match(claudeImagePrompt(), /picture\.png/);
  assert.match(claudeImagePrompt(), /Read tool/);
  const args = claudeArgs({ model: chatModel.claude });
  assert.ok(args.includes('--safe-mode'));
  assert.ok(args.includes('--tools') && args[args.indexOf('--tools') + 1] === 'Read');
  assert.ok(args.includes('--permission-mode') && args[args.indexOf('--permission-mode') + 1] === 'dontAsk');
  assert.ok(args.includes('--allowedTools') && args[args.indexOf('--allowedTools') + 1] === 'Read(./**)');
  assert.ok(args.includes('--model') && args[args.indexOf('--model') + 1] === chatModel.claude);
});

test('without downloadModel the GPU voice row is not downloadable; a fake downloadModel keeps the path', async () => {
  const dir = temp();
  const voiceDir = temp();
  const plain = createLocalCloudAi({
    dir, voiceDir,
    nvidiaSmi: async () => null,
    whisperHelp: async () => ' -ng\n',
    credentials: async () => ({}),
    ollamaVision: async () => true,
    pdf: { get: async () => ({ pdfEngine: 'local', options: ['local'] }), set: async () => {} },
  });
  const gpu = (await plain.snapshot()).rows.find(row => row.task === 'voice')
    .choices.find(row => row.id === 'local-gpu');
  assert.equal(gpu.model.installed, false);
  assert.equal(gpu.model.downloadable, false);
  assert.equal(gpu.model.name, VOICE_GPU_MODEL);
  assert.equal(gpu.model.folder, VOICE_GPU_MODEL_DIR);
  await assert.rejects(plain.routes['POST /api/local-cloud-ai'](null, { download: 'voice-gpu-model' }),
    /download not available/);

  const downloaded = [];
  const withHelper = createLocalCloudAi({
    dir: temp(), voiceDir: temp(),
    nvidiaSmi: async () => null,
    whisperHelp: async () => ' -ng\n',
    credentials: async () => ({}),
    ollamaVision: async () => true,
    downloadModel: async opts => { downloaded.push(opts); writeFileSync(opts.dest, 'x'); },
    pdf: { get: async () => ({ pdfEngine: 'local', options: ['local'] }), set: async () => {} },
  });
  const ready = (await withHelper.snapshot()).rows.find(row => row.task === 'voice')
    .choices.find(row => row.id === 'local-gpu');
  assert.equal(ready.model.downloadable, true);
  assert.equal(ready.model.installed, false);
  const result = await withHelper.routes['POST /api/local-cloud-ai'](null, { download: 'voice-gpu-model' });
  assert.equal(result.installed, true);
  assert.equal(result.bytes, VOICE_GPU_MODEL_BYTES);
  assert.equal(downloaded.length, 1);
  assert.match(downloaded[0].dest, new RegExp(VOICE_GPU_MODEL.replace(/\./g, '\\.') + '$'));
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
    cloudModel: allowCloud,
    downloadModel: async () => { throw new Error('should not fetch when already installed'); },
    pdf: {
      get: async () => ({ pdfEngine: 'ask', options: ['local', 'text', 'ask', 'claude', 'codex'] }),
      set: async value => ({ pdfEngine: value, options: ['local', 'text', 'ask', 'claude', 'codex'] }),
    },
  });
  const get = await ai.routes['GET /api/local-cloud-ai']();
  assert.equal(get.pdf, 'ask');
  const gpu = get.rows.find(row => row.task === 'voice').choices.find(row => row.id === 'local-gpu');
  assert.equal(gpu.model.installed, true);
  assert.equal(gpu.model.downloadable, true);
  await assert.rejects(ai.routes['POST /api/local-cloud-ai'](null, { prefer: 'mixed' }), /unknown setting/);
  const prefer = await ai.routes['POST /api/local-cloud-ai'](null, { prefer: 'cloud' });
  assert.equal(prefer.prefer, 'cloud');
  const download = await ai.routes['POST /api/local-cloud-ai'](null, { download: 'voice-gpu-model' });
  assert.equal(download.installed, true);
  assert.equal(download.bytes, VOICE_GPU_MODEL_BYTES);
});

test('OpenRouter voice uses its own audio model independently of AI Chat, passes Jarvis hints, and never logs the key', async t => {
  const dir = tempDir(t);
  const lcDir = tempDir(t);
  const logs = captureConsole(t);
  const fakeKey = 'sk-or-v1-fixture-voice-secret-98765';
  const routerCalls = [];
  let catalogFetches = 0;

  const fakeCatalogRows = [
    {
      id: 'deepseek/deepseek-chat',
      name: 'DeepSeek: DeepSeek Chat',
      architecture: { input_modalities: ['text'], output_modalities: ['text'] },
      pricing: { prompt: '0.00000025', completion: '0.000001' },
    },
    {
      id: VOICE_OPENROUTER_DEFAULT_MODEL,
      name: VOICE_OPENROUTER_DEFAULT_NAME,
      architecture: { input_modalities: ['text', 'image', 'audio', 'video'], output_modalities: ['text'] },
      pricing: { prompt: '0.0000003', audio: '0.0000003', completion: '0.0000025' },
    },
    {
      id: 'openai/gpt-audio-mini',
      name: 'OpenAI: GPT Audio Mini',
      architecture: { input_modalities: ['text', 'audio'], output_modalities: ['text', 'audio'] },
      pricing: { prompt: '0.0000006', audio: '0.0000006', completion: '0.0000024' },
    },
    {
      id: 'google/gemini-3.5-flash-lite:batch',
      name: 'Google: Gemini 3.5 Flash Lite (batch)',
      architecture: { input_modalities: ['text', 'audio'], output_modalities: ['text'] },
      pricing: { prompt: '0.00000015', audio: '0.00000015', completion: '0.00000125' },
    },
    {
      id: 'openrouter/auto',
      name: 'Auto Router',
      architecture: { input_modalities: ['text', 'audio'], output_modalities: ['text'] },
      pricing: { prompt: '-1', completion: '-1' },
    },
    {
      id: 'google/lyria-4',
      name: 'Google: Lyria 4',
      architecture: { input_modalities: ['text', 'audio'], output_modalities: ['text', 'audio'] },
      pricing: { prompt: '0', completion: '0', request: '0.1' },
    },
  ];

  // Confirm filter excludes batch, meta-routers, music generation, and text-only models.
  const parsedCatalog = openRouterCatalog(fakeCatalogRows);
  assert.deepEqual(
    parsedCatalog.models.filter(isOpenRouterVoiceModel).map(m => m.id),
    [VOICE_OPENROUTER_DEFAULT_MODEL, 'openai/gpt-audio-mini'],
  );

  const token = 'or-voice-fixture-token';
  const privateHost = 'device.example.test';
  const server = createBridge({
    token,
    mailConfig: null,
    beeperConfig: null,
    privateHosts: [privateHost],
    localAgentsConfig: false,
    readerConfig: false,
    aiOptions: {
      dir,
      keyDir: dir,
      routerModels: async () => { catalogFetches++; return { data: fakeCatalogRows }; },
      proxyOptions: { claudeSettingsFile: join(dir, 'no-proxy.json'), routeFile: null },
    },
    localCloudOptions: {
      dir: lcDir,
      routeFile: null,
      nvidiaSmi: async () => null,
      whisperHelp: async () => '',
      ollamaVision: async () => false,
      dispatch: {
        router: async req => {
          routerCalls.push(req);
          return 'stock chart for AeroVironment';
        },
      },
    },
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const { port } = server.address();
  const call = (path, { method = 'GET', body, raw, headers = {} } = {}) => new Promise((resolve, reject) => {
    const data = raw ?? (body === undefined ? null : Buffer.from(JSON.stringify(body)));
    const req = request({
      host: '127.0.0.1',
      port,
      path,
      method,
      headers: {
        host: privateHost,
        authorization: `Bearer ${token}`,
        ...(data ? { 'content-type': raw ? 'application/octet-stream' : 'application/json', 'content-length': data.length } : {}),
        ...headers,
      },
    }, res => {
      const chunks = [];
      res.on('data', chunk => chunks.push(chunk));
      res.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8');
        let json = null;
        try { json = JSON.parse(text); } catch {}
        resolve({ status: res.statusCode, data: json });
      });
    });
    req.on('error', reject);
    if (data) req.write(data);
    req.end();
  });
  const bridge = {
    get: path => call(path),
    post: (path, body) => call(path, { method: 'POST', body }),
    call,
  };

  // 1. Without an OpenRouter key, the voice option is greyed out and asks for the AI Chat key.
  const noKeySnap = (await bridge.get('/api/local-cloud-ai')).data;
  const noKeyVoice = noKeySnap.rows.find(r => r.task === 'voice').choices.find(c => c.id === 'openrouter');
  assert.equal(noKeyVoice.available, false);
  assert.match(noKeyVoice.why, /Add an OpenRouter API key in Settings → AI Chat/);
  assert.equal(catalogFetches, 0);

  // 2. Save the OpenRouter key in AI Chat and pick text-only deepseek/deepseek-chat for AI Chat.
  const aiSaved = await bridge.post('/api/ai/settings', {
    openRouterKey: fakeKey,
    models: { openrouter: 'deepseek/deepseek-chat' },
  });
  assert.equal(aiSaved.status, 200);
  const aiOrEngine = aiSaved.data.engines.find(e => e.id === 'openrouter');
  assert.equal(aiOrEngine.model, 'deepseek/deepseek-chat');

  // 3. Now OpenRouter voice IS available with its own default audio model, even though AI Chat is text-only!
  const withKeySnap = (await bridge.get('/api/local-cloud-ai')).data;
  const voiceOr = withKeySnap.rows.find(r => r.task === 'voice').choices.find(c => c.id === 'openrouter');
  assert.equal(voiceOr.available, true);
  assert.equal(voiceOr.why, null);
  assert.equal(voiceOr.modelId, VOICE_OPENROUTER_DEFAULT_MODEL);
  assert.equal(voiceOr.defaultModelId, VOICE_OPENROUTER_DEFAULT_MODEL);
  assert.deepEqual(voiceOr.models.map(m => m.id), [VOICE_OPENROUTER_DEFAULT_MODEL, 'openai/gpt-audio-mini']);
  assert.equal(voiceOr.models[0].default, true);
  assert.equal(voiceOr.models[0].audio, 0.3);
  assert.equal(catalogFetches, 1);

  // Subsequent GET reuses the cached OpenRouter catalog.
  await bridge.get('/api/local-cloud-ai');
  assert.equal(catalogFetches, 1);

  // 4. Select OpenRouter for Voice to text and transcribe with Hey Jarvis watchlist/command hints.
  const selectRes = await bridge.post('/api/local-cloud-ai', { task: 'voice', value: 'openrouter' });
  assert.equal(selectRes.status, 200);
  assert.equal(selectRes.data.voice, 'openrouter');

  const pcm = Buffer.alloc(16000, 1);
  const transcribeRes = await bridge.call('/api/transcribe?prompt=' + encodeURIComponent('AVAV AeroVironment, number four'), {
    method: 'POST',
    raw: pcm,
    headers: { 'x-audio-lang': 'en' },
  });
  assert.equal(transcribeRes.status, 200);
  assert.equal(transcribeRes.data.text, 'stock chart for AeroVironment');
  assert.equal(routerCalls.length, 1);
  assert.equal(routerCalls[0].key, fakeKey);
  assert.equal(routerCalls[0].body.model, VOICE_OPENROUTER_DEFAULT_MODEL);
  const promptPart = routerCalls[0].body.messages[0].content[0].text;
  assert.match(promptPart, /Possible vocabulary, only when heard: AVAV AeroVironment, number four/);
  assert.equal(routerCalls[0].body.messages[0].content[1].type, 'input_audio');
  assert.equal(routerCalls[0].body.messages[0].content[1].input_audio.format, 'wav');

  // 5. Pick another audio model for voice; AI Chat stays deepseek/deepseek-chat.
  const modelChange = await bridge.post('/api/local-cloud-ai', { voiceOpenRouterModel: 'openai/gpt-audio-mini' });
  assert.equal(modelChange.status, 200);
  assert.equal(modelChange.data.voiceOpenRouterModel, 'openai/gpt-audio-mini');
  assert.equal(
    modelChange.data.rows.find(r => r.task === 'voice').choices.find(c => c.id === 'openrouter').modelId,
    'openai/gpt-audio-mini',
  );
  const aiAfter = (await bridge.get('/api/ai/settings')).data.engines.find(e => e.id === 'openrouter');
  assert.equal(aiAfter.model, 'deepseek/deepseek-chat');

  const transcribeRes2 = await bridge.call('/api/transcribe', {
    method: 'POST',
    raw: pcm,
  });
  assert.equal(transcribeRes2.status, 200);
  assert.equal(routerCalls.length, 2);
  assert.equal(routerCalls[1].body.model, 'openai/gpt-audio-mini');

  // 6. Rejecting a text-only model gives a voice-specific reason (never blaming AI Chat).
  const badModel = await bridge.post('/api/local-cloud-ai', { voiceOpenRouterModel: 'deepseek/deepseek-chat' });
  assert.equal(badModel.status, 400);
  assert.match(badModel.data.error, /OpenRouter voice model \(deepseek\/deepseek-chat\) does not accept audio/);
  assert.doesNotMatch(badModel.data.error, /AI Chat/);

  // 7. Removing the OpenRouter key greys out OpenRouter voice again.
  await bridge.post('/api/ai/settings', { openRouterKey: null });
  const afterRemove = (await bridge.get('/api/local-cloud-ai')).data;
  const voiceAfterRemove = afterRemove.rows.find(r => r.task === 'voice').choices.find(c => c.id === 'openrouter');
  assert.equal(voiceAfterRemove.available, false);
  assert.match(voiceAfterRemove.why, /Add an OpenRouter API key/);

  // 8. Secret hygiene: the OpenRouter API key never appears in any bridge log line or local-cloud-ai payload.
  const allOutput = [...logs, JSON.stringify(withKeySnap), JSON.stringify(selectRes.data), JSON.stringify(modelChange.data)].join('\n');
  assert.ok(!allOutput.includes(fakeKey), 'OpenRouter API key must never be logged or returned');
});

test('phone Local or cloud AI shows compact Audio model picker only when OpenRouter voice is selected', async () => {
  const { exports: i18n } = loadI18n();
  const makeNode = tag => {
    const node = {
      tagName: tag.toUpperCase(),
      className: '',
      id: '',
      textContent: '',
      value: '',
      hidden: false,
      disabled: false,
      title: '',
      type: '',
      dataset: {},
      attributes: {},
      children: [],
      listeners: {},
      parent: null,
      append(...items) {
        for (const item of items) { item.parent = this; this.children.push(item); }
      },
      replaceChildren(...items) {
        this.children = [];
        this.append(...items);
      },
      setAttribute(name, value) { this.attributes[name] = String(value); },
      addEventListener(name, fn) { (this.listeners[name] ??= []).push(fn); },
      get options() { return this.children.filter(c => c.tagName === 'OPTION'); },
      get selectedIndex() { return this.options.findIndex(o => o.value === this.value); },
      querySelector(sel) {
        const match = el => (sel === 'select' && el.tagName === 'SELECT') ||
          (sel.startsWith('.') && el.className.split(/\s+/).includes(sel.slice(1))) ||
          (sel.startsWith('#') && el.id === sel.slice(1));
        const walk = list => {
          for (const item of list) {
            if (match(item)) return item;
            const nested = walk(item.children);
            if (nested) return nested;
          }
          return null;
        };
        return walk(this.children);
      },
      querySelectorAll(sel) {
        const out = [];
        const match = el => (sel.startsWith('.') && el.className.split(/\s+/).includes(sel.slice(1)));
        const walk = list => {
          for (const item of list) {
            if (match(item)) out.push(item);
            walk(item.children);
          }
        };
        walk(this.children);
        return out;
      },
    };
    return node;
  };
  const ids = new Map();
  const card = makeNode('section');
  for (const [id, tag] of [
    ['local-cloud-ai-card', 'section'], ['local-cloud-status', 'p'], ['local-cloud-rows', 'div'],
    ['local-cloud-prefer', 'select'], ['local-cloud-gpu', 'p'], ['local-cloud-gpu-warn', 'p'],
  ]) {
    const node = id === 'local-cloud-ai-card' ? card : makeNode(tag);
    node.id = id;
    ids.set(id, node);
    if (node !== card) card.append(node);
  }
  const document = {
    activeElement: null,
    createElement: makeNode,
    getElementById: id => ids.get(id) ?? null,
    querySelectorAll: sel => card.querySelectorAll(sel),
  };
  const loadTs = (file, req) => {
    const src = readFileSync(new URL(`../app/src/${file}`, import.meta.url), 'utf8');
    const js = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
    const mod = { exports: {} };
    vm.runInNewContext(js, { exports: mod.exports, module: mod, require: req, document, Intl });
    return mod.exports;
  };
  const pickRows = loadTs('pick-rows.ts', () => ({}));
  const posted = [];
  let state = {
    ok: true, prefer: 'local', voice: 'local-cpu', voiceOpenRouterModel: VOICE_OPENROUTER_DEFAULT_MODEL,
    cantonese: 'local', image: 'local', pdf: 'local',
    gpu: { found: false, tasks: [] },
    rows: [{
      task: 'voice', value: 'local-cpu', local: true, cloud: false,
      choices: [
        { id: 'local-cpu', available: true, local: true, cloud: false, leaves: 'Nothing leaves the PC.' },
        {
          id: 'openrouter', available: true, local: false, cloud: true,
          leaves: 'The recording leaves the PC to the OpenRouter audio model through the cloud proxy.',
          latency: 'Cloud adds a round trip.',
          modelId: VOICE_OPENROUTER_DEFAULT_MODEL,
          defaultModelId: VOICE_OPENROUTER_DEFAULT_MODEL,
          models: [
            { id: VOICE_OPENROUTER_DEFAULT_MODEL, name: VOICE_OPENROUTER_DEFAULT_NAME, audio: 0.3, input: 0.3, output: 2.5, default: true },
            { id: 'openai/gpt-audio-mini', name: 'OpenAI: GPT Audio Mini', audio: 0.6, input: 0.6, output: 2.4 },
          ],
        },
      ],
    }],
  };
  const api = {
    localCloudAi: {
      get: async () => state,
      set: async body => {
        posted.push(body);
        if (body.task === 'voice') state = { ...state, voice: body.value, rows: [{ ...state.rows[0], value: body.value }] };
        if (body.voiceOpenRouterModel) {
          state = {
            ...state,
            voiceOpenRouterModel: body.voiceOpenRouterModel,
            rows: [{
              ...state.rows[0],
              choices: state.rows[0].choices.map(c => c.id === 'openrouter' ? { ...c, modelId: body.voiceOpenRouterModel } : c),
            }],
          };
        }
        return state;
      },
    },
  };
  const { createPhoneLocalCloudAi } = loadTs('phone-local-cloud-ai.ts', name => ({ './api': { api }, './i18n': i18n, './pick-rows': pickRows })[name]);
  const ui = createPhoneLocalCloudAi({ offered: () => true, settingsShown: () => true });
  await ui.load();

  // Hidden while local-cpu is selected.
  assert.equal(ids.get('local-cloud-rows').querySelector('#local-cloud-voice-openrouter-model'), null);

  // Switch voice row to openrouter -> Audio model picker appears with cached models + default.
  const voiceSelect = ids.get('local-cloud-rows').querySelector('select');
  voiceSelect.value = 'openrouter';
  voiceSelect.listeners.change[0]();
  await new Promise(r => setImmediate(r));

  const modelSelect = ids.get('local-cloud-rows').querySelector('#local-cloud-voice-openrouter-model');
  assert.ok(modelSelect, 'Audio model picker should render when OpenRouter is chosen');
  assert.deepEqual(modelSelect.options.map(o => o.value), [VOICE_OPENROUTER_DEFAULT_MODEL, 'openai/gpt-audio-mini']);
  assert.equal(modelSelect.options[0].dataset.rowText, 'Gemini 3.5 Flash Lite');
  assert.match(modelSelect.options[0].textContent, /Default/);
  assert.match(modelSelect.options[0].textContent, /\$0\.30/);
  assert.equal(modelSelect.parent.querySelector('.row-v').textContent, 'Gemini 3.5 Flash Lite');

  // Selecting another model saves { voiceOpenRouterModel }.
  modelSelect.value = 'openai/gpt-audio-mini';
  modelSelect.listeners.change[0]();
  await new Promise(r => setImmediate(r));
  assert.deepEqual({ ...posted.at(-1) }, { voiceOpenRouterModel: 'openai/gpt-audio-mini' });
});
