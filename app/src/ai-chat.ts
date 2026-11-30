import type { AiDetail, AiEngine, AiEngineId, AiSummary } from './api';
import { intlLocale, t } from './i18n';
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
    ...engine, label: engine.id === 'local' ? t('aiLocal') : engine.id === 'gemini' ? t('aiCloudGemini') :
      engine.id === 'openrouter' ? t('aiCloudKey', names[engine.id]) : t('aiCloudPlan', names[engine.id]),
  }));
}
export function aiError(code: string) {
  if (code === 'context too large') return t('aiTooLarge');
  if (code === 'source unavailable') return t('aiSourceUnavailable');
  if (code === 'proxy unavailable' || code === 'proxy connection failed') return t('aiProxyUnavailable');
  if (code === 'already thinking') return t('aiThinking');
  if (code === 'engine unavailable') return t('aiNoEngines');
  return t('aiUnavailable');
}
export function aiTranscript(chat: AiDetail) {
  const lines = chat.history.map(({ role, content }) => `${role === 'user' ? '/' : '>'} ${content}`);
  if (chat.pending) lines.push('/ ' + chat.pending);
  if (chat.error) lines.push('/ ' + chat.failedQuestion, aiError(chat.error));
  return lines.join('\n\n');
}
