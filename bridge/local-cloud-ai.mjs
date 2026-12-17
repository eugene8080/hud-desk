// Local or cloud AI (2026-12-05): phone Settings rows that choose where voice, Cantonese voice
// notes, PDF conversion and picture reading run. Defaults keep today's behaviour. A cloud choice
// that fails reports an error; nothing falls back the other way unless the row's choice says so
// (this module does not offer 'Cloud, else local': a silent switch would hide cost and privacy).
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { whisperBinaries } from './platform.mjs';
import { PDF_SETTINGS } from './reader.mjs';
import { isOpenRouterVoiceModel } from './openrouter-models.mjs';

const DEFAULT_DIR = fileURLToPath(new URL('../.local/ai-local-cloud/', import.meta.url));
const localVoice = fileURLToPath(new URL('../.local/voice/', import.meta.url));

export const PREFER = Object.freeze(['local', 'cloud', 'mixed']);
// Display order of each row's choices (voiceOptions/imageOptions build them in this order; the phone shows them as
// sent). Since 2026-12-06 Gemini is the last cloud choice (Eugene: Google's engines grouped at the bottom). The
// stored values are these ids and did not change.
export const VOICE_CHOICES = Object.freeze(['local-cpu', 'local-gpu', 'openrouter', 'gemini']);
export const CANTONESE_CHOICES = Object.freeze(['local']);
export const IMAGE_CHOICES = Object.freeze(['local', 'openrouter', 'claude', 'codex', 'gemini']);
export const TASKS = Object.freeze(['voice', 'cantonese', 'pdf', 'image']);
// The order in which 'Prefer local' and 'Prefer cloud' (setPrefer) search a row for its first available choice.
// Voice follows the display order. Pictures prefer Claude and Codex among the cloud engines.
export const PREFER_PICK_ORDER = Object.freeze({
  voice: VOICE_CHOICES,
  image: Object.freeze(['local', 'claude', 'codex', 'openrouter', 'gemini']),
});

// Whisper large-v3-turbo Q5_0 (Hugging Face ggerganov/whisper.cpp). Shown on the GPU row.
// Production does not wire downloadModel yet (large fetch routing undecided); place the file by hand
// under VOICE_GPU_MODEL_DIR relative to the bridge folder. downloadModel is injectable for tests.
export const VOICE_GPU_MODEL = 'ggml-large-v3-turbo-q5_0.bin';
export const VOICE_GPU_MODEL_BYTES = 574_013_696;
export const VOICE_GPU_MODEL_DIR = '.local/voice';
export const VOICE_GPU_MODEL_URL =
  'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-large-v3-turbo-q5_0.bin';

// Default OpenRouter audio-input model for Voice to text, independent of AI Chat's model.
// Checked 2026-12-16 UTC on https://openrouter.ai/api/v1/models:
// google/gemini-3.5-flash-lite ($0.30/M audio input, $0.30/M text input, $2.50/M output).
export const VOICE_OPENROUTER_DEFAULT_MODEL = 'google/gemini-3.5-flash-lite';
export const VOICE_OPENROUTER_DEFAULT_NAME = 'Google: Gemini 3.5 Flash Lite';
export const VOICE_OPENROUTER_DEFAULT_PRICING = Object.freeze({ audio: 0.3, input: 0.3, output: 2.5 });

const validModelId = value => typeof value === 'string' && value.length > 0 && value.length <= 200 &&
  /^[a-z0-9][a-z0-9./:_-]*$/i.test(value);

// Free VRAM thresholds (MiB) for the local choices that use the GPU. Read-only warning only.
export const GPU_THRESHOLDS = Object.freeze({
  voiceGpu: 2048,
  marker: 4096,
  ollamaVision: 6144,
});

const DEFAULTS = Object.freeze({
  version: 1,
  prefer: 'local',
  voice: 'local-cpu',
  voiceOpenRouterModel: VOICE_OPENROUTER_DEFAULT_MODEL,
  cantonese: 'local',
  image: 'local',
});

export class LocalCloudError extends Error {
  constructor(code, status = 400) {
    super(code);
    this.code = code;
    this.status = status;
  }
}

function readPrefs(value) {
  const prefer = PREFER.includes(value?.prefer) ? value.prefer : DEFAULTS.prefer;
  const voice = VOICE_CHOICES.includes(value?.voice) ? value.voice : DEFAULTS.voice;
  const voiceOpenRouterModel = validModelId(value?.voiceOpenRouterModel)
    ? value.voiceOpenRouterModel
    : DEFAULTS.voiceOpenRouterModel;
  const cantonese = CANTONESE_CHOICES.includes(value?.cantonese) ? value.cantonese : DEFAULTS.cantonese;
  const image = IMAGE_CHOICES.includes(value?.image) ? value.image : DEFAULTS.image;
  return { version: 1, prefer, voice, voiceOpenRouterModel, cantonese, image };
}

export function parseNvidiaSmi(text) {
  if (typeof text !== 'string' || !text.trim()) return null;
  const line = text.trim().split(/\r?\n/).map(row => row.trim()).find(Boolean);
  if (!line) return null;
  const parts = line.split(',').map(part => part.trim());
  if (parts.length < 4) return null;
  const [name, totalRaw, usedRaw, freeRaw] = parts;
  const total = Number.parseInt(String(totalRaw).replace(/[^\d]/g, ''), 10);
  const used = Number.parseInt(String(usedRaw).replace(/[^\d]/g, ''), 10);
  const free = Number.parseInt(String(freeRaw).replace(/[^\d]/g, ''), 10);
  if (!name || ![total, used, free].every(n => Number.isFinite(n) && n >= 0)) return null;
  return { name, memoryTotalMiB: total, memoryUsedMiB: used, memoryFreeMiB: free };
}

export async function runNvidiaSmi({ exec = spawn } = {}) {
  return new Promise(resolve => {
    const child = exec('nvidia-smi', [
      '--query-gpu=name,memory.total,memory.used,memory.free',
      '--format=csv,noheader,nounits',
    ], { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] });
    const chunks = [];
    child.stdout.on('data', chunk => chunks.push(chunk));
    child.on('error', () => resolve(null));
    child.on('close', code => {
      if (code !== 0) return resolve(null);
      resolve(parseNvidiaSmi(Buffer.concat(chunks).toString('utf8')));
    });
  });
}

// whisper-server builds that accept -ng / --no-gpu can use the GPU when that flag is omitted.
export function whisperGpuFromHelp(text) {
  if (typeof text !== 'string') return false;
  return /(?:^|\s)(?:-ng|--no-gpu)\b/m.test(text);
}

export async function whisperServerHelp({ bin, exec = spawn } = {}) {
  if (!bin || !existsSync(bin)) return '';
  return new Promise(resolve => {
    const child = exec(bin, ['--help'], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    const chunks = [];
    const take = chunk => chunks.push(chunk);
    child.stdout.on('data', take);
    child.stderr.on('data', take);
    child.on('error', () => resolve(''));
    child.on('close', () => resolve(Buffer.concat(chunks).toString('utf8')));
    setTimeout(() => { try { child.kill(); } catch { /* ignore */ } }, 5000).unref?.();
  });
}

function preferOf(rows) {
  const locals = rows.every(row => row.local);
  const clouds = rows.every(row => row.cloud);
  if (locals) return 'local';
  if (clouds) return 'cloud';
  return 'mixed';
}

export function createLocalCloudAi({
  dir = DEFAULT_DIR,
  now = Date.now,
  log = () => {},
  nvidiaSmi = runNvidiaSmi,
  whisperHelp = whisperServerHelp,
  voiceDir = localVoice,
  pdf = null, // { get(): Promise<{ pdfEngine, options }>, set(value): Promise<...> }
  credentials = async () => ({}), // { gemini?, openrouter? }
  agents = () => ({ claude: false, codex: false }),
  ollamaVision = async () => false,
  markerBusy = () => false,
  ollamaLoaded = async () => [],
  downloadModel = null, // injectable; real download is user-started only
  // Same source as AI Chat's new-chat picker: resolves the engine's saved/default model
  // and whether the catalog marks it for audio or images. No guessed model IDs.
  cloudModel = async () => null, // (engine, modality) => { model, supports, why }
  // Cached public OpenRouter model catalog for Voice to text's independent audio model picker.
  openRouterCatalog = async () => null,
} = {}) {
  const file = join(dir, 'settings.json');
  let prefs = { ...DEFAULTS };
  let loaded = false;
  let writing = Promise.resolve();
  let whisperGpuCache = null;

  async function ensure() {
    if (loaded) return;
    await mkdir(dir, { recursive: true, mode: 0o700 });
    try {
      prefs = readPrefs(JSON.parse(await readFile(file, 'utf8')));
    } catch (error) {
      if (error?.code !== 'ENOENT') log('local-cloud settings unreadable, using defaults');
      prefs = { ...DEFAULTS };
    }
    loaded = true;
  }

  async function save(next) {
    await ensure();
    const body = JSON.stringify({ ...next, version: 1 }, null, 2);
    const tmp = file + '.tmp';
    writing = writing.then(async () => {
      await writeFile(tmp, body, { mode: 0o600 });
      await rename(tmp, file);
    });
    await writing;
    prefs = next;
  }

  async function gpuSupported() {
    if (whisperGpuCache && now() - whisperGpuCache.at < 60_000) return whisperGpuCache.ok;
    const { server } = whisperBinaries(voiceDir);
    const help = await whisperHelp({ bin: server });
    const ok = whisperGpuFromHelp(help);
    whisperGpuCache = { at: now(), ok };
    return ok;
  }

  function gpuModelInstalled() {
    return existsSync(join(voiceDir, VOICE_GPU_MODEL));
  }

  async function keys() {
    const value = await credentials();
    return {
      gemini: Boolean(value?.gemini),
      openrouter: Boolean(value?.openrouter),
    };
  }

  async function cloudChoice(engine, modality, keyOk, keyWhy, leaves) {
    if (!keyOk) {
      return { id: engine, available: false, local: false, cloud: true, why: keyWhy, leaves,
        latency: modality === 'audio' ? 'Cloud adds a round trip.' : undefined };
    }
    const resolved = await cloudModel(engine, modality);
    const model = resolved?.model || null;
    const supports = resolved?.supports === true;
    const why = supports ? null : (resolved?.why || `AI Chat's ${engine} model does not accept ${modality}.`);
    return {
      id: engine,
      available: supports,
      local: false,
      cloud: true,
      why,
      leaves,
      ...(modality === 'audio' ? { latency: 'Cloud adds a round trip.' } : {}),
      ...(model ? { modelId: model } : {}),
    };
  }

  function audioCatalogEntry(model, isDefault = false) {
    return {
      id: model.id,
      name: model.name || model.id,
      ...(model.audio !== undefined && { audio: model.audio }),
      ...(model.input !== undefined && { input: model.input }),
      ...(model.output !== undefined && { output: model.output }),
      ...(isDefault && { default: true }),
    };
  }

  async function resolveOpenRouterVoice() {
    await ensure();
    const modelId = prefs.voiceOpenRouterModel || VOICE_OPENROUTER_DEFAULT_MODEL;
    const catalog = await Promise.resolve().then(() => openRouterCatalog()).catch(() => null);
    const allModels = Array.isArray(catalog?.models) ? catalog.models : null;
    const audioModels = allModels ? allModels.filter(isOpenRouterVoiceModel) : [];

    const defaultFromCatalog = audioModels.find(m => m.id === VOICE_OPENROUTER_DEFAULT_MODEL);
    const defaultEntry = defaultFromCatalog
      ? audioCatalogEntry(defaultFromCatalog, true)
      : audioCatalogEntry({
          id: VOICE_OPENROUTER_DEFAULT_MODEL,
          name: VOICE_OPENROUTER_DEFAULT_NAME,
          ...VOICE_OPENROUTER_DEFAULT_PRICING,
        }, true);
    const pickerModels = [
      defaultEntry,
      ...audioModels.filter(m => m.id !== VOICE_OPENROUTER_DEFAULT_MODEL).map(m => audioCatalogEntry(m, false)),
    ];

    let supports = true;
    let why = null;
    if (allModels) {
      const exact = allModels.find(m => m.id === modelId);
      if (exact) {
        supports = isOpenRouterVoiceModel(exact);
        if (!supports) why = `OpenRouter voice model (${modelId}) does not accept audio.`;
      } else if (modelId !== VOICE_OPENROUTER_DEFAULT_MODEL) {
        supports = false;
        why = `OpenRouter catalog has no audio model named ${modelId}.`;
      }
    }
    if (supports && !pickerModels.some(m => m.id === modelId)) {
      pickerModels.push(audioCatalogEntry({ id: modelId, name: modelId }, false));
    }
    return { model: modelId, supports, why, models: pickerModels };
  }

  async function openRouterVoiceChoice(keyOk) {
    const leaves = 'The recording leaves the PC to the OpenRouter audio model through the cloud proxy.';
    const latency = 'Cloud adds a round trip.';
    if (!keyOk) {
      return {
        id: 'openrouter',
        available: false,
        local: false,
        cloud: true,
        why: 'Add an OpenRouter API key in Settings → AI Chat.',
        leaves,
        latency,
        modelId: prefs.voiceOpenRouterModel,
        defaultModelId: VOICE_OPENROUTER_DEFAULT_MODEL,
      };
    }
    const resolved = await resolveOpenRouterVoice();
    return {
      id: 'openrouter',
      available: resolved.supports,
      local: false,
      cloud: true,
      why: resolved.why,
      leaves,
      latency,
      modelId: resolved.model,
      defaultModelId: VOICE_OPENROUTER_DEFAULT_MODEL,
      models: resolved.models,
    };
  }

  async function voiceOptions() {
    const key = await keys();
    const gpu = await gpuSupported();
    const modelReady = gpuModelInstalled();
    return [
      { id: 'local-cpu', available: true, local: true, cloud: false, why: null,
        leaves: 'Nothing leaves the PC.', latency: null },
      { id: 'local-gpu', available: gpu && modelReady, local: true, cloud: false,
        why: !gpu ? 'This whisper-server build has no GPU option.'
          : !modelReady ? `Larger model not on this PC (${VOICE_GPU_MODEL} in ${VOICE_GPU_MODEL_DIR}).`
            : null,
        leaves: 'Nothing leaves the PC.', latency: null,
        model: {
          name: VOICE_GPU_MODEL,
          bytes: VOICE_GPU_MODEL_BYTES,
          installed: modelReady,
          downloadable: Boolean(downloadModel),
          folder: VOICE_GPU_MODEL_DIR,
        } },
      // Order = VOICE_CHOICES (Gemini last since 2026-12-06).
      // OpenRouter voice uses its own audio-capable model setting, independent of AI Chat's model.
      await openRouterVoiceChoice(key.openrouter),
      await cloudChoice('gemini', 'audio', key.gemini,
        'Add a Gemini API key in Settings → AI Chat.',
        'The recording leaves the PC to Google (Gemini API) through the cloud proxy.'),
    ];
  }

  async function agentImageChoice(engine, agentOk, missingWhy, leaves) {
    if (!agentOk) {
      return { id: engine, available: false, local: false, cloud: true, why: missingWhy, leaves };
    }
    const resolved = await cloudModel(engine, 'image');
    const model = resolved?.model || null;
    const supports = resolved?.supports === true;
    return {
      id: engine,
      available: supports,
      local: false,
      cloud: true,
      why: supports ? null : (resolved?.why || `AI Chat's ${engine} model does not accept images.`),
      leaves,
      ...(model ? { modelId: model } : {}),
    };
  }

  async function imageOptions() {
    const key = await keys();
    const vision = await ollamaVision();
    const localReady = vision === true || Boolean(vision?.model);
    const { claude, codex } = agents();
    return [
      { id: 'local', available: localReady, local: true, cloud: false,
        ...(vision?.model && { modelId: vision.model }),
        why: localReady ? null : vision?.code === 'ollama-unavailable'
          ? 'Start Ollama on the bridge PC, then retry.'
          : 'Install a vision model in Ollama on the bridge PC.',
        leaves: 'Nothing leaves the PC.' },
      // Order = IMAGE_CHOICES (Gemini last since 2026-12-06).
      await cloudChoice('openrouter', 'image', key.openrouter,
        'Add an OpenRouter API key in Settings → AI Chat.',
        'The picture leaves the PC to an OpenRouter vision model through the cloud proxy.'),
      await agentImageChoice('claude', claude, 'Claude Code is not available on this PC.',
        'The picture leaves the PC to Anthropic through your Claude Code login and the cloud proxy.'),
      await agentImageChoice('codex', codex, 'Codex is not available on this PC.',
        'The picture leaves the PC to OpenAI through your Codex login and the cloud proxy.'),
      await cloudChoice('gemini', 'image', key.gemini,
        'Add a Gemini API key in Settings → AI Chat.',
        'The picture leaves the PC to Google (Gemini API) through the cloud proxy.'),
    ];
  }

  async function pdfSnapshot() {
    if (!pdf) {
      return { value: 'local', options: ['local', 'text', 'ask'],
        choices: PDF_SETTINGS.map(id => ({
          id, available: ['local', 'text', 'ask'].includes(id), local: id === 'local' || id === 'text' || id === 'ask',
          cloud: id === 'claude' || id === 'codex',
          why: ['local', 'text', 'ask'].includes(id) ? null : 'Engine not available on this PC.',
          leaves: id === 'claude'
            ? 'The PDF leaves the PC to Anthropic through your Claude Code login and the cloud proxy.'
            : id === 'codex'
              ? 'Pictures of the pages leave the PC to OpenAI through your Codex login and the cloud proxy.'
              : 'Nothing leaves the PC.',
        })) };
    }
    const settings = await pdf.get();
    const available = new Set(settings.options ?? []);
    return {
      value: settings.pdfEngine,
      options: settings.options,
      choices: PDF_SETTINGS.map(id => ({
        id,
        available: available.has(id),
        local: id === 'local' || id === 'text' || id === 'ask',
        cloud: id === 'claude' || id === 'codex',
        why: available.has(id) ? null : 'Engine not available on this PC.',
        leaves: id === 'claude'
          ? 'The PDF leaves the PC to Anthropic through your Claude Code login and the cloud proxy.'
          : id === 'codex'
            ? 'Pictures of the pages leave the PC to OpenAI through your Codex login and the cloud proxy.'
            : 'Nothing leaves the PC.',
      })),
    };
  }

  function cantoneseOptions(chatSpeech) {
    return [{
      id: 'local', available: chatSpeech !== false, local: true, cloud: false,
      why: chatSpeech === false ? 'FunASR is not set up on this PC.' : null,
      leaves: 'Nothing leaves the PC. Messaging voice notes use local FunASR only (no cloud path in this release).',
    }];
  }

  async function gpuStatus() {
    const card = await nvidiaSmi();
    if (!card) {
      return { found: false, message: 'no NVIDIA GPU found', tasks: [], warning: null };
    }
    const loaded = await ollamaLoaded().catch(() => []);
    const tasks = [];
    if (markerBusy()) tasks.push('PDF conversion (Marker)');
    for (const model of loaded) tasks.push(`Ollama: ${model}`);
    if (!tasks.length) tasks.push('None of HUD Desk\'s local AI tasks hold the GPU now');
    const needed = [];
    if (prefs.voice === 'local-gpu') needed.push(GPU_THRESHOLDS.voiceGpu);
    if ((await pdfSnapshot()).value === 'local') needed.push(GPU_THRESHOLDS.marker);
    if (prefs.image === 'local') needed.push(GPU_THRESHOLDS.ollamaVision);
    const need = needed.length ? Math.max(...needed) : 0;
    const warning = need && card.memoryFreeMiB < need
      ? `Free GPU memory is ${card.memoryFreeMiB} MiB; the local choice set wants about ${need} MiB free.`
      : null;
    return {
      found: true,
      name: card.name,
      memoryTotalMiB: card.memoryTotalMiB,
      memoryUsedMiB: card.memoryUsedMiB,
      memoryFreeMiB: card.memoryFreeMiB,
      tasks,
      warning,
      thresholds: GPU_THRESHOLDS,
    };
  }

  async function snapshot({ chatSpeech } = {}) {
    await ensure();
    const [voice, image, pdfRow, gpu] = await Promise.all([
      voiceOptions(), imageOptions(), pdfSnapshot(), gpuStatus(),
    ]);
    const cantonese = cantoneseOptions(chatSpeech);
    const voiceChoice = voice.find(row => row.id === prefs.voice) ?? voice[0];
    const imageChoice = image.find(row => row.id === prefs.image) ?? image[0];
    const pdfChoice = pdfRow.choices.find(row => row.id === pdfRow.value) ?? pdfRow.choices[0];
    const rows = [
      { task: 'voice', value: prefs.voice, local: voiceChoice.local, cloud: voiceChoice.cloud, choices: voice },
      { task: 'cantonese', value: prefs.cantonese, local: true, cloud: false, choices: cantonese },
      { task: 'pdf', value: pdfRow.value, local: pdfChoice.local, cloud: pdfChoice.cloud, choices: pdfRow.choices },
      { task: 'image', value: prefs.image, local: imageChoice.local, cloud: imageChoice.cloud, choices: image },
      { task: 'ai-chat', value: null, pointer: 'settings-ai-chat',
        note: 'AI Chat already picks a local or cloud engine per chat. Open Settings → AI Chat.' },
    ];
    return {
      ok: true,
      prefer: prefs.prefer,
      voice: prefs.voice,
      voiceOpenRouterModel: prefs.voiceOpenRouterModel,
      cantonese: prefs.cantonese,
      image: prefs.image,
      pdf: pdfRow.value,
      pdfOptions: pdfRow.options,
      rows,
      gpu,
      // No 'Cloud, else local': a failed cloud call must surface so cost and privacy stay visible.
      fallback: 'none',
    };
  }

  async function setChoice(task, value) {
    await ensure();
    if (task === 'pdf') {
      if (!PDF_SETTINGS.includes(value)) throw new LocalCloudError('unknown setting', 400);
      if (!pdf) throw new LocalCloudError('engine not available', 409);
      const before = await pdf.get();
      if (!(before.options ?? []).includes(value)) throw new LocalCloudError('engine not available', 409);
      await pdf.set(value);
      const next = { ...prefs, prefer: 'mixed' };
      if (next.prefer !== prefs.prefer) await save(next);
      else prefs = next;
      log(`local-cloud task=pdf choice=${value}`);
      return snapshot();
    }
    if (task === 'voice') {
      const options = await voiceOptions();
      const row = options.find(item => item.id === value);
      if (!row) throw new LocalCloudError('unknown setting', 400);
      if (!row.available) throw new LocalCloudError(row.why || 'engine not available', 409);
      const next = { ...prefs, voice: value, prefer: 'mixed' };
      await save(next);
      log(`local-cloud task=voice choice=${value}`);
      return snapshot();
    }
    if (task === 'image') {
      const options = await imageOptions();
      const row = options.find(item => item.id === value);
      if (!row) throw new LocalCloudError('unknown setting', 400);
      if (!row.available) throw new LocalCloudError(row.why || 'engine not available', 409);
      const next = { ...prefs, image: value, prefer: 'mixed' };
      await save(next);
      log(`local-cloud task=image choice=${value}`);
      return snapshot();
    }
    if (task === 'cantonese') {
      if (value !== 'local') throw new LocalCloudError('unknown setting', 400);
      return snapshot();
    }
    throw new LocalCloudError('unknown setting', 400);
  }

  async function setVoiceOpenRouterModel(value) {
    await ensure();
    const target = value === null || value === '' ? VOICE_OPENROUTER_DEFAULT_MODEL : value;
    if (!validModelId(target)) throw new LocalCloudError('unknown setting', 400);
    const catalog = await Promise.resolve().then(() => openRouterCatalog()).catch(() => null);
    const allModels = Array.isArray(catalog?.models) ? catalog.models : null;
    if (allModels) {
      const exact = allModels.find(m => m.id === target);
      if (exact && !isOpenRouterVoiceModel(exact)) {
        throw new LocalCloudError(`OpenRouter voice model (${target}) does not accept audio.`, 400);
      }
      if (!exact && target !== VOICE_OPENROUTER_DEFAULT_MODEL) {
        throw new LocalCloudError(`OpenRouter catalog has no audio model named ${target}.`, 400);
      }
    }
    const next = { ...prefs, voiceOpenRouterModel: target };
    await save(next);
    log(`local-cloud task=voice-model engine=openrouter model=${target}`);
    return snapshot();
  }

  async function setPrefer(mode) {
    await ensure();
    if (!PREFER.includes(mode) || mode === 'mixed') throw new LocalCloudError('unknown setting', 400);
    const voice = await voiceOptions();
    const image = await imageOptions();
    const pdfRow = await pdfSnapshot();
    // order: PREFER_PICK_ORDER for the row, or undefined to search in display order (the PDF row: PDF_SETTINGS).
    // The sort is stable, so an id the order does not name keeps its display position after the named ones.
    const pick = (choices, wantCloud, order) => {
      const rank = id => (order.includes(id) ? order.indexOf(id) : order.length);
      const ranked = order ? [...choices].sort((a, b) => rank(a.id) - rank(b.id)) : choices;
      const match = ranked.find(row => row.available && (wantCloud ? row.cloud : row.local));
      return match?.id ?? ranked.find(row => row.available)?.id ?? ranked[0]?.id;
    };
    const nextVoice = pick(voice, mode === 'cloud', PREFER_PICK_ORDER.voice) || prefs.voice;
    const nextImage = pick(image, mode === 'cloud', PREFER_PICK_ORDER.image) || prefs.image;
    let nextPdf = pdfRow.value;
    if (pdf) {
      const want = pick(pdfRow.choices, mode === 'cloud');
      if (want && want !== pdfRow.value) {
        await pdf.set(want);
        nextPdf = want;
      }
    }
    const next = { ...prefs, prefer: mode, voice: nextVoice, image: nextImage };
    await save(next);
    log(`local-cloud prefer=${mode} voice=${nextVoice} image=${nextImage} pdf=${nextPdf}`);
    return snapshot();
  }

  async function startGpuModelDownload() {
    await ensure();
    if (gpuModelInstalled()) return { ok: true, installed: true, bytes: VOICE_GPU_MODEL_BYTES };
    if (!downloadModel) throw new LocalCloudError('download not available', 503);
    log(`local-cloud task=voice-model download bytes=${VOICE_GPU_MODEL_BYTES}`);
    await downloadModel({ url: VOICE_GPU_MODEL_URL, dest: join(voiceDir, VOICE_GPU_MODEL), bytes: VOICE_GPU_MODEL_BYTES });
    return { ok: true, installed: true, bytes: VOICE_GPU_MODEL_BYTES };
  }

  return {
    defaults: () => ({ ...DEFAULTS }),
    async choice(task) {
      await ensure();
      if (task === 'voice') return prefs.voice;
      if (task === 'cantonese') return prefs.cantonese;
      if (task === 'image') return prefs.image;
      if (task === 'pdf') return (await pdfSnapshot()).value;
      return null;
    },
    async voiceReady() {
      await ensure();
      if (prefs.voice === 'local-cpu') return true;
      if (prefs.voice === 'local-gpu') return gpuModelInstalled() && await gpuSupported();
      const key = await keys();
      if (prefs.voice === 'openrouter') {
        return Boolean(key.openrouter && (await resolveOpenRouterVoice()).supports);
      }
      return Boolean(key[prefs.voice] && (await cloudModel(prefs.voice, 'audio'))?.supports);
    },
    async openRouterVoiceModel() {
      const { model, supports, why } = await resolveOpenRouterVoice();
      return { model, supports, why };
    },
    snapshot,
    setChoice,
    setVoiceOpenRouterModel,
    setPrefer,
    startGpuModelDownload,
    gpuStatus,
    routes: {
      'GET /api/local-cloud-ai': async () => snapshot(),
      'POST /api/local-cloud-ai': async (_q, body) => {
        if (!body || typeof body !== 'object') throw new LocalCloudError('unknown setting', 400);
        if (Object.hasOwn(body, 'prefer')) return setPrefer(body.prefer);
        if (Object.hasOwn(body, 'voiceOpenRouterModel')) {
          await setVoiceOpenRouterModel(body.voiceOpenRouterModel);
          if (Object.hasOwn(body, 'task') && Object.hasOwn(body, 'value')) {
            return setChoice(body.task, body.value);
          }
          return snapshot();
        }
        if (Object.hasOwn(body, 'task') && Object.hasOwn(body, 'value')) {
          return setChoice(body.task, body.value);
        }
        if (body.download === 'voice-gpu-model') return startGpuModelDownload();
        throw new LocalCloudError('unknown setting', 400);
      },
    },
  };
}
