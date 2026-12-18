// Search in Messaging (2026-12-18; Eugene: "that is how most chat apps work", a search field above the filter chips).
// This file is the part without the glasses and the phone: how a typed or spoken query finds chats. main.ts and the
// phone card load the chats and draw the result.
//
// Three ways in, one list of chats out:
//  1. Typed (Bluetooth keyboard, phone field): `filterTyped`. Plain and instant: every typed word is a part of a name
//     word (accents and case ignored, text-match.mjs), then the chats whose last message holds every word.
//  2. Spoken: `rankChats` + `decideSearch`. A phonetic key plus edit distance, per name word (first, last), because
//     speech-to-text gets names wrong in ways spelling does not predict (Veronika / Veronica, Jon / John,
//     Aiden / Eiden). One clear winner opens the filtered list on it; several close names become a numbered list.
//  3. Spelled out (`parseSpelled`, "veronika with a K", "eiden spelled E-I-D-E-N", "E I D E N", "double L"): parsed
//     with fixed rules, no model. The spelled form replaces the fuzzy query and must match a name word exactly
//     (`filterSpelled`): as a prefix or as the whole word.
// Everything here is deterministic and dependency-free; the thresholds are named constants so a test can pin them.
import { foldText, matchesWords, queryWords } from './text-match.mjs';

// The part of a chat the search reads. `last` is the last message's text where the bridge or Chesly sends it
// (bridge: only for watch and Even Agent lists, beeper.mjs `last`); a list without it is searched by name only.
export type SearchChat = { id: string; title: string; last?: string };

// A name word or a query word shorter than this has no phonetic key worth comparing (a key of one letter matches a
// third of all names).
const MIN_KEY = 2;
// A name word is a match for a query word from this similarity up; below it the word does not match at all.
export const WORD_MIN = 0.7;
// Names whose score lies within this of the best are "close": the user must pick between them.
export const CLOSE_MARGIN = 0.15;
// The most choices the glasses show in the numbered list (one screen, one digit each).
export const MAX_CHOICES = 5;

// The words of a chat's name: folded, letters and digits only ("Veronika K. (work)" -> veronika, k, work).
export function nameWords(name: string): string[] {
  return foldText(name).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
}

// Levenshtein distance (insert, delete, replace), two rows.
export function editDistance(left: string, right: string): number {
  const a = Array.from(left), b = Array.from(right);
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 0; i < a.length; i++) {
    const next = [i + 1];
    for (let j = 0; j < b.length; j++) next.push(Math.min(row[j + 1] + 1, next[j] + 1, row[j] + Number(a[i] !== b[j])));
    row = next;
  }
  return row[b.length];
}

// A phonetic key: a simplified Metaphone (the English rules of Double Metaphone's primary code that matter for first
// names), written for this file because the repo takes no phonetic package. What it does, in order:
//  - the start: kn gn pn -> n, wr -> r, wh -> w, x -> s, chr -> kr; any vowel -> 'A' (so Aiden and Eiden start alike);
//  - letter groups: tch ch sh -> X, ph -> f, gh (not at the start) -> nothing, ck -> k, th -> t, dg -> j, qu -> kw,
//    c before e i y -> s, else k, g before e i y -> j, x -> ks;
//  - voicing is merged (b p, d t, g k, v f, z s), because speech-to-text swaps those most;
//  - h after the first letter, and every vowel and w y after the first letter, are dropped; doubled letters merge.
// Veronika, Veronica -> frnk; Jon, John -> jn; Aiden, Eiden -> Atn; Catherine, Kathryn, Katherine -> ktrn.
// A word with no Latin letters (Chinese, Korean, Japanese names) is its own key: those names match by spelling only.
export function phoneticKey(word: string): string {
  const folded = foldText(word);
  let w = folded.replace(/[^a-z]/g, '');
  if (!w) return folded.replace(/\s+/g, '');
  w = w.replace(/^(?:kn|gn|pn)/, 'n').replace(/^wr/, 'r').replace(/^wh/, 'w').replace(/^x/, 's').replace(/^chr/, 'kr')
    .replace(/^[aeiou]/, 'A');
  w = w.replace(/tch|ch|sh/g, 'X').replace(/ph/g, 'f').replace(/(?<=.)gh/g, '').replace(/ck/g, 'k').replace(/th/g, 't')
    .replace(/dg/g, 'j').replace(/qu/g, 'kw').replace(/q/g, 'k').replace(/x/g, 'ks')
    .replace(/c(?=[eiy])/g, 's').replace(/c/g, 'k').replace(/g(?=[eiy])/g, 'j')
    .replace(/b/g, 'p').replace(/d/g, 't').replace(/g/g, 'k').replace(/v/g, 'f').replace(/z/g, 's');
  // The first letter stays; later h, vowels, w and y go.
  w = w[0] + w.slice(1).replace(/[hwyaeiou]/g, '');
  return w.replace(/(.)\1+/g, '$1');
}

// How well one query word matches one name word, 0 to 1 (0: not at all, below WORD_MIN counts as 0 to the caller).
//  1.00  the same word
//  0.95  the query is the start of the name word ("vero" for Veronika), two letters or more
//  0.90  the same phonetic key (minus 0.02 per letter of spelling distance, so the exact spelling ranks first)
//  0.80  the query's key is the start of the name word's key, three characters or more ("veron")
//  0.70  keys one edit apart on keys of four characters or more (a dropped or added consonant)
//  0.6+  spelling alone: 1 - distance / length, from 0.75 up, scaled to at most 0.85
export function wordSimilarity(query: string, name: string): number {
  if (!query || !name) return 0;
  if (query === name) return 1;
  if (query.length >= 2 && name.startsWith(query)) return 0.95;
  const queryKey = phoneticKey(query), nameKey = phoneticKey(name);
  let best = 0;
  if (queryKey.length >= MIN_KEY && queryKey === nameKey) best = 0.9 - 0.02 * Math.min(editDistance(query, name), 5);
  else if (queryKey.length >= 3 && nameKey.startsWith(queryKey)) best = 0.8;
  else if (queryKey.length >= 4 && nameKey.length >= 4 && editDistance(queryKey, nameKey) === 1) best = 0.7;
  const spelling = 1 - editDistance(query, name) / Math.max(query.length, name.length);
  if (spelling >= 0.75) best = Math.max(best, spelling * 0.85);
  return best;
}

// The score of a whole name for a whole query, 0 to 1: every query word must match some name word (each name word is
// used once), and the score is the mean. Multi-word queries ("veronika k") thus need both parts.
export function nameScore(query: string, name: string): number {
  const wanted = nameWords(query);
  const words = nameWords(name);
  if (!wanted.length || !words.length) return 0;
  const free = [...words];
  let total = 0;
  for (const word of wanted) {
    let best = 0, at = -1;
    free.forEach((candidate, i) => {
      const score = wordSimilarity(word, candidate);
      if (score > best) { best = score; at = i; }
    });
    if (best < WORD_MIN) return 0;
    free.splice(at, 1);
    total += best;
  }
  return total / wanted.length;
}

export type ChatMatch<T extends SearchChat = SearchChat> = { item: T; score: number; via: 'name' | 'text' };

// Chats ranked for a spoken query: names by score (ties keep the list's order, newest first), then chats whose last
// message holds every query word (score 0.5, list order). A chat that matches by name is not listed twice.
export function rankChats<T extends SearchChat>(query: string, chats: readonly T[]): ChatMatch<T>[] {
  const named: ChatMatch<T>[] = [];
  const texted: ChatMatch<T>[] = [];
  const words = queryWords(query);
  for (const item of chats) {
    const score = nameScore(query, item.title);
    if (score >= WORD_MIN) named.push({ item, score, via: 'name' });
    else if (item.last && words.length && matchesWords(item.last, words)) texted.push({ item, score: 0.5, via: 'text' });
  }
  // Array.prototype.sort is stable: equal scores keep the list's order.
  return [...named.sort((a, b) => b.score - a.score), ...texted];
}

// What a spoken query does next.
export type SearchOutcome<T extends SearchChat = SearchChat> =
  | { kind: 'none' }
  // One clear chat: the list filtered on it.
  | { kind: 'one'; item: T }
  // Several chats the name could mean: a numbered list of at most MAX_CHOICES, `extra` more not shown.
  | { kind: 'choose'; choices: T[]; extra: number }
  // No name matches but last messages do: the list of those chats.
  | { kind: 'texts'; items: T[] };

export function decideSearch<T extends SearchChat>(ranked: readonly ChatMatch<T>[]): SearchOutcome<T> {
  const names = ranked.filter(match => match.via === 'name');
  if (!names.length) {
    const texts = ranked.map(match => match.item);
    return texts.length ? { kind: 'texts', items: texts } : { kind: 'none' };
  }
  const close = names.filter(match => names[0].score - match.score <= CLOSE_MARGIN);
  if (close.length === 1) return { kind: 'one', item: close[0].item };
  return { kind: 'choose', choices: close.slice(0, MAX_CHOICES).map(match => match.item), extra: Math.max(0, close.length - MAX_CHOICES) };
}

// Typed search: chats whose name holds every typed word (a part of a name word, so "ver" finds Veronika), then chats
// whose last message holds every word. List order inside each group. An empty query keeps every chat.
export function filterTyped<T extends SearchChat>(query: string, chats: readonly T[]): T[] {
  const words = queryWords(query);
  if (!words.length) return [...chats];
  const named: T[] = [], texted: T[] = [];
  for (const chat of chats) {
    if (matchesWords(chat.title, words)) named.push(chat);
    else if (chat.last && matchesWords(chat.last, words)) texted.push(chat);
  }
  return [...named, ...texted];
}

// ---- Spelled-out names ----

export type SpelledQuery = { text: string; via: 'letters' | 'with-letter' };

// Letters that sound alike: "with a K" turns the heard c into k. Each group lists the spellings of one sound.
const LETTER_GROUPS = ['ckq', 'szc', 'jg', 'fv', 'iy', 'td'];
const LETTER_NAMES: Record<string, string> = { ay: 'a', bee: 'b', see: 'c', sea: 'c', dee: 'd', eff: 'f', gee: 'g', aitch: 'h', eye: 'i', jay: 'j',
  kay: 'k', ell: 'l', el: 'l', em: 'm', en: 'n', oh: 'o', pee: 'p', cue: 'q', queue: 'q', are: 'r', ess: 's', tee: 't', vee: 'v',
  ex: 'x', why: 'y', zee: 'z', zed: 'z' };
const SPELL_FILLER = /^(?:search(?:ing)?|find|look|for|it'?s|it|is|that'?s|the|name|called|spelled|spelt|spelling|spell|as|chat|with)$/;

// The letters of a spelled phrase, or null when the phrase is not entirely letters. Tokens: a single letter, a letter
// name from LETTER_NAMES (only after "double" or beside a single letter), "double X" (two of X), "space" (a word
// break), and the separators dash, hyphen, dot, comma (dropped). At least two letters, or it is a word, not a spelling.
function lettersOf(tokens: string[]): string | null {
  let text = '', letters = 0;
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    if (/^(?:dash|hyphen|dot|period|comma|and)$/.test(token)) continue;
    if (token === 'space' || token === 'gap') { text += ' '; continue; }
    if (token === 'double' || token === 'twice') {
      const next = tokens[++i];
      const letter = next && (/^[a-z]$/.test(next) ? next : LETTER_NAMES[next]);
      if (!letter) return null;
      text += letter + letter;
      letters += 2;
      continue;
    }
    if (/^[a-z]$/.test(token)) { text += token; letters++; continue; }
    // A letter name ("kay", "ess") counts only inside a phrase that is otherwise letters.
    if (LETTER_NAMES[token] && tokens.some(other => /^[a-z]$/.test(other) || other === 'double')) { text += LETTER_NAMES[token]; letters++; continue; }
    return null;
  }
  return letters >= 2 ? text.replace(/\s+/g, ' ').trim() : null;
}

// Replace the last letter of `word` that sounds like `letter` with it: "veronica" + k -> "veronika". A word that
// already has the letter stays; a word with no letter of that sound stays too (the user's word is the best guess).
export function applyLetter(word: string, letter: string): string {
  if (word.includes(letter)) return word;
  const group = LETTER_GROUPS.find(letters => letters.includes(letter));
  if (!group) return word;
  for (let i = word.length - 1; i >= 0; i--) if (group.includes(word[i])) return word.slice(0, i) + letter + word.slice(i + 1);
  return word;
}

// A spoken query as the user spelled it, or null when it is a plain name to match by sound.
//   "E I D E N" · "e-i-d-e-n" · "E.I.D.E.N." · "j dash o dash h dash n" · "e double l a" · "j o h n space s m i t h"
//   "eiden spelled E-I-D-E-N" · "spell it E I D E N" (the heard word before "spelled" is dropped: the letters rule)
//   "veronika with a K" · "veronica with a k" (the letter replaces the one that sounds like it)
export function parseSpelled(transcript: string): SpelledQuery | null {
  const raw = foldText(transcript).replace(/[“”"'`]+$/g, '').replace(/[.!?;:]+\s*$/, '');
  if (!raw.trim()) return null;
  // "<word> with a/an <letter>": a letter correction.
  const withLetter = /^(?:search(?:ing)? for |find |look for )?([\p{L}][\p{L}' -]*?)\s+with\s+(?:a|an|the)\s+([a-z])(?:\s+(?:in it|at the end|in the middle|at the start))?$/u.exec(raw.trim());
  if (withLetter) {
    const words = withLetter[1].trim().split(/\s+/);
    // The correction applies to the last word of the heard name.
    words[words.length - 1] = applyLetter(words[words.length - 1].replace(/[^a-z]/g, ''), withLetter[2]);
    return { text: words.join(' '), via: 'with-letter' };
  }
  // Letters: separators become spaces; dots and hyphens split single letters apart.
  const tokens = raw.replace(/[.,\-–—_/]+/g, ' ').split(/\s+/).filter(Boolean);
  // "<word(s)> spelled <letters>": only what follows the spelling word counts.
  const spelledAt = tokens.findIndex(token => /^(?:spelled|spelt|spelling|spell)$/.test(token));
  const tail = spelledAt >= 0 ? tokens.slice(spelledAt + 1).filter(token => !/^(?:it|as|is|that|like|this)$/.test(token)) : tokens;
  const body = spelledAt >= 0 ? tail : tail.filter(token => !SPELL_FILLER.test(token) || /^[a-z]$/.test(token));
  const text = lettersOf(body);
  if (text) return { text, via: 'letters' };
  return null;
}

// Spelled search: every spelled word must be the start of a name word or the whole name word, in order of the name,
// accents and case ignored. "eiden" finds "Eiden R" and "Eidenberg", not "Aiden".
export function filterSpelled<T extends SearchChat>(spelled: string, chats: readonly T[]): T[] {
  const wanted = nameWords(spelled);
  if (!wanted.length) return [];
  return chats.filter(chat => {
    const words = nameWords(chat.title);
    let from = 0;
    for (const word of wanted) {
      const at = words.findIndex((candidate, i) => i >= from && candidate.startsWith(word));
      if (at < 0) return false;
      from = at + 1;
    }
    return true;
  });
}

// ---- Picking from the numbered list by voice ----

// Number words by language: the digits 1 to 9 in English, German, Spanish, French, Italian, Japanese, Korean and
// Chinese (simplified and traditional share these). A word is what a transcript holds after case folding.
const NUMBER_WORDS: Record<string, number> = {};
const addNumbers = (words: string[]) => words.forEach((list, i) => list.split('|').forEach(word => { NUMBER_WORDS[word] = i + 1; }));
addNumbers(['one|first|won', 'two|second|to|too', 'three|third', 'four|fourth|for', 'five|fifth', 'six|sixth', 'seven|seventh', 'eight|eighth|ate', 'nine|ninth']);
addNumbers(['eins|ein|eine|erste|erster', 'zwei|zweite|zweiter', 'drei|dritte|dritter', 'vier|vierte|vierter', 'fünf|funf|fünfte|fuenf', 'sechs|sechste', 'sieben|siebte', 'acht|achte', 'neun|neunte']);
addNumbers(['uno|una|primero|primera', 'dos|segundo|segunda', 'tres|tercero|tercera', 'cuatro|cuarto|cuarta', 'cinco|quinto|quinta', 'seis|sexto', 'siete|séptimo|septimo', 'ocho|octavo', 'nueve|noveno']);
addNumbers(['un|une|premier|première|premiere', 'deux|deuxième|deuxieme|second', 'trois|troisième|troisieme', 'quatre|quatrième|quatrieme', 'cinq|cinquième|cinquieme', 'six|sixième|sixieme', 'sept|septième|septieme', 'huit|huitième|huitieme', 'neuf|neuvième|neuvieme']);
addNumbers(['uno|primo|prima', 'due|secondo|seconda', 'tre|terzo|terza', 'quattro|quarto|quarta', 'cinque|quinto|quinta', 'sei|sesto', 'sette|settimo', 'otto|ottavo', 'nove|nono']);
addNumbers(['一|いち|イチ|1番|一番', '二|に|ニ|2番|二番', '三|さん|サン|3番|三番', '四|よん|し|ヨン|4番|四番', '五|ご|ゴ|5番|五番', '六|ろく|ロク|6番|六番', '七|なな|しち|ナナ|7番|七番', '八|はち|ハチ|8番|八番', '九|きゅう|く|キュー|9番|九番']);
addNumbers(['하나|한|일|일번', '둘|두|이|이번', '셋|세|삼|삼번', '넷|네|사|사번', '다섯|오|오번', '여섯|육|육번', '일곱|칠|칠번', '여덟|팔|팔번', '아홉|구|구번']);
addNumbers(['一|壹|第一|一个|一號|一号', '二|貳|两|兩|第二|二个|二號|二号', '三|參|叁|第三|三个|三號|三号', '四|肆|第四|四个|四號|四号', '五|伍|第五|五个|五號|五号', '六|陸|陆|第六|六个|六號|六号', '七|柒|第七|七个|七號|七号', '八|捌|第八|八个|八號|八号', '九|玖|第九|九个|九號|九号']);

// A spoken or typed choice from the numbered list: "one", "1", "number two", "Nr. 3", "numéro quatre", "三番", "第二".
// Returns 1..max, or null when the text is not a number in range. Digits in any script (full width too) count.
export function parseChoiceNumber(text: string, max = MAX_CHOICES): number | null {
  const cleaned = text.normalize('NFKC').toLowerCase().trim()
    .replace(/[.!?,;:。！？、]+$/u, '')
    .replace(/^(?:option|number|no\.?|nr\.?|nummer|número|numero|numéro|opción|opcion|choice|choose|select|pick|take|go to|the|番号|번호)\s*/u, '')
    .replace(/\s*(?:please|bitte|por favor|s'il vous plaît|per favore|お願いします|ください|주세요|번째)$/u, '')
    .replace(/\s+/g, ' ').trim();
  const value = /^[1-9]$/.test(cleaned) ? Number(cleaned) : NUMBER_WORDS[cleaned];
  return value !== undefined && value >= 1 && value <= max ? value : null;
}
