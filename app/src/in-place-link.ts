// Links that open IN PLACE (Eugene, 2026-12-18): the Even WebView navigates away and the user comes back by reopening
// HUD Desk. They are the links a first-time user must reach with one tap and no copy-paste: the key sign-ups, the
// premium link, Buy Me a Coffee and the feedback form. Every other link keeps the show-and-copy dialog
// (external-url.ts). This list is explicit so a new link never leaves the app by accident; tests pin it.
import { FMP_SIGNUP_URL } from './markets-fmp';
import { TWELVE_DATA_SIGNUP_URL } from './markets-twelve-data';
import { PREMIUM_BUY_URL } from './licence';
import { BMC_URL, FEEDBACK_FORM_URL } from './support-links';
import { t } from './i18n';

export const IN_PLACE_LINKS = {
  fmpSignup: FMP_SIGNUP_URL,
  twelveDataSignup: TWELVE_DATA_SIGNUP_URL,
  premium: PREMIUM_BUY_URL,
  buyMeACoffee: BMC_URL,
  feedbackForm: FEEDBACK_FORM_URL,
} as const;

// A URL is compared by origin and path, so the feedback form still matches once its query is prefilled.
const key = (value: string): string => {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' ? `${url.origin}${url.pathname}` : '';
  } catch { return ''; }
};

export function isInPlaceLink(url: string, links: readonly string[] = Object.values(IN_PLACE_LINKS)): boolean {
  const wanted = key(url);
  return wanted !== '' && links.some(link => key(link) === wanted);
}

type Navigator = { location: { assign(url: string): void } };

/**
 * Open an in-place link: run `beforeLeave` first (it saves the page), then navigate. Returns false, and does
 * nothing, for a URL that is not in the list. A failing `beforeLeave` never blocks the navigation.
 */
export function openInPlace(url: string, win: Navigator, beforeLeave: () => void,
  links: readonly string[] = Object.values(IN_PLACE_LINKS)): boolean {
  if (!isInPlaceLink(url, links)) return false;
  try { beforeLeave(); } catch { /* the saved page is a convenience */ }
  win.location.assign(url);
  return true;
}

/** The small line under an in-place button. */
export function inPlaceNote(doc: Document): HTMLElement {
  const note = doc.createElement('p');
  note.className = 'note in-place-note';
  note.textContent = t('inPlaceNote');
  return note;
}
