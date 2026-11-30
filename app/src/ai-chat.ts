import type { AiDetail, AiEngine, AiEngineId, AiSummary } from './api';
import { intlLocale, t, type Key } from './i18n';
import type { SessionColumns } from './session-list';

const names = { local: 'Ollama', claude: 'Claude', codex: 'Codex', cursor: 'Cursor', openrouter: 'OpenRouter', gemini: 'Gemini' };
export const aiEngineName = (id: AiEngineId) => names[id];
const aiTime = (stamp: number) => new Intl.DateTimeFormat(intlLocale(), { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(stamp);
export const aiTitle = (chat: AiSummary) => chat.title.replace(/\s+/g, ' ').trim() || t('aiNew');
export const aiColumns = (chat: AiSummary): SessionColumns => ({
  marker: '', title: aiTitle(chat), right: `[${aiEngineName(chat.engine)}|${aiTime(chat.updatedAt)}]`,
});
export const aiContinue = (chat: AiSummary) => t('aiContinue', aiEngineName(chat.engine), aiTime(chat.updatedAt));
export const aiStatusModel = (chat: AiSummary) => [aiEngineName(chat.engine), chat.model].filter(Boolean).join(' ');
export function aiEngineRows(engines: AiEngine[]) {
  const available = engines.filter(engine => engine.available);
  const order = Object.keys(names);
  return available.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id)).map(engine => ({
    ...engine, label: engine.id === 'local' ? t(engine.web ? 'aiLocalWeb' : 'aiLocal') : engine.id === 'gemini' ? t('aiCloudGemini') :
      engine.id === 'openrouter' ? t('aiCloudKey', names[engine.id]) : t('aiCloudPlan', names[engine.id]),
  }));
}
const errors = new Map<string, Key>([
  ['context too large', 'aiTooLarge'], ['source unavailable', 'aiSourceUnavailable'],
  ['proxy unavailable', 'aiProxyUnavailable'], ['proxy connection failed', 'aiProxyUnavailable'],
  ['already thinking', 'aiThinking'], ['engine unavailable', 'aiEngineUnavailable'],
  ['model unavailable', 'aiModelUnavailable'], ['provider overloaded', 'aiProviderOverloaded'],
  ['rate limited', 'aiRateLimited'], ['authentication failed', 'aiAuthenticationFailed'],
  ['invalid engine config', 'aiConfigFailed'], ['request rejected', 'aiRequestRejected'],
  ['engine timed out', 'aiTimedOut'], ['engine did not start', 'aiStartFailed'],
  ['answer too long', 'aiAnswerTooLong'], ['engine gave no answer', 'aiNoAnswer'], ['web limit reached', 'aiWebLimit'],
]);
export const aiError = (code: string) => t(errors.get(code) ?? 'aiUnavailable');
export const aiTurnFailure = (chat: AiDetail) => chat.error ? `${aiEngineName(chat.engine)}: ${aiError(chat.error)}` : '';
export function aiTranscript(chat: AiDetail) {
  let text = '';
  let openingOffset: number | undefined;
  for (const { role, content } of chat.history) {
    if (text) text += '\n\n';
    // Use the stored role so Markdown quotes inside a question or answer never become reply anchors.
    if (role === 'assistant') openingOffset = text.length;
    text += `${role === 'user' ? '/' : '>'} ${content}`;
  }
  if (chat.pending) text += (text ? '\n\n' : '') + '/ ' + chat.pending;
  if (chat.error) text += (text ? '\n\n' : '') + aiTurnFailure(chat);
  return { text, openingOffset };
}
