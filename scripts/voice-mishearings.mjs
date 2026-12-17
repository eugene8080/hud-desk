// Summarise the speech-error funnel's local log and propose alias-table rows for a person to accept.
//   node scripts/voice-mishearings.mjs [--file <log>] [--min <count>]
// The log is bridge/.voice-mishearings.jsonl (gitignored; bridge/voice-mishearings.mjs writes it): one line per
// "a command missed, then the user did what they meant" pair, transcript text only. This script never edits
// app/src/voice-funnel.ts. A person reads the proposals, checks each against docs/voice-commands.md ("Speech errors")
// and adds the accepted rows to MISHEARING_ALIASES by hand.
import { readFile } from 'node:fs/promises';
import { appLoader } from '../tests/app-loader.mjs';
import { MISHEARING_FILE } from '../bridge/voice-mishearings.mjs';

const argument = name => { const at = process.argv.indexOf(name); return at >= 0 ? process.argv[at + 1] : undefined; };
const file = argument('--file') ?? MISHEARING_FILE;
const minimum = Number(argument('--min') ?? 2);
if (!Number.isInteger(minimum) || minimum < 1) throw new Error('--min must be a positive whole number.');

const load = appLoader();
const { funnelTranscript, MISHEARING_ALIASES } = load('voice-funnel');
const { matchWakeCommand, WAKE_COMMANDS } = load('wake-word');
// Every command the funnel may run is valid for this check; the screen is not recorded.
const everything = new Set(Object.keys(WAKE_COMMANDS));

let text;
try { text = await readFile(file, 'utf8'); } catch (error) {
  if (error.code === 'ENOENT') { console.log(`No log yet (${file}). The bridge writes it when a missed command is followed by the right one.`); process.exit(0); }
  throw error;
}
const pairs = new Map();
let bad = 0;
for (const line of text.split('\n').filter(Boolean)) {
  try {
    const { heard, meant, via } = JSON.parse(line);
    if (typeof heard !== 'string' || typeof meant !== 'string') { bad++; continue; }
    const key = `${heard}\t${meant}`;
    const prior = pairs.get(key) ?? { heard, meant, count: 0, voice: 0, tap: 0 };
    prior.count++;
    if (via === 'tap') prior.tap++; else prior.voice++;
    pairs.set(key, prior);
  } catch { bad++; }
}

const known = new Set(MISHEARING_ALIASES.map(([heard]) => heard));
// The accepted phrase of the meant command that differs from the heard phrase in one word: that word is the proposal.
function propose({ heard, meant }) {
  const aliases = WAKE_COMMANDS[meant];
  if (!aliases) return;
  const words = heard.split(' ');
  for (const alias of aliases) {
    const expected = alias.split(' ');
    if (expected.length !== words.length) continue;
    const different = expected.map((word, i) => [words[i], word]).filter(([a, b]) => a !== b);
    if (different.length === 1) return different[0];
  }
  return [heard, aliases[0]];
}

const rows = [...pairs.values()].sort((a, b) => b.count - a.count || a.heard.localeCompare(b.heard));
console.log(`${rows.length} distinct pair(s) in ${file}${bad ? `, ${bad} unreadable line(s) skipped` : ''}.`);
const pad = (value, width) => String(value).padEnd(width);
console.log(`${pad('count', 6)}${pad('heard', 28)}${pad('meant', 16)}status`);
const proposals = [];
for (const row of rows) {
  const grammar = matchWakeCommand(row.heard);
  const funnel = funnelTranscript(row.heard, everything).match;
  const status = grammar === row.meant ? 'grammar already matches'
    : funnel?.command === row.meant ? 'funnel already matches'
    : row.count < minimum ? `seen ${row.count}x, below --min ${minimum}`
    : 'PROPOSE';
  console.log(`${pad(row.count, 6)}${pad(row.heard, 28)}${pad(row.meant, 16)}${status}`);
  if (status !== 'PROPOSE') continue;
  const proposal = propose(row);
  if (proposal && !known.has(proposal[0])) proposals.push({ proposal, row });
}
console.log(proposals.length ? '\nProposed rows for MISHEARING_ALIASES in app/src/voice-funnel.ts (a person accepts each one):' : '\nNo proposals.');
for (const { proposal: [heard, meant], row } of proposals) console.log(`  ['${heard}', '${meant}'],  // ${row.count}x: "${row.heard}" -> ${row.meant}`);
