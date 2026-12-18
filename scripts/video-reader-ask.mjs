// Real Ask AI answers for the Reader tour (docs/video/storyboard-reader.md, scenes R10 and R11). Everything runs on
// this PC: the bridge's own AI Chat code (bridge/ai-chat.mjs createAi) with the local Ollama engine only, as
// scripts/video-assets.mjs does for the 1.0.233 tour. Nothing goes to a cloud service.
//
//   node scripts/video-reader-sources.mjs                 first: fetch and clean the two documents
//   node scripts/video-reader-ask.mjs                     ask what is missing in .local/store-assets/reader/
//   node scripts/video-reader-ask.mjs --force             ask again
//   node scripts/video-reader-ask.mjs --only <id>[,<id>]  one or more questions by id (see QUESTIONS)
//
// Sources, exactly what the Reader hands Ask AI (the document's whole stored text, bridge/server.mjs createItemContext):
//   wealth: Adam Smith, The Wealth of Nations (1776), public domain, cleaned to Markdown by
//           scripts/video-reader-sources.mjs. A .md file in the Reader folder is stored as is (docs/reader.md, formats
//           table), so its text is the file. About 2.2 million characters: far over the model's window, so the bridge
//           answers from the relevant passages (long-document path).
//   mpr:    Board of Governors of the Federal Reserve System, Monetary Policy Report, July 2026 (public domain), through
//           the Reader's text-layer PDF conversion (bridge/reader-pdf.mjs pdfToMarkdown), the engine a PDF gets first.
// The answer is written as the model gave it; it is never edited. Output: .local/store-assets/reader/ask-<id>.json
// { id, engine, model, effort, title, question, answer | error, sourceChars, seconds, madeAt }. The store fixture's
// videoData (scripts/store-preview.mjs) reads .local/store-assets/.
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createAi } from '../bridge/ai-chat.mjs';
import { pdfToMarkdown } from '../bridge/reader-pdf.mjs';
import { BOOK_FILE, REPORT_FILE } from './video-reader-sources.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const out = join(root, '.local', 'store-assets', 'reader');
const force = process.argv.includes('--force');
const MODEL = process.env.VIDEO_LOCAL_MODEL || 'qwen4-35b-a3b-ctx128k:latest';
// The engine picker's Effort row (Default / Off / On for a thinking Ollama model, public since 1.0.300). Default sends no
// think flag, so a thinking model thinks; its thinking counts against the bridge's 4,096-token answer cap. Each question
// carries its own effort (QUESTIONS); VIDEO_EFFORT=default|off|on overrides them all.
const EFFORT_OVERRIDE = process.env.VIDEO_EFFORT;
const onlyAt = process.argv.indexOf('--only');
const only = onlyAt > 0 ? new Set(String(process.argv[onlyAt + 1] ?? '').split(',').filter(Boolean)) : null;
const log = line => console.log(`[video-reader-ask] ${line}`);
mkdirSync(out, { recursive: true });

// One question through the bridge's AI Chat routes, as the glasses' Ask AI sends it: a chat bound to a Reader item
// whose text the context hook returns. Same settings as scripts/video-assets.mjs askLocal (no web search, no CLI engine,
// no cloud route).
async function ask(question, source, effort) {
  const dir = await mkdtemp(join(tmpdir(), 'hud-video-reader-ai-'));
  try {
    writeFileSync(join(dir, 'settings.json'), JSON.stringify({ webSearch: { local: false } }));
    const ai = createAi({ dir, commands: {}, proxyOptions: { routeFile: null }, readerConfig: {},
      context: async item => {
        if (item.kind !== source.item.kind || item.id !== source.item.id) throw new Error('source unavailable');
        return { title: source.title, text: source.text };
      } });
    const call = (method, path, input) => ai.routeFor(method, path)(new URLSearchParams(), input);
    const chat = await call('POST', '/api/ai/chats', { engine: 'local', item: source.item, title: source.title, model: MODEL, calendar: false, ...(effort && { effort }) });
    log(`ask: chat ${chat.id} on ${chat.engine} ${chat.model}: "${question}" (${source.text.length} characters of source)`);
    const started = Date.now();
    try {
      await call('POST', `/api/ai/chats/${chat.id}/messages`, { text: question });
    } catch (error) {
      // A refusal before the model runs (the source does not fit the model's window) is the app's real behaviour:
      // record it rather than hide it.
      return { error: `${error.message}${error.status ? ` (HTTP ${error.status})` : ''}`, seconds: 0 };
    }
    let detail;
    for (;;) {
      await new Promise(resolve => setTimeout(resolve, 2000));
      detail = await call('GET', `/api/ai/chats/${chat.id}`);
      if (!detail.working) break;
      if (Date.now() - started > 15 * 60000) throw new Error('the local model took more than 15 minutes');
    }
    const seconds = Math.round((Date.now() - started) / 1000);
    if (detail.error) return { error: String(detail.error), seconds };
    const answer = detail.history.at(-1);
    if (answer?.role !== 'assistant' || !answer.content.trim()) return { error: 'no answer', seconds };
    return { model: answer.model, answer: answer.content, seconds };
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

async function run(id, question, source, effort) {
  const file = join(out, `ask-${id}.json`);
  if (!force && existsSync(file)) {
    const kept = JSON.parse(readFileSync(file, 'utf8'));
    // Kept only for the same question at the same effort: a run at another effort asks again.
    if (kept.question === question && kept.effort === (effort ?? 'default') && kept.answer) { log(`${id}: kept`); return kept; }
    // A failed try is kept beside the next one, so the storyboard can quote every try.
    if (kept.error) writeFileSync(join(out, `ask-${id}-failed-${kept.madeAt.replace(/[:.]/g, '-')}.json`), JSON.stringify(kept, null, 2));
  }
  const result = await ask(question, source, effort);
  const record = { id, engine: 'local (Ollama on this PC)', model: result.model ?? MODEL, effort: effort ?? 'default', title: source.title, question,
    ...(result.answer ? { answer: result.answer } : { error: result.error }), sourceChars: source.text.length,
    seconds: result.seconds, madeAt: new Date().toISOString() };
  writeFileSync(file, JSON.stringify(record, null, 2));
  log(`${id}: ${result.answer ? `${result.answer.length} characters` : `FAILED: ${result.error}`} in ${result.seconds} s`);
  return record;
}

// ---- Questions -------------------------------------------------------------------------------------------------------
// Short answers on purpose: the glasses show about a page of text at a time, so each question asks for about 60 words.
// The page request on the report makes the answer checkable against the PDF on screen. 'effort' is the phone's Effort
// row for the engine; undefined = Default. 2026-12-16: the report question answered at both Default (10 s, cited pp. 1, 3-5)
// and Off (56 s); the tour uses Default, so no Effort change is needed on camera (the earlier invented report failed at
// Default with 'answer too long', storyboard 'AI output').
const QUESTIONS = [
  { id: 'wealth-joint-stock', source: 'wealth', effort: undefined,
    question: 'What does Smith say about joint-stock companies and their directors? Answer in about 60 words.' },
  { id: 'wealth-invisible-hand', source: 'wealth', effort: undefined,
    question: 'Where does Smith write "invisible hand", and what is he arguing there? Answer in about 60 words.' },
  { id: 'mpr-inflation', source: 'mpr', effort: undefined,
    question: 'How high is inflation, why, and what is the Fed doing about it? Answer in about 60 words and give the page.' },
];

function loadSource(id) {
  if (id === 'wealth') {
    if (!existsSync(BOOK_FILE)) throw new Error(`${BOOK_FILE} not found: run node scripts/video-reader-sources.mjs first`);
    // As the bridge stores a .md from the Reader folder: line ends made \n, otherwise as is.
    const text = readFileSync(BOOK_FILE, 'utf8').replace(/\r\n?/g, '\n');
    return { item: { kind: 'reader', id: 'wealth' }, title: 'The Wealth of Nations', text };
  }
  if (!existsSync(REPORT_FILE)) throw new Error(`${REPORT_FILE} not found: run node scripts/video-reader-sources.mjs first`);
  return (async () => {
    const converted = await pdfToMarkdown(new Uint8Array(readFileSync(REPORT_FILE)));
    const text = typeof converted === 'string' ? converted : converted.markdown ?? converted.text;
    if (!text || text.length < 10000) throw new Error('the PDF conversion returned too little text');
    // Kept beside the answers so a reviewer can check each quoted figure against the text the model read.
    writeFileSync(join(out, 'mpr-2026-07.md'), text);
    return { item: { kind: 'reader', id: 'mpr' }, title: 'Monetary Policy Report - July 2026', text };
  })();
}

const loaded = new Map();
for (const entry of QUESTIONS) {
  if (only && !only.has(entry.id)) continue;
  if (!loaded.has(entry.source)) loaded.set(entry.source, await loadSource(entry.source));
  const effort = EFFORT_OVERRIDE ? (EFFORT_OVERRIDE === 'default' ? undefined : EFFORT_OVERRIDE) : entry.effort;
  await run(entry.id, entry.question, loaded.get(entry.source), effort);
}