// The Markets module page is the watchlist. Settings > Markets is the data source, keys and threshold.
// The two cards share one read of the saved settings. The glasses' source picker is unchanged.
// Phone sources (Twelve Data and FMP) are independent checkbox toggles so either or both may be on simultaneously;
// bridge/Demo sources (Bloomberg, Yahoo, Demo) are single-choice radios that turn phone sources off when chosen.
// A tap on a ticker (2026-12-10, Eugene: "you already have the securities in the watch list, can you make them clickable
// so that g2 goes to that securities page?") opens it on the glasses (main.ts openMarketFromPhone: Markets first, then the
// security, the watchlist cursor on its row) and, under the row, the company view's sections (app/src/phone-company.ts)
// when the source has them (Bloomberg, FMP, Twelve Data + FMP, Demo data), else the quote detail the glasses show
// (Eugene, 2026-12-10: "we don't need the consensus data screens when ppl don't have bbg": no placeholder about what is missing).
import { getLang, t as tr } from './i18n';
import { dailyLimitText, detailLines, displaySymbol, fixed, formatPct, formatPrice, intradayMissingLine, marketQuoteStatus, marketReadError, marketsErrorText, quoteTimeText, sourceLine,
  type MarketQuote, type MarketQuotes, type MarketSecurity, type MarketWatchlist, type MarketsChange, type MarketsSettings, type MarketsSource } from './markets';
import { companyCandidate, mayOfferCompany, readMarketSecurity } from './markets-company';
import { TWELVE_DATA, TWELVE_DATA_SOURCE } from './markets-twelve-data';
import { FMP, FMP_HOME_URL, FMP_SIGNUP_URL, FMP_SOURCE, FMP_TERMS_URL } from './markets-fmp';
import { COMBINED, COMBINED_SOURCE } from './markets-combined';
import { renderCompanyPanel, renderIntradayPanel } from './phone-company';
import { DEFAULT_MARKET_THRESHOLD, MARKET_THRESHOLDS, marketMarker, type MarketThreshold } from './markets-read';

// Twelve Data's terms (Eugene, 2026-12-10): the key is the user's own account, under the provider's terms.
export const TWELVE_DATA_TERMS = 'https://twelvedata.com/terms';

export type MarketsDeps = {
  offered(): boolean;
  source(): MarketsSource;
  // The glasses supply the watchlist when their Markets module opens.
  readWatchlist?(): Promise<MarketWatchlist>;
  changed(settings?: MarketsSettings): void;
  keySaved?(provider?: string): boolean;
  saveKey?(key: string, provider?: string): Promise<void>;
  creditsToday?(provider?: string): number;
  marker?(provider: string, quote: MarketQuote, reading: boolean, failed: boolean): string;
  threshold?(): MarketThreshold;
  setThreshold?(value: MarketThreshold): Promise<void>;
  seenOnPhone?(provider: string, symbol: string, result: MarketSecurity): void;
  enterDemo?(): Promise<void>;
  // A tap on a ticker: the glasses show that security (main.ts openMarketFromPhone).
  openOnGlasses?(symbol: string, request: Promise<MarketSecurity>): unknown;
  // Opens Settings > Markets (phone.ts revealSetting), the same path as the News status line.
  reveal?(id: string): void;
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
  toggle: HTMLInputElement;
  labelSpan: HTMLSpanElement;
  missingNote: HTMLParagraphElement;
  form: HTMLFormElement;
  keyLabel: HTMLLabelElement;
  keyInput: HTMLInputElement;
  saveBtn: HTMLButtonElement;
  removeBtn: HTMLButtonElement;
  getKeyLink: HTMLAnchorElement;
  limits: HTMLParagraphElement;
  credits: HTMLParagraphElement;
  terms: HTMLParagraphElement;
};

export function createPhoneMarkets(deps: MarketsDeps, doc: Document = document) {
  const $ = <T extends HTMLElement = HTMLElement>(id: string) => doc.getElementById(id) as T;
  const card = $('markets-card'), list = $('markets-list'), source = $('markets-source'), status = $('markets-status');
  const settingsCard = $('markets-settings-card'), settingsStatus = $('markets-settings-status');
  const form = $<HTMLFormElement>('markets-form'), input = $<HTMLInputElement>('markets-input'), add = $<HTMLButtonElement>('markets-add');
  const providerBox = $('markets-provider-box'), providersList = $('markets-providers');
  const refresh = $<HTMLButtonElement>('markets-refresh');
  const tickerNote = $('markets-ticker-note');
  const title = $('markets-title');
  const changeLine = $('markets-change'), activeSource = $('markets-active-source');
  const changeButton = $<HTMLButtonElement>('markets-change-settings');

  const yahooNote = el(doc, 'p', 'note');
  yahooNote.id = 'markets-yahoo-note';
  yahooNote.hidden = true;
  const combinedNote = el(doc, 'p', 'note');
  combinedNote.id = 'markets-combined-note';
  combinedNote.hidden = true;
  const dailyLimit = el(doc, 'p', 'note');
  dailyLimit.id = 'markets-daily-limit';
  dailyLimit.hidden = true;
  list.before(dailyLimit);
  const symbolNote = el(doc, 'p', 'note');
  tickerNote.after(symbolNote);

  function createKeyPanel(providerId: typeof TWELVE_DATA | typeof FMP): KeyPanel {
    const isFmp = providerId === FMP;
    const group = el(doc, 'div', 'mkt-provider-group');
    group.dataset.provider = providerId;
    const checkRow = el(doc, 'label', 'check');
    const toggle = el(doc, 'input');
    toggle.type = 'checkbox';
    toggle.value = providerId;
    const labelSpan = el(doc, 'span');
    checkRow.append(toggle, labelSpan);
    const missingNote = el(doc, 'p', 'account-state');
    missingNote.hidden = true;

    const keyForm = el(doc, 'form', 'mkt-provider-form');
    keyForm.id = isFmp ? 'markets-fmp-form' : 'markets-twelve-form';
    const keyLabel = el(doc, 'label');
    const keyInput = el(doc, 'input');
    keyInput.id = isFmp ? 'markets-fmp-key' : 'markets-key';
    keyInput.type = 'password';
    keyInput.autocomplete = 'off';
    keyInput.spellcheck = false;
    keyInput.setAttribute('autocapitalize', 'off');
    keyLabel.htmlFor = keyInput.id;
    const saveBtn = el(doc, 'button');
    saveBtn.type = 'submit';
    const removeBtn = el(doc, 'button', 'sec');
    removeBtn.type = 'button';
    const getKeyLink = el(doc, 'a');
    getKeyLink.href = isFmp ? FMP_SIGNUP_URL : 'https://twelvedata.com/';
    getKeyLink.target = '_blank';
    getKeyLink.rel = 'noreferrer';
    const limits = el(doc, 'p', 'note');
    const credits = el(doc, 'p', 'note');
    credits.id = isFmp ? 'markets-fmp-credits' : 'markets-credits';
    credits.hidden = true;
    const terms = el(doc, 'p', 'note');
    terms.id = isFmp ? 'markets-fmp-terms' : 'markets-terms';
    const keyActions = el(doc, 'div', 'mkt-add');
    keyActions.append(keyInput, saveBtn);
    const keyLinks = el(doc, 'div', 'doc-actions');
    keyLinks.append(removeBtn, getKeyLink);
    keyForm.append(keyLabel, keyActions, keyLinks, limits, credits, terms);
    group.append(checkRow, missingNote, keyForm);

    toggle.addEventListener('change', () => {
      if (!settings || busy) { draw(); return; }
      const wantOn = toggle.checked;
      if (wantOn && deps.keySaved && !deps.keySaved(providerId)) {
        toggle.checked = false;
        settingsStatus.textContent = tr(isFmp ? 'marketsFmpKeyRequired' : 'marketsKeyRequired');
        return;
      }
      const curTwelve = settings.provider === TWELVE_DATA || settings.provider === COMBINED;
      const curFmp = settings.provider === FMP || settings.provider === COMBINED;
      const nextTwelve = providerId === TWELVE_DATA ? wantOn : curTwelve;
      const nextFmp = providerId === FMP ? wantOn : curFmp;
      const next = nextTwelve && nextFmp ? COMBINED : nextTwelve ? TWELVE_DATA : nextFmp ? FMP : null;
      if (!next) {
        // Keep at least one source active; select a radio option (Bloomberg/Yahoo/Demo) to switch away.
        toggle.checked = true;
        return;
      }
      if (next !== settings.provider) void change({ provider: next }, undefined, 'settings');
    });
    keyForm.addEventListener('submit', event => {
      event.preventDefault();
      if (keyInput.value.trim()) setKey(keyInput.value, providerId, keyInput);
    });
    removeBtn.addEventListener('click', () => setKey('', providerId, keyInput));

    return { group, toggle, labelSpan, missingNote, form: keyForm, keyLabel, keyInput, saveBtn, removeBtn, getKeyLink, limits, credits, terms };
  }

  const twelvePanel = createKeyPanel(TWELVE_DATA);
  const fmpPanel = createKeyPanel(FMP);
  const singleRows = el(doc, 'div');
  const thresholdBox = el(doc, 'div');
  const thresholdLabel = el(doc, 'label');
  const thresholdSelect = el(doc, 'select');
  const markLegend = el(doc, 'p', 'note');
  thresholdSelect.id = 'markets-new-threshold';
  thresholdLabel.htmlFor = thresholdSelect.id;
  thresholdBox.append(thresholdLabel, thresholdSelect, markLegend);
  thresholdBox.hidden = true;
  providerBox.after(thresholdBox);
  changeButton.addEventListener('click', () => deps.reveal?.('markets-provider-label'));

  let settings: MarketsSettings | null = null;
  let quotes: MarketQuotes | null = null;
  let loadError = '', busy = false, moduleOn = false, settingsOn = false, generation = 0, watchlistLoad = 0;
  // The ticker whose sections are open under its row (one at a time), and each ticker's company view as last read.
  let openSymbol: string | null = null;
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

  async function load(readQuotes: boolean) {
    const current = ++watchlistLoad;
    try {
      const next = await deps.source().settings();
      if (current !== watchlistLoad) return;
      settings = next;
      draw();
      if (!readQuotes) return;
      reading = true;
      draw();
      const result = deps.readWatchlist ? await deps.readWatchlist() : { answer: await deps.source().quotes(next.provider) };
      if (current === watchlistLoad) showQuotes(result);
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
    update(() => deps.source().saveSettings(body), done, where);

  function setKey(value: string, target: string, inputEl: HTMLInputElement) {
    if (!deps.saveKey) return;
    const save = deps.saveKey;
    void update(async () => {
      await save(value, target);
      inputEl.value = '';
      // Refresh cached settings in case removing one key stepped down from combined -> single phone source.
      const refreshed = await deps.source().settings().catch(() => undefined);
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

  function loadCompany(symbol: string, shared?: Promise<MarketSecurity>, opening = false) {
    if (!settings && !shared) return;
    const prior = companies.get(symbol);
    if (!shared && prior?.request) return prior.request;
    const provider = settings?.provider;
    const company = !!settings && companyCandidate(symbol) && mayOfferCompany(settings.provider, settings.providers);
    const request = shared ?? readMarketSecurity(deps.source(), symbol, provider, company, prior?.result);
    companies.set(symbol, { result: prior?.result, request });
    void request.then(result => {
      if (companies.get(symbol)?.request !== request) return;
      companies.set(symbol, { result });
      if (opening && moduleOn && openSymbol === symbol && provider === settings?.provider && provider) {
        deps.seenOnPhone?.(provider, symbol, result);
      }
      draw();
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
    if (state?.intraday) node.append(renderIntradayPanel(doc, state.intraday, settings?.provider ?? '', width, state.intradayError));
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
    if (quote && typeof quote.last === 'number' && (!quote.error || quote.cached)) {
      value.append(el(doc, 'span', '', formatPrice(quote.last)));
      if (typeof quote.changePct === 'number') {
        const direction = quote.changePct > 0 ? ' up' : quote.changePct < 0 ? ' down' : '';
        value.append(el(doc, 'span', `mkt-chg${direction}`, formatPct(quote.changePct)));
      }
      if (settings?.provider === TWELVE_DATA || settings?.provider === FMP || settings?.provider === COMBINED) value.append(el(doc, 'span', 'muted', quoteTimeText(quote)));
    }
    const rowStatus = quote
      ? (quote.dailyLimitReset && dailyBanner ? (quote.cached ? tr('marketsCached') : '') : marketQuoteStatus(quote, quote.provider ?? settings?.provider))
      : '';
    if (rowStatus) value.append(el(doc, 'span', 'muted', rowStatus));
    row.append(value);
    const actions = el(doc, 'div', 'mkt-actions');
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

  function appendLinkedTerms(target: HTMLElement, sentence: string, phrase: string, href: string) {
    const cut = sentence.indexOf(phrase);
    const link = el(doc, 'a', '', phrase);
    link.href = href;
    link.target = '_blank';
    link.rel = 'noreferrer';
    target.replaceChildren(...(cut >= 0 ? [sentence.slice(0, cut), link, sentence.slice(cut + phrase.length)] : [sentence, ' ', link]));
  }

  function linkifySource(text: string, sourceName: string) {
    const at = text.indexOf(sourceName);
    if (at < 0) return;
    const prefix = text.slice(0, at);
    const suffix = text.slice(at + sourceName.length);
    const makeLink = (label: string, href: string) => {
      const link = el(doc, 'a', '', label);
      link.href = href;
      link.target = '_blank';
      link.rel = 'noreferrer';
      return link;
    };
    const parts: Array<string | HTMLElement> = [prefix];
    if (sourceName === COMBINED_SOURCE) {
      parts.push(makeLink(TWELVE_DATA_SOURCE, 'https://twelvedata.com/'), ', ', makeLink(FMP_SOURCE, FMP_HOME_URL));
    } else if (sourceName === FMP_SOURCE) {
      parts.push(makeLink(FMP_SOURCE, FMP_HOME_URL));
    } else {
      parts.push(makeLink(sourceName, 'https://twelvedata.com/'));
    }
    parts.push(suffix);
    source.replaceChildren(...parts);
  }

  function updateKeyPanel(panel: KeyPanel, providerId: typeof TWELVE_DATA | typeof FMP, checked: boolean, offered: boolean) {
    const isFmp = providerId === FMP;
    panel.group.hidden = !offered;
    if (!offered) return;
    const hasKey = !deps.keySaved || !!deps.keySaved(providerId);
    panel.labelSpan.textContent = tr(isFmp ? 'marketsFmpChoice' : 'marketsPhoneChoice');
    panel.toggle.checked = checked;
    panel.toggle.disabled = busy || (!hasKey && !checked);
    panel.missingNote.hidden = hasKey;
    panel.missingNote.textContent = hasKey ? '' : tr(isFmp ? 'marketsFmpKeyRequired' : 'marketsKeyRequired');
    // Settings holds every phone source's key, including one that is still off, so a key can be saved before the toggle.
    const showForm = !!deps.saveKey;
    panel.form.hidden = !showForm;
    panel.keyInput.disabled = panel.saveBtn.disabled = busy;
    panel.keyLabel.textContent = tr(isFmp ? 'marketsFmpApiKey' : 'marketsApiKey');
    panel.keyInput.placeholder = deps.keySaved?.(providerId) ? tr('marketsKeySaved') : '';
    panel.saveBtn.textContent = tr('marketsSaveKey');
    panel.removeBtn.textContent = tr('marketsRemoveKey');
    panel.removeBtn.disabled = busy || !deps.keySaved?.(providerId);
    panel.getKeyLink.href = isFmp ? FMP_SIGNUP_URL : 'https://twelvedata.com/';
    panel.getKeyLink.textContent = tr(isFmp ? 'marketsFmpGetKey' : 'marketsGetKey');
    panel.limits.textContent = tr(isFmp ? 'marketsFmpLimits' : 'marketsBasicLimits');
    const usedToday = deps.creditsToday ? deps.creditsToday(providerId) : undefined;
    panel.credits.hidden = usedToday === undefined;
    if (usedToday !== undefined) {
      panel.credits.textContent = tr(isFmp ? 'marketsFmpCallsToday' : 'marketsTwelveCreditsToday', fixed(usedToday, 0));
    }
    appendLinkedTerms(
      panel.terms,
      tr(isFmp ? 'marketsFmpTerms' : 'marketsTwelveTerms'),
      tr(isFmp ? 'marketsFmpTermsLink' : 'marketsTwelveTermsLink'),
      isFmp ? FMP_TERMS_URL : TWELVE_DATA_TERMS,
    );
  }

  // The configured source, in the short form the pages already use (Twelve Data, FMP, or both).
  function activeSourceText(): string {
    if (!settings) return '';
    if (settings.provider === COMBINED) return COMBINED_SOURCE;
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

    // The data source: single-choice radios for Bloomberg / Yahoo / Demo, independent checkboxes for Twelve Data & FMP.
    const demo = settings?.provider === 'demo';
    const providers = (settings?.providers ?? []).filter(provider => provider.id !== 'yahoo' || provider.where === 'bridge');
    const singleProviders = providers.filter(provider => provider.id !== TWELVE_DATA && provider.id !== FMP);
    if (settings && !demo && deps.enterDemo) singleProviders.push({ id: 'demo', name: tr('marketsDemoChoice'), source: '', delayNote: '', where: 'phone' });
    const hasTwelve = providers.some(provider => provider.id === TWELVE_DATA);
    const hasFmp = providers.some(provider => provider.id === FMP);
    const totalChoices = singleProviders.length + Number(hasTwelve) + Number(hasFmp);
    const yahooOffered = singleProviders.some(provider => provider.id === 'yahoo');
    const yahoo = yahooOffered && settings?.provider === 'yahoo';
    const isTwelveOn = settings?.provider === TWELVE_DATA || settings?.provider === COMBINED;
    const isFmpOn = settings?.provider === FMP || settings?.provider === COMBINED;
    if (moduleOn) {
      dailyLimit.hidden = !dailyReset;
      dailyLimit.textContent = dailyBanners.join(' · ');
      list.replaceChildren(...(settings
        ? watchlist.length ? watchlist.flatMap((symbol, at) => drawRow(symbol, at, watchlist.length, dailyReset)) : [el(doc, 'p', 'muted', tr('marketsEmptyPhone'))]
        : [el(doc, 'p', 'muted', loadError || tr('loadingShort'))]));
      // The source, the data time and the delay of what the list shows (the contest's rules: every view names them).
      source.textContent = available ? sourceLine(available) : '';
      if (available?.provider === TWELVE_DATA || available?.provider === FMP || available?.provider === COMBINED) {
        linkifySource(source.textContent, available.source);
      }
      source.hidden = !available;
      if (loadError && settings) status.textContent = loadError;
      activeSource.textContent = activeSourceText();
      changeButton.textContent = tr('marketsChangeInSettings');
      changeLine.hidden = !settings;
      const full = !!settings && watchlist.length >= settings.max;
      form.hidden = settings?.max === 0;
      add.disabled = busy || !settings || full;
      input.disabled = busy || !settings || full;
      const phone = isTwelveOn || isFmpOn;
      input.placeholder = full ? tr('marketsFull', settings!.max)
        : yahoo ? tr('marketsYahooSymbols') : isFmpOn ? 'AAPL, 0700.HK, ^GSPC' : isTwelveOn ? 'AAPL' : tr('marketsAddPlaceholder');
      title.textContent = tr('marketsWatchlist');
      symbolNote.hidden = !phone;
      symbolNote.textContent = tr(isFmpOn ? 'marketsFmpSymbols' : 'marketsTwelveSymbols');
      refresh.disabled = busy;
      tickerNote.hidden = (settings?.provider !== 'bloomberg' && !yahoo) || form.hidden;
      tickerNote.textContent = tr(yahoo ? 'marketsYahooSymbols' : 'marketsTickerNote');
    }

    if (!settingsOn) return;
    providerBox.hidden = totalChoices < 2;
    yahooNote.hidden = !yahooOffered;
    yahooNote.textContent = yahooNote.hidden ? '' : tr('marketsYahooNote');
    combinedNote.hidden = !(hasTwelve && hasFmp);
    combinedNote.textContent = combinedNote.hidden ? '' : tr('marketsCombinedNote');

    const radioNodes: HTMLElement[] = [];
    for (const provider of singleProviders) {
      const label = provider.id === 'yahoo' ? tr('marketsYahooChoice')
        : provider.id === 'bloomberg' ? tr('marketsBloombergChoice')
        : provider.id === 'demo' ? tr('marketsDemoChoice') : provider.name;
      const row = el(doc, 'label', 'check');
      const radio = el(doc, 'input');
      radio.type = 'radio';
      radio.name = 'markets-single';
      radio.value = provider.id;
      radio.checked = provider.id === settings?.provider;
      radio.disabled = busy;
      radio.addEventListener('change', () => {
        if (!radio.checked || busy) return;
        if (provider.id === 'demo' && settings?.provider !== 'demo') void deps.enterDemo?.();
        else if (provider.id !== settings?.provider) void change({ provider: provider.id }, undefined, 'settings');
      });
      row.append(radio, el(doc, 'span', '', label));
      radioNodes.push(row);
      if (provider.id === 'yahoo' && !yahooNote.hidden) radioNodes.push(yahooNote);
    }
    singleRows.replaceChildren(...radioNodes);

    updateKeyPanel(twelvePanel, TWELVE_DATA, isTwelveOn, hasTwelve);
    updateKeyPanel(fmpPanel, FMP, isFmpOn, hasFmp);

    // Keep persistent phone panel nodes attached so key inputs never lose focus or typed text on redraw.
    const desiredChildren: HTMLElement[] = [singleRows];
    if (hasTwelve && hasFmp) desiredChildren.push(combinedNote);
    if (hasTwelve) desiredChildren.push(twelvePanel.group);
    if (hasFmp) desiredChildren.push(fmpPanel.group);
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

  form.addEventListener('submit', event => {
    event.preventDefault();
    const text = input.value.trim();
    if (!text || !settings || busy) return;
    if (settings.watchlist.length >= settings.max) { status.textContent = tr('marketsFull', settings.max); return; }
    void change({ watchlist: [...settings.watchlist, text] }).then(() => { if (!status.textContent || status.textContent === tr('marketsSaved')) input.value = ''; });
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
    void load(true);
    if (openSymbol) void loadCompany(openSymbol);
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
      // Settings only needs the saved source and keys. A redraw of the page already open does not read again.
      if (!settings) void load(moduleVisible && !deps.readWatchlist);
      else if (moduleVisible && !wasModule && !deps.readWatchlist) void load(true);
      else draw();
    },
    // The glasses read new quotes: the card shows the same ones.
    showQuotes,
    refreshWatchlist() { if (moduleOn) void load(true); },
    reload() { quotes = null; loadError = ''; reading = false; failed = false; companies.clear(); openSymbol = null; settings = null; if (moduleOn || settingsOn) void load(moduleOn && !deps.readWatchlist); },
    reset() { settings = null; quotes = null; loadError = ''; reading = false; failed = false; twelvePanel.keyInput.value = ''; fmpPanel.keyInput.value = ''; generation++; watchlistLoad++; companies.clear(); openSymbol = null; },
    // The glasses opened a security (their own click): the phone opens the same one under its row.
    showSecurity(symbol: string, request?: Promise<MarketSecurity>) {
      openSymbol = symbol;
      void loadCompany(symbol, request);
      draw();
    },
  };
}
