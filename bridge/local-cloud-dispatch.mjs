// Dispatch helpers for Local or cloud AI (2026-12-05). Cloud calls use the same proxy route as
// AI Chat / Reader engines. Failures throw; callers must not fall back to the other side.
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AiError, geminiRequest, openRouter, safeAiFailure } from './ai-engines.mjs';
import { claudeArgs, codexArgs, createCloudRoute, EngineError, runProcess } from './reader-engines.mjs';
import { LocalCloudError } from './local-cloud-ai.mjs';
import { cli } from './local-agents.mjs';

// The Claude Code and Codex CLIs for Local or cloud AI picture reading (2026-12-06, fix of beta 1.0.200).
// bridge/local-agents.mjs cli() returns the executable's PATH STRING or null. readImageCloud spawns a
// { file, prefix } command, the shape bridge/reader-engines.mjs command() builds for Reader PDF conversion.
// 1.0.200 passed cli()'s bare string from bridge/server.mjs, so command.file was undefined, spawn threw, and
// every Claude/Codex picture failed in about 10 ms as 'engine failed'. This function is the one place that
// turns cli()'s answer into the command shape; server.mjs gives it to both createLocalCloudDispatch (commands)
// and createLocalCloudAi (availability booleans). findCli is injectable for tests.
export function localCloudAgents(config, { findCli = cli } = {}) {
  const command = agent => {
    const file = findCli({ agent, command: config?.[agent]?.command });
    return typeof file === 'string' && file ? { file, prefix: [] } : null;
  };
  const claudeCommand = command('claude');
  const codexCommand = command('codex');
  return { claude: !!claudeCommand, codex: !!codexCommand, claudeCommand, codexCommand };
}

// A command readImageCloud can spawn: a non-empty file path plus an argument prefix array.
const runnable = command => !!command && typeof command.file === 'string' && command.file.length > 0 &&
  (command.prefix === undefined || Array.isArray(command.prefix));

// The bridge log's reason for a failed cloud task. Only fixed codes: AiError and LocalCloudError carry codes
// (safeAiFailure), EngineError carries '<Name> did not start' / 'timed out' / 'exited with an error' (runProcess).
// Anything else logs 'error' so no path, key or provider text reaches the log line.
function failureReason(error) {
  if (error instanceof LocalCloudError) return error.code;
  if (error instanceof AiError) return safeAiFailure(error);
  if (error instanceof EngineError) return error.code;
  return 'error';
}

const TRANSCRIBE_PROMPT = 'Transcribe the speech. Return only the plain transcript, with no labels or quotes.';
const IMAGE_PROMPT = [
  'You describe a picture for a person reading it on smart glasses with a tiny monochrome text screen.',
  'Write plain text, at most 12 short lines, no Markdown.',
  'If it is a chart or table: give the title, then one line per series or row with its numbers (value, target, range).',
  'If it is a screenshot of an app or document: transcribe the visible text in reading order.',
  'If it is a photo: say what it shows in 2-3 lines, then any readable text.',
].join(' ');

// Same Read-tool pattern as Reader PDF conversion (bridge/reader-engines.mjs claudePrompt): name the
// file and allow Read(./**) under dontAsk + safe-mode. Without --tools Read / --allowedTools, Claude
// cannot open picture.png in that mode.
export function claudeImagePrompt() {
  return `${IMAGE_PROMPT}

The picture is picture.png in the current folder. Read it with the Read tool, then answer.
Output only the description: nothing before or after it.`;
}

function wavHeader(pcm) {
  const h = Buffer.alloc(44);
  h.write('RIFF', 0);
  h.writeUInt32LE(36 + pcm.length, 4);
  h.write('WAVEfmt ', 8);
  h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20);
  h.writeUInt16LE(1, 22);
  h.writeUInt32LE(16000, 24);
  h.writeUInt32LE(32000, 28);
  h.writeUInt16LE(2, 32);
  h.writeUInt16LE(16, 34);
  h.write('data', 36);
  h.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([h, pcm]);
}

function textFromGemini(value) {
  const parts = value?.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts)) return '';
  return parts.map(part => typeof part?.text === 'string' ? part.text : '').join('').trim();
}

export function createLocalCloudDispatch({
  cloudProxy,
  credentials,
  // AI Chat's engine default for that engine + modality: { model, supports, why }.
  // No model ID is guessed here.
  cloudModel = async () => null,
  agents = () => ({ claude: false, codex: false, claudeCommand: null, codexCommand: null }),
  gemini = geminiRequest,
  router = openRouter,
  run = runProcess,
  log = () => {},
  proxyOptions,
} = {}) {
  const cloud = createCloudRoute({ cloudProxy }, proxyOptions);

  // Same builder as Reader Claude/Codex PDF conversion: process.env plus proxy vars, or process.env alone.
  async function cloudEnv(name) {
    try {
      const { proxy, env } = await cloud.checked(blocked => {
        log(`${name} not run: proxy ${blocked.address} not reachable`);
      });
      log(proxy ? `${name} run via proxy ${proxy.address}` : `${name} run direct (no proxy)`);
      return { proxy, env };
    } catch (error) {
      if (/proxy|cloudProxy/i.test(String(error?.message || error))) {
        throw new LocalCloudError('proxy unavailable', 503);
      }
      throw error;
    }
  }

  async function key(id) {
    const keys = await credentials();
    const value = keys?.[id];
    if (!value) throw new LocalCloudError('engine unavailable', 503);
    return value;
  }

  async function modelFor(engine, modality) {
    const info = await cloudModel(engine, modality);
    if (!info?.model || info.supports === false) {
      throw new LocalCloudError('engine unavailable', 503);
    }
    return info.model;
  }

  function failCloud(error) {
    if (error instanceof LocalCloudError) throw error;
    if (error instanceof AiError) throw new LocalCloudError(safeAiFailure(error), error.status || 502);
    throw new LocalCloudError('engine failed', 502);
  }

  async function transcribeCloud(choice, pcm, lang = 'en', { quiet = false, prompt } = {}) {
    const started = Date.now();
    const { proxy } = await cloudEnv('voice');
    const wav = wavHeader(pcm);
    const b64 = wav.toString('base64');
    try {
      let text = '';
      const bias = prompt ? ` Possible vocabulary, only when heard: ${prompt}` : '';
      if (choice === 'gemini') {
        const apiKey = await key('gemini');
        const model = await modelFor('gemini', 'audio');
        const value = await gemini({
          key: apiKey, proxy,
          path: `/v1beta/models/${encodeURIComponent(model)}:generateContent`,
          body: {
            contents: [{ role: 'user', parts: [
              { text: (lang === 'ja' ? 'Transcribe this Japanese speech. Return only the transcript.' : TRANSCRIBE_PROMPT) + bias },
              { inlineData: { mimeType: 'audio/wav', data: b64 } },
            ] }],
          },
        });
        text = textFromGemini(value);
      } else if (choice === 'openrouter') {
        const apiKey = await key('openrouter');
        const model = await modelFor('openrouter', 'audio');
        // OpenRouter audio input: https://openrouter.ai/docs/guides/overview/multimodal/audio
        const value = await router({
          key: apiKey, proxy,
          body: {
            model,
            messages: [{ role: 'user', content: [
              { type: 'text', text: (lang === 'ja' ? 'Transcribe this Japanese speech. Return only the transcript.' : TRANSCRIBE_PROMPT) + bias },
              { type: 'input_audio', input_audio: { data: b64, format: 'wav' } },
            ] }],
          },
        });
        text = typeof value === 'string' ? value.trim() : '';
      } else {
        throw new LocalCloudError('unknown setting', 400);
      }
      if (!quiet) log(`local-cloud task=voice choice=${choice} duration=${Date.now() - started}ms`);
      return text;
    } catch (error) {
      if (!quiet) log(`local-cloud task=voice choice=${choice} failed duration=${Date.now() - started}ms reason=${failureReason(error)}`);
      failCloud(error);
    }
  }

  async function imageModel(choice) {
    const model = await modelFor(choice, 'image');
    return (choice === 'claude' || choice === 'codex') && model === 'auto' ? null : model;
  }

  async function readImageCloud(choice, pngBytes, selectedModel) {
    const started = Date.now();
    try {
      let text = '';
      if (choice === 'gemini') {
        const { proxy } = await cloudEnv('image');
        const apiKey = await key('gemini');
        const model = selectedModel === undefined ? await imageModel(choice) : selectedModel;
        const b64 = Buffer.from(pngBytes).toString('base64');
        const value = await gemini({
          key: apiKey, proxy,
          path: `/v1beta/models/${encodeURIComponent(model)}:generateContent`,
          body: {
            contents: [{ role: 'user', parts: [
              { text: IMAGE_PROMPT },
              { inlineData: { mimeType: 'image/png', data: b64 } },
            ] }],
          },
        });
        text = textFromGemini(value);
      } else if (choice === 'openrouter') {
        const { proxy } = await cloudEnv('image');
        const apiKey = await key('openrouter');
        const model = selectedModel === undefined ? await imageModel(choice) : selectedModel;
        const b64 = Buffer.from(pngBytes).toString('base64');
        const value = await router({
          key: apiKey, proxy,
          body: {
            model,
            messages: [{ role: 'user', content: [
              { type: 'text', text: IMAGE_PROMPT },
              { type: 'image_url', image_url: { url: `data:image/png;base64,${b64}` } },
            ] }],
          },
        });
        text = typeof value === 'string' ? value.trim() : '';
      } else if (choice === 'claude' || choice === 'codex') {
        const cmds = agents();
        const command = choice === 'claude' ? cmds.claudeCommand : cmds.codexCommand;
        if (!command) throw new LocalCloudError('engine unavailable', 503);
        // A wrong shape (1.0.200: a bare path string) must not reach spawn as file undefined: say so in the log.
        if (!runnable(command)) {
          log(`local-cloud task=image choice=${choice} command is not { file, prefix }`);
          throw new LocalCloudError('engine unavailable', 503);
        }
        // null is the planned default, so omit --model even if settings changed since planning.
        const cliModel = selectedModel === undefined ? await imageModel(choice) : selectedModel;
        const { env } = await cloudEnv(choice);
        const folder = await mkdtemp(join(tmpdir(), 'hud-desk-image-'));
        try {
          const picture = join(folder, 'picture.png');
          await writeFile(picture, pngBytes);
          if (choice === 'claude') {
            // Same args as Reader PDF conversion: Read tool allowed under safe-mode + dontAsk.
            const answer = await run({
              file: command.file,
              args: [...(command.prefix || []), ...claudeArgs({ model: cliModel })],
            }, { cwd: folder, input: claudeImagePrompt(), timeoutMs: 180_000, keepStdout: true, name: 'Claude', env });
            text = String(answer || '').trim();
          } else {
            const out = join(folder, 'answer.txt');
            await run({
              file: command.file,
              args: [...(command.prefix || []), ...codexArgs({
                workDir: folder, outputFile: out, images: [picture], model: cliModel,
              })],
            }, { cwd: folder, input: IMAGE_PROMPT + '\n\nDescribe the attached picture.', timeoutMs: 180_000, name: 'Codex', env });
            text = String(await readFile(out, 'utf8')).trim();
          }
        } finally {
          await rm(folder, { recursive: true, force: true }).catch(() => {});
        }
      } else {
        throw new LocalCloudError('unknown setting', 400);
      }
      if (!text) throw new LocalCloudError('engine gave no answer', 502);
      log(`local-cloud task=image choice=${choice} duration=${Date.now() - started}ms`);
      return text;
    } catch (error) {
      log(`local-cloud task=image choice=${choice} failed duration=${Date.now() - started}ms reason=${failureReason(error)}`);
      failCloud(error);
    }
  }

  return { transcribeCloud, readImageCloud, imageModel, cloudEnv };
}
