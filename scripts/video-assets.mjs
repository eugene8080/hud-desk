// Real AI output and the book for the promotional videos (scripts/make-video.mjs, docs/video/storyboard-1.0.233.md,
// docs/video/storyboard-lifestyle.md). Everything here runs on this PC: nothing goes to a cloud service.
//
//   node scripts/video-assets.mjs              make what is missing in .local/store-assets/
//   node scripts/video-assets.mjs --force      make everything again
//   node scripts/video-assets.mjs --lifestyle  also the lifestyle video's: two voice transcripts and the local model's
//                                              Greek-yogurt answer (step 4 below)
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
//    checkout's .local/voice, else the main checkout's (bin/whisper-cli.exe, ggml-base.en.bin). Written to
//    .local/store-assets/video-voice-<id>.json.
// 4. (--lifestyle) The supermarket question: each candidate sentence is spoken and transcribed as in 3, and Whisper's
//    transcript (the text the glasses show and send) goes to the local Ollama model as a standalone AI Chat question,
//    through createAi as in 2. The answer is accepted only when its protein and sugar per 100 g are plausible for plain
//    Greek yogurt (yogurtCheck below); otherwise the next, clearer sentence is asked. An answer is never edited. Written to
//    .local/store-assets/video-yogurt-answer.json { question (the transcript), answer, model, check, tries }.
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
const lifestyle = process.argv.includes('--lifestyle');
const log = line => console.log(`[video-assets] ${line}`);
const MODEL = process.env.VIDEO_LOCAL_MODEL || 'qwen4-35b-a3b-ctx128k:latest';
mkdirSync(assets, { recursive: true });

// The main checkout of this repo (a worktree's .local has no Whisper of its own): git's common directory is
// <main checkout>/.git. null outside git.
function mainCheckout() {
  const common = spawnSync('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], { cwd: root, encoding: 'utf8' }).stdout?.trim();
  return common ? join(common, '..') : null;
}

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

// One question to the local model through the bridge's own AI Chat code. source: { item, title, text } for an Ask AI
// chat about a document, or null for a standalone chat (the AI Chat module's 'New chat').
async function askLocal(question, source) {
  const dir = await mkdtemp(join(tmpdir(), 'hud-video-ai-'));
  try {
    // No web search for the local engine: there is no Ollama key in this folder (web needs one), and the setting says
    // off as well, so the model answers from its own weights only.
    writeFileSync(join(dir, 'settings.json'), JSON.stringify({ webSearch: { local: false } }));
    // commands {}: no CLI engine (Claude, Codex, Cursor, Antigravity) is found, so nothing but Ollama on 127.0.0.1 is asked.
    // proxyOptions.routeFile null: the cloud route of this PC is not read (no cloud engine runs).
    const ai = createAi({ dir, commands: {}, proxyOptions: { routeFile: null }, readerConfig: {},
      context: async item => {
        if (!source || item.kind !== source.item.kind || item.id !== source.item.id) throw new Error('source unavailable');
        return { title: source.title, text: source.text };
      } });
    const call = (method, path, input) => ai.routeFor(method, path)(new URLSearchParams(), input);
    const chat = await call('POST', '/api/ai/chats', { engine: 'local', item: source?.item ?? null, ...(source && { title: source.title }),
      model: MODEL, calendar: false });
    log(`ask: chat ${chat.id} on ${chat.engine} ${chat.model}: "${question}"`);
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
    return { model: answer.model, answer: answer.content, seconds: Math.round((Date.now() - started) / 1000) };
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

// ---- 2. Summary of the 1897 article from the local model -----------------------------------------------------------
const summaryFile = join(assets, 'video-santa-summary.json');
if (force || !existsSync(summaryFile)) {
  const article = readFileSync(join(root, 'scripts', 'store-fixture-santa.md'), 'utf8').split('\r\n').join('\n').trimEnd();
  const question = 'Summarize this article';
  const result = await askLocal(question, { item: { kind: 'reader', id: 'santa' }, title: 'Is There a Santa Claus?', text: article });
  writeFileSync(summaryFile, JSON.stringify({ engine: 'local', model: result.model, question, answer: result.answer,
    seconds: result.seconds, madeAt: new Date().toISOString() }, null, 2));
  log(`summary: ${result.answer.length} characters in ${result.seconds} s`);
} else log('summary: kept');

// ---- 3. Voice: Windows speech -> WAV -> local Whisper ---------------------------------------------------------------
// Invented sentences: a coding reply, a voice message from Jo (an invented friend in the fixture) and a reply to Jo; with
// --lifestyle also a reply to Sam (the couch scene's invented friend). The supermarket questions are in step 4.
const voices = [
  { id: 'coding-reply', text: 'Looks good. Add a test for expired sessions, then show me the diff before merging.' },
  { id: 'jo-message', text: 'Running ten minutes late. Grab the window seats and order me a flat white, please.' },
  { id: 'jo-reply', text: 'No rush. I have the window seats, and your flat white is on the table.' },
  ...(lifestyle ? [{ id: 'sam-reply', text: 'Count me in. I will pick something funny and bring dessert. See you at seven.' }] : []),
];
const voiceDir = process.env.VIDEO_VOICE_DIR
  || [join(root, '.local', 'voice'), ...(mainCheckout() ? [join(mainCheckout(), '.local', 'voice')] : [])]
    .find(dir => existsSync(join(dir, 'ggml-base.en.bin'))) || join(root, '.local', 'voice');
const whisper = join(voiceDir, 'bin', process.platform === 'win32' ? 'whisper-cli.exe' : 'whisper-cli');
const whisperModel = join(voiceDir, 'ggml-base.en.bin');
const vad = join(voiceDir, 'ggml-silero-v5.1.2.bin');

// Speaks one sentence and returns Whisper's transcript, cached in video-voice-<id>.json.
function transcribe(voice) {
  const file = join(assets, `video-voice-${voice.id}.json`);
  if (!force && existsSync(file)) {
    const kept = JSON.parse(readFileSync(file, 'utf8'));
    // A cached transcript of another sentence (the list below was edited) is made again.
    if (kept.spoken === voice.text) { log(`voice ${voice.id}: kept`); return kept.transcript; }
  }
  if (process.platform !== 'win32') throw new Error('The speech step uses Windows System.Speech.');
  if (!existsSync(whisper) || !existsSync(whisperModel)) throw new Error(`Local Whisper not found in ${voiceDir} (set VIDEO_VOICE_DIR).`);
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
  const args = ['-m', whisperModel, '-f', wav, '-nt', '-ng', '-l', 'en', ...(existsSync(vad) ? ['--vad', '-vm', vad] : [])];
  const heard = spawnSync(whisper, args, { encoding: 'utf8', maxBuffer: 1 << 20 });
  if (heard.status !== 0) throw new Error(`whisper failed: ${heard.stderr.slice(-400)}`);
  const transcript = heard.stdout.replace(/\s+/g, ' ').trim();
  if (!transcript) throw new Error(`whisper heard nothing in ${voice.id}`);
  const seconds = (readFileSync(wav).length - 44) / 32000;
  writeFileSync(file, JSON.stringify({ id: voice.id, spoken: voice.text, transcript, seconds: Math.round(seconds * 10) / 10,
    engine: 'whisper.cpp ggml-base.en (local)', madeAt: new Date().toISOString() }, null, 2));
  log(`voice ${voice.id}: "${transcript}" (${seconds.toFixed(1)} s)`);
  return transcript;
}
for (const voice of voices) transcribe(voice);

// ---- 4. The supermarket question (--lifestyle) ----------------------------------------------------------------------
// Plain Greek yogurt per 100 g (USDA-style figures, nonfat to full-fat): protein about 9-10 g, sugar about 3-4 g. The check
// reads every 'protein' and 'sugar' figure in grams from the answer's own lines; each must fall in a band a little wider
// than those (a model may round, or give nonfat and full-fat side by side), and both must be present.
function yogurtCheck(answer) {
  const figures = name => {
    const values = [];
    for (const line of answer.split('\n')) {
      if (!new RegExp(`\\b${name}`, 'i').test(line)) continue;
      // Only the figures after the nutrient's name on its line, so 'per 100 g' in front of it is not read as a value;
      // '9-10 g' and '9 to 10 g' give both ends.
      const after = line.slice(line.search(new RegExp(`\\b${name}`, 'i')));
      for (const m of after.matchAll(/(\d+(?:[.,]\d+)?)(?:\s*(?:-|–|to)\s*(\d+(?:[.,]\d+)?))?\s*(?:g\b|grams?\b)/gi)) {
        values.push(Number(m[1].replace(',', '.')));
        if (m[2]) values.push(Number(m[2].replace(',', '.')));
      }
    }
    return values;
  };
  const protein = figures('protein');
  const sugar = figures('sugars?');
  const proteinOk = protein.length > 0 && protein.every(v => v >= 8 && v <= 11.5);
  const sugarOk = sugar.length > 0 && sugar.every(v => v >= 2.5 && v <= 5);
  const per100 = /100\s*(?:g\b|grams?\b)/i.test(answer);
  return { ok: proteinOk && sugarOk && per100, protein, sugar, per100 };
}

if (lifestyle) {
  const yogurtFile = join(assets, 'video-yogurt-answer.json');
  // Asked in this order; the second only if the first answer fails the check (Eugene's brief: ask again with a clearer
  // prompt, never edit the answer).
  const questions = [
    { id: 'yogurt-question', text: 'What is the nutrition of plain Greek yogurt per 100 grams? Keep it short.' },
    { id: 'yogurt-question-2', text: 'Plain Greek yogurt, per 100 grams: how much protein, sugar, fat and how many calories? Answer in four short lines.' },
  ];
  const kept = existsSync(yogurtFile) ? JSON.parse(readFileSync(yogurtFile, 'utf8')) : null;
  if (!force && kept?.check?.ok) log(`yogurt: kept ("${kept.question}")`);
  else {
    const tries = [];
    let accepted = null;
    for (const voice of questions) {
      const question = transcribe(voice);
      const result = await askLocal(question, null);
      const check = yogurtCheck(result.answer);
      tries.push({ voice: voice.id, question, model: result.model, seconds: result.seconds, check, answer: result.answer });
      log(`yogurt (${voice.id}): protein ${check.protein.join('/') || '-'} g, sugar ${check.sugar.join('/') || '-'} g, per 100 g ${check.per100} -> ${check.ok ? 'plausible' : 'NOT plausible'}`);
      if (check.ok) { accepted = { voice: voice.id, question, ...result, check }; break; }
    }
    // Every try is written, so a refused answer can be read; the fixture uses the file only when check.ok is true.
    writeFileSync(yogurtFile, JSON.stringify({ engine: 'local', ...(accepted ?? { check: { ok: false } }), tries,
      madeAt: new Date().toISOString() }, null, 2));
    if (!accepted) throw new Error(`No plausible yogurt answer after ${tries.length} questions: see ${yogurtFile}`);
    log(`yogurt: ${accepted.answer.length} characters in ${accepted.seconds} s`);
  }
}
