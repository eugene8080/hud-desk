// Glasses error screen for guard(): network / unreachable-bridge failures use the
// same 'Cannot reach your PC' wording as the offline connect screen; other errors
// keep Error: <message> under the caller's title (the module name).
import { t } from './i18n';

export function isUnreachableBridgeError(error: unknown): boolean {
  const err = error as { name?: string; message?: string } | null | undefined;
  if (!err) return false;
  const name = String(err.name ?? '');
  const message = String(err.message ?? '');
  if (name === 'TypeError' && /failed to fetch|networkerror|load failed|network request failed/i.test(message)) {
    return true;
  }
  if (name === 'TimeoutError') return true;
  if (name === 'NetworkError') return true;
  if (name === 'AbortError' && /timeout|timed out|aborted/i.test(message)) return true;
  if (/^Bridge is not connected$/i.test(message)) return true;
  if (/signal timed out|The operation was aborted due to timeout|Failed to fetch/i.test(message)) return true;
  return false;
}

export function guardErrorScreen(title: string, error: unknown): { title: string; text: string } {
  // Prefer .message over String(error) / instanceof: tests load this file in a VM where
  // instanceof Error against the outer realm fails, and String(err) prefixes the name.
  const err = error as { message?: unknown } | null | undefined;
  const message = err && typeof err.message === 'string' ? err.message : String(error ?? '');
  if (isUnreachableBridgeError(error)) {
    return { title: t('offlineTitle'), text: t('offline', message) };
  }
  return { title, text: t('error', message) };
}
