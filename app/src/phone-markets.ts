// The same Markets card serves the module page and Settings, including setup before pairing.
// The selected source keeps the watchlist that both the phone and glasses display.
// A tap on a ticker (2026-12-10, Eugene: "you already have the securities in the watch list, can you make them clickable
// so that g2 goes to that securities page?") opens it on the glasses (main.ts openMarketFromPhone: Markets first, then the
// security, the watchlist cursor on its row) and, under the row, the company view's sections (app/src/phone-company.ts)
// when the source has them (Bloomberg, Demo data), else the quote detail the glasses show (Eugene, 2026-12-10: "we
// don't need the consensus data screens when ppl don't have bbg": no placeholder about what is missing).
import { getLang, t as tr } from './i18n';
import { dailyLimitText, detailLines, displaySymbol, fixed, formatPct, formatPrice, marketQuoteStatus, marketReadError, marketsErrorText, quoteTimeText, sourceLine,
  type MarketQuote, type MarketQuotes, type MarketSecurity, type MarketWatchlist, type MarketsChange, type MarketsSettings, type MarketsSource } from './markets';
import { companyCandidate, mayOfferCompany, readMarketSecurity } from './markets-company';
import { TWELVE_DATA } from './markets-twelve-data';
import { FMP, FMP_HOME_URL, FMP_SIGNUP_URL, FMP_TERMS_URL } from './markets-fmp';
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
};
// The last result stays on screen while a refresh is in flight.
type CompanyState = { result?: MarketSecurity; request?: Promise<MarketSecurity> };

function el<K extends keyof HTMLElementTagNameMap>(doc: Document, tag: K, className = '', text = ''): HTMLElementTagNameMap[K] {
  const node = doc.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

export function createPhoneMarkets(deps: MarketsDeps, doc: Document = document) {
  const $ = <T extends HTMLElement = HTMLElement>(id: string) => doc.getElementById(id) as T;
  const card = $('markets-card'), list = $('markets-list'), source = $('markets-source'), status = $('markets-status');
  const form = $<HTMLFormElement>('markets-form'), input = $<HTMLInputElement>('markets-input'), add = $<HTMLButtonElement>('markets-add');
  const providerBox = $('markets-provider-box'), providerSelect = $<HTMLSelectElement>('markets-provider');
  const providerPreview = $('markets-provider-preview');
  const yahooNote = el(doc, 'p', 'note');
  yahooNote.id = 'markets-yahoo-note';
  yahooNote.hidden = true;
  const refresh = $<HTMLButtonElement>('markets-refresh');
  const tickerNote = $('markets-ticker-note');
  const title = $('markets-title');
  const homeParent = card.parentElement!;
  const settingsAnchor = $('conn-card');
  const keyForm = el(doc, 'form');
  const keyLabel = el(doc, 'label');
  const keyInput = el(doc, 'input');
  keyInput.id = 'markets-key';
  keyInput.type = 'password';
  keyInput.autocomplete = 'off';
  keyInput.spellcheck = false;
  keyInput.setAttribute('autocapitalize', 'off');
  keyLabel.htmlFor = keyInput.id;
  const saveKey = el(doc, 'button');
  saveKey.type = 'submit';
  const removeKey = el(doc, 'button', 'sec');
  removeKey.type = 'button';
  const getKey = el(doc, 'a');
  getKey.href = 'https://twelvedata.com/';
  getKey.target = '_blank';
  getKey.rel = 'noreferrer';
  const limits = el(doc, 'p', 'note');
  const creditsToday = el(doc, 'p', 'note');
  creditsToday.id = 'markets-credits';
  creditsToday.hidden = true;
  const dailyLimit = el(doc, 'p', 'note');
  dailyLimit.id = 'markets-daily-limit';
  dailyLimit.hidden = true;
  list.before(dailyLimit);
  const terms = el(doc, 'p', 'note');
  terms.id = 'markets-terms';
  const symbolNote = el(doc, 'p', 'note');
  const keyActions = el(doc, 'div', 'mkt-add');
  keyActions.append(keyInput, saveKey);
  const keyLinks = el(doc, 'div', 'doc-actions');
  keyLinks.append(removeKey, getKey);
  keyForm.append(keyLabel, keyActions, keyLinks, limits, creditsToday, terms);
  providerBox.after(yahooNote, keyForm);
  const thresholdBox = el(doc, 'div');
  const thresholdLabel = el(doc, 'label');
  const thresholdSelect = el(doc, 'select');
  const markLegend = el(doc, 'p', 'note');
  thresholdSelect.id = 'markets-new-threshold';
  thresholdLabel.htmlFor = thresholdSelect.id;
  thresholdBox.append(thresholdLabel, thresholdSelect, markLegend);
  keyForm.after(thresholdBox);
  tickerNote.after(symbolNote);

  let settings: MarketsSettings | null = null;
  let quotes: MarketQuotes | null = null;
  let loadError = '', busy = false, shown = false, inSettings = false, generation = 0, watchlistLoad = 0;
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
    failed = unavailable ?? (answer?.provider !== TWELVE_DATA && answer?.provider !== FMP && !!answer?.stale);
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
      showQuotes({ error: code, failed: true, answer: quotes && quotes.provider === settings?.provider ? { ...quotes, stale: { error: code } } : undefined });
    }
  }

  // One change; the answer is the new settings. A refusal shows why ('not a valid ticker').
  async function update(write: () => Promise<MarketsSettings | void>, done?: string) {
    if (busy) return;
    busy = true;
    status.textContent = '';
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
      status.textContent = done ?? tr('marketsSaved');
      deps.changed(settings ?? undefined);
    } catch (e) {
      status.textContent = marketsErrorText((e as Error).message);
    } finally { busy = false; draw(); }
  }
  const change = (body: MarketsChange, done?: string) => update(() => deps.source().saveSettings(body), done);

  function setKey(value: string) {
    if (!deps.saveKey) return;
    const save = deps.saveKey;
    const target = settings?.provider;
    void update(async () => { await save(value, target); keyInput.value = ''; });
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
      if (opening && shown && openSymbol === symbol && provider === settings?.provider && provider) {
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
    else if (state?.intradayError) node.append(el(doc, 'p', 'note', tr('marketsNoIntraday', marketsErrorText(state.intradayError))));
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
      if (settings?.provider === TWELVE_DATA || settings?.provider === FMP) value.append(el(doc, 'span', 'muted', quoteTimeText(quote)));
    }
    const rowStatus = quote
      ? (quote.dailyLimitReset && dailyBanner ? (quote.cached ? tr('marketsCached') : '') : marketQuoteStatus(quote, settings?.provider))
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

  function draw() {
    if (!shown) return;
    const available = shownQuotes();
    const dailyReset = available?.dailyLimitReset ?? available?.items.find(item => item.dailyLimitReset)?.dailyLimitReset;
    dailyLimit.hidden = !dailyReset;
    dailyLimit.textContent = dailyReset ? dailyLimitText(dailyReset, available?.provider) : '';
    const watchlist = settings?.watchlist ?? [];
    if (openSymbol && settings && !watchlist.includes(openSymbol)) openSymbol = null;
    list.replaceChildren(...(settings
      ? watchlist.length ? watchlist.flatMap((symbol, at) => drawRow(symbol, at, watchlist.length, !!dailyReset)) : [el(doc, 'p', 'muted', tr('marketsEmptyPhone'))]
      : [el(doc, 'p', 'muted', loadError || tr('loadingShort'))]));
    // The source, the data time and the delay of what the list shows (the contest's rules: every view names them).
    source.textContent = available ? sourceLine(available) : '';
    if (available?.provider === TWELVE_DATA || available?.provider === FMP) {
      const text = source.textContent;
      const at = text.indexOf(available.source);
      if (at >= 0) {
        const link = el(doc, 'a', '', available.source);
        link.href = available.provider === FMP ? FMP_HOME_URL : 'https://twelvedata.com/';
        link.target = '_blank';
        link.rel = 'noreferrer';
        source.replaceChildren(text.slice(0, at), link, text.slice(at + available.source.length));
      }
    }
    source.hidden = !available;
    if (loadError && settings) status.textContent = loadError;
    // The data source: a choice only when the PC (or the phone) offers more than one.
    const demo = settings?.provider === 'demo';
    const providers = (settings?.providers ?? []).filter(provider => provider.id !== 'yahoo' || provider.where === 'bridge');
    if (settings && !demo && deps.enterDemo) providers.push({ id: 'demo', name: tr('marketsDemoChoice'), source: '', delayNote: '', where: 'phone' });
    const yahooOffered = providers.some(provider => provider.id === 'yahoo');
    const yahoo = yahooOffered && settings?.provider === 'yahoo';
    providerBox.hidden = providers.length < 2;
    yahooNote.hidden = !inSettings || !yahooOffered;
    yahooNote.textContent = yahooNote.hidden ? '' : tr('marketsYahooNote');
    // Allow the selected Yahoo notice to wrap while retaining the native select for interaction.
    providerPreview.hidden = !yahoo;
    providerPreview.textContent = providerPreview.hidden ? '' : tr('marketsYahooChoice');
    if (providers.length > 1) {
      const options = providers.map(provider => {
        const name = provider.id === TWELVE_DATA ? tr('marketsPhoneChoice') :
          provider.id === FMP ? tr('marketsFmpChoice') :
          provider.id === 'yahoo' ? tr('marketsYahooChoice') :
          provider.id === 'bloomberg' ? tr('marketsBloombergChoice') : provider.name;
        const option = el(doc, 'option', '', name);
        option.value = provider.id;
        option.selected = provider.id === settings?.provider;
        return option;
      });
      if (!options.some(option => option.selected)) {
        const pending = el(doc, 'option', '', tr('marketsProviderTitle'));
        pending.value = '';
        pending.disabled = pending.selected = true;
        options.unshift(pending);
      }
      providerSelect.replaceChildren(...options);
    } else providerSelect.replaceChildren();
    providerSelect.disabled = busy;
    thresholdBox.hidden = !inSettings || !deps.setThreshold;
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
    const full = !!settings && watchlist.length >= settings.max;
    form.hidden = settings?.max === 0;
    add.disabled = busy || !settings || full;
    input.disabled = busy || !settings || full;
    const isTwelve = settings?.provider === TWELVE_DATA;
    const isFmp = settings?.provider === FMP;
    const phone = isTwelve || isFmp;
    input.placeholder = full ? tr('marketsFull', settings!.max)
      : yahoo ? tr('marketsYahooSymbols') : isFmp ? 'AAPL, 0700.HK, ^GSPC' : isTwelve ? 'AAPL' : tr('marketsAddPlaceholder');
    title.textContent = inSettings ? tr('moduleMarkets') : tr('marketsWatchlist');
    keyForm.hidden = !phone || !deps.saveKey;
    keyInput.disabled = saveKey.disabled = busy;
    keyLabel.textContent = tr(isFmp ? 'marketsFmpApiKey' : 'marketsApiKey');
    const hasKey = !!deps.keySaved?.(settings?.provider);
    keyInput.placeholder = hasKey ? tr('marketsKeySaved') : '';
    saveKey.textContent = tr('marketsSaveKey');
    removeKey.textContent = tr('marketsRemoveKey');
    removeKey.disabled = busy || !hasKey;
    getKey.href = isFmp ? FMP_SIGNUP_URL : 'https://twelvedata.com/';
    getKey.textContent = tr(isFmp ? 'marketsFmpGetKey' : 'marketsGetKey');
    limits.textContent = tr(isFmp ? 'marketsFmpLimits' : 'marketsBasicLimits');
    const usedToday = phone && deps.creditsToday ? deps.creditsToday(settings?.provider) : undefined;
    creditsToday.hidden = usedToday === undefined;
    if (usedToday !== undefined) {
      creditsToday.textContent = tr(isFmp ? 'marketsFmpCallsToday' : 'marketsTwelveCreditsToday', fixed(usedToday, 0));
    }
    // 'Uses your own <provider> account; <provider>'s terms apply to your key.', the terms phrase linked.
    const sentence = tr(isFmp ? 'marketsFmpTerms' : 'marketsTwelveTerms');
    const phrase = tr(isFmp ? 'marketsFmpTermsLink' : 'marketsTwelveTermsLink');
    const cut = sentence.indexOf(phrase);
    const termsLink = el(doc, 'a', '', phrase);
    termsLink.href = isFmp ? FMP_TERMS_URL : TWELVE_DATA_TERMS;
    termsLink.target = '_blank';
    termsLink.rel = 'noreferrer';
    terms.replaceChildren(...(cut >= 0 ? [sentence.slice(0, cut), termsLink, sentence.slice(cut + phrase.length)] : [sentence, ' ', termsLink]));
    symbolNote.hidden = !phone;
    symbolNote.textContent = tr(isFmp ? 'marketsFmpSymbols' : 'marketsTwelveSymbols');
    refresh.disabled = busy;
    tickerNote.hidden = (settings?.provider !== 'bloomberg' && !yahoo) || form.hidden;
    tickerNote.textContent = tr(yahoo ? 'marketsYahooSymbols' : 'marketsTickerNote');
  }

  form.addEventListener('submit', event => {
    event.preventDefault();
    const text = input.value.trim();
    if (!text || !settings || busy) return;
    if (settings.watchlist.length >= settings.max) { status.textContent = tr('marketsFull', settings.max); return; }
    void change({ watchlist: [...settings.watchlist, text] }).then(() => { if (!status.textContent || status.textContent === tr('marketsSaved')) input.value = ''; });
  });
  providerSelect.addEventListener('change', () => {
    const provider = providerSelect.value;
    if (provider === 'demo' && settings?.provider !== 'demo') void deps.enterDemo?.();
    else if (provider && provider !== settings?.provider) {
      keyInput.value = '';
      void change({ provider });
    }
  });
  thresholdSelect.addEventListener('change', async () => {
    if (!deps.setThreshold || savingThreshold) return;
    savingThreshold = true;
    thresholdSelect.disabled = true;
    try { await deps.setThreshold(Number(thresholdSelect.value) as MarketThreshold); }
    catch { status.textContent = tr('marketsStorage'); }
    finally { savingThreshold = false; draw(); }
  });
  keyForm.addEventListener('submit', event => {
    event.preventDefault();
    if (keyInput.value.trim()) setKey(keyInput.value);
  });
  removeKey.addEventListener('click', () => setKey(''));
  refresh.addEventListener('click', () => {
    status.textContent = '';
    void load(true);
    if (openSymbol) void loadCompany(openSymbol);
  });

  return {
    // Called by phone.ts render(): the card follows the module page.
    render(onModulePage: boolean, settingsPage = false, onGlasses = false) {
      const opening = !shown;
      inSettings = settingsPage;
      if (inSettings && settingsAnchor && card.parentElement !== settingsAnchor.parentElement) settingsAnchor.after(card);
      if (!inSettings && card.parentElement !== homeParent) homeParent.append(card);
      const visible = onModulePage && deps.offered();
      card.hidden = !visible;
      if (visible && opening) { shown = true; void load(!deps.readWatchlist || (inSettings && !onGlasses)); }
      if (!visible && shown) { shown = false; generation++; watchlistLoad++; openSymbol = null; }
      else draw();
    },
    // The glasses read new quotes: the card shows the same ones.
    showQuotes,
    refreshWatchlist() { if (shown) void load(true); },
    reload() { quotes = null; loadError = ''; reading = false; failed = false; companies.clear(); openSymbol = null; if (shown) void load(!deps.readWatchlist); },
    reset() { settings = null; quotes = null; loadError = ''; reading = false; failed = false; keyInput.value = ''; shown = false; generation++; watchlistLoad++; companies.clear(); openSymbol = null; },
    // The glasses opened a security (their own click): the phone opens the same one under its row.
    showSecurity(symbol: string, request?: Promise<MarketSecurity>) {
      openSymbol = symbol;
      void loadCompany(symbol, request);
      draw();
    },
  };
}
