// Dispatch helpers for Local or cloud AI (2026-12-05). Cloud calls use the same proxy route as
// AI Chat / Reader engines. Failures throw; callers must not fall back to the other side.
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AiError, geminiRequest, openRouter, safeAiFailure } from './ai-engines.mjs';
import { createCloudRoute, runProcess } from './reader-engines.mjs';
import { cli } from './local-agents.mjs';
import { LocalCloudError } from './local-cloud-ai.mjs';

const TRANSCRIBE_PROMPT = 'Transcribe the speech. Return only the plain transcript, with no labels or quotes.';
const IMAGE_PROMPT = [
  'You describe a picture for a person reading it on smart glasses with a tiny monochrome text screen.',
  'Write plain text, at most 12 short lines, no Markdown.',
  'If it is a chart or table: give the title, then one line per series or row with its numbers (value, target, range).',
  'If it is a screenshot of an app or document: transcribe the visible text in reading order.',
  'If it is a photo: say what it shows in 2-3 lines, then any readable text.',
].join(' ');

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
  agents = () => ({ claude: false, codex: false, claudeCommand: null, codexCommand: null }),
  gemini = geminiRequest,
  router = openRouter,
  run = runProcess,
  log = () => {},
  proxyOptions,
} = {}) {
  const cloud = createCloudRoute({ cloudProxy }, proxyOptions);

  async function checkedProxy() {
    const value = await cloud.route();
    if (value.invalid) throw new LocalCloudError('proxy unavailable', 503);
    return value.proxy ?? null;
  }

  async function key(id) {
    const keys = await credentials();
    const value = keys?.[id];
    if (!value) throw new LocalCloudError('engine unavailable', 503);
    return value;
  }

  function failCloud(error) {
    if (error instanceof LocalCloudError) throw error;
    if (error instanceof AiError) throw new LocalCloudError(safeAiFailure(error), error.status || 502);
    throw new LocalCloudError('engine failed', 502);
  }

  async function transcribeCloud(choice, pcm, lang = 'en') {
    const started = Date.now();
    const proxy = await checkedProxy();
    const wav = wavHeader(pcm);
    const b64 = wav.toString('base64');
    try {
      let text = '';
      if (choice === 'gemini') {
        const apiKey = await key('gemini');
        const model = 'gemini-2.0-flash';
        const value = await gemini({
          key: apiKey, proxy,
          path: `/v1beta/models/${encodeURIComponent(model)}:generateContent`,
          body: {
            contents: [{ role: 'user', parts: [
              { text: lang === 'ja' ? 'Transcribe this Japanese speech. Return only the transcript.' : TRANSCRIBE_PROMPT },
              { inlineData: { mimeType: 'audio/wav', data: b64 } },
            ] }],
          },
        });
        text = textFromGemini(value);
      } else if (choice === 'openrouter') {
        const apiKey = await key('openrouter');
        // OpenRouter audio input: https://openrouter.ai/docs/guides/overview/multimodal/audio
        const value = await router({
          key: apiKey, proxy,
          body: {
            model: 'openai/gpt-4o-audio-preview',
            messages: [{ role: 'user', content: [
              { type: 'text', text: TRANSCRIBE_PROMPT },
              { type: 'input_audio', input_audio: { data: b64, format: 'wav' } },
            ] }],
          },
        });
        text = typeof value === 'string' ? value.trim() : '';
      } else {
        throw new LocalCloudError('unknown setting', 400);
      }
      log(`local-cloud task=voice choice=${choice} duration=${Date.now() - started}ms`);
      return text;
    } catch (error) {
      log(`local-cloud task=voice choice=${choice} failed duration=${Date.now() - started}ms`);
      failCloud(error);
    }
  }

  async function readImageCloud(choice, pngBytes) {
    const started = Date.now();
    const proxy = await checkedProxy();
    const b64 = Buffer.from(pngBytes).toString('base64');
    try {
      let text = '';
      if (choice === 'gemini') {
        const apiKey = await key('gemini');
        const value = await gemini({
          key: apiKey, proxy,
          path: '/v1beta/models/gemini-2.0-flash:generateContent',
          body: {
            contents: [{ role: 'user', parts: [
              { text: IMAGE_PROMPT },
              { inlineData: { mimeType: 'image/png', data: b64 } },
            ] }],
          },
        });
        text = textFromGemini(value);
      } else if (choice === 'openrouter') {
        const apiKey = await key('openrouter');
        const value = await router({
          key: apiKey, proxy,
          body: {
            model: 'google/gemini-2.0-flash-001',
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
        const folder = await mkdtemp(join(tmpdir(), 'hud-desk-image-'));
        try {
          const picture = join(folder, 'picture.png');
          await writeFile(picture, pngBytes);
          const env = proxy?.address
            ? { HTTPS_PROXY: proxy.address, https_proxy: proxy.address, HTTP_PROXY: proxy.address, http_proxy: proxy.address }
            : undefined;
          if (choice === 'claude') {
            const answer = await run({ file: command.file, args: [...(command.prefix || []),
              '-p', '--safe-mode', '--permission-mode', 'dontAsk', '--strict-mcp-config',
              '--no-session-persistence', '--output-format', 'text', '--', IMAGE_PROMPT] },
            { cwd: folder, timeoutMs: 180_000, keepStdout: true, name: 'Claude', env });
            text = String(answer || '').trim();
          } else {
            const out = join(folder, 'answer.txt');
            await run({ file: command.file, args: [...(command.prefix || []),
              'exec', '--sandbox', 'read-only', '--ignore-user-config', '--ephemeral',
              '--skip-git-repo-check', '--color', 'never',
              '-c', 'approval_policy="never"', '-c', 'web_search=false',
              '--cd', folder, '--output-last-message', out,
              '--image', picture, '--', IMAGE_PROMPT] },
            { cwd: folder, timeoutMs: 180_000, name: 'Codex', env });
            const { readFile } = await import('node:fs/promises');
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
      log(`local-cloud task=image choice=${choice} failed duration=${Date.now() - started}ms`);
      failCloud(error);
    }
  }

  return { transcribeCloud, readImageCloud };
}

// Re-export for tests that stub CLI discovery.
export { cli };
