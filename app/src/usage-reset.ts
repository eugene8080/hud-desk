import type { ProviderUsage, Usage, UsageLimit } from './api';
import { getLang, intlLocale, t } from './i18n';

export const RESET_MODES = ['computer', 'phone', 'absolute'] as const;
export type ResetMode = typeof RESET_MODES[number];
export const resetModeLabel = (mode: ResetMode) => t(({ computer: 'resetComputer', phone: 'resetPhone', absolute: 'resetAbsolute' } as const)[mode]);

export function usageProviders(usage: Usage) {
  return Object.entries(usage).filter(([, value]) => value && typeof value === 'object' && 'provider' in value);
}

type UsageRow = { label: string; limit: UsageLimit };
type UsageSection = { group?: 'gemini' | 'claudeGpt' | 'argon'; label: string; rows: UsageRow[] };

export function usageSectionLabel({ label, rows }: UsageSection): string {
  return rows.some(({ limit }) => limit.remainingPercent !== undefined) ? t('usageRemainingGroup', label) : label;
}

export function usageSections(provider: ProviderUsage, surface: 'glasses' | 'phone'): UsageSection[] {
  const phone = surface === 'phone';
  const rows = (windows: Pick<ProviderUsage, 'session' | 'weekly' | 'monthly' | 'fable'>) => ([
    [phone ? t('window5h') : '5h', windows.session],
    [t(phone ? 'windowWeekly' : 'weekly'), windows.weekly],
    ['Fable', windows.fable],
    [t(phone ? 'windowMonthly' : 'monthly'), windows.monthly],
  ] as const).flatMap(([label, limit]) => limit ? [{ label, limit }] : []);
  const groups = provider.groups;
  const sections = provider.provider === 'antigravity' ? ([
    ['gemini', t('usageGemini'), groups?.gemini ?? provider],
    ['claudeGpt', t('usageClaudeGpt'), groups?.claudeGpt],
    ['argon', 'Gemini 4 Argon', groups?.argon],
  ] as const).flatMap(([group, label, windows]) => {
    const limits = windows ? rows(windows) : [];
    return limits.length ? [{ group, label, rows: limits }] : [];
  }) : [];
  if (sections.length) return sections;

  const standard = rows(provider);
  if (provider.provider !== 'cursor' || !groups) return [{ label: '', rows: standard }];
  const models = ([
    [t('usageCursorModels'), groups.cursorModels?.monthly],
    [t('usageOtherModels'), groups.otherModels?.monthly],
  ] as const).flatMap(([label, limit]) => limit ? [{ label, limit }] : []);
  return [{ label: '', rows: [...models, ...standard] }];
}

export function formatReset(limit: UsageLimit, mode: ResetMode, now = Date.now(), phoneTimeZone?: string): string {
  if (mode === 'computer') return limit.computerResetDescription || limit.resetDescription || '';
  const resetsAt = limit.resetsAt;
  // A label such as "Thursday" contains no reliable date/zone. Never guess an
  // instant from it when talking to an older bridge or incomplete provider data.
  if (typeof resetsAt !== 'number' || !Number.isFinite(resetsAt) || resetsAt < 0 || resetsAt > 8.64e15) return '';
  // The interface language's weekday and clock (2026-11-30). English ('Thu 9:00 AM') and Japanese keep
  // the 12-hour clock they had; the other languages use their own (German 'Do. 09:00').
  if (mode === 'phone') return new Intl.DateTimeFormat(getLang() === 'ja' ? 'ja-JP' : intlLocale('en-US'), {
    weekday: 'short', hour: 'numeric', minute: '2-digit',
    ...(getLang() === 'en' || getLang() === 'ja' ? { hour12: true } : {}),
    ...(phoneTimeZone ? { timeZone: phoneTimeZone } : {}),
  }).format(resetsAt).replace(',', '');
  const total = Math.max(0, Math.ceil((resetsAt - now) / 60000));
  const days = Math.floor(total / 1440), hours = Math.floor(total % 1440 / 60), minutes = total % 60;
  return `${days ? `${days}d` : ''}${days || hours ? `${hours}h` : ''}${minutes}m`;
}
