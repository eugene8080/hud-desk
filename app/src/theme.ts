// Phone page appearance (Eugene, 2026-12-01: "lets use D Lens with these settings. but i want the
// light/dark/system choice in the app so the user can choose"). Light, Dark or System, chosen in the
// first card of Settings and saved on the phone like the other phone preferences (the Even app's
// storage, key 'phone-theme'); System by default.
//
// System follows what the WebView reports for the phone's dark mode (prefers-color-scheme) and changes
// with it while the page is open. Dark unless the WebView reports light: index.html is designed dark
// first. Whether the Even app's Android WebView passes the phone's setting on could not be checked from
// the PC (the SDK has no theme call; Android's WebView reports the host app's theme, and the Even app's
// theme is not known here); the card says what the page follows ("Following your phone: Dark"), so a
// look at it with the phone switched to light and back answers it.
//
// The page sets html[data-theme] before its first paint from a copy of the choice in the WebView's own
// localStorage (THEME_CACHE_KEY, read by the inline script in index.html); the Even app's storage stays
// the record, read once the bridge is up.

export type ThemePref = 'light' | 'dark' | 'system';
export type Theme = 'light' | 'dark';
export const THEME_PREFS: readonly ThemePref[] = ['light', 'dark', 'system'];
export const THEME_KEY = 'phone-theme';
export const THEME_CACHE_KEY = 'hd-theme';

export const parseThemePref = (saved: string | null | undefined): ThemePref =>
  (THEME_PREFS as readonly string[]).includes(saved ?? '') ? saved as ThemePref : 'system';

// The minimal window and document parts this uses, so a test host without them is simply skipped.
interface MediaList { matches: boolean; addEventListener?(type: 'change', fn: () => void): void; addListener?(fn: () => void): void }
export interface ThemeWindow {
  matchMedia?(query: string): MediaList;
  localStorage?: { setItem(key: string, value: string): void };
}
interface ThemeElement {
  setAttribute(name: string, value: string): void;
  classList?: { toggle(name: string, on: boolean): void };
  dataset?: Record<string, string | undefined>;
  textContent: string | null;
  hidden?: boolean;
  addEventListener?(type: 'click', fn: () => void): void;
}
export interface ThemeDocument {
  documentElement?: ThemeElement;
  getElementById(id: string): ThemeElement | null;
  querySelectorAll?(selector: string): ArrayLike<ThemeElement>;
}

// What the WebView reports for the phone's setting: light only when it says so.
export function reportedTheme(win: ThemeWindow | undefined): Theme {
  return win?.matchMedia?.('(prefers-color-scheme: light)')?.matches ? 'light' : 'dark';
}
export const resolveTheme = (pref: ThemePref, reported: Theme): Theme => pref === 'system' ? reported : pref;

export interface ThemeDeps {
  win: ThemeWindow | undefined;
  doc: ThemeDocument | undefined;
  load(): Promise<string | null | undefined>;
  save(pref: ThemePref): Promise<unknown>;
  // The card's words in the page language: themeLight, themeDark, themeFollowing ('{0}' = Light or Dark).
  label(key: 'themeLight' | 'themeDark' | 'themeFollowing', arg?: string): string;
}

export function createTheme(deps: ThemeDeps) {
  let pref: ThemePref = 'system';
  const query = deps.win?.matchMedia?.('(prefers-color-scheme: light)');

  const current = (): Theme => resolveTheme(pref, reportedTheme(deps.win));
  function apply() {
    deps.doc?.documentElement?.setAttribute('data-theme', current());
    try { deps.win?.localStorage?.setItem(THEME_CACHE_KEY, pref); } catch { /* no WebView storage: the next start paints System first */ }
    render();
  }
  // The Appearance card: the chosen button pressed; under it what System follows now.
  function render() {
    const buttons = deps.doc?.querySelectorAll?.('#theme-switch [data-theme-pref]');
    for (const button of Array.from(buttons ?? [])) {
      const on = button.dataset?.themePref === pref;
      button.classList?.toggle('on', on);
      button.setAttribute('aria-pressed', String(on));
    }
    const note = deps.doc?.getElementById('theme-note');
    if (note) {
      note.textContent = pref === 'system' ? deps.label('themeFollowing', deps.label(current() === 'light' ? 'themeLight' : 'themeDark')) : '';
      note.hidden = pref !== 'system';
    }
  }
  async function choose(next: ThemePref) {
    pref = next;
    apply();
    await deps.save(next);
  }
  // The phone's setting changed while the page is open: only System follows it.
  const follow = () => { if (pref === 'system') apply(); };
  if (query?.addEventListener) query.addEventListener('change', follow);
  else query?.addListener?.(follow);

  return {
    // Reads the saved choice, applies it and wires the card's buttons.
    async start() {
      pref = parseThemePref(await deps.load());
      apply();
      for (const button of Array.from(deps.doc?.querySelectorAll?.('#theme-switch [data-theme-pref]') ?? [])) {
        button.addEventListener?.('click', () => { void choose(parseThemePref(button.dataset?.themePref)); });
      }
    },
    choose,
    render,
    pref: () => pref,
    theme: current,
  };
}
