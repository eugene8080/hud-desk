// Re-match the transcripts saved by scripts/benchmark-voice-command-forms.mjs against the current parser (no new
// transcription), and print recognition per phrase. Used for docs/voice-commands.md after the aliases changed.
//   node scripts/rescore-voice-command-forms.mjs
import { readdir, readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { appLoader } from '../tests/app-loader.mjs';

const { matchWakeCommand } = appLoader()('wake-word');
const root = resolve('.local/voice-forms');
const rows = [];
for (const name of (await readdir(root)).filter(file => /^results-.*\.json$/.test(file))) {
  rows.push(...JSON.parse(await readFile(join(root, name), 'utf8')));
}
// One result per clip: a phrase measured in both rounds (the one-word forms) counts once per voice, rate and noise.
const clips = new Map(rows.map(row => [`${row.phrase}|${row.voice}|${row.rate}|${row.noise}`, row]));
const byPhrase = new Map();
for (const row of clips.values()) {
  const expected = JSON.stringify(matchWakeCommand(row.phrase));
  const ok = expected !== undefined && JSON.stringify(matchWakeCommand(row.text)) === expected;
  const entry = byPhrase.get(row.phrase) ?? { ok: 0, n: 0, noisyOk: 0, noisy: 0 };
  entry.n++; entry.ok += ok;
  if (row.noise) { entry.noisy++; entry.noisyOk += ok; }
  byPhrase.set(row.phrase, entry);
}
console.log('phrase            clean+noisy  noisy');
for (const [phrase, e] of [...byPhrase].sort()) {
  console.log(`${phrase.padEnd(17)} ${`${e.ok}/${e.n}`.padStart(11)} ${`${e.noisyOk}/${e.noisy}`.padStart(6)}`);
}
