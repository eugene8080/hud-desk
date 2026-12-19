// "Okay Krakora, ask AI" (Eugene approved, 2026-12-18, after the personal answers):
//   1. "ask AI" (also "open Ask AI"): navigation. Opens the screen's existing Ask AI, the precise instrument (tap and hold
//      to talk, cancel or re-record, model choice).
//   2. "ask AI <words>" / "ask AI to <words>": one voice prompt. Opens Ask AI for the screen with <words> as the prompt
//      and sends it after a 3 s window in which a tap on Cancel or a double tap stops it (main.ts confirmAskAiPrompt).
// The fixed prefix must match exactly (its Whisper mishearings are listed in voice-funnel.ts ASK_AI_PREFIXES); a
// classifier never guesses into AI. The prompt keeps the words as heard (case and punctuation), minus the wake word.
import { ASK_AI_PREFIXES } from './voice-funnel';
import { wakePhrase } from './wake-word';
import { wakeWordsSourceWith } from './assistant-name';

export type AskAiCommand = { prompt?: string };
// The phrases the '?' voice page and the phone card show.
export const ASK_AI_PHRASES = { open: 'ask ai', prompt: 'ask ai <words>' } as const;
// The longest prompt sent (a spoken sentence is far shorter; this bounds a runaway transcript).
export const ASK_AI_PROMPT_MAX = 500;

// The prefix in the transcript as written: the wake words ("Okay Krakora,", assistant-name.ts), "please", "open", then
// one of ASK_AI_PREFIXES with any punctuation or spaces between its words ("Ask A.I.", "ask a eye"), then an optional
// "to" or a colon. Built per call: the wake words follow the name setting.
const ASK = ASK_AI_PREFIXES
  .map(prefix => prefix.split(' ').map(word => word === 'i' ? String.raw`i\.?` : word === 'ai' ? String.raw`a\.?\s*i\.?` : word).join(String.raw`[\s,.]*`))
  .join('|');
function prefixRegex(): RegExp {
  const wake = wakeWordsSourceWith(String.raw`[\s,.!?]+`) + String.raw`[\s,.!?:;-]*`;
  return new RegExp(String.raw`^\s*(?:${wake})*(?:please[\s,]+)?(?:open[\s,]+)?(?:${ASK})(?![a-z])[\s,.:;!?-]*(?:to\s+)?`, 'i');
}

export function matchAskAi(text: string): AskAiCommand | undefined {
  const phrase = wakePhrase(text).replace(/^open /, '');
  // The normalised phrase decides; the original text gives the prompt's words.
  const words = phrase.split(' ');
  const prefix = ASK_AI_PREFIXES.find(candidate => words.slice(0, candidate.split(' ').length).join(' ') === candidate);
  if (!prefix) return;
  const original = text.normalize('NFKC');
  const match = prefixRegex().exec(original);
  const rest = match ? original.slice(match[0].length) : words.slice(prefix.split(' ').length).join(' ');
  const prompt = rest.replace(/[\p{Cc}\p{Cf}]/gu, ' ').replace(/\s+/g, ' ').trim().replace(/^to\s+/i, '');
  // Only punctuation left: the bare command.
  if (!/[\p{L}\p{N}]/u.test(prompt)) return {};
  return { prompt: prompt.slice(0, ASK_AI_PROMPT_MAX) };
}
