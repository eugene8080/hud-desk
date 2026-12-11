// Types for chat-lang.mjs (shared by the bridge and the app).
import type { Lang } from './i18n';

export function sameLanguage(lang: string | undefined | null, target?: Lang): boolean;
export function detectLatinLanguage(text: string): Record<'en' | 'fr' | 'de' | 'it' | 'es', number>;
export function isForeignText(text: string, target?: Lang): boolean;
export function isForeignVoice(voice: { transcript?: string; language?: string } | undefined | null, target?: Lang): boolean;
