// The same Markets card serves the module page and Settings, including setup before pairing.
// The selected source keeps the watchlist that both the phone and glasses display.
// A tap on a ticker (2026-12-10, Eugene: "you already have the securities in the watch list, can you make them clickable
// so that g2 goes to that securities page?") opens it on the glasses (main.ts openMarketFromPhone: Markets first, then the
// security, the watchlist cursor on its row) and, under the row, the company view's sections (app/src/phone-company.ts)
// when the source has them (Bloomberg, Demo data), else the quote detail the glasses show (Eugene, 2026-12-10: "we
// don't need the consensus data screens when ppl don't have bbg": no placeholder about what is missing).
import { getLang, t as tr } from './i18n';
import { detailLines, displaySymbol, formatPct, formatPrice, marketMarker, marketsErrorText, marketQuoteStatus, quoteTimeText, sourceLine, type CompanyRead, type MarketDetail, type MarketQuote, type MarketQuotes,
  type MarketsChange, type MarketsSettings, type MarketsSource } from './markets';
import { companyCandidate, companyOffered } from './markets-company';
import { TWELVE_DATA } from './markets-twelve-data';
import { renderCompanyPanel } from './phone-company';

// Twelve Data's terms (Eugene, 2026-12-10): the key is the user's own account, under the provider's terms.
export const TWELVE_DATA_TERMS = 'https://twelvedata.com/terms';

export type MarketsDeps = {
  offered(): boolean;
  source(): MarketsSource;
  // The watchlist or provider changed: the glasses' Markets list reads again.
  changed(): void;
  keySaved?(): boolean;
  saveKey?(key: string): Promise<void>;
  enterDemo?(): Promise<void>;
  // A tap on a ticker: the glasses show that security (main.ts openMarketFromPhone).
  openOnGlasses?(symbol: string): unknown;
};
// One ticker's sections on the phone: the company view, else the quote detail; note: why neither could be read.
type CompanyState = { view?: CompanyRead; detail?: MarketDetail; note?: string; loading?: boolean };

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
  const terms = el(doc, 'p', 'note');
  terms.id = 'markets-terms';
  const symbolNote = el(doc, 'p', 'note');
  const keyActions = el(doc, 'div', 'mkt-add');
  keyActions.append(keyInput, saveKey);
  const keyLinks = el(doc, 'div', 'doc-actions');
  keyLinks.append(removeKey, getKey);
  keyForm.append(keyLabel, keyActions, keyLinks, limits, terms);
  providerBox.after(keyForm);
  tickerNote.after(symbolNote);

  let settings: MarketsSettings | null = null;
  let quotes: MarketQuotes | null = null;
  let loadError = '', busy = false, shown = false, inSettings = false, generation = 0;
  // The ticker whose sections are open under its row (one at a time), and each ticker's company view as last read.
  let openSymbol: string | null = null;
  const companies = new Map<string, CompanyState>();
  // A drawn panel is kept while its view, language and width are the same, so a quote refresh (every 15 s while the
  // glasses read the list) does not draw the charts again or close an open 'Numbers' table.
  const panels = new Map<string, { key: string; view: CompanyRead; node: HTMLElement }>();
  const panelId = (symbol: string) => `mkt-co-${symbol.replace(/[^A-Za-z0-9]/g, '-').toLowerCase()}`;

  async function load() {
    const current = ++generation;
    try {
      const next = await deps.source().settings();
      if (current !== generation) return;
      settings = next;
      loadError = '';
      draw();
      const answer = await deps.source().quotes(next.provider);
      if (current !== generation) return;
      quotes = answer;
    } catch (e) {
      if (current === generation) loadError = marketsErrorText((e as Error).message);
    } finally {
      if (current === generation) draw();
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
      const next = await write();
      if (current !== generation) {
        deps.changed();
        return;
      }
      if (next) settings = next;
      quotes = null;
      loadError = '';
      companies.clear();
      status.textContent = done ?? tr('marketsSaved');
      deps.changed();
      void load();
    } catch (e) {
      status.textContent = marketsErrorText((e as Error).message);
    } finally { busy = false; draw(); }
  }
  const change = (body: MarketsChange, done?: string) => update(() => deps.source().saveSettings(body), done);

  function setKey(value: string) {
    if (!deps.saveKey) return;
    const save = deps.saveKey;
    void update(async () => { await save(value); keyInput.value = ''; });
  }

  const quoteOf = (symbol: string): MarketQuote | undefined => quotes?.items.find(item => item.symbol === symbol);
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

  // One ticker's sections, read once per open (the refresh button reads them again): the company view when the provider
  // says company: true and the ticker is a company; else, or when that read fails, the quote detail, as the glasses do.
  async function loadCompany(symbol: string) {
    if (!settings) return;
    const provider = settings.provider, source = deps.source();
    const known = companies.get(symbol);
    if (known && (known.view || known.detail || known.note || known.loading)) return;
    const current = generation;
    companies.set(symbol, { loading: true });
    try {
      let state: CompanyState | null = null;
      if (provider !== TWELVE_DATA && companyCandidate(symbol) && companyOffered(provider, settings.providers) && source.company) {
        state = await source.company(symbol, provider).then(view => ({ view }), () => null);
      }
      state ??= { detail: await source.detail(symbol, provider) };
      if (current === generation) companies.set(symbol, state);
    } catch (e) {
      if (current === generation) companies.set(symbol, { note: marketsErrorText((e as Error)?.message || 'failed') });
    } finally {
      if (current !== generation) companies.delete(symbol);
      draw();
    }
  }
  function toggleCompany(symbol: string) {
    const opening = openSymbol !== symbol;
    openSymbol = opening ? symbol : null;
    if (opening) {
      // Eugene's request: the glasses go to the security as well.
      void Promise.resolve(deps.openOnGlasses?.(symbol)).catch(() => {});
      void loadCompany(symbol);
    }
    draw();
  }
  function drawPanel(symbol: string): HTMLElement {
    const state = companies.get(symbol);
    const width = Math.round(list.clientWidth) || 320;
    if (state?.view && settings) {
      const key = `${state.view.asOf}|${state.view.symbol}|${getLang()}|${width}`;
      const kept = panels.get(symbol);
      if (kept?.key === key && kept.view === state.view) return kept.node;
      const node = renderCompanyPanel(doc, state.view, settings.provider, width);
      node.id = panelId(symbol);
      node.setAttribute('role', 'region');
      node.setAttribute('aria-label', tr('marketsCoOpen', displaySymbol(symbol)));
      panels.set(symbol, { key, view: state.view, node });
      return node;
    }
    const node = el(doc, 'div', 'cv cv-quote');
    node.id = panelId(symbol);
    node.setAttribute('role', 'region');
    node.setAttribute('aria-label', displaySymbol(symbol));
    // The quote detail: the glasses' detail page lines without its first (the row above names the security).
    if (state?.detail) node.append(...detailLines(state.detail).slice(1).map(line => el(doc, 'p', '', line)));
    else node.append(el(doc, 'p', 'muted', state?.note ?? tr('loadingShort')));
    return node;
  }

  function drawRow(symbol: string, at: number, count: number) {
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
    label.append(el(doc, 'strong', '', displaySymbol(symbol)));
    if (quote?.name) label.append(el(doc, 'span', 'muted mkt-name', quote.name));
    name.append(label);
    name.addEventListener('click', () => toggleCompany(symbol));
    row.append(name);
    const value = el(doc, 'div', 'mkt-px');
    if (quote && typeof quote.last === 'number' && (!quote.error || quote.cached)) {
      const mark = marketMarker(quote);
      value.append(el(doc, 'span', '', formatPrice(quote.last)));
      if (typeof quote.changePct === 'number') value.append(el(doc, 'span', `mkt-chg${mark === '+' ? ' up' : mark === '-' ? ' down' : ''}`, formatPct(quote.changePct)));
      if (settings?.provider === TWELVE_DATA) value.append(el(doc, 'span', 'muted', quoteTimeText(quote)));
    }
    if (quote && marketQuoteStatus(quote)) value.append(el(doc, 'span', 'muted', marketQuoteStatus(quote)));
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

  function draw() {
    if (!shown) return;
    const watchlist = settings?.watchlist ?? [];
    if (openSymbol && !watchlist.includes(openSymbol)) openSymbol = null;
    list.replaceChildren(...(settings
      ? watchlist.length ? watchlist.flatMap((symbol, at) => drawRow(symbol, at, watchlist.length)) : [el(doc, 'p', 'muted', tr('marketsEmptyPhone'))]
      : [el(doc, 'p', 'muted', loadError || tr('loadingShort'))]));
    // The source, the data time and the delay of what the list shows (the contest's rules: every view names them).
    source.textContent = quotes ? sourceLine(quotes) : '';
    if (quotes?.provider === TWELVE_DATA) {
      const text = source.textContent;
      const at = text.indexOf(quotes.source);
      if (at >= 0) {
        const link = getKey.cloneNode(false) as HTMLAnchorElement;
        link.textContent = quotes.source;
        source.replaceChildren(text.slice(0, at), link, text.slice(at + quotes.source.length));
      }
    }
    source.hidden = !quotes;
    if (loadError && settings) status.textContent = loadError;
    // The data source: a choice only when the PC (or the phone) offers more than one.
    const demo = settings?.provider === 'demo';
    const providers = [...(settings?.providers ?? [])];
    if (settings && !demo && deps.enterDemo) providers.push({ id: 'demo', name: tr('marketsDemoChoice'), source: '', delayNote: '', where: 'phone' });
    providerBox.hidden = providers.length < 2;
    if (providers.length > 1) {
      providerSelect.replaceChildren(...providers.map(provider => {
        const name = provider.id === TWELVE_DATA ? tr('marketsPhoneChoice') :
          provider.id === 'bloomberg' && providers.length > 1 ? tr('marketsBloombergChoice') : provider.name;
        const option = el(doc, 'option', '', name);
        option.value = provider.id;
        option.selected = provider.id === settings?.provider;
        return option;
      }));
    }
    providerSelect.disabled = busy;
    const full = !!settings && watchlist.length >= settings.max;
    form.hidden = settings?.max === 0;
    add.disabled = busy || !settings || full;
    input.disabled = busy || !settings || full;
    const phone = settings?.provider === TWELVE_DATA;
    input.placeholder = full ? tr('marketsFull', settings!.max) : phone ? 'AAPL' : tr('marketsAddPlaceholder');
    title.textContent = inSettings ? tr('moduleMarkets') : tr('marketsWatchlist');
    keyForm.hidden = !phone || !deps.saveKey;
    keyInput.disabled = saveKey.disabled = busy;
    keyLabel.textContent = tr('marketsApiKey');
    keyInput.placeholder = deps.keySaved?.() ? tr('marketsKeySaved') : '';
    saveKey.textContent = tr('marketsSaveKey');
    removeKey.textContent = tr('marketsRemoveKey');
    removeKey.disabled = busy || !deps.keySaved?.();
    getKey.textContent = tr('marketsGetKey');
    limits.textContent = tr('marketsBasicLimits');
    // 'Uses your own Twelve Data account; Twelve Data's terms apply to your key.', the terms phrase linked.
    const sentence = tr('marketsTwelveTerms'), phrase = tr('marketsTwelveTermsLink'), cut = sentence.indexOf(phrase);
    const termsLink = el(doc, 'a', '', phrase);
    termsLink.href = TWELVE_DATA_TERMS;
    termsLink.target = '_blank';
    termsLink.rel = 'noreferrer';
    terms.replaceChildren(...(cut >= 0 ? [sentence.slice(0, cut), termsLink, sentence.slice(cut + phrase.length)] : [sentence, ' ', termsLink]));
    symbolNote.hidden = !phone;
    symbolNote.textContent = tr('marketsTwelveSymbols');
    refresh.disabled = busy;
    // How to write a ticker: Bloomberg's form for the Bloomberg source; a phone-side source brings its own note.
    tickerNote.hidden = settings?.provider !== 'bloomberg' || form.hidden;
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
  keyForm.addEventListener('submit', event => {
    event.preventDefault();
    if (keyInput.value.trim()) setKey(keyInput.value);
  });
  removeKey.addEventListener('click', () => setKey(''));
  refresh.addEventListener('click', () => {
    status.textContent = '';
    companies.clear();
    void load().then(() => { if (openSymbol) void loadCompany(openSymbol); });
  });

  return {
    // Called by phone.ts render(): the card follows the module page.
    render(onModulePage: boolean, settingsPage = false) {
      inSettings = settingsPage;
      if (inSettings && settingsAnchor && card.parentElement !== settingsAnchor.parentElement) settingsAnchor.after(card);
      if (!inSettings && card.parentElement !== homeParent) homeParent.append(card);
      const visible = onModulePage && deps.offered();
      card.hidden = !visible;
      if (visible && !shown) { shown = true; void load(); }
      if (!visible) { shown = false; generation++; }
      else draw();
    },
    // The glasses read new quotes: the card shows the same ones.
    showQuotes(answer: MarketQuotes) { if (answer.provider === settings?.provider) { quotes = answer; draw(); } },
    reload() { quotes = null; companies.clear(); if (shown) void load().then(() => { if (openSymbol) void loadCompany(openSymbol); }); },
    reset() { settings = null; quotes = null; loadError = ''; keyInput.value = ''; shown = false; generation++; companies.clear(); openSymbol = null; },
    // The glasses opened a security (their own click): the phone opens the same one under its row.
    showSecurity(symbol: string) {
      if (openSymbol === symbol) return;
      openSymbol = symbol;
      if (shown) { void loadCompany(symbol); draw(); }
    },
  };
}
