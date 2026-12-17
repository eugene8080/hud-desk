// The local log behind the speech-error funnel's "learn from use" (docs/voice-commands.md, "Speech errors").
// The app reports a pair when a spoken command missed and, within ten seconds, the user did what they meant (said it
// again and it matched, or tapped the module): heard -> meant. Transcript text only, never audio, in a gitignored file
// on this PC, capped in size. scripts/voice-mishearings.mjs summarises it. Nothing here edits the alias table.
import { appendFile, readFile, rename, stat, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

export const MISHEARING_FILE = fileURLToPath(new URL('./.voice-mishearings.jsonl', import.meta.url));
export const MAX_MISHEARING_BYTES = 64 * 1024;
export const MAX_MISHEARING_LINES = 400;
const MAX_WORDS = 6;
const MAX_CHARS = 48;

// A command is one to three words; anything longer, or anything that looks like an address or a link, is not kept.
export function cleanHeard(value) {
  if (typeof value !== 'string' || /@|:\/\/|\d{4}/.test(value)) return;
  const text = value.normalize('NFKC').toLowerCase().replace(/[^a-z' ]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!text || text.length > MAX_CHARS || text.split(' ').length > MAX_WORDS) return;
  return text;
}

export function createMishearingLog({ file = MISHEARING_FILE, now = Date.now } = {}) {
  let writes = Promise.resolve();
  async function trim() {
    // Over the byte cap: keep the newest lines. The rewrite goes through a temporary file so a crash cannot truncate the log.
    const size = (await stat(file)).size;
    if (size <= MAX_MISHEARING_BYTES) return;
    const lines = (await readFile(file, 'utf8')).split('\n').filter(Boolean).slice(-MAX_MISHEARING_LINES);
    const temporary = file + '.tmp';
    await writeFile(temporary, lines.join('\n') + '\n', 'utf8');
    await rename(temporary, file);
  }
  return {
    record(input) {
      const heard = cleanHeard(input?.heard);
      const meant = typeof input?.meant === 'string' && /^[a-zA-Z]{2,24}$/.test(input.meant) ? input.meant : undefined;
      const via = input?.via === 'tap' ? 'tap' : input?.via === 'voice' ? 'voice' : undefined;
      if (!heard || !meant || !via) return Promise.resolve({ recorded: false });
      const line = JSON.stringify({ at: new Date(now()).toISOString(), heard, meant, via }) + '\n';
      // One write at a time: two quick reports must not interleave a trim and an append.
      const task = writes.then(async () => { await appendFile(file, line, 'utf8'); await trim(); });
      writes = task.catch(() => {});
      return task.then(() => ({ recorded: true }));
    },
  };
}
