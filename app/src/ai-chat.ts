import type { AiDetail, AiEngine, AiEngineId, AiQuota, AiSummary } from './api';
import { readMarker } from './coding-read';
import { intlLocale, t, type Key } from './i18n';
import type { SessionColumns } from './session-list';
import { calendarMark, eventRefusedLine, eventTranscriptLine } from './ai-calendar';

const names = { local: 'Ollama', claude: 'Claude', codex: 'Codex', cursor: 'Cursor', antigravity: 'Antigravity',
  openrouter: 'OpenRouter', gemini: 'Gemini' };
export const aiEngineName = (id: AiEngineId) => names[id];
const aiTime = (stamp: number) => new Intl.DateTimeFormat(intlLocale(), { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(stamp);
export const aiTitle = (chat: AiSummary) => chat.title.replace(/\s+/g, ' ').trim() || t('aiNew');
// The gutter mark of an AI Chat row, Coding's marks with Coding's code (Eugene, 2026-12-02: "maybe AI chat should
// have the unread message indicator as well as the / and - and processing indicators just like the coding
// page?"): '' while a reply is being made (the list draws the moving dot, busy), '/' a reply (or a failed turn)
// finished and not yet opened, '-' read. The bridge decides unread (bridge/ai-chat.mjs; the chat's Orca-style
// flag, so readMarker takes it as is). An older bridge sends neither field: no mark, as before.
export function aiMarker(chat: Pick<AiSummary, 'id' | 'working' | 'unread'>): string {
  if (typeof chat.working !== 'boolean' && typeof chat.unread !== 'boolean') return '';
  return readMarker({ handle: chat.id, state: chat.working ? 'busy' : 'idle', unread: chat.unread === true }, {});
}
export const aiColumns = (chat: AiSummary): SessionColumns => ({
  marker: aiMarker(chat), ...(chat.working === true && { busy: true }),
  title: aiTitle(chat), right: `[${aiEngineName(chat.engine)}|${aiTime(chat.updatedAt)}]`,
});
export const aiContinue = (chat: AiSummary) => t('aiContinue', aiEngineName(chat.engine), aiTime(chat.updatedAt));
export const aiStatusModel = (chat: AiSummary) => [aiEngineName(chat.engine), chat.model].filter(Boolean).join(' ');
export function aiEngineRows(engines: AiEngine[]) {
  const available = engines.filter(engine => engine.available);
  const order = Object.keys(names);
  return available.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id)).map(engine => ({
    ...engine, label: engine.id === 'local' ? t(engine.web && engine.webEnabled !== false ? 'aiLocalWeb' : 'aiLocal') : engine.id === 'gemini' ? t('aiCloudGemini') :
      engine.id === 'openrouter' ? t('aiCloudKey', names[engine.id]) : t('aiCloudPlan', names[engine.id]),
  }));
}
const errors = new Map<string, Key>([
  ['context too large', 'aiTooLarge'], ['source unavailable', 'aiSourceUnavailable'],
  ['proxy unavailable', 'aiProxyUnavailable'], ['proxy connection failed', 'aiProxyUnavailable'],
  ['already thinking', 'aiThinking'], ['engine unavailable', 'aiEngineUnavailable'],
  ['model unavailable', 'aiModelUnavailable'], ['provider overloaded', 'aiProviderOverloaded'],
  ['rate limited', 'aiRateLimited'], ['quota used up', 'aiQuotaUsedUp'], ['out of credits', 'aiOutOfCredits'], ['authentication failed', 'aiAuthenticationFailed'],
  ['invalid engine config', 'aiConfigFailed'], ['request rejected', 'aiRequestRejected'],
  ['location unsupported', 'aiLocationUnsupported'],
  ['engine timed out', 'aiTimedOut'], ['engine did not start', 'aiStartFailed'],
  ['answer too long', 'aiAnswerTooLong'], ['engine gave no answer', 'aiNoAnswer'], ['web limit reached', 'aiWebLimit'],
  // A question with the calendar on whose calendar could not be read (2026-12-02, app/src/ai-calendar.ts).
  ['calendar not connected', 'aiCalendarNotConnected'], ['calendar sign-in expired', 'aiCalendarSignIn'],
  ['calendar api off', 'aiCalendarApiOff'], ['calendar unavailable', 'aiCalendarUnavailable'], ['calendar busy', 'aiCalendarBusy'],
  ['calendar refused', 'aiCalendarRefused'],
]);
export const aiError = (code: string) => t(errors.get(code) ?? 'aiUnavailable');
const quotaScopes: Record<NonNullable<AiQuota['scope']>, Key> = {
  webSearch: 'aiQuotaWeb', requestsDay: 'aiQuotaRequestsDay', requestsMinute: 'aiQuotaRequestsMinute',
  tokensDay: 'aiQuotaTokensDay', tokensMinute: 'aiQuotaTokensMinute', spending: 'aiQuotaSpending',
};
export function aiTurnFailure(chat: AiDetail) {
  if (!chat.error) return '';
  if (chat.error === 'context too large' && chat.size) {
    const { sourceTokens, sourceCharacters, unit, limit, maxCalls, alternative } = chat.size;
    const number = new Intl.NumberFormat(intlLocale());
    const amount = unit === 'characters' ? sourceCharacters ?? 0 : sourceTokens;
    const sizes = t(unit === 'characters' ? 'aiSizeChars' : 'aiSizeTokens', number.format(amount), number.format(limit));
    const next = alternative ? t('aiSizeTryModel', [aiEngineName(alternative.engine), alternative.model].join(' '))
      : chat.item?.kind === 'reader' ? t('aiSizeAskSpecific') : t('aiTooLarge');
    return [aiEngineName(chat.engine) + ': ' + sizes, maxCalls && t('aiSizeCallCap', number.format(maxCalls)), next]
      .filter(Boolean).join(' ');
  }
  const message = chat.engine === 'antigravity' && chat.error === 'authentication failed'
    ? `${aiError(chat.error)}. ${t('aiAntigravitySignIn')}` : aiError(chat.error);
  const reason = `${aiEngineName(chat.engine)}: ${message}`;
  const quota = chat.quota;
  if (!quota) return reason;
  const scope = quota.scope && t(quotaScopes[quota.scope]);
  const details = [
    quota.tier && t(quota.tier === 'free' ? 'aiQuotaFree' : 'aiQuotaPaid'),
    scope && quota.model ? t('aiQuotaForModel', scope, quota.model) : scope || quota.model,
    quota.webSearch && t('aiQuotaWeb'),
    quota.limit !== undefined && t('aiQuotaLimit', String(quota.limit)),
    chat.engine === 'gemini' && quota.limit === 0 && t('aiQuotaBilling'),
    quota.retryAfter !== undefined && t('aiQuotaRetry', String(quota.retryAfter)),
  ].filter(Boolean);
  return details.length ? `${reason}: ${details.join(', ')}` : reason;
}
function aiDocumentProgress(chat: AiDetail) {
  if (!chat.progress) return '';
  const { done, total } = chat.progress;
  return done === total ? t('aiDocumentCombining') : t('aiDocumentProgress', String(done), String(total));
}
export function aiTranscript(chat: AiDetail) {
  let text = '';
  let openingOffset: number | undefined;
  for (const { role, content, notice, webFallbackReason, calendar, event, eventError, documentMode } of chat.history) {
    if (text) text += '\n\n';
    // Use the stored role so Markdown quotes inside a question or answer never become reply anchors.
    if (role === 'assistant') openingOffset = text.length;
    let note = '';
    if (role === 'assistant' && notice === 'web quota fallback') {
      note = (chat.engine === 'local'
        ? t(webFallbackReason === 'out of credits' ? 'aiOllamaNoWebCredits' : 'aiOllamaNoWeb')
        : t('aiNoWebQuota', aiEngineName(chat.engine))) + '\n';
    }
    if (role === 'assistant' && documentMode) {
      note = t(documentMode === 'relevant' ? 'aiDocumentRelevant' : 'aiDocumentWhole') + '\n' + note;
    }
    // Calendar (2026-12-02): a question that carried the calendar starts with '[Calendar]'; an answer that proposed
    // an event ends with the event and what became of it (or why the bridge refused it).
    const mark = role === 'user' && calendar ? calendarMark() + ' ' : '';
    const tail = role !== 'assistant' ? '' : event ? eventTranscriptLine(event) : eventError ? eventRefusedLine(eventError) : '';
    text += `${role === 'user' ? '/' : '>'} ${mark}${note}${[content, tail].filter(Boolean).join('\n')}`;
  }
  if (chat.pending) {
    const progress = aiDocumentProgress(chat);
    text += (text ? '\n\n' : '') + '/ ' + (chat.pendingCalendar ? calendarMark() + ' ' : '') +
      chat.pending + (progress ? '\n' + progress : '');
  }
  if (chat.error) text += (text ? '\n\n' : '') + aiTurnFailure(chat);
  return { text, openingOffset };
}
