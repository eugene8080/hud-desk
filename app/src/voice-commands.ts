// The '?' page, page 2: the voice commands (Eugene, 2026-12-15: "add to the '?' menu on a second page the hey
// JARVIS and even AI commands"). Same row format as keysAll ('# Heading', 'label<TAB>phrase'), drawn by
// fine-text.ts renderKeysPage in two columns.
//
// One section headed by the wake phrase (the name setting, assistant-name.ts; Eugene, 2026-12-18: "why are there 2
// jarvis sections"), with two sub-labels ('## '): "Go to" (navigation and Ask AI) and "Answers" (usage, catch up,
// email from, latest from). The Hey Even pilot is never listed (same day); bridge/even-agent.mjs is unchanged.
//
// Drift guard: the phrases come from wake-word.ts's WAKE_COMMANDS table (the first alias of each command, the one the
// parser matches exactly) and WAKE_NUMBER_PHRASES; only the left-hand labels are translated (voiceJarvisRows, one
// line per id of VOICE_JARVIS_ORDER). tests/voice-commands.test.mjs fails when a parser command has no row here, and
// still runs every EVEN_PHRASES entry through bridge/even-agent.mjs evenIntent.
//
// Both recognisers are English only (the wake word matcher reads English words; the Even agent's patterns are
// English), so the spoken phrases stay English in every language.
import { WAKE_COMMANDS, WAKE_NUMBER_PHRASES, type WakeCommandName } from './wake-word';
import { JARVIS_ANSWER_ORDER, JARVIS_ANSWER_PHRASES } from './jarvis-answers';
import { ASK_AI_PHRASES } from './jarvis-ask-ai';
import { wakePhraseText } from './assistant-name';
import { t } from './i18n';

export type VoiceJarvisId = WakeCommandName | keyof typeof WAKE_NUMBER_PHRASES;

// Row order on the page: the numbered forms first (they work on every screen), then movement, the modules, the
// page actions and the window's end. Every WAKE_COMMANDS key appears exactly once. Navigation only since 2026-12-16
// (docs/jarvis-navigation.md): no stock lookups, mail actions or new chat.
export const VOICE_JARVIS_ORDER: readonly VoiceJarvisId[] = [
  'select', 'page', 'percent', 'next', 'previous', 'back', 'hud',
  'coding', 'email', 'chat', 'reader', 'ai', 'markets', 'nextModule', 'previousModule',
  'refresh', 'menu', 'recent', 'commands', 'stop',
];

// Hey Even (the private Even AI custom-agent pilot, bridge/even-agent.mjs, docs/even-agent.md). Each phrase is one
// that evenIntent recognises; '<name>' stands for a chat title or a Gmail sender. Not shown on the page since
// 2026-12-18; kept as the test's list of what the pilot understands.
export const EVEN_PHRASES: readonly string[] = [
  'are you connected',
  'catch me up on messages',
  'anything from <name>',
  'what did <name> and I last say',
  'any new email',
  'emails from <name>',
  'and from <name>',
];

// More aliases shown after the first, joined by ' · ' as the number row is. 'exit' on the back row (Eugene,
// 2026-12-16: "when i enter the voice commands menu with jarvis, there doesn't seem to be a way to exit from there
// with a voice command?"): back, go back, exit, close and cancel all leave a page.
const SHOWN_ALIASES: Partial<Record<WakeCommandName, readonly string[]>> = { back: ['exit'] };

// The spoken phrase for one Jarvis row: the parser's own first alias (and SHOWN_ALIASES), or the numbered form.
export function jarvisPhrase(id: VoiceJarvisId): string {
  if (id in WAKE_NUMBER_PHRASES) return WAKE_NUMBER_PHRASES[id as keyof typeof WAKE_NUMBER_PHRASES];
  const name = id as WakeCommandName;
  return [WAKE_COMMANDS[name][0], ...SHOWN_ALIASES[name] ?? []].join(' · ');
}

// The rows of page 2: '# <wake phrase>', then '## Go to' with the navigation and Ask AI rows, then '## Answers'.
export function voiceCommandRows(): string[] {
  const labels = t('voiceJarvisRows').split('\n');
  // A dictionary with a missing or extra line would put labels beside the wrong phrases: refuse to guess.
  if (labels.length !== VOICE_JARVIS_ORDER.length) {
    throw new Error(`voiceJarvisRows has ${labels.length} lines; the page needs ${VOICE_JARVIS_ORDER.length}.`);
  }
  const rows = [`# ${wakePhraseText()}`, `## ${t('voiceGoToHeading')}`,
    ...VOICE_JARVIS_ORDER.map((id, i) => `${labels[i]}\t${jarvisPhrase(id)}`)];
  // "ask AI" and "ask AI <words>" (jarvis-ask-ai.ts, 2026-12-18): the screen's Ask AI, at the end of the navigation rows.
  const ask = t('voiceAskAiRows').split('\n');
  if (ask.length !== 2) throw new Error(`voiceAskAiRows has ${ask.length} lines; the page needs 2.`);
  rows.push(`${ask[0]}\t${ASK_AI_PHRASES.open}`, `${ask[1]}\t${ASK_AI_PHRASES.prompt}`);
  // The personal answers (jarvis-answers.ts, 2026-12-18): fixed phrases, no AI. Labels translated, phrases English.
  const answers = t('voiceAnswerRows').split('\n');
  if (answers.length !== JARVIS_ANSWER_ORDER.length) {
    throw new Error(`voiceAnswerRows has ${answers.length} lines; the page needs ${JARVIS_ANSWER_ORDER.length}.`);
  }
  rows.push(`## ${t('voiceAnswersHeading')}`, ...JARVIS_ANSWER_ORDER.map((kind, i) => `${answers[i]}\t${JARVIS_ANSWER_PHRASES[kind]}`));
  return rows;
}
