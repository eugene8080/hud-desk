import type { ProviderUsage, Usage, UsageLimit } from './api';
import { getLang, intlLocale, t } from './i18n';

export const RESET_MODES = ['computer', 'phone', 'absolute'] as const;
export type ResetMode = typeof RESET_MODES[number];
export const resetModeLabel = (mode: ResetMode) => t(({ computer: 'resetComputer', phone: 'resetPhone', absolute: 'resetAbsolute' } as const)[mode]);

export function usageProviders(usage: Usage) {
  return Object.entries(usage).filter(([, value]) => value && typeof value === 'object' && 'provider' in value);
}

export function usageSections(provider: ProviderUsage) {
  const groups = provider.groups;
  const sections = provider.provider === 'antigravity' && groups ? ([
    [t('usageGemini'), groups.gemini], [t('usageClaudeGpt'), groups.claudeGpt],
  ] as const).flatMap(([label, windows]) => windows && (windows.session || windows.weekly) ? [{ label, windows }] : []) : [];
  return sections.length ? sections : [{ label: '', windows: provider }];
}

export function formatReset(limit: UsageLimit, mode: ResetMode, now = Date.now(), phoneTimeZone?: string): string {
  if (mode === 'computer') return limit.computerResetDescription || limit.resetDescription || t('resetUnavailable');
  const resetsAt = limit.resetsAt;
  // A label such as "Thursday" contains no reliable date/zone. Never guess an
  // instant from it when talking to an older bridge or incomplete provider data.
  if (typeof resetsAt !== 'number' || !Number.isFinite(resetsAt) || resetsAt < 0 || resetsAt > 8.64e15) return t('resetUnavailable');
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
