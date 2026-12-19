// The voice assistant's name and wake phrase: ONE setting used by every user-visible string (Eugene, 2026-12-18:
// "all the instances of the [wake word] should be a parameter ... maximum # of characters for mono space or width for
// proportional text, otherwise ... '...'"). The default is Krakora / "Okay Krakora" (TODOS.md, "Replace the Hey
// Jarvis wake word"); the old Hey Jarvis model was CC BY-NC-SA and JARVIS is a third-party trademark, so HUD Desk
// never ships it. A power user who loads a custom wake-word model (Settings, advanced) sets its spoken phrase and the
// name shown with it.
//
// Dictionaries write {name} and {phrase}; i18n.t() fills them from here. The name is capped at ASSISTANT_NAME_MAX
// characters when saved; where even that does not fit (a narrow slot, a wide pixel font), fitName() cuts it by
// measured width and ends it with '…'.

export const DEFAULT_ASSISTANT_NAME = 'Krakora';
export const DEFAULT_WAKE_PHRASE = 'Okay Krakora';
// About 12 characters (Eugene, 2026-12-18). Counted in code points, so one CJK character is one.
export const ASSISTANT_NAME_MAX = 12;
// A spoken phrase is a few words; 32 characters holds "Hey Computer Assistant" with room to spare.
export const WAKE_PHRASE_MAX = 32;
const ELLIPSIS = '…';

// Mishearings Whisper writes for "Krakora" (kra-KOR-a), so "Okay Krakora, next" still reads as "next". Listed by
// sound, not from a measured corpus: add a form when a log shows it. "cora" alone is the tail Whisper keeps when the
// first syllable is lost ("okay cora"). The funnel (voice-funnel.ts) handles commands; this list handles the wake
// words in front of a command.
export const KRAKORA_MISHEARINGS = [
  'krakora', 'kracora', 'cracora', 'crakora', 'krakkora', 'karakora', 'kra kora', 'cra kora', 'krakoa', 'kracoa',
  'krakowa', 'krakow a', 'krakow', 'crack ora', 'crackora', 'crocora', 'croquora', 'krokora', 'cora', 'korra', 'kora',
] as const;
// Migration: a user who says the old wake word in front of a command (or a saved custom model that still answers to
// it) keeps working. These forms are only stripped from a transcript; nothing shows or ships the old name.
const LEGACY_NAMES = ['jarvis', 'jervis', 'jarvas', 'jarves', 'javis', 'jarvus'] as const;
// Words Whisper puts in front of a name: "Hey", "Hi", "OK", "Okay", "Oh", "Yo", "A".
const LEAD_WORDS = ['hey', 'hi', 'hay', 'ok', 'okay', 'oh', 'yo', 'a'] as const;

export type AssistantIdentity = { name: string; phrase: string };

// Characters a name may not hold: markup (the phone fills data-i18n text through innerHTML), braces (the i18n
// placeholders), backticks, and control/format characters. Everything else, any script, is kept.
const UNSAFE = /[<>&"'`{}\\\p{Cc}\p{Cf}]/gu;

function clip(text: string, max: number): string {
  return Array.from(text).slice(0, max).join('').trim();
}

// A saved or typed name to the one used: unsafe characters removed, spaces collapsed, at most ASSISTANT_NAME_MAX
// characters; empty or unusable gives the default.
export function cleanAssistantName(raw: unknown): string {
  if (typeof raw !== 'string') return DEFAULT_ASSISTANT_NAME;
  const name = clip(raw.normalize('NFKC').replace(UNSAFE, ' ').replace(/\s+/g, ' ').trim(), ASSISTANT_NAME_MAX);
  return /[\p{L}\p{N}]/u.test(name) ? name : DEFAULT_ASSISTANT_NAME;
}

// A wake phrase: letters, digits, spaces, apostrophes and hyphens (what a speech model can be trained to hear), at
// most WAKE_PHRASE_MAX characters; empty gives the default.
export function cleanWakePhrase(raw: unknown): string {
  if (typeof raw !== 'string') return DEFAULT_WAKE_PHRASE;
  const phrase = clip(raw.normalize('NFKC').replace(/[^\p{L}\p{N}' -]/gu, ' ').replace(/\s+/g, ' ').trim(), WAKE_PHRASE_MAX);
  return /[\p{L}\p{N}]/u.test(phrase) ? phrase : DEFAULT_WAKE_PHRASE;
}

let current: AssistantIdentity = { name: DEFAULT_ASSISTANT_NAME, phrase: DEFAULT_WAKE_PHRASE };
let pattern: { key: string; source: string } | undefined;

export function setAssistantIdentity(identity: Partial<AssistantIdentity>): AssistantIdentity {
  current = { name: cleanAssistantName(identity.name ?? current.name), phrase: cleanWakePhrase(identity.phrase ?? current.phrase) };
  return current;
}
export const assistantIdentity = (): AssistantIdentity => current;
export const assistantName = (): string => current.name;
export const wakePhraseText = (): string => current.phrase;
// The glasses' heading form: upper case where the script has case ("KRAKORA"); other scripts unchanged.
export const assistantLabel = (): string => current.name.toLocaleUpperCase('en');

export type Measure = (text: string) => number;

// The name, or the longest start of it that fits maxPx followed by '…'. A monospace font's measure counts cells, so
// the same call is the "maximum number of characters" rule there and the width rule in a proportional font.
export function fitName(name: string, maxPx: number, measure: Measure): string {
  if (measure(name) <= maxPx) return name;
  const chars = Array.from(name);
  for (let n = chars.length - 1; n > 0; n--) {
    const cut = chars.slice(0, n).join('').trimEnd() + ELLIPSIS;
    if (measure(cut) <= maxPx) return cut;
  }
  return measure(ELLIPSIS) <= maxPx ? ELLIPSIS : '';
}

// A label that holds the name ("Krakora standby", "KRAKORA · Usage"): when it is too wide, the NAME is shortened
// with '…' and the other words stay whole ("Bartholo… standby"), so the label keeps its meaning. A label without the
// name, or one where even '…' for the name does not fit, is cut at the end with '…'. name defaults to the current
// name; its upper-case form is found too.
export function fitWithName(text: string, maxPx: number, measure: Measure, name = current.name): string {
  if (measure(text) <= maxPx) return text;
  const forms = [name, name.toLocaleUpperCase('en')];
  const form = forms.find(candidate => candidate && text.includes(candidate));
  if (form) {
    const at = text.indexOf(form);
    const before = text.slice(0, at), after = text.slice(at + form.length);
    const room = maxPx - measure(before + after);
    const fitted = room > 0 ? fitName(form, room, measure) : '';
    if (fitted && measure(before + fitted + after) <= maxPx) return before + fitted + after;
  }
  return fitName(text, maxPx, measure);
}

// Lower-case words as the matcher sees them (wake-word.ts plainPhrase: a-z, 0-9 and spaces).
const plain = (text: string) => text.normalize('NFKC').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// The regular-expression source (no anchors, words separated by single spaces) for the wake words at the start of a
// plain transcript: an optional lead word, then the configured phrase, its last word alone, the display name, the
// Krakora mishearings (the default model) or the legacy names, each optionally followed by "s" ("Krakora's").
export function wakeWordsSource(): string {
  const key = `${current.name}\n${current.phrase}`;
  if (pattern?.key === key) return pattern.source;
  const phraseWords = plain(current.phrase).split(' ').filter(Boolean);
  const leads = new Set<string>([...LEAD_WORDS, ...phraseWords.slice(0, -1)]);
  const names = new Set<string>([phraseWords.join(' '), phraseWords.at(-1) ?? '', plain(current.name),
    ...KRAKORA_MISHEARINGS, ...LEGACY_NAMES].filter(Boolean));
  // Longest first, so "krakow a" wins over "krakow" and the whole phrase over its last word.
  const byLength = (a: string, b: string) => b.length - a.length;
  const lead = [...leads].sort(byLength).map(escape).join('|');
  const name = [...names].sort(byLength).map(escape).join('|');
  const source = `(?:(?:${lead}) )?(?:${name})${POSSESSIVE}`;
  pattern = { key, source };
  return source;
}
// "Krakora's" after punctuation is removed ("krakora s").
const POSSESSIVE = '(?: s)?';

// The same words with `separator` (a regular-expression source) between them, for a transcript that still has its
// punctuation ("Okay, Krakora! next").
// possessive: the source for an optional "'s" in such a transcript.
export function wakeWordsSourceWith(separator: string, possessive = "(?:'s)?"): string {
  const source = wakeWordsSource();
  return source.slice(0, -POSSESSIVE.length).replaceAll(' ', separator) + possessive;
}

// A custom wake-word model (Settings, advanced; Eugene, 2026-12-18: "power users may load their own wake-word model
// file"): an openWakeWord classifier .onnx on the PC that runs the bridge, the phrase it was trained on, and its
// detection threshold. The bridge loads it instead of the built-in Okay Krakora model (bridge/wake-word.mjs).
export type WakeModelChoice = { path: string; phrase: string; threshold: number };
export const WAKE_MODEL_THRESHOLD_DEFAULT = 0.5;
export const WAKE_MODEL_PATH_MAX = 400;

// An absolute Windows ("C:\...", "\\server\share\...") or POSIX path ending in .onnx, no control characters.
export function isWakeModelPath(path: string): boolean {
  return path.length <= WAKE_MODEL_PATH_MAX && !/[\p{Cc}\p{Cf}]/u.test(path) && /\.onnx$/i.test(path)
    && (/^[A-Za-z]:[\\/]/.test(path) || /^\\\\[^\\]+\\/.test(path) || path.startsWith('/'));
}

export function clampWakeThreshold(value: unknown): number {
  const number = typeof value === 'number' ? value : typeof value === 'string' ? Number(value.replace(',', '.')) : NaN;
  return Number.isFinite(number) ? Math.min(0.99, Math.max(0.3, Math.round(number * 100) / 100)) : WAKE_MODEL_THRESHOLD_DEFAULT;
}

// A saved choice (JSON) to the model used: null for the built-in model (nothing saved, unreadable, or an empty or
// invalid path). The phrase defaults to the built-in one, so a model with no phrase still shows a usable label.
export function parseWakeModel(saved: string | null | undefined): WakeModelChoice | null {
  if (!saved) return null;
  try {
    const value = JSON.parse(saved) as Partial<Record<keyof WakeModelChoice, unknown>>;
    const path = typeof value.path === 'string' ? value.path.trim() : '';
    if (!isWakeModelPath(path)) return null;
    return { path, phrase: cleanWakePhrase(value.phrase), threshold: clampWakeThreshold(value.threshold) };
  } catch {
    return null;
  }
}
