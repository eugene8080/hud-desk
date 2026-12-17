// The Markets module page is the watchlist. Settings > Markets is the data source, keys and threshold.
// The two cards share one read of the saved settings. The glasses' source picker offers the same radios.
// One choice at a time: Twelve Data + FMP (the default), FMP, Twelve Data, and Bloomberg when the bridge offers it.
// Demo data is the app-wide Demo mode, not a radio here. Yahoo Finance is not a source.
// A tap on a ticker (2026-12-10, Eugene: "you already have the securities in the watch list, can you make them clickable
// so that g2 goes to that securities page?") opens it on the glasses (main.ts openMarketFromPhone: Markets first, then the
// security, the watchlist cursor on its row) and, under the row, the company view's sections (app/src/phone-company.ts)
// when the source has them (Bloomberg, FMP, Twelve Data + FMP, Demo data), else the quote detail the glasses show
// (Eugene, 2026-12-10: "we don't need the consensus data screens when ppl don't have bbg": no placeholder about what is missing).
import { getLang, t as tr } from './i18n';
import { dailyLimitText, detailLines, marketChoiceLabel, marketQuotaLine, marketSourceChoices, displaySymbol, fixed, formatPct, instrumentPrice, intradayMissingLine, marketQuoteStatus, marketReadError, marketsErrorText, quoteTimeText, sourceLine, standInHeader,
  type MarketQuotaInfo, type MarketQuote, type MarketQuotes, type MarketSecurity, type MarketWatchlist, type MarketsChange, type MarketsSettings, type MarketsSource } from './markets';
import { companyCandidate, isRefreshing, mayOfferCompany, readMarketSecurity, REFRESH_FOLLOW_MS, REFRESH_FOLLOW_TRIES } from './markets-company';
import { TWELVE_DATA, TWELVE_DATA_AFFILIATE, TWELVE_DATA_SHORT_URL, TWELVE_DATA_SIGNUP_URL, TWELVE_DATA_SOURCE } from './markets-twelve-data';
import { FMP, FMP_HOME_URL, FMP_SHORT_URL, FMP_SIGNUP_URL, FMP_SOURCE, FMP_TERMS_URL } from './markets-fmp';
import { COMBINED, COMBINED_NAME, COMBINED_SOURCE } from './markets-combined';
import { renderCompanyPanel, renderDailyPanel, renderIntradayPanel } from './phone-company';
import type { ShareCompany } from './company-share';
import { DEFAULT_MARKET_THRESHOLD, MARKET_THRESHOLDS, marketMarker, type MarketThreshold } from './markets-read';
import { createKeyField, type KeyFieldHandle } from './phone-key-field';
import { copyText } from './share';
import { matchFacts, parseMarketLookup, resolveMarketLookup, type MarketMatch } from './markets-lookup';
import { rememberAssetClass } from './markets-asset-class';

// The cache size for Settings > Markets: KB below 1 MB, one decimal below 100 MB (as Settings > Reader > Offline).
function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '-';
  const mb = 1024 * 1024;
  if (bytes >= 1024 * mb) return `${(bytes / (1024 * mb)).toFixed(1)} GB`;
  if (bytes >= mb) return `${(bytes / mb).toFixed(bytes >= 100 * mb ? 0 : 1)} MB`;
  return `${Math.max(0, Math.round(bytes / 1024))} KB`;
}

// Twelve Data's terms (Eugene, 2026-12-10): the key is the user's own account, under the provider's terms.
export const TWELVE_DATA_TERMS = 'https://twelvedata.com/terms';

export type MarketsDeps = {
  offered(): boolean;
  needsPhoneKey?(): boolean;
  automaticSource?(): boolean;
  source(): MarketsSource;
  // The glasses supply the watchlist when their Markets module opens.
  readWatchlist?(force?: boolean): Promise<MarketWatchlist>;
  savedWatchlist?(provider: string): MarketQuotes | undefined;
  savedSecurity?(provider: string, symbol: string, company: boolean): MarketSecurity | undefined;
  saveWatchlist?(provider: string, answer: MarketQuotes): void;
  saveSecurity?(provider: string, symbol: string, company: boolean, result: MarketSecurity): void;
  diag?(line: string): void;
  changed(settings?: MarketsSettings): void;
  keySaved?(provider?: string): boolean;
  keyHint?(provider?: string): string;
  saveKey?(key: string, provider?: string): Promise<void>;
  keepInPlace?(anchor: Element, change: () => void, again?: () => Element | null | undefined): void;
  creditsToday?(provider?: string): number;
  quota?(provider?: string): MarketQuotaInfo[];
  marker?(provider: string, quote: MarketQuote, reading: boolean, failed: boolean): string;
  threshold?(): MarketThreshold;
  setThreshold?(value: MarketThreshold): Promise<void>;
  seenOnPhone?(provider: string, symbol: string, result: MarketSecurity): void;
  // Settings > Markets reads the saved choice even while Demo mode is showing invented prices.
  choiceSource?(): MarketsSource;
  // A tap on a ticker: the glasses show that security (main.ts openMarketFromPhone).
  openOnGlasses?(symbol: string, request: Promise<MarketSecurity>): unknown;
  mountShare?(panel: HTMLElement, company: ShareCompany, provider: string): void;
  // Opens Settings > Markets (phone.ts revealSetting), the same path as the News status line.
  reveal?(id: string): void;
  // Settings > Markets 'Cached on your PC: N securities, X MB' with Clear: the PC bridge's Markets cache
  // (bridge/markets-watchlist-cache.mjs). Shown only for a bridge source and a bridge that answers the route.
  cacheStats?(where: 'pc' | 'phone'): Promise<{ securities: number; bytes: number }>;
  clearCache?(where: 'pc' | 'phone'): Promise<{ securities: number; bytes: number }>;
};
// The last result stays on screen while a refresh is in flight.
type CompanyState = { result?: MarketSecurity; request?: Promise<MarketSecurity> };

function el<K extends keyof HTMLElementTagNameMap>(doc: Document, tag: K, className = '', text = ''): HTMLElementTagNameMap[K] {
  const node = doc.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

type KeyPanel = {
  group: HTMLElement;
  missingNote: HTMLParagraphElement;
  form: HTMLFormElement;
  keyLabel: HTMLLabelElement;
  keyField: KeyFieldHandle;
  getKeyLink: HTMLButtonElement;
  replacing: boolean;
};

export function createPhoneMarkets(deps: MarketsDeps, doc: Document = document) {
  const $ = <T extends HTMLElement = HTMLElement>(id: string) => doc.getElementById(id) as T;
  const card = $('markets-card'), list = $('markets-list'), source = $('markets-source'), status = $('markets-status');
  const settingsCard = $('markets-settings-card'), settingsStatus = $('markets-settings-status');
  const cacheRow = $('markets-cache-row'), cacheText = $('markets-cache-text'), cacheClear = $<HTMLButtonElement>('markets-cache-clear');
  let cacheShown: { securities: number; bytes: number } | null = null, cacheBusy = false;
  let cacheWhere: 'pc' | 'phone' | null = null;
  // Where the active source caches (docs/markets.md 'Markets cache'): a bridge source on the PC, a phone-key source
  // (Twelve Data, FMP, both) on the phone. Demo data caches nothing, so the row is hidden.
  function cachePlace(): 'pc' | 'phone' | null {
    const id = settings?.provider;
    if (!id) return null;
    if (id === COMBINED) return 'phone';
    const where = settings?.providers.find(item => item.id === id)?.where;
    return where === 'bridge' ? 'pc' : where === 'phone' ? 'phone' : null;
  }
  // Reads the cache size for the Settings row. Hidden for Demo data and for an older bridge without the route.
  async function readCache() {
    cacheWhere = cachePlace();
    if (!deps.cacheStats || !cacheWhere) { cacheShown = null; drawCache(); return; }
    try { cacheShown = await deps.cacheStats(cacheWhere); }
    catch { cacheShown = null; }
    drawCache();
  }
  function drawCache() {
    cacheRow.hidden = !settingsOn || !cacheShown;
    if (!cacheShown) return;
    cacheText.textContent = tr(cacheWhere === 'phone' ? 'marketsCachePhoneRow' : 'marketsCacheRow', cacheShown.securities, formatBytes(cacheShown.bytes));
    cacheClear.textContent = tr('marketsCacheClear');
    cacheClear.disabled = cacheBusy || (!cacheShown.securities && !cacheShown.bytes);
  }
  cacheClear.addEventListener('click', async () => {
    if (!deps.clearCache || cacheBusy || !cacheWhere) return;
    cacheBusy = true;
    drawCache();
    try { cacheShown = await deps.clearCache(cacheWhere); }
    catch { /* keep the last numbers; the next Settings open reads them again */ }
    cacheBusy = false;
    drawCache();
  });
  const form = $<HTMLFormElement>('markets-form'), input = $<HTMLInputElement>('markets-input'), add = $<HTMLButtonElement>('markets-add');
  const providerBox = $('markets-provider-box'), providersList = $('markets-providers');
  const refresh = $<HTMLButtonElement>('markets-refresh');
  const tickerNote = $('markets-ticker-note');
  const title = $('markets-title');
  const changeLine = $('markets-change'), activeSource = $('markets-active-source');
  const changeButton = $<HTMLButtonElement>('markets-change-settings');

  const keyNeeded = el(doc, 'p', 'note');
  keyNeeded.id = 'markets-key-needed';
  keyNeeded.hidden = true;
  const keyNeededButton = el(doc, 'button');
  keyNeededButton.type = 'button';
  keyNeededButton.id = 'markets-key-needed-settings';
  keyNeeded.append(keyNeededButton);
  keyNeededButton.addEventListener('click', () => deps.reveal?.('markets-provider-label'));
  const dailyLimit = el(doc, 'p', 'note');
  dailyLimit.id = 'markets-daily-limit';
  dailyLimit.hidden = true;
  list.before(keyNeeded, dailyLimit);
  const symbolNote = el(doc, 'p', 'note');
  tickerNote.after(symbolNote);

  function createKeyPanel(providerId: typeof TWELVE_DATA | typeof FMP): KeyPanel {
    const isFmp = providerId === FMP;
    const inputId = isFmp ? 'markets-fmp-key' : 'markets-key';
    const group = el(doc, 'div', 'mkt-provider-group');
    group.dataset.provider = providerId;
    const missingNote = el(doc, 'p', 'note');
    missingNote.hidden = true;

    const keyForm = el(doc, 'form', 'mkt-provider-form');
    keyForm.id = isFmp ? 'markets-fmp-form' : 'markets-twelve-form';
    const keyLabel = el(doc, 'label');
    keyLabel.htmlFor = inputId;
    const getKeyLink = externalUrl('', isFmp ? FMP_SIGNUP_URL : TWELVE_DATA_SIGNUP_URL, 'key-get-link');
    const keyHead = el(doc, 'div', 'key-head');
    const keyLinks = el(doc, 'div', 'mkt-key-links');
    keyLinks.append(getKeyLink);
    keyHead.append(keyLabel, keyLinks);

    const panel: KeyPanel = {
      group, missingNote, form: keyForm, keyLabel, keyField: null as unknown as KeyFieldHandle, getKeyLink, replacing: false,
    };
    const toggleReplace = (replacing: boolean) => {
      const changeMode = () => {
        panel.replacing = replacing;
        updateKeyPanel(panel, providerId, true);
      };
      if (deps.keepInPlace) deps.keepInPlace(keyLabel, changeMode);
      else changeMode();
      if (replacing) panel.keyField.focusInput();
    };
    panel.keyField = createKeyField(doc, {
      onSave: value => setKey(value, providerId, panel),
      onRemove: () => setKey('', providerId, panel),
      onReplace: () => toggleReplace(true),
      onCancel: () => toggleReplace(false),
    });

    // Google sign-in does not work inside the Even app, so the in-place button gets a hint, and a Copy row offers
    // the short address for Chrome. That address redirects through our link, so typing it by hand keeps the credit.
    const signupHint = el(doc, 'p', 'note key-signup-hint', tr('keySignupHint'));
    const otherRow = el(doc, 'div', 'key-other-browser');
    const otherLabel = el(doc, 'span', 'note', tr('keyOtherBrowser'));
    const copyLinkButton = el(doc, 'button', 'sec key-copy-link', tr('keyCopyLink'));
    copyLinkButton.type = 'button';
    const shortUrl = el(doc, 'code', 'key-short-url', isFmp ? FMP_SHORT_URL : TWELVE_DATA_SHORT_URL);
    shortUrl.dir = 'ltr';
    const supportNote = el(doc, 'p', 'note key-support-note', tr('keySupportLink'));
    // FMP asks for support now (Eugene, 2026-12-18); Twelve Data stays silent until it has an affiliate link.
    supportNote.hidden = !isFmp && !TWELVE_DATA_AFFILIATE;
    const copyStatus = el(doc, 'p', 'note key-copy-status');
    copyStatus.setAttribute('role', 'status');
    otherRow.append(otherLabel, copyLinkButton, shortUrl);
    copyLinkButton.addEventListener('click', async () => {
      const result = await copyText(doc.defaultView?.navigator ?? {}, {
        body: doc.body, createElement: doc.createElement.bind(doc), execCommand: command => doc.execCommand(command),
      }, shortUrl.textContent ?? '');
      // On failure the address stays visible above, so it can be typed by hand.
      copyStatus.textContent = tr(result === 'failed' ? 'shareCopyByHand' : 'shareCopied');
    });

    keyForm.append(keyHead, missingNote, el(doc, 'p', 'note in-place-note', tr('inPlaceNote')), signupHint, otherRow, supportNote, copyStatus, panel.keyField.root);
    group.append(keyForm);

    keyForm.addEventListener('submit', event => {
      event.preventDefault();
      panel.keyField.submit();
    });

    return panel;
  }

  const twelvePanel = createKeyPanel(TWELVE_DATA);
  const fmpPanel = createKeyPanel(FMP);
  const singleRows = el(doc, 'div', 'market-source-choices');
  const thresholdBox = el(doc, 'div', 'mkt-threshold-box');
  const thresholdRow = el(doc, 'label', 'row');
  thresholdRow.id = 'markets-threshold-row';
  const thresholdLabel = el(doc, 'span', 'row-l');
  const thresholdSelect = el(doc, 'select');
  const markLegend = el(doc, 'p', 'note');
  thresholdSelect.id = 'markets-new-threshold';
  thresholdRow.htmlFor = thresholdSelect.id;
  thresholdRow.append(thresholdLabel, thresholdSelect);
  thresholdBox.append(thresholdRow, markLegend);
  thresholdBox.hidden = true;
  const ownKeys = el(doc, 'p', 'note');
  ownKeys.id = 'markets-own-keys';
  providerBox.after(thresholdBox, ownKeys);
  changeButton.addEventListener('click', () => deps.reveal?.('markets-provider-label'));

  let settings: MarketsSettings | null = null;
  let quotes: MarketQuotes | null = null;
  let loadError = '', busy = false, moduleOn = false, settingsOn = false, generation = 0, watchlistLoad = 0;
  // The ticker whose sections are open under its row (one at a time), and each ticker's company view as last read.
  let openSymbol: string | null = null;
  const followUps = new Map<string, number>(); // symbol -> follow-up reads after a refreshing answer
  const companies = new Map<string, CompanyState>();
  // Keep the chart and its open tables when only the watchlist redraws.
  const panels = new Map<string, { key: string; result: MarketSecurity; node: HTMLElement }>();
  const panelId = (symbol: string) => `mkt-co-${symbol.replace(/[^A-Za-z0-9]/g, '-').toLowerCase()}`;

  let reading = false, failed = false, savingThreshold = false;
  function showQuotes({ answer, error, reading: pending, failed: unavailable }: MarketWatchlist) {
    if (loadError && status.textContent === loadError) status.textContent = '';
    quotes = answer ?? null;
    reading = !!pending;
    failed = unavailable ?? (answer?.provider !== TWELVE_DATA && answer?.provider !== FMP && answer?.provider !== COMBINED && !!answer?.stale);
    loadError = error ? marketsErrorText(error) : '';
    draw();
  }

  // Settings opened on its own reads the saved choice. The module page reads whatever is on screen (Demo mode included).
  const choiceApi = () => (settingsOn && !moduleOn && deps.choiceSource ? deps.choiceSource() : deps.source());

  function alignSavedWatchlist(saved: MarketQuotes | undefined, watchlist: string[]): MarketQuotes | null {
    if (!saved || !watchlist.length) return null;
    const bySymbol = new Map(saved.items.map(item => [item.symbol, item]));
    const items = watchlist.map(symbol => bySymbol.get(symbol) ?? { symbol });
    return items.some(item => typeof item.last === 'number') ? { ...saved, items } : null;
  }

  async function load(readQuotes: boolean, force = false) {
    const current = ++watchlistLoad;
    const t0 = Date.now();
    try {
      const next = await choiceApi().settings();
      if (current !== watchlistLoad) return;
      const sourceChanged = settings?.provider !== next.provider;
      settings = next;
      if (settingsOn && (sourceChanged || !cacheShown)) void readCache();
      if (!readQuotes) { draw(); return; }
      let hasSaved = !!shownQuotes()?.items.some(item => typeof item.last === 'number');
      if (!hasSaved) {
        const saved = alignSavedWatchlist(deps.savedWatchlist?.(next.provider), next.watchlist);
        if (saved) {
          quotes = saved;
          failed = false;
          hasSaved = true;
        }
      }
      // Show saved prices at once with no spinner; only show working dots when nothing is saved yet.
      reading = !hasSaved;
      draw();
      const savedMs = hasSaved ? Date.now() - t0 : null;
      const result = deps.readWatchlist
        ? await deps.readWatchlist(force)
        : { answer: await deps.source().quotes(next.provider, force ? { refresh: true } : undefined) };
      if (current === watchlistLoad) {
        if (!deps.readWatchlist) {
          if (result.answer && !result.failed) deps.saveWatchlist?.(result.answer.provider, result.answer);
          deps.diag?.(`Markets watchlist (phone): saved ${savedMs === null ? '-' : `${savedMs}ms`} / fresh ${Date.now() - t0}ms`);
        }
        showQuotes(result);
      }
    } catch (error) {
      if (current !== watchlistLoad) return;
      const code = marketReadError(error);
      if (!readQuotes) { settingsStatus.textContent = marketsErrorText(code); draw(); return; }
      showQuotes({ error: code, failed: true, answer: quotes && quotes.provider === settings?.provider ? { ...quotes, stale: { error: code } } : undefined });
    }
  }

  // One change; the answer is the new settings. A refusal shows why ('not a valid ticker').
  async function update(write: () => Promise<MarketsSettings | void>, done?: string, where: 'list' | 'settings' = 'list') {
    if (busy) return;
    const note = where === 'settings' ? settingsStatus : status;
    busy = true;
    note.textContent = '';
    draw();
    try {
      const current = ++generation;
      watchlistLoad++;
      const next = await write();
      if (current !== generation) {
        deps.changed();
        return;
      }
      if (!next || next.provider !== settings?.provider) { quotes = null; reading = false; failed = false; }
      if (next) settings = next;
      loadError = '';
      companies.clear();
      note.textContent = done ?? tr('marketsSaved');
      // Pass `next` (undefined on key save/remove) so main.ts clears stale key-error rows and refreshes quotes.
      deps.changed(next ?? undefined);
    } catch (e) {
      note.textContent = marketsErrorText((e as Error).message);
    } finally { busy = false; draw(); }
  }
  const change = (body: MarketsChange, done?: string, where?: 'list' | 'settings') =>
    update(() => choiceApi().saveSettings(body), done, where);

  function setKey(value: string, target: string, panel: KeyPanel) {
    if (!deps.saveKey) return;
    const save = deps.saveKey;
    void update(async () => {
      await save(value, target);
      panel.replacing = false;
      panel.keyField.clear();
      // Refresh cached settings in case removing one key stepped down from combined -> single phone source.
      const refreshed = await choiceApi().settings().catch(() => undefined);
      if (refreshed) settings = refreshed;
    }, undefined, 'settings');
  }

  const quoteOf = (symbol: string): MarketQuote | undefined => shownQuotes()?.items.find(item => item.symbol === symbol);
  function move(at: number, by: -1 | 1) {
    if (!settings) return;
    const next = [...settings.watchlist];
    const to = at + by;
    if (to < 0 || to >= next.length) return;
    [next[at], next[to]] = [next[to], next[at]];
    void change({ watchlist: next });
  }
  function button(label: string, aria: string, run: () => void, disabled = false) {
    const b = el(doc, 'button', 'sec mkt-btn', label);
    b.type = 'button';
    b.setAttribute('aria-label', aria);
    b.disabled = busy || disabled;
    b.addEventListener('click', run);
    return b;
  }

  function loadCompany(symbol: string, shared?: Promise<MarketSecurity>, opening = false, force = false) {
    if (!settings && !shared) return;
    const prior = companies.get(symbol);
    if (!shared && !force && prior?.request) return prior.request;
    const t0 = Date.now();
    const provider = settings?.provider;
    const company = !!settings && companyCandidate(symbol) && mayOfferCompany(settings.provider, settings.providers);
    const saved = prior?.result ?? (provider ? deps.savedSecurity?.(provider, symbol, company) : undefined);
    const hasSaved = !!saved && !('error' in saved);
    const request = shared ?? readMarketSecurity(deps.source(), symbol, provider, company, saved, true, force ? { refresh: true } : undefined);
    companies.set(symbol, { result: saved, request });
    const savedMs = hasSaved ? Date.now() - t0 : null;
    void request.then(result => {
      if (companies.get(symbol)?.request !== request) return;
      companies.set(symbol, { result });
      if (!shared && provider) {
        if (!('error' in result)) deps.saveSecurity?.(provider, symbol, 'view' in result, result);
        const kind = 'view' in result ? 'company' : result.daily ? 'daily' : result.intraday ? 'intraday' : 'quote';
        deps.diag?.(`Markets ${displaySymbol(symbol)} ${kind} (phone): saved ${savedMs === null ? '-' : `${savedMs}ms`} / fresh ${Date.now() - t0}ms`);
      }
      if (opening && moduleOn && openSymbol === symbol && provider === settings?.provider && provider) {
        deps.seenOnPhone?.(provider, symbol, result);
      }
      draw();
      // The bridge answered its stored view and is reading the changed blocks: ask again shortly, while this view
      // is still the one shown (docs/markets.md 'Markets cache').
      const tries = followUps.get(symbol) ?? 0;
      if (isRefreshing(result) && tries < REFRESH_FOLLOW_TRIES) {
        followUps.set(symbol, tries + 1);
        setTimeout(() => {
          if (moduleOn && openSymbol === symbol && companies.get(symbol)?.result === result) void loadCompany(symbol);
        }, REFRESH_FOLLOW_MS);
      } else followUps.delete(symbol);
    });
    return request;
  }
  function toggleCompany(symbol: string) {
    const opening = openSymbol !== symbol;
    openSymbol = opening ? symbol : null;
    if (opening) {
      const request = loadCompany(symbol, undefined, true);
      if (request) void Promise.resolve(deps.openOnGlasses?.(symbol, request)).catch(() => {});
    }
    draw();
  }
  function drawPanel(symbol: string): HTMLElement {
    const state = companies.get(symbol)?.result;
    const width = Math.round(list.clientWidth) || 320;
    if (state && 'view' in state && settings) {
      const key = `${state.view.asOf}|${state.view.symbol}|${getLang()}|${width}`;
      const kept = panels.get(symbol);
      if (kept?.key === key && kept.result === state) return kept.node;
      const node = renderCompanyPanel(doc, state.view, settings.provider, width, Date.now(), state);
      deps.mountShare?.(node, state, settings.provider);
      node.id = panelId(symbol);
      node.setAttribute('role', 'region');
      node.setAttribute('aria-label', tr('marketsCoOpen', displaySymbol(symbol)));
      panels.set(symbol, { key, result: state, node });
      return node;
    }
    const node = el(doc, 'div', 'cv cv-quote');
    node.id = panelId(symbol);
    node.setAttribute('role', 'region');
    node.setAttribute('aria-label', displaySymbol(symbol));
    if (state?.daily || state?.intraday || state?.standIn) {
      if (state.daily) node.append(renderDailyPanel(doc, state.daily, settings?.provider ?? '', width, state.dailyError));
      if (state.intraday) node.append(renderIntradayPanel(doc, state.intraday, settings?.provider ?? '', width, state.intradayError));
      else if (state.standIn) {
        node.append(renderIntradayPanel(
          doc, state.standIn.series, settings?.provider ?? '', width, state.standInError, standInHeader(state.standIn.standIn),
        ));
      }
    }
    else if (state) node.append(el(doc, 'p', 'note', intradayMissingLine(state.intradayError)));
    // The quote detail: the glasses' detail page lines without its first (the row above names the security).
    if (state && 'detail' in state) {
      node.append(...detailLines(state.detail).slice(1).map(line => el(doc, 'p', '', line)));
    } else node.append(el(doc, 'p', 'muted', state && 'error' in state ? marketsErrorText(state.error) : tr('loadingShort')));
    return node;
  }

  function drawRow(symbol: string, at: number, count: number, dailyBanner: boolean) {
    const row = el(doc, 'div', 'mkt-row');
    const quote = quoteOf(symbol);
    // The ticker and name: a button that opens the security on the glasses and its sections under the row.
    const name = el(doc, 'button', 'mkt-sym mkt-open');
    name.type = 'button';
    name.setAttribute('aria-expanded', String(openSymbol === symbol));
    name.setAttribute('aria-controls', panelId(symbol));
    // No chevron: at 360 px the row has about 78 px for the ticker beside the price and the three 44 px buttons, and a
    // 20 px chevron broke tickers mid-word. The ticker is in the link colour instead; aria-expanded tells the state.
    const label = el(doc, 'span', 'mkt-label');
    const fields = quote ?? { symbol };
    const marker = deps.marker?.(settings!.provider, fields, reading, failed) ?? marketMarker(fields, undefined, undefined, reading, failed);
    const mark = el(doc, 'span', 'mkt-mark muted', marker);
    if (reading) {
      mark.append(el(doc, 'span', 'dot ok'));
      mark.setAttribute('role', 'img');
      mark.setAttribute('aria-label', tr('readerWorking'));
    }
    label.append(mark, el(doc, 'strong', '', displaySymbol(symbol)));
    if (quote?.name) label.append(el(doc, 'span', 'muted mkt-name', quote.name));
    name.append(label);
    name.addEventListener('click', () => toggleCompany(symbol));
    row.append(name);
    const value = el(doc, 'div', 'mkt-px');
    const hasPrice = !!quote && typeof quote.last === 'number' && (!quote.error || !!quote.cached);
    if (hasPrice) {
      value.append(el(doc, 'span', '', instrumentPrice(symbol, quote.last!)));
      if (typeof quote.changePct === 'number') {
        const direction = quote.changePct > 0 ? ' up' : quote.changePct < 0 ? ' down' : '';
        value.append(el(doc, 'span', `mkt-chg${direction}`, formatPct(quote.changePct)));
      }
      if (settings?.provider === TWELVE_DATA || settings?.provider === FMP || settings?.provider === COMBINED) value.append(el(doc, 'span', 'muted', quoteTimeText(quote)));
    }
    // Every row without a price must say why (daily limit, plan limit, missing key, unavailable, or no price).
    // Only rows that already display a cached price collapse the repeated daily-limit sentence to 'Cached quote'.
    const rowStatus = quote
      ? (hasPrice && quote.dailyLimitReset && dailyBanner
        ? (quote.cached ? tr('marketsCached') : '')
        : marketQuoteStatus(quote, quote.provider ?? settings?.provider))
      : '';
    const fallbackStatus = !hasPrice && !rowStatus && !reading ? (loadError || marketsErrorText('no price')) : '';
    if (rowStatus || fallbackStatus) value.append(el(doc, 'span', 'muted', rowStatus || fallbackStatus));
    row.append(value);
    const actions = el(doc, 'div', 'mkt-actions');
    actions.hidden = !!deps.needsPhoneKey?.();
    actions.append(
      button('↑', tr('marketsUp', displaySymbol(symbol)), () => move(at, -1), at === 0),
      button('↓', tr('marketsDown', displaySymbol(symbol)), () => move(at, 1), at === count - 1),
      button('×', tr('marketsRemove', displaySymbol(symbol)), () => {
        if (!settings) return;
        void change({ watchlist: settings.watchlist.filter(entry => entry !== symbol) }, tr('marketsRemoved', displaySymbol(symbol)));
      }),
    );
    row.append(actions);
    if (openSymbol !== symbol) return [row];
    row.classList.add('open');
    return [row, drawPanel(symbol)];
  }

  const shownQuotes = () => quotes?.provider === settings?.provider ? quotes : null;

  function externalUrl(label: string, url: string, className = '') {
    const button = el(doc, 'button', className, label);
    button.type = 'button';
    button.dataset.externalUrl = url;
    return button;
  }

  function linkifySource(text: string, sourceName: string) {
    const at = text.indexOf(sourceName);
    if (at < 0) return;
    const prefix = text.slice(0, at);
    const suffix = text.slice(at + sourceName.length);
    const parts: Array<string | HTMLElement> = [prefix];
    if (sourceName === COMBINED_SOURCE) {
      parts.push(externalUrl(TWELVE_DATA_SOURCE, 'https://twelvedata.com/'), ', ', externalUrl(FMP_SOURCE, FMP_HOME_URL));
    } else if (sourceName === FMP_SOURCE) {
      parts.push(externalUrl(FMP_SOURCE, FMP_HOME_URL));
    } else {
      parts.push(externalUrl(sourceName, 'https://twelvedata.com/'));
    }
    parts.push(suffix);
    source.replaceChildren(...parts);
  }

  function updateKeyPanel(panel: KeyPanel, providerId: typeof TWELVE_DATA | typeof FMP, shown: boolean) {
    const isFmp = providerId === FMP;
    panel.group.hidden = !shown;
    if (!shown) {
      panel.replacing = false;
      panel.keyField.clear();
      return;
    }
    const saved = !!deps.keySaved?.(providerId);
    const hasKey = !deps.keySaved || saved;
    if (!saved) panel.replacing = false;
    panel.missingNote.hidden = hasKey;
    // Inside Settings the note only says the field is empty; 'in Settings' wording is for the Markets page.
    panel.missingNote.textContent = hasKey ? '' : tr('marketsNoKeySaved');
    panel.form.hidden = !deps.saveKey;
    const labelText = tr(isFmp ? 'marketsFmpApiKey' : 'marketsApiKey');
    panel.keyLabel.textContent = labelText;
    panel.keyField.update({
      saved,
      replacing: saved && panel.replacing,
      hint: saved ? (deps.keyHint?.(providerId) ?? '') : '',
      canRemove: saved,
      disabled: busy,
      inputId: isFmp ? 'markets-fmp-key' : 'markets-key',
      placeholder: labelText,
      ariaLabel: labelText,
      submitButton: true,
      autocomplete: 'off',
      labels: {
        saved: tr('keySaved'),
        savedOnPc: tr('keySavedOnPc'),
        save: tr('marketsSaveKey'),
        replace: tr('aiReplaceKey'),
        remove: tr('marketsRemoveKey'),
        cancel: tr('cancel'),
      },
    });
    panel.getKeyLink.textContent = tr(isFmp ? 'marketsFmpGetKey' : 'marketsGetKey');
    const note = panel.form.querySelector('.in-place-note');
    if (note) note.textContent = tr('inPlaceNote');
    const setText = (selector: string, key: Parameters<typeof tr>[0]) => {
      const node = panel.form.querySelector(selector);
      if (node) node.textContent = tr(key);
    };
    setText('.key-signup-hint', 'keySignupHint');
    setText('.key-other-browser > .note', 'keyOtherBrowser');
    setText('.key-copy-link', 'keyCopyLink');
    setText('.key-support-note', 'keySupportLink');
  }

  function missingKeyLabel(provider: string | undefined): string {
    if (!deps.keySaved || !provider) return '';
    const missTwelve = (provider === TWELVE_DATA || provider === COMBINED) && !deps.keySaved(TWELVE_DATA);
    const missFmp = (provider === FMP || provider === COMBINED) && !deps.keySaved(FMP);
    if (missTwelve && missFmp) return tr('marketsBothKeysRequired');
    if (missTwelve) return tr('marketsKeyRequired');
    if (missFmp) return tr('marketsFmpKeyRequired');
    return '';
  }

  function fillOwnKeys() {
    const sentence = tr('marketsOwnKeysNote');
    const twelvePhrase = tr('marketsTwelveTermsLink');
    const fmpPhrase = tr('marketsFmpTermsLink');
    const twelveAt = sentence.indexOf(twelvePhrase);
    const fmpAt = sentence.indexOf(fmpPhrase);
    if (twelveAt < 0 || fmpAt < 0 || twelveAt > fmpAt) {
      ownKeys.replaceChildren(sentence);
      return;
    }
    ownKeys.replaceChildren(
      sentence.slice(0, twelveAt),
      externalUrl(twelvePhrase, TWELVE_DATA_TERMS),
      sentence.slice(twelveAt + twelvePhrase.length, fmpAt),
      externalUrl(fmpPhrase, FMP_TERMS_URL),
      sentence.slice(fmpAt + fmpPhrase.length),
    );
  }

  // The configured source, in the short form the pages already use (Twelve Data, FMP, or both).
  function activeSourceText(): string {
    if (!settings) return '';
    if (settings.provider === COMBINED) return COMBINED_NAME;
    const provider = settings.providers.find(item => item.id === settings!.provider);
    if (provider?.source) return provider.source;
    if (settings.provider === 'demo') return tr('marketsDemoChoice');
    return provider?.name ?? '';
  }

  function draw() {
    if (!moduleOn && !settingsOn) return;
    const available = shownQuotes();
    const dailyBanners: string[] = [];
    const seenDaily = new Set<string>();
    for (const item of available?.items ?? []) {
      if (!item.dailyLimitReset) continue;
      const prov = item.provider ?? available?.provider;
      const k = `${prov ?? ''}|${item.dailyLimitReset}`;
      if (seenDaily.has(k)) continue;
      seenDaily.add(k);
      dailyBanners.push(dailyLimitText(item.dailyLimitReset, prov));
    }
    if (!dailyBanners.length && available?.dailyLimitReset) {
      dailyBanners.push(dailyLimitText(available.dailyLimitReset, available.provider));
    }
    const dailyReset = dailyBanners.length > 0;
    const watchlist = settings?.watchlist ?? [];
    if (openSymbol && settings && !watchlist.includes(openSymbol)) openSymbol = null;

    const choices = settings ? marketSourceChoices(settings.providers) : [];
    const needsTwelve = settings?.provider === TWELVE_DATA || settings?.provider === COMBINED;
    const needsFmp = settings?.provider === FMP || settings?.provider === COMBINED;
    if (moduleOn) {
      const setup = !!deps.needsPhoneKey?.();
      dailyLimit.hidden = setup || !dailyReset;
      dailyLimit.textContent = dailyBanners.join(' · ');
      list.replaceChildren(...(settings
        ? watchlist.length ? watchlist.flatMap((symbol, at) => drawRow(symbol, at, watchlist.length, dailyReset)) : [el(doc, 'p', 'muted', tr('marketsEmptyPhone'))]
        : [el(doc, 'p', 'muted', loadError || tr('loadingShort'))]));
      // The source, the data time and the delay of what the list shows (the contest's rules: every view names them),
      // plus daily quota only when it matters (>= 80% of free allowance or daily limit reached).
      const baseSource = available ? sourceLine(available) : '';
      const quotaText = marketQuotaLine(deps.quota?.(settings?.provider) ?? []);
      const sourceText = [baseSource, quotaText].filter(Boolean).join(' · ');
      source.textContent = sourceText;
      if (available && (available.provider === TWELVE_DATA || available.provider === FMP || available.provider === COMBINED)) {
        linkifySource(source.textContent, available.source);
      }
      source.hidden = !sourceText;
      if (setup) status.textContent = '';
      else if (loadError && settings) status.textContent = loadError;
      activeSource.textContent = activeSourceText();
      changeButton.textContent = tr('marketsChangeInSettings');
      changeLine.hidden = setup || !settings;
      const full = !!settings && watchlist.length >= settings.max;
      form.hidden = setup || settings?.max === 0;
      add.disabled = busy || !settings || full;
      input.disabled = busy || !settings || full;
      const phone = needsTwelve || needsFmp;
      input.placeholder = full ? tr('marketsFull', settings!.max)
        : needsFmp ? 'AAPL, 0700.HK, ^GSPC' : needsTwelve ? 'AAPL' : tr('marketsAddPlaceholder');
      title.textContent = tr(setup ? 'marketsDemoChoice' : 'marketsWatchlist');
      symbolNote.hidden = setup || !phone;
      symbolNote.textContent = tr(needsFmp ? 'marketsFmpSymbols' : 'marketsTwelveSymbols');
      refresh.disabled = busy;
      tickerNote.hidden = settings?.provider !== 'bloomberg' || form.hidden;
      tickerNote.textContent = tr('marketsTickerNote');
      const missing = setup ? tr('marketsPhoneSetup') : missingKeyLabel(settings?.provider);
      keyNeeded.hidden = !missing;
      keyNeededButton.textContent = missing;
      keyNeededButton.disabled = busy;
    }

    drawCache();
    if (!settingsOn) return;
    providerBox.hidden = choices.length < 2;
    const radioNodes: HTMLElement[] = [];
    for (const id of choices) {
      const row = el(doc, 'label', 'check');
      const radio = el(doc, 'input');
      radio.type = 'radio';
      radio.name = 'markets-single';
      radio.value = id;
      radio.checked = id === settings?.provider;
      radio.disabled = busy;
      radio.addEventListener('change', () => {
        if (!radio.checked || busy || id === settings?.provider) return;
        void change({ provider: id }, undefined, 'settings');
      });
      row.append(radio, el(doc, 'span', '', marketChoiceLabel(id, settings?.providers ?? [])));
      radioNodes.push(row);
    }
    singleRows.replaceChildren(...radioNodes);

    const automatic = !!deps.automaticSource?.();
    const showTwelve = automatic || !!needsTwelve;
    const showFmp = automatic || !!needsFmp;
    updateKeyPanel(twelvePanel, TWELVE_DATA, showTwelve);
    updateKeyPanel(fmpPanel, FMP, showFmp);
    fillOwnKeys();

    // Keep persistent phone panel nodes attached so key inputs never lose focus or typed text on redraw.
    const desiredChildren: HTMLElement[] = [singleRows];
    if (showTwelve) desiredChildren.push(twelvePanel.group);
    if (showFmp) desiredChildren.push(fmpPanel.group);
    if (desiredChildren.some((node, idx) => providersList.children[idx] !== node) || providersList.children.length !== desiredChildren.length) {
      providersList.replaceChildren(...desiredChildren);
    }

    thresholdBox.hidden = !deps.setThreshold;
    if (!thresholdBox.hidden) {
      thresholdLabel.textContent = tr('marketsNewThreshold');
      markLegend.textContent = tr('marketsMarkLegend');
      thresholdSelect.disabled = savingThreshold;
      const selected = deps.threshold?.() ?? DEFAULT_MARKET_THRESHOLD;
      thresholdSelect.replaceChildren(...MARKET_THRESHOLDS.map(value => {
        const option = el(doc, 'option', '', `${fixed(value, value === 0.5 ? 1 : 0)}%`);
        option.value = String(value);
        option.selected = value === selected;
        return option;
      }));
    }
  }

  // Add: the typed text goes through the same lookup as a spoken one (markets-lookup.ts resolveMarketLookup), so
  // "bitcoin" adds XBTUSD Curncy on Bloomberg and BTCUSD on FMP. One clear match is added; several are offered as
  // buttons (at most 3); no lookup, a failed one or no match adds the text as typed, the behaviour before asset classes.
  const addChoices = el(doc, 'div', 'mkt-add-choices');
  addChoices.id = 'markets-add-choices';
  addChoices.hidden = true;
  form.after(addChoices);
  let adding = 0;
  const clearChoices = () => { addChoices.replaceChildren(); addChoices.hidden = true; };
  const addSymbol = (symbol: string, match?: MarketMatch) => {
    if (!settings) return;
    if (settings.watchlist.length >= settings.max) { status.textContent = tr('marketsFull', settings.max); return; }
    if (match) rememberAssetClass(match.symbol, matchFacts(match).assetClass);
    clearChoices();
    void change({ watchlist: [...settings.watchlist, symbol] }).then(() => { if (!status.textContent || status.textContent === tr('marketsSaved')) input.value = ''; });
  };
  async function findForAdd(text: string): Promise<MarketMatch[]> {
    const api = choiceApi(), provider = settings?.provider;
    // A symbol written in a provider's own form is added as typed: a Bloomberg yellow key (SPX Index, EURUSD Curncy),
    // an FMP or Twelve Data qualifier (^GSPC, 0700.HK, 700:HKEX, EUR/USD, EURUSD=X).
    if (/ (?:Equity|Index|Curncy|Comdty|Govt|Corp|Mtge|Muni|Pfd|M-Mkt)$/i.test(text) || /[\^:=/.]/.test(text)) return [];
    const lookup = parseMarketLookup(text, true);
    if (!api.lookup || !provider || provider === 'demo' || !lookup?.query) return [];
    const result = await resolveMarketLookup(lookup, [{ id: provider, search: request => api.lookup!(request, provider) }],
      () => {}, () => true, { preferences: () => ({ watchlist: settings?.watchlist ?? [] }) }).catch(() => undefined);
    return result?.matches ?? [];
  }
  form.addEventListener('submit', event => {
    event.preventDefault();
    const text = input.value.trim();
    if (!text || !settings || busy) return;
    if (settings.watchlist.length >= settings.max) { status.textContent = tr('marketsFull', settings.max); return; }
    const run = ++adding;
    clearChoices();
    void findForAdd(text).then(matches => {
      if (run !== adding || !settings) return;
      if (!matches.length) return addSymbol(text);
      if (matches.length === 1 && !matches[0].inferred) return addSymbol(matches[0].symbol, matches[0]);
      addChoices.append(el(doc, 'p', 'note', tr('marketsAddPick')));
      for (const match of matches.slice(0, 3)) {
        const pick = el(doc, 'button', 'mkt-add-choice', `${match.name.slice(0, 40)} · ${displaySymbol(match.symbol)}`);
        pick.type = 'button';
        pick.addEventListener('click', () => addSymbol(match.symbol, match));
        addChoices.append(pick);
      }
      addChoices.hidden = false;
    });
  });
  thresholdSelect.addEventListener('change', async () => {
    if (!deps.setThreshold || savingThreshold) return;
    savingThreshold = true;
    thresholdSelect.disabled = true;
    try { await deps.setThreshold(Number(thresholdSelect.value) as MarketThreshold); }
    catch { settingsStatus.textContent = tr('marketsStorage'); }
    finally { savingThreshold = false; draw(); }
  });
  refresh.addEventListener('click', () => {
    status.textContent = '';
    void load(true, true);
    if (openSymbol) void loadCompany(openSymbol, undefined, false, true);
  });

  return {
    // The module page and Settings are separate cards. Both flags can be true together in tests; the phone shows one page.
    render(onModulePage: boolean, settingsPage = false, _glassesOnMarkets = false) {
      const moduleVisible = !!onModulePage && deps.offered();
      const settingsVisible = !!settingsPage && deps.offered();
      const wasModule = moduleOn;
      const wasSettings = settingsOn;
      moduleOn = moduleVisible;
      settingsOn = settingsVisible;
      card.hidden = !moduleVisible;
      settingsCard.hidden = !settingsVisible;
      if (!moduleVisible) openSymbol = null;
      if (!moduleVisible && !settingsVisible) {
        if (wasModule || wasSettings) { generation++; watchlistLoad++; }
        return;
      }
      // Opening the module page reads the watchlist, unless the glasses already own that read.
      // When returning to Markets with missing or blank placeholder rows (e.g. after switching radios), read immediately.
      // Settings only needs the saved source and keys. A redraw of the page already open does not read again.
      const hasBlankRows = !shownQuotes() || shownQuotes()!.items.some(item =>
        typeof item.last !== 'number' && !item.error && !item.dailyLimitReset && item.retrySeconds === undefined);
      if (settingsVisible && !wasSettings && settings) void readCache();
      if (!settings) void load(moduleVisible && !deps.readWatchlist);
      else if (moduleVisible && !wasModule && (!deps.readWatchlist || (!reading && hasBlankRows))) void load(true);
      else draw();
    },
    // The glasses read new quotes: the card shows the same ones.
    showQuotes,
    refreshWatchlist() { if (moduleOn) void load(true); },
    reload() { quotes = null; loadError = ''; reading = false; failed = false; companies.clear(); openSymbol = null; settings = null; if (moduleOn || settingsOn) void load(moduleOn && !deps.readWatchlist); },
    reset() { settings = null; quotes = null; loadError = ''; reading = false; failed = false; twelvePanel.replacing = false; fmpPanel.replacing = false; twelvePanel.keyField.clear(); fmpPanel.keyField.clear(); generation++; watchlistLoad++; companies.clear(); openSymbol = null; },
    // The glasses opened a security (their own click): the phone opens the same one under its row.
    showSecurity(symbol: string, request?: Promise<MarketSecurity>) {
      openSymbol = symbol;
      void loadCompany(symbol, request);
      draw();
    },
  };
}
