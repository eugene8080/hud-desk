// Real Ask AI answers for the Reader tour (docs/video/storyboard-reader.md, scenes R10 and R11). Everything runs on
// this PC: the bridge's own AI Chat code (bridge/ai-chat.mjs createAi) with the local Ollama engine only, as
// scripts/video-assets.mjs does for the 1.0.233 tour. Nothing goes to a cloud service.
//
//   node scripts/video-reader-ask.mjs           ask what is missing in .local/store-assets/reader/
//   node scripts/video-reader-ask.mjs --force   ask again
//
// Sources, exactly what the Reader hands Ask AI (the document's whole stored text, bridge/server.mjs createItemContext):
//   holmes: the public-domain EPUB (Project Gutenberg #1661) as the bridge converts it, from book.json made by
//           scripts/video-assets.mjs (this worktree's .local/store-assets/book/, else the main checkout's).
//   report: the invented Contoso Optics annual report (scripts/video-reader-report.py) through the Reader's text-layer
//           PDF conversion (bridge/reader-pdf.mjs pdfToMarkdown), the engine a PDF gets first.
// The answer is written as the model gave it; it is never edited. Output: .local/store-assets/reader/ask-<id>.json
// { id, engine, model, title, question, answer | error, sourceChars, seconds, madeAt }.
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createAi } from '../bridge/ai-chat.mjs';
import { pdfToMarkdown } from '../bridge/reader-pdf.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const out = join(root, '.local', 'store-assets', 'reader');
const force = process.argv.includes('--force');
const MODEL = process.env.VIDEO_LOCAL_MODEL || 'qwen4-35b-a3b-ctx128k:latest';
// The engine picker's Effort row (Default / Off / On for a thinking Ollama model, public since 1.0.300). Default sends no
// think flag, so a thinking model thinks; its thinking counts against the bridge's 4,096-token answer cap.
const EFFORT = process.env.VIDEO_EFFORT || undefined;
const log = line => console.log(`[video-reader-ask] ${line}`);
mkdirSync(out, { recursive: true });

// The main checkout (a worktree's .local may not hold the book): git's common directory is <main>/.git.
function mainCheckout() {
  const common = spawnSync('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], { cwd: root, encoding: 'utf8' }).stdout?.trim();
  return common ? join(common, '..') : null;
}

// One question through the bridge's AI Chat routes, as the glasses' Ask AI sends it: a chat bound to a Reader item
// whose text the context hook returns. Same settings as scripts/video-assets.mjs askLocal (no web search, no CLI engine,
// no cloud route).
async function ask(question, source) {
  const dir = await mkdtemp(join(tmpdir(), 'hud-video-reader-ai-'));
  try {
    writeFileSync(join(dir, 'settings.json'), JSON.stringify({ webSearch: { local: false } }));
    const ai = createAi({ dir, commands: {}, proxyOptions: { routeFile: null }, readerConfig: {},
      context: async item => {
        if (item.kind !== source.item.kind || item.id !== source.item.id) throw new Error('source unavailable');
        return { title: source.title, text: source.text };
      } });
    const call = (method, path, input) => ai.routeFor(method, path)(new URLSearchParams(), input);
    const chat = await call('POST', '/api/ai/chats', { engine: 'local', item: source.item, title: source.title, model: MODEL, calendar: false, ...(EFFORT && { effort: EFFORT }) });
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

async function run(id, question, source) {
  const file = join(out, `ask-${id}.json`);
  if (!force && existsSync(file)) {
    const kept = JSON.parse(readFileSync(file, 'utf8'));
    if (kept.question === question && kept.answer) { log(`${id}: kept`); return kept; }
    // A failed try is kept beside the next one, so the storyboard can quote every try.
    if (kept.error) writeFileSync(join(out, `ask-${id}-failed-${kept.madeAt.replace(/[:.]/g, '-')}.json`), JSON.stringify(kept, null, 2));
  }
  const result = await ask(question, source);
  const record = { id, engine: 'local (Ollama on this PC)', model: result.model ?? MODEL, effort: EFFORT ?? 'default', title: source.title, question,
    ...(result.answer ? { answer: result.answer } : { error: result.error }), sourceChars: source.text.length,
    seconds: result.seconds, madeAt: new Date().toISOString() };
  writeFileSync(file, JSON.stringify(record, null, 2));
  log(`${id}: ${result.answer ? `${result.answer.length} characters` : `FAILED: ${result.error}`} in ${result.seconds} s`);
  return record;
}

// ---- Holmes ---------------------------------------------------------------------------------------------------------
const bookCandidates = [join(root, '.local', 'store-assets', 'book', 'book.json')];
const main = mainCheckout();
if (main) bookCandidates.push(join(main, '.local', 'store-assets', 'book', 'book.json'));
const bookFile = bookCandidates.find(existsSync);
if (!bookFile) throw new Error('book.json not found: run node scripts/video-assets.mjs with the Gutenberg #1661 EPUB in place');
const book = JSON.parse(readFileSync(bookFile, 'utf8'));
const holmesQuestion = process.env.VIDEO_HOLMES_QUESTION || 'In "The Red-Headed League", how did Holmes solve the crime?';
await run('holmes', holmesQuestion, { item: { kind: 'reader', id: 'holmes' }, title: book.title, text: book.text });

// ---- Annual report ---------------------------------------------------------------------------------------------------
const pdfFile = join(out, 'contoso-optics-annual-report-2025.pdf');
if (!existsSync(pdfFile)) throw new Error('run python scripts/video-reader-report.py first');
const converted = await pdfToMarkdown(new Uint8Array(readFileSync(pdfFile)));
const reportText = typeof converted === 'string' ? converted : converted.markdown ?? converted.text;
if (!reportText || reportText.length < 500) throw new Error('the PDF conversion returned too little text');
writeFileSync(join(out, 'contoso-optics-annual-report-2025.md'), reportText);
const reportQuestion = process.env.VIDEO_REPORT_QUESTION || 'Analyse this annual report. How did the business do, and what should an investor watch?';
await run('report', reportQuestion, { item: { kind: 'reader', id: 'report' }, title: 'Contoso Optics Ltd - Annual Report 2025', text: reportText });
