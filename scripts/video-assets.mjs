// Real AI output and the book for the promotional video (scripts/make-video.mjs, docs/video/storyboard-1.0.233.md).
// Everything here runs on this PC: nothing goes to a cloud service.
//
//   node scripts/video-assets.mjs            make what is missing in .local/store-assets/
//   node scripts/video-assets.mjs --force    make everything again
//
// 1. Book: the public-domain EPUB in .local/store-assets/book/ (Project Gutenberg #1661, placed by the coordinator with
//    Eugene's approval) through the bridge's own EPUB conversion (bridge/reader-epub.mjs) and structure code, exactly what a
//    Reader library EPUB becomes. Written to .local/store-assets/book/book.json { title, text, structure }.
// 2. 'Summarize this article': the 1897 editorial (scripts/store-fixture-santa.md) as an Ask AI source, through the
//    bridge's own AI Chat code (bridge/ai-chat.mjs createAi) with the local Ollama engine only. The model is
//    VIDEO_LOCAL_MODEL (default qwen4-35b-a3b-ctx128k:latest). Written to .local/store-assets/video-santa-summary.json.
// 3. Voice: Windows' built-in speech voice (System.Speech) reads each invented sentence into a 16 kHz mono WAV, and the
//    local whisper.cpp the bridge uses transcribes it with the bridge's own options (-nt, CPU, Silero VAD). The transcript
//    shown in the video is Whisper's text, not the sentence written here. Whisper's folder: VIDEO_VOICE_DIR, else this
//    checkout's .local/voice (bin/whisper-cli.exe, ggml-base.en.bin). Written to .local/store-assets/video-voice-<id>.json.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync, rmSync } from 'node:fs';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { epubToMarkdown } from '../bridge/reader-epub.mjs';
import { structureFor } from '../bridge/reader-structure.mjs';
import { createAi } from '../bridge/ai-chat.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const assets = join(root, '.local', 'store-assets');
const force = process.argv.includes('--force');
const log = line => console.log(`[video-assets] ${line}`);
mkdirSync(assets, { recursive: true });

// ---- 1. Book --------------------------------------------------------------------------------------------------------
const bookDir = join(assets, 'book');
const bookJson = join(bookDir, 'book.json');
const epub = existsSync(bookDir) ? readdirSync(bookDir).find(name => name.toLowerCase().endsWith('.epub')) : undefined;
if (epub && (force || !existsSync(bookJson))) {
  const converted = epubToMarkdown(readFileSync(join(bookDir, epub)));
  // structureFor: the same merge the bridge's Reader does before it sends a document's structure to the app.
  const structure = structureFor(converted.markdown, converted.structure);
  writeFileSync(bookJson, JSON.stringify({ file: epub, title: converted.title, text: converted.markdown, structure }));
  log(`book: ${epub} -> ${converted.markdown.length} characters, ${structure.contents.length} contents rows, ${structure.links.length} links`);
} else log(epub ? 'book: kept' : 'book: no EPUB in .local/store-assets/book/ (the video uses an invented book)');

// ---- 2. Summary of the 1897 article from the local model -----------------------------------------------------------
const summaryFile = join(assets, 'video-santa-summary.json');
if (force || !existsSync(summaryFile)) {
  const article = readFileSync(join(root, 'scripts', 'store-fixture-santa.md'), 'utf8').split('\r\n').join('\n').trimEnd();
  const title = 'Is There a Santa Claus?';
  const model = process.env.VIDEO_LOCAL_MODEL || 'qwen4-35b-a3b-ctx128k:latest';
  const question = 'Summarize this article';
  const dir = await mkdtemp(join(tmpdir(), 'hud-video-ai-'));
  try {
    // commands {}: no CLI engine (Claude, Codex, Cursor, Antigravity) is found, so nothing but Ollama on 127.0.0.1 is asked.
    // proxyOptions.routeFile null: the cloud route of this PC is not read (no cloud engine runs).
    const ai = createAi({ dir, commands: {}, proxyOptions: { routeFile: null }, readerConfig: {},
      context: async item => { if (item.kind !== 'reader') throw new Error('source unavailable'); return { title, text: article }; } });
    const call = (method, path, input) => ai.routeFor(method, path)(new URLSearchParams(), input);
    const chat = await call('POST', '/api/ai/chats', { engine: 'local', item: { kind: 'reader', id: 'santa' }, title, model });
    log(`summary: chat ${chat.id} on ${chat.engine} ${chat.model}`);
    await call('POST', `/api/ai/chats/${chat.id}/messages`, { text: question });
    const started = Date.now();
    let detail;
    for (;;) {
      await new Promise(resolve => setTimeout(resolve, 2000));
      detail = await call('GET', `/api/ai/chats/${chat.id}`);
      if (!detail.working) break;
      if (Date.now() - started > 15 * 60000) throw new Error('the local model took more than 15 minutes');
    }
    if (detail.error) throw new Error(`the local model failed: ${detail.error}`);
    const answer = detail.history.at(-1);
    if (answer?.role !== 'assistant' || !answer.content.trim()) throw new Error('no answer');
    writeFileSync(summaryFile, JSON.stringify({ engine: 'local', model: answer.model, question, answer: answer.content,
      seconds: Math.round((Date.now() - started) / 1000), madeAt: new Date().toISOString() }, null, 2));
    log(`summary: ${answer.content.length} characters in ${Math.round((Date.now() - started) / 1000)} s`);
  } finally { rmSync(dir, { recursive: true, force: true }); }
} else log('summary: kept');

// ---- 3. Voice: Windows speech -> WAV -> local Whisper ---------------------------------------------------------------
// Invented sentences: a coding reply, a voice message from Jo (an invented friend in the fixture) and a reply to Jo.
const voices = [
  { id: 'coding-reply', text: 'Looks good. Add a test for expired sessions, then show me the diff before merging.' },
  { id: 'jo-message', text: 'Running ten minutes late. Grab the window seats and order me a flat white, please.' },
  { id: 'jo-reply', text: 'No rush. I have the window seats, and your flat white is on the table.' },
];
const voiceDir = process.env.VIDEO_VOICE_DIR || join(root, '.local', 'voice');
const whisper = join(voiceDir, 'bin', process.platform === 'win32' ? 'whisper-cli.exe' : 'whisper-cli');
const model = join(voiceDir, 'ggml-base.en.bin');
const vad = join(voiceDir, 'ggml-silero-v5.1.2.bin');
for (const voice of voices) {
  const file = join(assets, `video-voice-${voice.id}.json`);
  if (!force && existsSync(file)) { log(`voice ${voice.id}: kept`); continue; }
  if (process.platform !== 'win32') throw new Error('The speech step uses Windows System.Speech.');
  if (!existsSync(whisper) || !existsSync(model)) throw new Error(`Local Whisper not found in ${voiceDir} (set VIDEO_VOICE_DIR).`);
  const wav = join(assets, `video-voice-${voice.id}.wav`);
  // The sentence goes in through the environment, never into the command text (no quoting or injection issues).
  const speak = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', [
    'Add-Type -AssemblyName System.Speech',
    '$s = New-Object System.Speech.Synthesis.SpeechSynthesizer',
    '$f = New-Object System.Speech.AudioFormat.SpeechAudioFormatInfo(16000, [System.Speech.AudioFormat.AudioBitsPerSample]::Sixteen, [System.Speech.AudioFormat.AudioChannel]::Mono)',
    '$s.SetOutputToWaveFile($env:VIDEO_WAV, $f)', '$s.Speak($env:VIDEO_SAY)', '$s.Dispose()'].join('; ')],
  { env: { ...process.env, VIDEO_WAV: wav, VIDEO_SAY: voice.text }, encoding: 'utf8' });
  if (speak.status !== 0 || !existsSync(wav)) throw new Error(`speech failed: ${speak.stderr || speak.stdout}`);
  // The bridge's whisper options (bridge/whisper.mjs whisperArgs): no timestamps, CPU, Silero VAD when present.
  const args = ['-m', model, '-f', wav, '-nt', '-ng', '-l', 'en', ...(existsSync(vad) ? ['--vad', '-vm', vad] : [])];
  const heard = spawnSync(whisper, args, { encoding: 'utf8', maxBuffer: 1 << 20 });
  if (heard.status !== 0) throw new Error(`whisper failed: ${heard.stderr.slice(-400)}`);
  const transcript = heard.stdout.replace(/\s+/g, ' ').trim();
  if (!transcript) throw new Error(`whisper heard nothing in ${voice.id}`);
  const seconds = (readFileSync(wav).length - 44) / 32000;
  writeFileSync(file, JSON.stringify({ id: voice.id, spoken: voice.text, transcript, seconds: Math.round(seconds * 10) / 10,
    engine: 'whisper.cpp ggml-base.en (local)', madeAt: new Date().toISOString() }, null, 2));
  log(`voice ${voice.id}: "${transcript}" (${seconds.toFixed(1)} s)`);
}
