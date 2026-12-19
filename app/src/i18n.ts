// Interface languages: the nine of Even Realities' own app (Eugene, 2026-11-30: "I think we should
// mirror the even apps own language support"). One dictionary file per language in ./i18n/; English
// is the source and every other file is a Record<Key, string>, so TypeScript rejects a missing or an
// extra key. History: English only from the fork, Japanese added in stage J1 (2026-11-10), the other
// seven on 2026-11-30 (agent translations, native review pending).
import { en, type Key } from './i18n/en';
import { ja } from './i18n/ja';
import { zhHans } from './i18n/zh-Hans';
import { zhHant } from './i18n/zh-Hant';
import { fr } from './i18n/fr';
import { de } from './i18n/de';
import { it } from './i18n/it';
import { ko } from './i18n/ko';
import { es } from './i18n/es';
import { assistantName, wakePhraseText } from './assistant-name';

export type { Key };

// BCP 47 tags. Chinese is split by script, as Even's app lists it (简体中文, 繁體中文).
export type Lang = 'en' | 'zh-Hans' | 'zh-Hant' | 'fr' | 'de' | 'it' | 'ja' | 'ko' | 'es';
// The saved choice: a language, or 'auto' = follow the phone's language.
export type LangPref = Lang | 'auto';
export const LANG_AUTO = 'auto';

const dict = { en, 'zh-Hans': zhHans, 'zh-Hant': zhHant, fr, de, it, ja, ko, es } satisfies Record<Lang, Record<Key, string>>;

// Even's order (support article 13755354799247): English, Simplified Chinese, Traditional Chinese,
// French, German, Italian, Japanese, Korean, Spanish. The phone's Settings list shows each in its
// own name, after 'Automatic'.
export const LANGS: Lang[] = ['en', 'zh-Hans', 'zh-Hant', 'fr', 'de', 'it', 'ja', 'ko', 'es'];
export const LANG_NAMES: Readonly<Record<Lang, string>> = {
  en: 'English', 'zh-Hans': '简体中文', 'zh-Hant': '繁體中文', fr: 'Français', de: 'Deutsch',
  it: 'Italiano', ja: '日本語', ko: '한국어', es: 'Español',
};
export const dictionaryFor = (l: Lang): Readonly<Record<Key, string>> => dict[l];
const isLang = (value: unknown): value is Lang => typeof value === 'string' && (LANGS as string[]).includes(value);

let lang: Lang = 'en';

// One BCP 47 tag (or a list in the user's order) to an interface language: the first tag that maps
// wins, anything else is English. Chinese goes by script, then by region: zh-Hant*, zh-TW, zh-HK and
// zh-MO are Traditional; zh-Hans*, zh, zh-CN, zh-SG (and any other region) Simplified. Every other
// tag goes by its primary subtag, so de-AT is German and pt-BR is English. Android writes tags with
// '-' (navigator.language); '_' (Java's locale form) is accepted too.
export function detectLang(tags: string | readonly string[] | null | undefined): Lang {
  for (const tag of typeof tags === 'string' ? [tags] : tags ?? []) {
    const found = langOfTag(tag);
    if (found) return found;
  }
  return 'en';
}
function langOfTag(tag: unknown): Lang | null {
  if (typeof tag !== 'string') return null;
  const parts = tag.trim().replace(/_/g, '-').toLowerCase().split('-').filter(Boolean);
  const [primary, ...rest] = parts;
  if (primary === 'zh') {
    if (rest.includes('hant')) return 'zh-Hant';
    if (rest.includes('hans')) return 'zh-Hans';
    return rest.some(part => part === 'tw' || part === 'hk' || part === 'mo') ? 'zh-Hant' : 'zh-Hans';
  }
  return primary && primary !== 'zh' && isLang(primary) ? primary : null;
}

// The phone's languages as the Even app's WebView reports them, most preferred first. SDK 0.0.16 has
// no call for the Even app's own language (getUserInfo gives a country only), so this is the best
// signal; the WebView normally reports the phone's system language list.
export function phoneLanguages(): string[] {
  try {
    const nav = (globalThis as { navigator?: { languages?: readonly string[]; language?: string } }).navigator;
    if (!nav) return [];
    const list = Array.isArray(nav.languages) ? nav.languages.filter((tag): tag is string => typeof tag === 'string') : [];
    return list.length ? list : typeof nav.language === 'string' ? [nav.language] : [];
  } catch { return []; }
}

// A saved 'lang' value to a preference: a language tag stays (an older version's 'en' or 'ja'
// included); nothing saved, 'auto' or anything unknown follows the phone.
export const parseLangPref = (saved: string | null | undefined): LangPref => isLang(saved) ? saved : LANG_AUTO;
export const resolveLang = (pref: LangPref, phone: readonly string[] = phoneLanguages()): Lang =>
  pref === LANG_AUTO ? detectLang(phone) : pref;

export function setLang(l: Lang) {
  lang = l;
}

export const getLang = () => lang;

// The locale Intl formats dates in for the current language. English keeps the form each caller had
// (Chat labels 'en-GB', the Usage reset times 'en-US'); Traditional Chinese is Taiwan's.
export function intlLocale(english = 'en-GB'): string {
  return lang === 'en' ? english : lang === 'zh-Hant' ? 'zh-Hant-TW' : lang === 'zh-Hans' ? 'zh-Hans-CN' : lang;
}

// {0}..{9}: the call's arguments. {name} and {phrase}: the assistant's display name and wake phrase, one setting for
// every string (assistant-name.ts). Filled once, in one pass, so a name can never introduce a placeholder.
export function t(key: Key, ...args: (string | number)[]): string {
  return fillText(dict[lang][key], args);
}
export function fillText(text: string, args: readonly (string | number)[] = []): string {
  return text.replace(/\{(\d|name|phrase)\}/g, (_, slot: string) =>
    slot === 'name' ? assistantName() : slot === 'phrase' ? wakePhraseText() : String(args[Number(slot)] ?? ''));
}

// Bridges predating localized feed errors send English reasons, including nested Chrome diagnostics.
// Match the wire codes and use a generic sentence for newer or unknown reasons.
export function newsErrorText(reason: string, language = lang): string {
  const messages = dict[language];
  const code = reason.toLowerCase();
  const chrome = /^chrome did not read the page \((.+)\)$/.exec(code)?.[1];
  if (code === 'reddit-private-retired') return messages.newsRedditPrivateRetired;
  if (code === 'not a feed' || code === 'feed not accepted') return messages.newsErrorFeed;
  if (code === 'not a page') return messages.newsErrorPage;
  if (code === 'reddit returned no post list') return messages.newsErrorReddit;
  if (code === 'reddit requires human verification') return messages.newsErrorRedditVerification;
  if (code === 'reddit blocked this browser request') return messages.newsErrorRedditNetwork;
  if (code === 'private reddit feed unavailable') return messages.newsErrorPrivate;
  if (code === 'feed too large' || code === 'http 413' || chrome === 'page-too-large') return messages.newsErrorSize;
  if (code === 'http 404' || code === 'http 410' || code === 'not found') return messages.newsErrorMissing;
  if (code === 'http 401' || code === 'http 403' || chrome === 'login-or-challenge' || chrome === 'login or challenge') return messages.newsErrorDenied;
  if (code === 'http 429' || chrome === 'chrome queue full') return messages.newsErrorBusy;
  if (code === 'http 408' || code === 'http 504' || chrome?.startsWith('load-timeout') || chrome === 'timeout') return messages.newsErrorTimeout;
  if (chrome === 'chrome not connected') return messages.newsErrorChromeOffline;
  if (chrome === 'no-host-access' || chrome === 'no access' || chrome === 'no chrome profile took the job') return messages.newsChromeGrant;
  if (chrome === 'site not on the chrome list') return messages.newsNoChrome;
  if (code === 'address refused' || code.startsWith('address refused:') || code === 'https feed address only' || chrome === 'address not public') return messages.newsErrorAddress;
  if (chrome) return messages.newsErrorChrome;
  if (code === 'invalid subreddit or sort') return messages.newsErrorSubreddit;
  if (code === 'invalid reddit front-page rss link') return messages.newsErrorPrivateAddress;
  if (code === 'feed already added') return messages.newsErrorDuplicate;
  if (/^at most \d+ feeds$/.test(code)) return messages.newsLimit;
  if (code === 'invalid browser domains') return messages.readerBrowserInvalid;
  if (code === 'setting not saved' || code === 'bad request' || code === 'unknown setting' || code === 'unknown preset' || /^(?:allowance|preload) \d/.test(code)) return messages.readerNotDone;
  return messages.newsErrorUnavailable;
}

// Stored ink counts up to full brightness. The displayed dimming counts down from it.
export const extraDimmingLabel = (ink: number): string => ink === 15 ? t('extraDimmingOff') : String(15 - ink);

// data-i18n 属性の付いた要素にその言語の文言を入れる(設定画面用。文言は固定の辞書なので innerHTML で良い)
export function applyPage() {
  document.documentElement.lang = lang;
  document.querySelectorAll<HTMLElement>('[data-i18n]').forEach((el) => {
    el.innerHTML = t(el.dataset.i18n as Key);
  });
  // aria-label text (no markup) for controls whose visible text is set elsewhere.
  document.querySelectorAll<HTMLElement>('[data-i18n-aria]').forEach((el) => {
    el.setAttribute('aria-label', t(el.dataset.i18nAria as Key));
  });
}
