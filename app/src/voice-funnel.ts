import { matchWakeCommand, WAKE_COMMANDS, wakePhrase, type WakeCommandName } from './wake-word';

// The speech-error funnel (Eugene, 2026-12-18: "when I voice ... ai chat I might hear chet or check instead of chat.
// ... it's really more of a voice to text problem"). It runs between the transcript and the whole-phrase grammar's
// verdict, before any Understanding provider: Jev, Ollama and OpenRouter classify meaning and assume the words are
// right, so a sound error ("ai chet") has to be repaired here, the same way for every provider (docs/voice-commands.md,
// "Speech errors").
//
// Two repairs, both whole-phrase only. Neither one changes a sentence that merely mentions a command word:
//  1. The alias table: a heard word that sits in a command slot is replaced by the command word, and the result must
//     be exactly one of that command's accepted phrases ("ai chet" -> "ai chat"). "check my mail" has no such phrase,
//     so it stays as it is.
//  2. The sound key: the transcript and each command phrase valid on this screen are turned into a coarse consonant
//     skeleton (the Markets voice directory's approach, markets-voice-directory.ts, with the stop/affricate classes
//     merged). A command wins only with a clear margin, otherwise the transcript goes on to Understanding unchanged.

// Commands the funnel may run. Left out on purpose: stop, back, next, previous, page, percent and the secret power
// level commands. Their words are short, common in speech ("bag", "text", "star" is the mail command's star) and
// a wrong match changes state or ends the session. A missed "stop" costs nothing: the wake window times out.
const FUNNEL_COMMANDS = new Set<string>(['coding', 'email', 'chat', 'reader', 'ai', 'markets', 'hud', 'menu', 'recent',
  'commands', 'nextModule', 'previousModule', 'refresh']);

// heard -> the command word it stands for. Curated from Whisper's real mishearings and the docs/voice-commands.md
// tables; scripts/voice-mishearings.mjs proposes new rows from the local log and a human accepts them.
// "stop" is NOT an alias of "star" (or the other way round): "star this mail" -> "stop" was the cause of a closed
// session, see docs/voice-commands.md.
export const MISHEARING_ALIASES: readonly (readonly [heard: string, meant: string])[] = [
  ['chet', 'chat'], ['chad', 'chat'], ['check', 'chat'], ['jet', 'chat'], ['shat', 'chat'], ['chap', 'chat'], ['chats', 'chat'],
  ['eye', 'ai'], ['aye', 'ai'], ['ay', 'ai'],
  ['massaging', 'messaging'], ['messenging', 'messaging'], ['message in', 'messaging'], ['message', 'messages'],
  ['male', 'email'], ['mail', 'email'], ['e male', 'email'], ['a mail', 'email'], ['he mail', 'email'],
  ['cody', 'coding'], ['codding', 'coding'], ['coating', 'coding'], ['coat', 'code'],
  ['leader', 'reader'], ['reeder', 'reader'],
  ['market', 'markets'], ['markers', 'markets'], ['marquis', 'markets'],
  ['heart', 'hud'], ['hard', 'hud'], ['hood', 'hud'], ['hub', 'hud'],
  ['many', 'menu'], ['venue', 'menu'], ['resent', 'recent'], ['decent', 'recent'],
  ['previews module', 'previous module'], ['text module', 'next module'],
];

// The personal answers (jarvis-answers.ts, 2026-12-18) have fixed key words around a free name ("email from <name>"),
// so the whole-phrase repair above cannot apply. Their key words get their own table: a heard word (or two) becomes
// the key word, applied only to the words before the name, never to the name itself. Curated from Whisper's usual
// mishearings of these words; a sentence must still match the answer grammar afterwards.
export const ANSWER_MISHEARINGS: readonly (readonly [heard: string, meant: string])[] = [
  ['cloud', 'claude'], ['clod', 'claude'], ['clawed', 'claude'], ['claud', 'claude'], ['clyde', 'claude'], ['claudes', 'claude'],
  ['code x', 'codex'], ['codecs', 'codex'], ['co decks', 'codex'], ['codexes', 'codex'], ['code ex', 'codex'],
  ['usages', 'usage'], ['use age', 'usage'], ['you sage', 'usage'], ['useage', 'usage'], ['usag', 'usage'],
  ['ketch', 'catch'], ['cash', 'catch'], ['kitsch', 'catch'], ['catchme', 'catch me'], ['catch me app', 'catch me up'],
  ['catch me op', 'catch me up'], ['catch be up', 'catch me up'], ['catch my up', 'catch me up'],
  ['lettest', 'latest'], ['latests', 'latest'], ['late est', 'latest'], ['laters', 'latest'],
  ['e mail', 'email'], ['e mails', 'emails'], ['male', 'email'], ['mails', 'emails'], ['e male', 'email'], ['a mail', 'email'],
  ['he mail', 'email'], ['emil', 'email'], ['form', 'from'], ['frum', 'from'], ['frm', 'from'],
];

// "ask AI" (Eugene, 2026-12-18): the fixed prefix of the voice Ask AI, as Whisper writes it. Each entry is the heard words
// after punctuation is removed ("A.I." -> "a i"); the prefix must be exactly one of these, never a classifier's guess.
export const ASK_AI_PREFIXES: readonly string[] = ['ask ai', 'ask a i', 'ask a eye', 'ask hey i', 'ask hey eye', 'ask eye', 'ask aye',
  'ask ay', 'ask ay eye', 'asked ai', 'ask the ai'];

// The words of `phrase` (already wakePhrase-normalised) with ANSWER_MISHEARINGS applied, longest heard form first.
export function repairAnswerWords(phrase: string): string {
  let text = ` ${phrase} `;
  const ordered = [...ANSWER_MISHEARINGS].sort((a, b) => b[0].split(' ').length - a[0].split(' ').length);
  for (const [heard, meant] of ordered) text = text.replaceAll(` ${heard} `, ` ${meant} `);
  return text.trim().replace(/\s+/g, ' ');
}

// One consonant skeleton per word: ch/sh/j/dg -> X, ph -> f, soft and hard c, voiced -> voiceless stops (d t, g k, b p,
// z s, v f), repeats merged, vowels dropped after the first letter. "chat" "chet" "chad" "shat" "jet" -> Xt.
export function soundKey(word: string): string {
  return word.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]/g, '')
    .replace(/tch|ch|sh|dg|j/g, 'X').replace(/ph/g, 'f').replace(/ck/g, 'k').replace(/qu/g, 'kw')
    .replace(/c([iey])/g, 's$1').replace(/c/g, 'k').replace(/d/g, 't').replace(/g/g, 'k').replace(/b/g, 'p')
    .replace(/z/g, 's').replace(/v/g, 'f').replace(/([a-zX])\1+/g, '$1').replace(/(?!^)[aeiouy]/g, '');
}
const phraseKey = (phrase: string) => phrase.split(' ').map(soundKey).join('');

function editDistance(left: string, right: string) {
  let row = Array.from({ length: right.length + 1 }, (_, i) => i);
  for (let i = 0; i < left.length; i++) {
    const next = [i + 1];
    for (let j = 0; j < right.length; j++) {
      next.push(Math.min(row[j + 1] + 1, next[j] + 1, row[j] + Number(left[i] !== right[j])));
    }
    row = next;
  }
  return row[right.length];
}

export type FunnelMatch = { command: WakeCommandName; phrase: string; via: 'alias' | 'sound' };
export type FunnelResult = {
  // A command the funnel is sure of: the caller may run it (outside a follow-up window).
  match?: FunnelMatch;
  // A looser candidate phrase, given to Understanding as context: "ai chet (likely: ai chat)".
  hint?: string;
};

const wordsIn = (phrase: string, find: string) => (` ${phrase} `).includes(` ${find} `);
const replaceWords = (phrase: string, find: string, put: string) => (` ${phrase} `).replaceAll(` ${find} `, ` ${put} `).trim();

function viaAlias(phrase: string, allowed: ReadonlySet<string>): FunnelMatch | undefined {
  const applicable = MISHEARING_ALIASES.filter(([heard]) => wordsIn(phrase, heard));
  if (!applicable.length) return;
  const candidates = new Set<string>();
  // Each replacement alone, then all of them together ("open ai chet" has one slot; "open eye chet" has two).
  for (const [heard, meant] of applicable) candidates.add(replaceWords(phrase, heard, meant));
  candidates.add(applicable.reduce((text, [heard, meant]) => replaceWords(text, heard, meant), phrase));
  let found: FunnelMatch | undefined;
  for (const candidate of candidates) {
    if (candidate === phrase) continue;
    const command = matchWakeCommand(candidate);
    if (typeof command !== 'string' || !(command in WAKE_COMMANDS) || !FUNNEL_COMMANDS.has(command) || !allowed.has(command)) continue;
    // Two different commands from one utterance is a guess, not a correction.
    if (found && found.command !== command) return;
    found = { command: command as WakeCommandName, phrase: candidate, via: 'alias' };
  }
  return found;
}

// Best command by sound: the phrase key against every accepted phrase of every command valid here.
function bySound(phrase: string, allowed: ReadonlySet<string>) {
  const key = phraseKey(phrase);
  const best = new Map<string, { distance: number; phrase: string }>();
  for (const [name, aliases] of Object.entries(WAKE_COMMANDS)) {
    if (!FUNNEL_COMMANDS.has(name) || !allowed.has(name)) continue;
    for (const alias of aliases) {
      const target = phraseKey(alias);
      if (Math.abs(target.length - key.length) > 2) continue;
      const distance = editDistance(key, target);
      const prior = best.get(name);
      if (!prior || distance < prior.distance) best.set(name, { distance, phrase: alias });
    }
  }
  const ranked = [...best.entries()].sort((a, b) => a[1].distance - b[1].distance);
  return { key, ranked };
}

// text: the transcript as heard. allowed: the command ids valid on this screen (the Understanding screen's commands).
export function funnelTranscript(text: string, allowed: ReadonlySet<string>): FunnelResult {
  const phrase = wakePhrase(text);
  // Numbers, pages and percentages have their own correction (wakeNumberCorrection); a transcript that already matches
  // the grammar needs no funnel.
  if (!phrase || phrase.split(' ').length > 5 || /\d/.test(phrase) || matchWakeCommand(text) !== undefined) return {};
  const alias = viaAlias(phrase, allowed);
  if (alias) return { match: alias, hint: alias.phrase };
  const { key, ranked } = bySound(phrase, allowed);
  if (key.length < 3 || !ranked.length) return {};
  const [name, top] = ranked[0];
  const second = ranked[1]?.[1].distance ?? Infinity;
  // A clear winner: nobody else within the same distance. An exact key match always qualifies; one edit only on a
  // longer key, because on "Xt" (chat) one edit reaches "Xk" (check), "Xd" and many other short words.
  const sure = top.distance === 0 && second >= 1 || top.distance === 1 && key.length >= 5 && second >= 2;
  if (sure) return { match: { command: name as WakeCommandName, phrase: top.phrase, via: 'sound' }, hint: top.phrase };
  // Understanding context only: one or two edits, still a unique winner.
  if (key.length >= 4 && top.distance <= 2 && second > top.distance) return { hint: top.phrase };
  return {};
}

// The transcript Understanding sees when the funnel found a candidate (docs/voice-commands.md, "Speech errors").
export function withFunnelHint(heard: string, hint: string | undefined): string {
  return hint ? `${heard.trim()} (likely: ${hint})` : heard;
}
