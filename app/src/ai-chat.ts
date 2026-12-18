import type { AiDetail, AiEngine, AiEngineChoice, AiEngineId, AiQuota, AiSummary } from './api';
import { readMarker } from './coding-read';
import { intlLocale, t, type Key } from './i18n';
import { originAgentLabel, type SessionColumns } from './session-list';
import { eventRefusedLine, eventTranscriptLine } from './ai-calendar';

// Key order is the order of the engine rows in the glasses picker and the phone's chat engine sheet
// (aiEngineRows). Same order as bridge/ai-engines.mjs ENGINE_NAMES: Google's two engines last, together
// (Eugene, 2026-12-06). tests/ai-engine-order.test.mjs keeps the two in step.
// One Claude and one Codex (Eugene, 2026-12-18: "keep the (workspace) ones and remove the ones without workspace and
// have toggles to turn off the tools"): the workspace engines are named Claude and Codex. The plain ids 'claude' and
// 'codex' stay in the type and in this table for old chats' answers and an old saved default, also labelled Claude and
// Codex; the pickers leave them out whenever the bridge offers the workspace engine (aiEngineRows).
const names = { local: 'Ollama', claude: 'Claude', 'claude-workspace': 'Claude', codex: 'Codex',
  'codex-workspace': 'Codex', cursor: 'Cursor', openrouter: 'OpenRouter',
  'openrouter-phone': 'OpenRouter', antigravity: 'Antigravity', gemini: 'Gemini' };
const ENGINE_ORDER = Object.keys(names) as AiEngineId[];
// The workspace engine that replaced each plain one (same table as bridge/ai-workspace.mjs LEGACY_ENGINE).
export const AI_LEGACY_ENGINE: Partial<Record<AiEngineId, AiEngineId>> = { claude: 'claude-workspace', codex: 'codex-workspace' };
export const AI_DEFAULT_ENGINE_KEY = 'ai-default-engine';
export const aiEngineName = (id: AiEngineId) => id === 'openrouter-phone' ? t('aiPhoneEngine') : names[id];
export const aiShortEngineName = (id: AiEngineId) => id === 'openrouter-phone' ? t('aiPhoneTag') : names[id];
export const isAiEngineId = (value: string): value is AiEngineId => own(names, value);
export const parseAiDefaultEngine = (value: string | null | undefined): AiEngineId | null =>
  value && isAiEngineId(value) ? value : null;
export const aiEngineIdsInOrder = (ids: readonly AiEngineId[]): AiEngineId[] =>
  [...new Set(ids)].filter(id => own(names, id)).sort((a, b) => ENGINE_ORDER.indexOf(a) - ENGINE_ORDER.indexOf(b));
// legacy: the saved default is an old plain id ('claude', 'codex') that now resolves to its workspace engine. A new
// chat then names the old id to the bridge, which opens the workspace engine with Files and Run code off and web
// search as the plain engine had it (bridge/ai-chat.mjs chatEngine), so the saved default never widens. Picking a
// default again saves the workspace id and its Settings switches apply.
export type AiDefaultResolution = { saved: AiEngineId | null; engine: AiEngine | null; fallback: boolean; legacy?: AiEngineId };
export function resolveAiDefault(engines: AiEngine[], saved: AiEngineId | null): AiDefaultResolution {
  const rows = aiEngineRows(engines);
  if (!rows.length) return { saved, engine: null, fallback: false };
  const exact = saved ? rows.find(row => row.id === saved) : undefined;
  if (exact) return { saved, engine: exact, fallback: false };
  const moved = saved && AI_LEGACY_ENGINE[saved] ? rows.find(row => row.id === AI_LEGACY_ENGINE[saved]) : undefined;
  if (moved) return { saved, engine: moved, fallback: false, legacy: saved! };
  return { saved, engine: rows[0], fallback: saved !== null };
}
export const aiSelectModelsColumns = (engine: AiEngineId | null, choice?: Pick<AiEngineChoice, 'model' | 'modelLabel' | 'effort'> | null): SessionColumns => ({
  marker: '',
  title: t('aiSelectModels'),
  right: !engine ? ''
    : choice && (choice.modelLabel || choice.model)
      ? originAgentLabel(aiShortEngineName(engine), modelAndEffort({ engine, ...choice }).join(' · '))
      : `[${aiShortEngineName(engine)}]`,
});
export const aiNewColumns = (): SessionColumns => ({
  marker: '', title: t('aiNew'), right: '',
});
export const aiDefaultFallbackLine = (saved: AiEngineId, using: AiEngineId) =>
  t('aiDefaultFallback', aiEngineName(saved), aiEngineName(using));
const aiTime = (stamp: number) => new Intl.DateTimeFormat(intlLocale(), { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(stamp);
// Even's WebView can be older than Chrome 93 (no Object.hasOwn). Own keys only, as fine-text/main already do.
const own = (object: object, key: string) => Object.prototype.hasOwnProperty.call(object, key);
export const aiTitle = (chat: AiSummary) =>
  (typeof chat.title === 'string' ? chat.title : '').replace(/\s+/g, ' ').trim() || t('aiNew');
// The gutter mark of an AI Chat row, Coding's marks with Coding's code (Eugene, 2026-12-02: "maybe AI chat should
// have the unread message indicator as well as the / and - and processing indicators just like the coding
// page?"): '' while a reply is being made (the list draws the moving dot, busy), '/' a reply (or a failed turn)
// finished and not yet opened, '-' read. The bridge decides unread (bridge/ai-chat.mjs; the chat's Orca-style
// flag, so readMarker takes it as is). An older bridge sends neither field: no mark, as before.
export function aiMarker(chat: Pick<AiSummary, 'id' | 'working' | 'unread'>): string {
  if (typeof chat.working !== 'boolean' && typeof chat.unread !== 'boolean') return '';
  return readMarker({ handle: chat.id, state: chat.working ? 'busy' : 'idle', unread: chat.unread === true }, {});
}
export const aiColumns = (chat: AiSummary, showModel = false): SessionColumns => ({
  marker: aiMarker(chat), ...(chat.working === true && { busy: true }),
  title: aiTitle(chat), right: chat.engine === 'openrouter-phone' ? `[${t('aiPhoneTag')}]`
    : showModel && chat.model ? originAgentLabel(aiEngineName(chat.engine), modelAndEffort(chat).join(' · '))
    : `[${aiEngineName(chat.engine)}|${aiTime(chat.updatedAt)}]`,
});
export const aiContinue = (chat: AiSummary) => t('aiContinue', aiEngineName(chat.engine), aiTime(chat.updatedAt));
const effortNames: Record<string, Key> = {
  none: 'aiEffortOff', off: 'aiEffortOff', on: 'aiEffortOn', minimal: 'aiEffortMinimal',
  low: 'aiEffortLow', medium: 'aiEffortMedium', high: 'aiEffortHigh', xhigh: 'aiEffortXHigh', max: 'aiEffortMax',
};
export const aiEffortName = (effort?: string | null) =>
  effort ? (own(effortNames, effort) ? t(effortNames[effort]) : effort) : t('aiEffortDefault');
// Skip null effort (bridge sends effort: null for Default on grouped models); same as the phone's engine line.
const modelAndEffort = (choice: AiEngineChoice) =>
  [choice.modelLabel || choice.model, choice.effort && aiEffortName(choice.effort)].filter(Boolean);
export const aiStatusModel = (chat: AiEngineChoice) => [aiEngineName(chat.engine), modelAndEffort(chat).join(' · ')].filter(Boolean).join(' ');
export const aiEngineModelLabel = (chat: AiEngineChoice) => [aiEngineName(chat.engine), ...modelAndEffort(chat)].join(' · ');
const aiModelGroup = (engine: AiEngine, model: string) =>
  engine.groups?.find(group => group.id === model || Object.values(group.variants).includes(model));
export const aiModelId = (engine: AiEngine, model: string) => aiModelGroup(engine, model)?.id ?? model;
export const aiModelName = (engine: AiEngine, model: string) => aiModelGroup(engine, model)?.label ??
  (own(engine.modelNames ?? {}, model) ? engine.modelNames![model] : model);
export const aiEfforts = (engine: AiEngine, model: string) => {
  const group = aiModelGroup(engine, model);
  const levels = ['minimal', 'low', 'medium', 'high', 'xhigh', 'max'];
  return group ? levels.filter(level => own(group.variants, level))
    : own(engine.efforts ?? {}, model) ? engine.efforts![model] : [];
};
export const aiModels = (engine: AiEngine, models = [engine.model, ...engine.models]) =>
  [...new Set(models.filter(Boolean).map(model => aiModelId(engine, model)))];
export function aiEngineRows(engines: AiEngine[]) {
  // A plain Claude or Codex row is dropped when the bridge also sends its workspace engine (every bridge since
  // 2026-12-18 sends only the workspace one; an older bridge sends both).
  const ids = new Set(engines.map(engine => engine.id));
  const available = engines.filter(engine => engine.available && !(AI_LEGACY_ENGINE[engine.id] && ids.has(AI_LEGACY_ENGINE[engine.id]!)));
  const order = Object.keys(names);
  return available.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id)).map(engine => ({
    ...engine,
    label: engine.id === 'local' ? t('aiLocal')
      : engine.id === 'openrouter-phone' ? t('aiPhoneKey', names[engine.id])
      : engine.id === 'openrouter' || engine.id === 'gemini' ? t('aiCloudKey', names[engine.id])
      : t('aiCloudPlan', aiEngineName(engine.id)),
  }));
}
const errors = new Map<string, Key>([
  ['phone ai key', 'aiPhoneKeyError'], ['phone ai credits', 'aiPhoneCredits'], ['phone ai limit', 'aiPhoneLimit'],
  ['phone ai offline', 'aiPhoneOffline'], ['phone ai source', 'aiPhoneNeedsPc'],
  ['phone ai voice', 'aiPhoneVoice'], ['phone ai voice failed', 'aiPhoneVoiceFailed'],
  ['phone ai region', 'aiPhoneRegionGeneric'], ['phone ai calendar offline', 'aiPhoneCalendarOff'],
  ['phone ai storage', 'aiPhoneStorage'], ['phone ai full', 'aiPhoneFull'], ['phone ai missing', 'aiPhoneMissing'],
  ['context too large', 'aiTooLarge'], ['source unavailable', 'aiSourceUnavailable'],
  ['proxy unavailable', 'aiProxyUnavailable'], ['proxy connection failed', 'aiProxyUnavailable'],
  ['already thinking', 'aiThinking'], ['engine unavailable', 'aiEngineUnavailable'],
  ['model unavailable', 'aiModelUnavailable'], ['provider overloaded', 'aiProviderOverloaded'],
  ['effort unavailable', 'aiEffortUnavailable'],
  ['rate limited', 'aiRateLimited'], ['quota used up', 'aiQuotaUsedUp'], ['out of credits', 'aiOutOfCredits'], ['authentication failed', 'aiAuthenticationFailed'],
  ['invalid engine config', 'aiConfigFailed'], ['request rejected', 'aiRequestRejected'],
  ['workspace folder unavailable', 'aiWorkspaceMissing'], ['workspace transcript unavailable', 'aiWorkspaceTranscriptMissing'],
  ['codex session unavailable', 'aiCodexWorkspaceSessionMissing'],
  ['location unsupported', 'aiLocationUnsupported'],
  ['engine timed out', 'aiTimedOut'], ['engine did not start', 'aiStartFailed'],
  ['answer too long', 'aiAnswerTooLong'], ['engine gave no answer', 'aiNoAnswer'], ['web limit reached', 'aiWebLimit'],
  // A question with the calendar on whose calendar could not be read (2026-12-02, app/src/ai-calendar.ts).
  ['calendar not connected', 'aiCalendarNotConnected'], ['calendar sign-in expired', 'aiCalendarSignIn'],
  ['calendar api off', 'aiCalendarApiOff'], ['calendar unavailable', 'aiCalendarUnavailable'], ['calendar busy', 'aiCalendarBusy'],
  ['calendar refused', 'aiCalendarRefused'],
  // Mail and messages (2026-12-15): switched on where the bridge has no mail or Beeper, or in a phone-only chat.
  ['mail unavailable', 'aiMailUnavailable'],
  // Tool switches on a chat that has none (an Ollama or phone chat; 2026-12-18).
  ['tools unavailable', 'aiToolsUnavailable'],
]);
// Bracketed mail label helper (retained for compatibility; transcript messages no longer carry it).
export const mailMark = () => `[${t('aiMailMark')}]`;
// A code the app knows gets its own sentence. Any other message (a network failure, an HTTP status, an exception
// from the reader) keeps its reason after 'AI chat failed', so the glasses never show the bare title (2026-12-08:
// a new Antigravity chat opened with 'AI chat failed' and no reason).
export function aiError(code: string) {
  const key = errors.get(code);
  if (key) return t(key);
  const reason = String(code ?? '').replace(/[\x00-\x1f\x7f-\x9f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
  return reason ? `${t('aiUnavailable')}: ${reason}` : t('aiUnavailable');
}
export function aiPhoneFailure(error: Error & { quota?: AiQuota; detail?: string; model?: string }) {
  const base = error.message === 'phone ai region' && error.model
    ? t('aiPhoneRegion', error.model)
    : aiError(error.message);
  const head = error.detail ? `${base} (${error.detail})` : base;
  const retry = error.quota?.retryAfter;
  return [head, retry === undefined ? '' : t('aiQuotaRetry', String(retry))].filter(Boolean).join(' ');
}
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
  const message = chat.error === 'phone ai region' && chat.errorModel
    ? t('aiPhoneRegion', chat.errorModel)
    : chat.engine === 'antigravity' && chat.error === 'authentication failed'
      ? `${aiError(chat.error)}. ${t('aiAntigravitySignIn')}` : aiError(chat.error);
  const base = chat.engine === 'openrouter-phone' ? message : `${aiEngineName(chat.engine)}: ${message}`;
  const reason = chat.errorDetail ? `${base} (${chat.errorDetail})` : base;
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
  const tool = chat.toolStatus;
  if (tool?.kind === 'web') return t('aiWorkspaceWeb');
  if (tool?.kind === 'read') return t('aiWorkspaceRead');
  if (tool?.kind === 'connector') return t('aiWorkspaceUsingConnector');
  if (tool?.kind === 'write') return t('aiWorkspaceWrite', tool.file);
  if (tool?.kind === 'python') return t('aiWorkspacePython');
  if (tool?.kind === 'command') return t('aiWorkspaceCommand');
  if (tool?.kind === 'skill') return t('aiWorkspaceSkill', tool.name);
  if (!chat.progress) return '';
  const { done, total } = chat.progress;
  return done === total ? t('aiDocumentCombining') : t('aiDocumentProgress', String(done), String(total));
}
// Active context sources for an AI chat (Calendar, Mail), shown once in the glasses status bar
// rather than prefixed onto every user message.
export type AiContextSource = 'calendar' | 'mail';
export function aiContextSources(chat: Pick<AiDetail, 'calendar' | 'pendingCalendar' | 'mail' | 'pendingMail'>): AiContextSource[] {
  const sources: AiContextSource[] = [];
  if (chat.calendar === true || chat.pendingCalendar === true) sources.push('calendar');
  if (chat.mail === true || chat.pendingMail === true) sources.push('mail');
  return sources;
}
export function aiContextLabel(sources?: readonly AiContextSource[] | null): string {
  if (!sources?.length) return '';
  return sources.map(source => source === 'calendar' ? t('aiCalendarMark') : t('aiMailMark')).filter(Boolean).join('+');
}

export function aiTranscript(chat: AiDetail, showEngineChange = false) {
  let text = '';
  let answerOffset: number | undefined, engineChangeOffset: number | undefined, aiAnswerIndex: number | undefined;
  const changes = chat.engineChanges ?? [];
  let changeIndex = 0;
  const addChanges = (after: number) => {
    while (changes[changeIndex]?.after === after) {
      if (text) text += '\n\n';
      engineChangeOffset = text.length;
      text += t('aiEngineNow', aiStatusModel(changes[changeIndex++]));
    }
  };
  for (const [index, { role, content, engine, model, effort, modelLabel, notice, webFallbackReason, event, eventError, documentMode, autoModel }] of chat.history.entries()) {
    addChanges(index);
    if (text) text += '\n\n';
    // Use the stored role so Markdown quotes inside a question or answer never become reply anchors.
    if (role === 'assistant') {
      answerOffset = text.length;
      aiAnswerIndex = index;
    }
    let note = '';
    const answerEngine = engine ?? chat.engine;
    if (role === 'assistant' && notice === 'web quota fallback') {
      note += (answerEngine === 'local'
        ? t(webFallbackReason === 'out of credits' ? 'aiOllamaNoWebCredits' : 'aiOllamaNoWeb')
        : t('aiNoWebQuota', aiEngineName(answerEngine))) + '\n';
    }
    if (role === 'assistant' && notice === 'calendar away') {
      note += t('aiPhoneCalendarOff') + '\n';
    }
    if (role === 'assistant' && documentMode) {
      const mode = t(documentMode === 'relevant' ? 'aiDocumentRelevant' : 'aiDocumentWhole');
      note = (autoModel ? t('aiDocumentAuto', mode, aiEngineName(answerEngine)) : mode) + '\n' + note;
    }
    // Context sources (Calendar, Mail) appear once in the status bar, never as a per-message prefix;
    // an answer that proposed an event still ends with the event and what became of it.
    const tail = role !== 'assistant' ? '' : event ? eventTranscriptLine(event) : eventError ? eventRefusedLine(eventError) : '';
    const byline = role === 'assistant' && engine ? aiEngineModelLabel({ engine, model: model ?? '', effort, modelLabel }) : '';
    text += `${role === 'user' ? '/' : '>'} ${note}${[content, tail, byline].filter(Boolean).join('\n')}`;
  }
  addChanges(chat.history.length);
  if (chat.pending) {
    const progress = aiDocumentProgress(chat);
    text += (text ? '\n\n' : '') + '/ ' + chat.pending + (progress ? '\n' + progress : '');
  }
  if (chat.error) text += (text ? '\n\n' : '') + aiTurnFailure(chat);
  // A model switch can show its confirmation immediately. Reopening from the list starts at the latest reply.
  const openingOffset = showEngineChange ? engineChangeOffset ?? answerOffset : answerOffset ?? engineChangeOffset;
  return { text, openingOffset, aiAnswerIndex };
}
