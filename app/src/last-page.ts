// Return to where the user left (Eugene, 2026-12-18). An in-place link navigates the Even WebView away, and the
// user comes back by reopening HUD Desk. This keeps the phone page (module page or Settings) and the scroll position
// in the phone's storage, written just before such a link and on visibilitychange / pagehide. The glasses module is
// already restored by main.ts from its own 'module' preference. Any stale or invalid state is ignored.
export const LAST_PAGE_KEY = 'last-page';
const MAX_AGE_MS = 24 * 60 * 60 * 1000; // an older page is a stale habit, not a place to return to
const MAX_SCROLL = 200_000;

export type PhonePageName = 'home' | 'settings';
export type LastPage = { v: 1; page: PhonePageName; scroll: number; at: number };

export type LastPageStore = {
  get(key: string): Promise<string | null | undefined>;
  set(key: string, value: string): Promise<unknown>;
};

export function serializeLastPage(page: PhonePageName, scroll: number, now: number): string {
  const y = Number.isFinite(scroll) ? Math.min(MAX_SCROLL, Math.max(0, Math.round(scroll))) : 0;
  return JSON.stringify({ v: 1, page, scroll: y, at: now } satisfies LastPage);
}

/** The saved page, or null for anything missing, malformed, from another version or older than a day. */
export function parseLastPage(raw: string | null | undefined, now: number): LastPage | null {
  if (!raw) return null;
  let value: unknown;
  try { value = JSON.parse(raw); } catch { return null; }
  if (!value || typeof value !== 'object') return null;
  const { v, page, scroll, at } = value as Record<string, unknown>;
  if (v !== 1 || (page !== 'home' && page !== 'settings')) return null;
  if (typeof scroll !== 'number' || !Number.isFinite(scroll) || scroll < 0 || scroll > MAX_SCROLL) return null;
  if (typeof at !== 'number' || !Number.isFinite(at) || at > now + 60_000 || now - at > MAX_AGE_MS) return null;
  return { v: 1, page, scroll, at };
}

export type LastPageDeps = {
  doc: Document;
  win: { addEventListener(type: string, listener: () => void): void; scrollY?: number; scrollTo?(x: number, y: number): void };
  store: LastPageStore;
  now(): number;
  page(): PhonePageName | undefined; // undefined before the phone page exists
  showPage(page: PhonePageName): void;
};

export type LastPageController = {
  /** Write the current page now. Called before an in-place link and by the lifecycle listeners. */
  save(): void;
  /** Read the saved page and show it. Resolves true when something valid was restored. */
  restore(): Promise<boolean>;
};

export function createLastPage(deps: LastPageDeps): LastPageController {
  let restored = false;
  let started = false;
  const save = () => {
    // Until restore has run, the page on screen is the boot default: saving it would overwrite the real place.
    if (!restored) return;
    const page = deps.page();
    if (!page) return;
    void Promise.resolve(deps.store.set(LAST_PAGE_KEY, serializeLastPage(page, deps.win.scrollY ?? 0, deps.now()))).catch(() => {});
  };
  deps.doc.addEventListener('visibilitychange', () => { if (deps.doc.visibilityState === 'hidden') save(); });
  deps.win.addEventListener('pagehide', save);
  return {
    save,
    async restore() {
      if (started) return false; // once per launch: a later call must not undo the user's moves
      started = true;
      try {
        const saved = parseLastPage(await deps.store.get(LAST_PAGE_KEY), deps.now());
        if (!saved) return false;
        deps.showPage(saved.page);
        // The page draws its cards first; scroll after that, and the browser clamps a value that is too large.
        const scroll = () => deps.win.scrollTo?.(0, saved.scroll);
        scroll();
        setTimeout(scroll, 150);
        return true;
      } catch { return false; } finally { restored = true; }
    },
  };
}
