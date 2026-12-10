// Markets on the phone (2026-12-10; docs/markets.md): the module page's Markets card while Markets is the module.
// - The watchlist in the glasses' order, each ticker with its last price and day's change as the glasses show them,
//   and Up / Down / Remove buttons; an Add field ('IBM US Equity', 'SPX Index'); the data source when there is more
//   than one; the source, data time and delay note under the list.
// - Every change is saved through the source (the bridge's settings file), so the glasses and the phone show the same
//   list; the glasses' list is redrawn after a change (deps.changed).
// Every value from the PC (tickers, names, prices) is textContent.
import { t as tr } from './i18n';
import { displaySymbol, formatPct, formatPrice, marketMarker, marketsErrorText, sourceLine, type MarketQuote, type MarketQuotes,
  type MarketsChange, type MarketsSettings, type MarketsSource } from './markets';

export type MarketsDeps = {
  // The card shows: Markets is the module and the phone is connected (or in Demo).
  offered(): boolean;
  source(): MarketsSource;
  // The watchlist or provider changed: the glasses' Markets list reads again.
  changed(): void;
};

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

  let settings: MarketsSettings | null = null;
  let quotes: MarketQuotes | null = null;
  let loadError = '', busy = false, shown = false, generation = 0;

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
  async function change(body: MarketsChange, done?: string) {
    if (busy) return;
    busy = true;
    status.textContent = '';
    draw();
    try {
      settings = await deps.source().saveSettings(body);
      quotes = null;
      status.textContent = done ?? tr('marketsSaved');
      deps.changed();
      void load();
    } catch (e) {
      status.textContent = marketsErrorText((e as Error).message);
    } finally { busy = false; draw(); }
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

  function drawRow(symbol: string, at: number, count: number) {
    const row = el(doc, 'div', 'mkt-row');
    const quote = quoteOf(symbol);
    const name = el(doc, 'div', 'mkt-sym');
    name.append(el(doc, 'strong', '', displaySymbol(symbol)));
    if (quote?.name) name.append(el(doc, 'span', 'muted mkt-name', quote.name));
    row.append(name);
    const value = el(doc, 'div', 'mkt-px');
    if (quote && !quote.error && typeof quote.last === 'number') {
      const mark = marketMarker(quote);
      value.append(el(doc, 'span', '', formatPrice(quote.last)));
      if (typeof quote.changePct === 'number') value.append(el(doc, 'span', `mkt-chg${mark === '+' ? ' up' : mark === '-' ? ' down' : ''}`, formatPct(quote.changePct)));
    } else if (quote?.error) value.append(el(doc, 'span', 'muted', marketsErrorText(quote.error)));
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
    return row;
  }

  function draw() {
    if (!shown) return;
    const watchlist = settings?.watchlist ?? [];
    list.replaceChildren(...(settings
      ? watchlist.length ? watchlist.map((symbol, at) => drawRow(symbol, at, watchlist.length)) : [el(doc, 'p', 'muted', tr('marketsEmptyPhone'))]
      : [el(doc, 'p', 'muted', loadError || tr('loadingShort'))]));
    // The source, the data time and the delay of what the list shows (the contest's rules: every view names them).
    source.textContent = quotes ? sourceLine(quotes) : '';
    source.hidden = !quotes;
    if (loadError && settings) status.textContent = loadError;
    // The data source: a choice only when the PC (or the phone) offers more than one.
    const providers = settings?.providers ?? [];
    providerBox.hidden = providers.length < 2;
    if (providers.length > 1) {
      providerSelect.replaceChildren(...providers.map(provider => {
        const option = el(doc, 'option', '', provider.name);
        option.value = provider.id;
        option.selected = provider.id === settings?.provider;
        return option;
      }));
    }
    providerSelect.disabled = busy;
    const full = !!settings && watchlist.length >= settings.max;
    add.disabled = busy || !settings || full;
    input.disabled = busy || !settings || full;
    input.placeholder = full ? tr('marketsFull', settings!.max) : tr('marketsAddPlaceholder');
    refresh.disabled = busy;
    // How to write a ticker: Bloomberg's form for the Bloomberg source; a phone-side source brings its own note.
    tickerNote.hidden = settings?.provider !== 'bloomberg';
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
    if (provider && provider !== settings?.provider) void change({ provider });
  });
  refresh.addEventListener('click', () => { status.textContent = ''; void load(); });

  return {
    // Called by phone.ts render(): the card follows the module page.
    render(onModulePage: boolean) {
      const visible = onModulePage && deps.offered();
      card.hidden = !visible;
      if (visible && !shown) { shown = true; void load(); }
      if (!visible) { shown = false; generation++; }
      else draw();
    },
    // The glasses read new quotes: the card shows the same ones.
    showQuotes(answer: MarketQuotes) { quotes = answer; draw(); },
    reset() { settings = null; quotes = null; loadError = ''; shown = false; generation++; },
  };
}
